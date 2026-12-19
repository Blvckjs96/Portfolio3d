# cut glasses + eyeballs off the fused shell, label regions, report landmarks
import bpy,bmesh,numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
bpy.ops.wm.open_mainfile(filepath="w1.blend")
o=bpy.data.objects["work"];me=o.data
def arr(a,k,n,t=np.float32): b=np.empty(len(a)*n,t);a.foreach_get(k,b);return b.reshape(-1,n) if n>1 else b
v=arr(me.vertices,"co",3);c=arr(me.color_attributes["Col"].data,"color",4)[:,:3];e=arr(me.edges,"vertices",2,np.int32)
x,y,z=v.T;N=len(v)
bvh=BVHTree.FromPolygons(v.tolist(),arr(me.polygons,"vertices",3,np.int32).tolist())
box=(z>.872)&(z<.9145)&(y<.010)&((y<-.047)|((z>.897)&(z<.911)))&(abs(x)<.066)
C=Vector((0,.0,.893));g=np.zeros(N,bool)
for i in np.where(box)[0]:
    p=Vector(v[i].tolist());d=p-C;L=d.length
    h=bvh.ray_cast(C,d/L,L-.0015)
    g[i]=h[0] is not None
# connected components of the occluded set
import sys
lab=np.arange(N);E=e[g[e].all(1)]
while True:
    m=np.minimum(lab[E[:,0]],lab[E[:,1]]);old=lab.copy()
    np.minimum.at(lab,E[:,0],m);np.minimum.at(lab,E[:,1],m);lab=lab[lab]
    if (lab==old).all(): break
u,cnt=np.unique(lab[g],return_counts=True)
for k in u[np.argsort(-cnt)][:8]:
    w=lab==k;print("COMP",w.sum(),v[w].min(0).round(4),v[w].max(0).round(4))
big=u[cnt>1500];g=np.isin(lab,big)&g
# grow slightly so no contact stubs remain
for _ in range(3):
    t=g[e].any(1);g2=g.copy();g2[e[t].ravel()]=True;g=g2&box
G=v[g]
for sx in(-1,1):
    r=G[(G[:,0]*sx>.004)&(G[:,1]<-.052)&(abs(G[:,0])<.0475)];r=r[(np.hypot(abs(r[:,0])-.026,r[:,2]-.8934)<.0225)]
    X=np.c_[r[:,0],r[:,2],np.ones(len(r))];co,*_=np.linalg.lstsq(X,r[:,1],rcond=None)
    lo,hi=r.min(0),r.max(0);print("RIM",sx,"center",((lo+hi)/2).round(4),"lo",lo.round(4),"hi",hi.round(4),"plane y=ax+bz+c",co.round(4))
t=G[(G[:,1]>-.04)&(G[:,0]>0)];print("TEMPLE L",t.min(0).round(4),t.max(0).round(4))
b=G[abs(G[:,0])<.003];print("BRIDGE",b.min(0).round(4),b.max(0).round(4))
# eyeballs: front bulge inside the lid crease; sphere fit on the central part
for sx in(-1,1):
    w=(np.hypot((x-sx*.0228)/.0065,(z-.896)/.0042)<1)&(y<-.03)&~g;p=v[w]
    A=np.c_[2*p,np.ones(len(p))];s,*_=np.linalg.lstsq(A,(p**2).sum(1),rcond=None);R=np.sqrt(s[3]+(s[:3]**2).sum());print("EYE",sx,s[:3].round(4),"R",R.round(4),"front",p[:,1].min().round(4),len(p))
np.savez("w2.npz",glasses=g)
a=me.attributes.new("glasses","BOOLEAN","POINT");a.data.foreach_set("value",g)
bm=bmesh.new();bm.from_mesh(me);L=bm.verts.layers.bool["glasses"]
dead=[q for q in bm.verts if q[L]];geo=bmesh.new()
bmesh.ops.delete(bm,geom=dead,context="VERTS")
# loose crumbs away from the main shell
seen=set();islands=[]
for q in bm.verts:
    if q in seen: continue
    st=[q];seen.add(q);isl=[q]
    while st:
        k=st.pop()
        for ed in k.link_edges:
            n=ed.other_vert(k)
            if n not in seen: seen.add(n);st.append(n);isl.append(n)
    islands.append(isl)
islands.sort(key=len,reverse=True);print("ISLANDS",[len(i) for i in islands[:6]])
for i in islands[1:]: bmesh.ops.delete(bm,geom=i,context="VERTS")
be=[k for k in bm.edges if k.is_boundary];print("BOUNDARY EDGES",len(be))
r=bmesh.ops.holes_fill(bm,edges=be,sides=0);ff=r["faces"];print("FILLED",len(ff))
r=bmesh.ops.triangulate(bm,faces=ff);
pv={q for f in r["faces"] for q in f.verts}
for _ in range(6): pv|={ed.other_vert(q) for q in list(pv) for ed in q.link_edges}
for _ in range(25): bmesh.ops.smooth_vert(bm,verts=list(pv),factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
bm.to_mesh(me);bm.free();bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath("//w2.blend"))
s=bpy.context.scene;s.render.engine="BLENDER_WORKBENCH";s.render.resolution_x=s.render.resolution_y=800;s.display.shading.light="STUDIO";s.display.shading.show_cavity=True
import math
cam=bpy.data.objects.new("c",bpy.data.cameras.new("c"));s.collection.objects.link(cam);s.camera=cam;cam.data.type="ORTHO";cam.data.ortho_scale=.14
for n,a in(("f",0),("q",.8),("s",1.57)):
    t=Vector((0,-.03,.893));d=Vector((math.sin(a),-math.cos(a),0));cam.location=t+d;cam.rotation_euler=(-d).to_track_quat("-Z","Y").to_euler();s.render.filepath=f"//../tripo2/g1/c_{n}.png";bpy.ops.render.render(write_still=True)
