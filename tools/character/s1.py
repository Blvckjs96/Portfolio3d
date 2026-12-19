# raw Tripo GLB -> welded 1M-tri working mesh with per-vertex colour
import bpy,bmesh,numpy as np,time
t=time.time()
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath="g1/raw.glb")
o=[o for o in bpy.data.objects if o.type=="MESH"][0];bpy.context.view_layer.objects.active=o;o.select_set(True)
bpy.ops.object.parent_clear(type="CLEAR_KEEP_TRANSFORM");bpy.ops.object.transform_apply()
me=o.data
img=[i for i in bpy.data.images if "basecolor" in i.name][0];W,H=img.size
px=np.empty(W*H*4,np.float32);img.pixels.foreach_get(px);px=px.reshape(H,W,4)[...,:3]
n=len(me.loops);uv=np.empty(n*2,np.float32);me.uv_layers[0].data.foreach_get("uv",uv);uv=uv.reshape(-1,2)
li=np.empty(n,np.int32);me.loops.foreach_get("vertex_index",li)
c=px[np.clip((uv[:,1]*H).astype(int),0,H-1),np.clip((uv[:,0]*W).astype(int),0,W-1)]
vc=np.zeros((len(me.vertices),4),np.float32);vc[li,:3]=c;vc[:,3]=1
a=me.color_attributes.new("Col","FLOAT_COLOR","POINT");a.data.foreach_set("color",vc.ravel())
while me.uv_layers: me.uv_layers.remove(me.uv_layers[0])
bm=bmesh.new();bm.from_mesh(me);bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-7);bm.to_mesh(me);bm.free()
m=o.modifiers.new("d","DECIMATE");m.ratio=.2;bpy.ops.object.modifier_apply(modifier="d")
me=o.data;me.materials.clear();o.name="work"
print("VERTS",len(me.vertices),"TRIS",len(me.polygons),time.time()-t)
for i in list(bpy.data.images): bpy.data.images.remove(i)
bpy.ops.wm.save_as_mainfile(filepath="w1.blend")
v=np.empty(len(me.vertices)*3,np.float32);me.vertices.foreach_get("co",v)
f=np.empty(len(me.polygons)*3,np.int32);me.loops.foreach_get("vertex_index",f)
c=np.empty(len(me.vertices)*4,np.float32);me.color_attributes["Col"].data.foreach_get("color",c)
np.savez("w1.npz",v=v.reshape(-1,3),f=f.reshape(-1,3),c=c.reshape(-1,4)[:,:3])
