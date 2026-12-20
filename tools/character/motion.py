"""Full-body clips (Mixamo-named skeleton, GLB) -> public/models/motion.bin, in the terms Jason.jsx acts in.
   python motion.py clips.glb motion.bin      needs numpy
Per frame, in his own frame (x = his left, y up, z = facing), lengths scaled to the site rig:
  for L then R: wrist from shoulder, elbow pole, where the hand points, where the palm faces (24)
  hips, spine, chest, neck, head: rotation vectors, each relative to the one before (15); pelvis from between the feet (3)
File: uint32 header length, JSON {name: [first frame, frames]}, padding, int16 / 8192."""
import json, struct, sys
import numpy as np

FPS, HIPS = 15, 0.84175
TAKE = {"greet_02": ("greet", 1.9, 5.3), "operates": ("operate", 0.55, 3.1), "thinking": ("think", 0.6, 4.9), "tired man": ("tired", 0.0, 4.9), "confident": ("approve", 0.0, 3.6),
        "agree": ("talk", 0.5, 3.9), "wait": ("wait", 0.0, 5.9), "standing_relax": ("relax", 0.0, 17.5), "look_around": ("look", 0.0, 15.5)}

raw = open(sys.argv[1], "rb").read(); n = struct.unpack("<I", raw[12:16])[0]; J = json.loads(raw[20:20 + n]); BIN = raw[28 + n:]
def acc(i):
    a = J["accessors"][i]; v = J["bufferViews"][a["bufferView"]]; w = {"SCALAR": 1, "VEC3": 3, "VEC4": 4, "MAT4": 16}[a["type"]]
    assert a["componentType"] == 5126 and v.get("byteStride", w * 4) == w * 4
    return np.frombuffer(BIN, "<f4", a["count"] * w, v.get("byteOffset", 0) + a.get("byteOffset", 0)).reshape(-1, w).astype(float)
N = J["nodes"]; parent = {c: i for i, x in enumerate(N) for c in x.get("children", [])}; name = {x["name"].replace("mixamorig:", ""): i for i, x in enumerate(N)}
def q2m(q):
    x, y, z, w = (q / np.linalg.norm(q)); return np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]])
def world(local):
    memo = {}
    def f(i):
        if i not in memo:
            t, r, s = local(i); m = np.eye(4); m[:3, :3] = q2m(np.array(r, float)) * np.array(s, float); m[:3, 3] = t; memo[i] = f(parent[i]) @ m if i in parent else m
        return memo[i]
    return {k: f(i) for k, i in name.items()}
trs = lambda i: (N[i].get("translation", [0, 0, 0]), N[i].get("rotation", [0, 0, 0, 1]), N[i].get("scale", [1, 1, 1]))
skin = J["skins"][0]; ibm = acc(skin["inverseBindMatrices"]).reshape(-1, 4, 4).transpose(0, 2, 1)
rest = {N[j]["name"].replace("mixamorig:", ""): np.linalg.inv(m) for j, m in zip(skin["joints"], ibm)}
orth = lambda m: np.linalg.svd(m[:3, :3])[0] @ np.linalg.svd(m[:3, :3])[2]
unit = lambda v: v / max(1e-9, np.linalg.norm(v))
P = lambda W, k: W[k][:3, 3]
left = unit(P(rest, "LeftUpLeg") - P(rest, "RightUpLeg")); up = unit(P(rest, "Head") - P(rest, "Hips")); fwd = unit(np.cross(left, up)); up = np.cross(fwd, left)
assert (P(rest, "LeftToeBase") - P(rest, "LeftFoot")) @ fwd > 0
F = np.stack([left, up, fwd]); ground = min(P(rest, k) @ up for k in ("LeftToe_End", "RightToe_End")); K = HIPS / (P(rest, "Hips") @ up - ground)
print("arm", [round(K * np.linalg.norm(P(rest, a) - P(rest, b)), 3) for a, b in (("LeftArm", "LeftForeArm"), ("LeftForeArm", "LeftHand"))])
def rotvec(m):
    a = np.arccos(np.clip((np.trace(m) - 1) / 2, -1, 1)); return np.zeros(3) if a < 1e-6 else a / (2 * np.sin(a)) * np.array([m[2, 1] - m[1, 2], m[0, 2] - m[2, 0], m[1, 0] - m[0, 1]])
yaw = lambda a: np.array([[np.cos(a), 0, np.sin(a)], [0, 1, 0], [-np.sin(a), 0, np.cos(a)]])

frames, index = [], {}
for key, (out, t0, t1) in TAKE.items():
    an = next(a for a in J["animations"] if key == a["name"] or (" " in a["name"] and key in a["name"])); tr = {}
    for c in an["channels"]: s = an["samplers"][c["sampler"]]; tr.setdefault(c["target"]["node"], {})[c["target"]["path"]] = (acc(s["input"])[:, 0], acc(s["output"]))
    def local(i, t):
        o = list(trs(i))
        for k, p in enumerate(("translation", "rotation", "scale")):
            if i in tr and p in tr[i]:
                x, y = tr[i][p]; j = int(np.clip(np.searchsorted(x, t) - 1, 0, len(x) - 2)); u = np.clip((t - x[j]) / (x[j + 1] - x[j]), 0, 1); a, b = y[j], y[j + 1]
                if p == "rotation" and a @ b < 0: b = -b
                o[k] = a + (b - a) * u
        return o
    Ws = [world(lambda i: local(i, t)) for t in np.arange(t0, t1, 1 / FPS)]
    D = [{k: F @ orth(W[k]) @ orth(rest[k]).T @ F.T for k in ("Hips", "Spine", "Spine2", "Neck", "Head", "LeftFoot", "RightFoot")} for W in Ws]
    feet = np.array([np.arctan2(*(d[s] @ [0, 0, 1])[[0, 2]]) for d in D for s in ("LeftFoot", "RightFoot")]).reshape(-1, 2)
    turn = np.median(feet.mean(1)); G = yaw(-turn)                                            # he stands still: the clip's own heading goes
    mid = np.array([F @ (P(W, "LeftFoot") + P(W, "RightFoot")) / 2 for W in Ws]); k = np.hanning(2 * FPS + 1); k /= k.sum(); mid = np.stack([np.convolve(np.pad(m, FPS, "edge"), k, "valid") for m in mid.T], 1)
    index[out] = [len(frames), len(Ws)]
    rmid = F @ (P(rest, "LeftFoot") + P(rest, "RightFoot")) / 2; rhip = F @ P(rest, "Hips")
    for W, d, m in zip(Ws, D, mid):
        row = []
        for s, sg in (("Left", 1), ("Right", -1)):
            sh, el, wr, md, ix, pk = (F @ P(W, s + b) for b in ("Arm", "ForeArm", "Hand", "HandMiddle1", "HandIndex1", "HandPinky1"))
            pole = el - sh - (wr - sh) * ((el - sh) @ (wr - sh)) / ((wr - sh) @ (wr - sh)); row += [(wr - sh) * K, unit(pole), unit(md - wr), unit(np.cross(md - wr, ix - pk)) * sg]
        row = [G @ r for r in row]; prev = np.eye(3)
        for b in ("Hips", "Spine", "Spine2", "Neck", "Head"): w = G @ d[b]; row.append(rotvec(prev.T @ w)); prev = w
        hip = G @ (F @ P(W, "Hips") - m); hip[1] -= (rhip - rmid)[1]; row.append(hip * K)
        frames.append(np.concatenate(row))
A = np.array(frames); A[:, 41] -= 0.05                                               # his own feet stand a little further forward
for i in range(3, 24, 3):                                                                        # directions keep their sign and length
    if i % 12: assert np.allclose(np.linalg.norm(A[:, i:i + 3], axis=1), 1, atol=.02)
print({k: (v, "yaw", np.abs(A[v[0]:v[0] + v[1], 24:39]).max(0).round(2).reshape(5, 3).tolist(), "hip", A[v[0]:v[0] + v[1], 39:].mean(0).round(3).tolist()) for k, v in index.items()})
head = json.dumps(index).encode(); head += b" " * (-len(head) % 4)
open(sys.argv[2], "wb").write(struct.pack("<I", len(head)) + head + (np.clip(A, -3.99, 3.99) * 8192).round().astype("<i2").tobytes())
print(A.shape, A.size * 2)
