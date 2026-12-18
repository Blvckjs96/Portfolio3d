"""
Builds the stylised clay character (rigged GLB) headlessly:

    blender -b --python tools/character/build_character.py -- out.glb [preview.png]

Metaball families give the soft, seamless clay forms; hair strands are tapered tubes; the skeleton and
distance-based skin weights are generated here, so the whole asset is reproducible from this file.
Look reference: the character sheet (reddish-brown swept hair, round black glasses, cream shirt with navy
centre panel and sleeve trim, navy trousers, white sneakers). No freckles, no logo text, small eyes.
Blender axes: Z up, character faces -Y, +X is the character's left. glTF export turns this into Y up / +Z facing.
"""
import sys, math
import bpy, bmesh
from mathutils import Vector, Quaternion, Matrix

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
OUT = argv[0] if argv else "jason.glb"
PREVIEW = argv[1] if len(argv) > 1 else None

for o in list(bpy.data.objects):
    bpy.data.objects.remove(o)
for m in list(bpy.data.meshes) + list(bpy.data.metaballs) + list(bpy.data.armatures):
    try:
        bpy.data.batch_remove([m])
    except Exception:
        pass

V = lambda *a: Vector(a)
K = 0.57  # metaball surface = K * radius (stiffness 2), calibrated headless


def hexcolor(h):
    h = h.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    lin = [((x + 0.055) / 1.055) ** 2.4 if x > 0.04045 else x / 12.92 for x in c]
    return (*lin, 1.0)


def material(name, color, rough=0.6, spec=0.3):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = hexcolor(color)
    b.inputs["Roughness"].default_value = rough
    m.diffuse_color = hexcolor(color)
    return m


MAT = {
    "skin": material("skin", "#D99F78", 0.62),
    "hair": material("hair", "#9A5638", 0.55),
    "cream": material("cream", "#F2EBDD", 0.85),
    "navy": material("navy", "#2E4470", 0.8),
    "trousers": material("trousers", "#232E47", 0.85),
    "shoes": material("shoes", "#F4F1EA", 0.5),
    "glasses": material("glasses", "#1A1A1E", 0.25),
    "sclera": material("sclera", "#F6F6F2", 0.15),
    "iris": material("iris", "#2A1C14", 0.1),
    "mouth": material("mouth", "#8A4A3E", 0.5),
    "brow": material("brow", "#7E4429", 0.6),
}


class Meta:
    """One metaball family -> one smooth mesh."""

    def __init__(self, name, res=0.02):
        self.mb = bpy.data.metaballs.new(name)
        self.mb.resolution = res
        self.mb.render_resolution = res
        self.mb.threshold = 0.6
        self.obj = bpy.data.objects.new(name, self.mb)
        bpy.context.collection.objects.link(self.obj)
        self.name = name

    def ellipsoid(self, c, hx, hy, hz, rot=None):
        e = self.mb.elements.new(type="ELLIPSOID")
        r = max(hx, hy, hz) / K
        e.radius = r
        e.size_x, e.size_y, e.size_z = hx / (K * r), hy / (K * r), hz / (K * r)
        e.co = Vector(c)
        if rot is not None:
            e.rotation = rot
        return e

    def capsule(self, p0, p1, rad):
        p0, p1 = Vector(p0), Vector(p1)
        d = p1 - p0
        e = self.mb.elements.new(type="CAPSULE")
        e.radius = rad / K
        e.size_x = d.length / 2
        e.co = (p0 + p1) / 2
        e.rotation = Vector((1, 0, 0)).rotation_difference(d.normalized())
        return e

    def to_mesh(self, mat, smooth=True):
        dg = bpy.context.evaluated_depsgraph_get()
        me = bpy.data.meshes.new_from_object(self.obj.evaluated_get(dg))
        bpy.data.objects.remove(self.obj)
        obj = bpy.data.objects.new(self.name + "_mesh", me)
        bpy.context.collection.objects.link(obj)
        me.materials.append(mat)
        for p in me.polygons:
            p.use_smooth = smooth
        return obj


def mirror(v):
    return Vector((-v.x, v.y, v.z))


def new_obj(name, me, mat):
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    me.materials.append(mat)
    for p in me.polygons:
        p.use_smooth = True
    return o


def boolean(obj, cutter, op="DIFFERENCE"):
    mod = obj.modifiers.new("b", "BOOLEAN")
    mod.operation = op
    mod.object = cutter
    mod.solver = "EXACT"
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg))
    obj.modifiers.remove(mod)
    old = obj.data
    obj.data = me
    me.materials.clear()
    me.materials.append(old.materials[0])
    for p in me.polygons:
        p.use_smooth = True
    bpy.data.meshes.remove(old)
    bpy.data.objects.remove(cutter)


def box(center, size, rot_euler=(0, 0, 0)):
    me = bpy.data.meshes.new("box")
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bm.to_mesh(me)
    bm.free()
    o = bpy.data.objects.new("cutter", me)
    bpy.context.collection.objects.link(o)
    o.location = center
    o.scale = size
    o.rotation_euler = rot_euler
    bpy.context.view_layer.update()
    return o


def tube(points, radii, sides=6, name="strand", mat=None):
    """Tapered tube along a polyline, rounded tip."""
    bm = bmesh.new()
    rings = []
    pts = [Vector(p) for p in points]
    for i, p in enumerate(pts):
        t = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        a = Vector((0, 0, 1)) if abs(t.z) < 0.9 else Vector((1, 0, 0))
        n = t.cross(a).normalized()
        b = t.cross(n).normalized()
        ring = []
        for s in range(sides):
            ang = 2 * math.pi * s / sides
            ring.append(bm.verts.new(p + (n * math.cos(ang) + b * math.sin(ang)) * radii[i]))
        rings.append(ring)
    for i in range(len(rings) - 1):
        for s in range(sides):
            bm.faces.new((rings[i][s], rings[i][(s + 1) % sides], rings[i + 1][(s + 1) % sides], rings[i + 1][s]))
    tip = bm.verts.new(pts[-1] + (pts[-1] - pts[-2]).normalized() * radii[-1] * 0.8)
    for s in range(sides):
        bm.faces.new((rings[-1][s], rings[-1][(s + 1) % sides], tip))
    base = bm.verts.new(pts[0] - (pts[1] - pts[0]).normalized() * radii[0] * 0.6)
    for s in range(sides):
        bm.faces.new((rings[0][(s + 1) % sides], rings[0][s], base))
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return me


def join(objs, name, mat):
    bm = bmesh.new()
    for o in objs:
        bm.from_mesh(o.data)
        bpy.data.objects.remove(o)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    return new_obj(name, me, mat)


# --------------------------------------------------------------------------------------------------
# Skeleton definition (also the single source of truth for skinning). Left = +X.
# --------------------------------------------------------------------------------------------------
BONES = {}  # name -> (parent, head, tail)


def bone(name, parent, head, tail):
    BONES[name] = (parent, Vector(head), Vector(tail))


bone("root", None, (0, 0, 0), (0, 0, 0.10))
bone("hips", "root", (0, 0, 0.93), (0, 0, 1.04))
bone("spine", "hips", (0, 0, 1.04), (0, 0, 1.20))
bone("chest", "spine", (0, 0, 1.20), (0, 0, 1.44))
bone("neck", "chest", (0, 0, 1.44), (0, 0, 1.56))
bone("head", "neck", (0, 0, 1.56), (0, 0, 1.82))
bone("eyeL", "head", (0.037, -0.108, 1.69), (0.037, -0.125, 1.69))
bone("eyeR", "head", (-0.037, -0.108, 1.69), (-0.037, -0.125, 1.69))
for side, sx in (("L", 1), ("R", -1)):
    S = V(0.205 * sx, 0, 1.452)
    E = V(0.322 * sx, -0.004, 1.195)
    W = V(0.386 * sx, -0.056, 0.945)
    bone("clav" + side, "chest", (0.03 * sx, 0, 1.46), S)
    bone("upperArm" + side, "clav" + side, S, E)
    bone("forearm" + side, "upperArm" + side, E, W)
    bone("hand" + side, "forearm" + side, W, (0.404 * sx, -0.078, 0.862))
    bone("thumb" + side, "hand" + side, (0.372 * sx, -0.075, 0.928), (0.352 * sx, -0.106, 0.874))
    bone("index" + side, "hand" + side, (0.396 * sx, -0.082, 0.884), (0.404 * sx, -0.106, 0.800))
    bone("fingers" + side, "hand" + side, (0.412 * sx, -0.070, 0.886), (0.424 * sx, -0.084, 0.806))
    bone("thigh" + side, "hips", (0.092 * sx, 0, 0.93), (0.098 * sx, -0.004, 0.50))
    bone("shin" + side, "thigh" + side, (0.098 * sx, -0.004, 0.50), (0.100 * sx, 0.012, 0.095))
    bone("foot" + side, "shin" + side, (0.100 * sx, 0.012, 0.095), (0.102 * sx, -0.115, 0.05))

# --------------------------------------------------------------------------------------------------
# Body forms
# --------------------------------------------------------------------------------------------------
# Skin: head, neck, arms, hands. Finer resolution for the head.
head = Meta("skinhead", 0.007)
head.ellipsoid((0, 0.004, 1.685), 0.108, 0.118, 0.128)        # skull
head.ellipsoid((0, -0.040, 1.625), 0.090, 0.092, 0.080)       # jaw / cheeks
head.ellipsoid((0, -0.085, 1.597), 0.046, 0.040, 0.034)       # chin
head.ellipsoid((0, -0.126, 1.660), 0.011, 0.016, 0.022)       # nose bridge
head.ellipsoid((0, -0.136, 1.642), 0.016, 0.015, 0.013)       # nose tip
for sx in (1, -1):
    head.ellipsoid((0.108 * sx, 0.004, 1.672), 0.012, 0.024, 0.036)        # ears
    head.ellipsoid((0.058 * sx, -0.088, 1.632), 0.034, 0.028, 0.030)       # cheeks
    head.ellipsoid((0.036 * sx, -0.098, 1.664), 0.034, 0.020, 0.012)       # brow ridge hint
head.capsule((0, 0.008, 1.585), (0, 0.004, 1.50), 0.052)                    # neck
head_obj = head.to_mesh(MAT["skin"])

body = Meta("skinbody", 0.016)
for side, sx in (("L", 1), ("R", -1)):
    b = BONES
    S, E, W = b["upperArm" + side][1], b["forearm" + side][1], b["hand" + side][1]
    body.capsule(S + V(-0.01 * sx, 0, 0), E, 0.040)
    body.capsule(E, W, 0.033)
    body.ellipsoid(W + V(0.016 * sx, -0.020, -0.052), 0.030, 0.014, 0.050,
                   Vector((0, 0, 1)).rotation_difference(V(0.2 * sx, -0.3, -1).normalized()))
    body.capsule((0.01 * sx, 0, 1.50), (0.03 * sx, 0, 1.47), 0.04)
body_obj = body.to_mesh(MAT["skin"])

# Hands: fingers (separate so curl reads), thumb
hand_meta = Meta("hands", 0.007)
for side, sx in (("L", 1), ("R", -1)):
    b = BONES
    ix, fg, th = b["index" + side], b["fingers" + side], b["thumb" + side]
    hand_meta.capsule(ix[1], ix[2], 0.0105)
    for k, off in enumerate((-0.012, 0.0, 0.012)):
        p0 = fg[1] + V(off * sx * 0.3, 0.0, 0.0) + V(-0.008 * sx * (1 - k), 0.004 * (k - 1), 0)
        p1 = fg[2] + V(off * sx * 0.3, 0.0, 0.004 * (k - 1))
        hand_meta.capsule(p0, p1, 0.0098 - 0.001 * k)
    hand_meta.capsule(th[1], th[2], 0.0112)
hands_obj = hand_meta.to_mesh(MAT["skin"])

# Shirt: torso + short sleeves. Hem cut flat with a boolean.
shirt = Meta("shirt", 0.016)
shirt.ellipsoid((0, 0.0, 1.31), 0.168, 0.100, 0.200)                       # chest
shirt.ellipsoid((0, 0.004, 1.13), 0.128, 0.086, 0.14)                      # belly / waist
shirt.ellipsoid((0, 0.0, 1.455), 0.205, 0.100, 0.058)                      # shoulders
for sx in (1, -1):
    sh = V(0.205 * sx, 0, 1.452)
    el = V(0.322 * sx, -0.004, 1.195)
    shirt.capsule(sh + V(-0.01 * sx, 0, 0), sh + (el - sh) * 0.50, 0.058)  # sleeve, ends mid upper arm
shirt_obj = shirt.to_mesh(MAT["cream"])
boolean(shirt_obj, box((0, 0, 0.60), (1.2, 1.2, 0.80)))                     # hem at z = 1.00
neck_cut = box((0, -0.06, 1.62), (0.14, 0.2, 0.10), (0, 0, 0))
boolean(shirt_obj, neck_cut)

# Trousers: pelvis + one separate family per leg so the legs never merge
tr = Meta("pelvis", 0.016)
tr.ellipsoid((0, 0.0, 0.985), 0.135, 0.088, 0.085)
pieces = [tr.to_mesh(MAT["trousers"])]
for side, sx in (("L", 1), ("R", -1)):
    leg = Meta("leg" + side, 0.014)
    th, sn = BONES["thigh" + side], BONES["shin" + side]
    leg.capsule(th[1] + V(0, 0, 0.0), th[2], 0.068)
    leg.capsule(sn[1], sn[2] + V(0, 0, 0.03), 0.052)
    pieces.append(leg.to_mesh(MAT["trousers"]))
trousers_obj = join(pieces, "trousers", MAT["trousers"])
boolean(trousers_obj, box((0, 0, 0.05), (1.2, 1.2, 0.10)))                  # flat cut above the floor

# Shoes
sh_meta = Meta("shoes", 0.012)
for side, sx in (("L", 1), ("R", -1)):
    sh_meta.ellipsoid((0.102 * sx, -0.050, 0.050), 0.052, 0.125, 0.044)
    sh_meta.ellipsoid((0.100 * sx, 0.015, 0.075), 0.046, 0.060, 0.045)
shoes_obj = sh_meta.to_mesh(MAT["shoes"])
boolean(shoes_obj, box((0, 0, -0.30), (1.2, 1.2, 0.60)))

# Navy centre panel (strip draped on the chest) + sleeve trim + buttons + collar
def ray_front(obj, x, z):
    """Point on the front of obj (object space) at x, z."""
    ok, loc, nrm, idx = obj.ray_cast(Vector((x, -1.0, z)), Vector((0, 1, 0)))
    return (loc, nrm) if ok else (None, None)


strip_bm = bmesh.new()
cols, rows = 4, 26
grid = []
for r in range(rows + 1):
    z = 1.01 + (1.46 - 1.01) * r / rows
    row = []
    for c in range(cols + 1):
        x = -0.034 + 0.068 * c / cols
        loc, nrm = ray_front(shirt_obj, x, z)
        loc = loc if loc is not None else Vector((x, -0.12, z))
        nrm = nrm if nrm is not None else Vector((0, -1, 0))
        row.append(strip_bm.verts.new(loc + nrm * 0.005))
    grid.append(row)
for r in range(rows):
    for c in range(cols):
        strip_bm.faces.new((grid[r][c], grid[r][c + 1], grid[r + 1][c + 1], grid[r + 1][c]))
strip_me = bpy.data.meshes.new("strip")
strip_bm.to_mesh(strip_me)
strip_bm.free()
strip_obj = new_obj("navy_panel", strip_me, MAT["navy"])
# thicken the strip a touch
solid = strip_obj.modifiers.new("s", "SOLIDIFY")
solid.thickness = 0.006
solid.offset = 1
dg = bpy.context.evaluated_depsgraph_get()
strip_me2 = bpy.data.meshes.new_from_object(strip_obj.evaluated_get(dg))
strip_obj.modifiers.remove(solid)
strip_obj.data = strip_me2
strip_me2.materials.append(MAT["navy"])
for p in strip_me2.polygons:
    p.use_smooth = True

small = []
for z in (1.10, 1.21, 1.32, 1.42):
    loc, nrm = ray_front(shirt_obj, 0.0, z)
    if loc is None:
        continue
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=0.0095)
    for v in bm.verts:
        v.co.y *= 0.45
    bmesh.ops.translate(bm, vec=loc + nrm * 0.011, verts=bm.verts)
    me = bpy.data.meshes.new("btn")
    bm.to_mesh(me)
    bm.free()
    small.append(new_obj("button", me, MAT["navy"]))
buttons_obj = join(small, "buttons", MAT["navy"])

trim = []
for sx in (1, -1):
    sh = V(0.205 * sx, 0, 1.452)
    el = V(0.322 * sx, -0.004, 1.195)
    tip = sh + (el - sh) * 0.50
    d = (el - sh).normalized()
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=False, segments=28, radius1=0.0625, radius2=0.0625, depth=0.034)
    bmesh.ops.rotate(bm, verts=bm.verts, matrix=Vector((0, 0, 1)).rotation_difference(d).to_matrix(), cent=(0, 0, 0))
    bmesh.ops.translate(bm, vec=tip - d * 0.004, verts=bm.verts)
    me = bpy.data.meshes.new("trimring")
    bm.to_mesh(me)
    bm.free()
    mod_o = new_obj("trim", me, MAT["navy"])
    sol = mod_o.modifiers.new("s", "SOLIDIFY")
    sol.thickness = 0.004
    dg = bpy.context.evaluated_depsgraph_get()
    me2 = bpy.data.meshes.new_from_object(mod_o.evaluated_get(dg))
    mod_o.modifiers.remove(sol)
    mod_o.data = me2
    me2.materials.append(MAT["navy"])
    trim.append(mod_o)
trim_obj = join(trim, "sleeve_trim", MAT["navy"])

ring = [V(0.075 * math.sin(t), -0.060 * math.cos(t) + 0.004, 1.532 - 0.012 * math.cos(t)) for t in [math.radians(d) for d in range(-120, 121, 15)]]
collar_obj = new_obj("collar", tube(ring, [0.016] * len(ring), 6), MAT["cream"])

# Hair: soft clay locks (metaball capsules) - cap, side/back mass, swept fringe over the right side
hm = Meta("hair", 0.008)
hm.ellipsoid((0.0, 0.016, 1.722), 0.118, 0.126, 0.098)
hm.ellipsoid((0.0, 0.050, 1.690), 0.110, 0.102, 0.092)
for x0, x1, y1, z1, r in ((0.045, 0.012, -0.118, 1.790, 0.026), (0.020, -0.020, -0.124, 1.800, 0.027),
                          (-0.010, -0.052, -0.122, 1.792, 0.026), (-0.040, -0.082, -0.108, 1.772, 0.024),
                          (0.070, 0.050, -0.108, 1.782, 0.022)):
    hm.capsule((x0, -0.020, 1.815), (x1, y1, z1), r)
hm.capsule((0.0, -0.01, 1.835), (-0.07, -0.07, 1.82), 0.030)          # top swoop
hm.capsule((0.075, -0.02, 1.725), (0.100, 0.010, 1.700), 0.020)       # sideburns
hm.capsule((-0.075, -0.02, 1.725), (-0.100, 0.010, 1.700), 0.020)
hair_obj = hm.to_mesh(MAT["hair"])
boolean(hair_obj, box((0, -0.20, 1.64), (0.6, 0.20, 0.20), (math.radians(-12), 0, 0)))
boolean(hair_obj, box((0, 0.10, 1.585), (0.6, 0.30, 0.19)))

# Face details
eyes = []
for sx in (1, -1):
    for nm, rad, off, mat in (("sclera", 0.0148, 0.0, MAT["sclera"]), ("iris", 0.0098, -0.0075, MAT["iris"])):
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=12, radius=rad)
        bmesh.ops.translate(bm, vec=(0.037 * sx, -0.108 + off, 1.69), verts=bm.verts)
        me = bpy.data.meshes.new(nm)
        bm.to_mesh(me)
        bm.free()
        eyes.append((nm, sx, new_obj(f"{nm}{'L' if sx > 0 else 'R'}", me, mat)))
brows = []
for sx in (1, -1):
    pts = [V(0.020 * sx, -0.110, 1.727), V(0.037 * sx, -0.116, 1.733), V(0.056 * sx, -0.110, 1.728)]
    brows.append(new_obj("brow", tube(pts, [0.0045, 0.0052, 0.0042], 5), MAT["brow"]))
brow_obj = join(brows, "brows", MAT["brow"])
mouth_pts = [V(-0.030, -0.122, 1.612), V(-0.016, -0.127, 1.604), V(0.0, -0.129, 1.601), V(0.016, -0.127, 1.604), V(0.030, -0.122, 1.612)]
mouth_obj = new_obj("mouth", tube(mouth_pts, [0.0026, 0.0034, 0.0036, 0.0034, 0.0026], 5), MAT["mouth"])

# Glasses: round black frames
gl = []
for sx in (1, -1):
    ring_pts = [V(0.0300 * math.cos(t), 0.0300 * math.sin(t), 0) for t in [2 * math.pi * k / 40 for k in range(41)]]
    cx, cy, cz = 0.037 * sx, -0.132, 1.690
    path = [V(cx + p.x, cy, cz + p.y) for p in ring_pts] + [V(cx + ring_pts[0].x, cy, cz + ring_pts[0].y)]
    gl.append(new_obj("lens", tube(path, [0.0034] * len(path), 5), MAT["glasses"]))
    gl.append(new_obj("temple", tube([V(0.074 * sx, -0.130, 1.700), V(0.100 * sx, -0.090, 1.700), V(0.112 * sx, -0.030, 1.690), V(0.112 * sx, 0.015, 1.678)], [0.0032] * 4, 5), MAT["glasses"]))
gl.append(new_obj("bridge", tube([V(-0.007, -0.133, 1.696), V(0, -0.136, 1.699), V(0.007, -0.133, 1.696)], [0.0032] * 3, 5), MAT["glasses"]))
glasses_obj = join(gl, "glasses", MAT["glasses"])

# --------------------------------------------------------------------------------------------------
# Armature + distance-based skinning
# --------------------------------------------------------------------------------------------------
arm_data = bpy.data.armatures.new("rig")
arm_obj = bpy.data.objects.new("Armature", arm_data)
bpy.context.collection.objects.link(arm_obj)
bpy.context.view_layer.objects.active = arm_obj
arm_obj.select_set(True)
bpy.ops.object.mode_set(mode="EDIT")
for name, (parent, h, t) in BONES.items():
    eb = arm_data.edit_bones.new(name)
    eb.head = h
    eb.tail = t if (t - h).length > 1e-4 else h + V(0, 0, 0.05)
for name, (parent, h, t) in BONES.items():
    if parent:
        arm_data.edit_bones[name].parent = arm_data.edit_bones[parent]
bpy.ops.object.mode_set(mode="OBJECT")


def seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(ab.length_squared, 1e-9)))
    return (p - (a + ab * t)).length


def skin(obj, allowed, power=3.0, rigid=None):
    """Weights by distance to bone segments (allowed bones only). rigid=<bone> -> 100% to that bone."""
    me = obj.data
    for name in allowed if rigid is None else [rigid]:
        if name not in obj.vertex_groups:
            obj.vertex_groups.new(name=name)
    for v in me.vertices:
        if rigid is not None:
            obj.vertex_groups[rigid].add([v.index], 1.0, "REPLACE")
            continue
        ds = sorted(((seg_dist(v.co, BONES[n][1], BONES[n][2]), n) for n in allowed))[:3]
        ws = [1.0 / (max(d, 0.004) ** power) for d, _ in ds]
        s = sum(ws)
        for (d, n), w in zip(ds, ws):
            if w / s > 0.02:
                obj.vertex_groups[n].add([v.index], w / s, "REPLACE")
    mod = obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj
    obj.parent = arm_obj


ARMS = lambda s: ["chest", "clav" + s, "upperArm" + s, "forearm" + s, "hand" + s]
skin(head_obj, ["neck", "head", "chest"], power=4.0)
skin(body_obj, ["chest", "neck", "clavL", "clavR", "upperArmL", "upperArmR", "forearmL", "forearmR", "handL", "handR"], power=3.0)
skin(hands_obj, ["handL", "handR", "indexL", "indexR", "fingersL", "fingersR", "thumbL", "thumbR", "forearmL", "forearmR"], power=3.5)
skin(shirt_obj, ["spine", "chest", "neck", "clavL", "clavR", "upperArmL", "upperArmR", "hips"], power=3.0)
skin(trousers_obj, ["hips", "spine", "thighL", "thighR", "shinL", "shinR", "footL", "footR"], power=3.0)
skin(shoes_obj, ["footL", "footR", "shinL", "shinR"], power=3.0)
skin(strip_obj, ["spine", "chest", "neck"], power=3.0)
skin(buttons_obj, ["spine", "chest"], power=3.0)
skin(trim_obj, ["upperArmL", "upperArmR", "clavL", "clavR"], power=3.0)
skin(collar_obj, ["chest", "neck"], power=3.0)
for o in (hair_obj, brow_obj, mouth_obj, glasses_obj):
    skin(o, [], rigid="head")
for nm, sx, o in eyes:
    skin(o, [], rigid="eyeL" if sx > 0 else "eyeR")

# --------------------------------------------------------------------------------------------------
# Export (+ optional flat preview)
# --------------------------------------------------------------------------------------------------
tris = 0
for o in bpy.data.objects:
    if o.type == "MESH":
        tris += sum(len(p.vertices) - 2 for p in o.data.polygons)
print("TRIS", tris)

if PREVIEW:
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_WORKBENCH"
    scene.display.shading.light = "STUDIO"
    scene.display.shading.color_type = "MATERIAL"
    scene.render.resolution_x, scene.render.resolution_y = 900, 1000
    scene.world = bpy.data.worlds.new("w")
    scene.world.color = (0.05, 0.06, 0.07)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    bpy.context.collection.objects.link(cam)
    scene.camera = cam
    cam.data.type = "ORTHO"
    base = PREVIEW.rsplit(".", 1)[0]
    for tag, loc, rot, scl in (("front", (0, -4, 1.0), (math.radians(90), 0, 0), 2.1), ("side", (4, 0, 1.0), (math.radians(90), 0, math.radians(90)), 2.1), ("head", (0.9, -4, 1.68), (math.radians(90), 0, math.radians(12)), 0.45)):
        cam.location = loc
        cam.rotation_euler = rot
        cam.data.ortho_scale = scl
        scene.render.filepath = f"{base}_{tag}.png"
        bpy.ops.render.render(write_still=True)

bpy.ops.export_scene.gltf(
    filepath=OUT, export_format="GLB", use_selection=False, export_apply=False,
    export_yup=True, export_skins=True, export_animations=False, export_materials="EXPORT",
    export_image_format="NONE", export_normals=True, export_texcoords=False, export_draco_mesh_compression_enable=True, export_draco_mesh_compression_level=6,
)
print("WROTE", OUT)
