# crisp label edges, then real cloth folds (sim on a proxy, displacement transferred to the detailed mesh)
import bpy,bmesh,numpy as np,math
from mathutils import Vector
from mathutils.kdtree import KDTree
bpy.ops.wm.open_mainfile(filepath="w3.blend")
o=bpy.data.objects["work"];me=o.data;S=1.85
def arr(a,k,n,t=np.float32):
    b=np.empty(len(a)*n,t);a.foreach_get(k,b);return b.reshape(-1,n) if n>1 else b
v=arr(me.vertices,"co",3).astype(np.float64);c=arr(me.color_attributes["Col"].data,"color",4)[:,:3];e=arr(me.edges,"vertices",2,np.int32);nr=arr(me.vertices,"normal",3)
lab=arr(me.attributes["lab"].data,"value",1,np.int32);brow=arr(me.attributes["brow"].data,"value",1,np.int32).astype(bool)
N=len(v);x,y,z=v.T;deg=np.maximum(np.bincount(e.ravel(),minlength=N),1)
def avg(a): return np.stack([np.bincount(e[:,0],a[e[:,1],k],N)+np.bincount(e[:,1],a[e[:,0],k],N) for k in range(a.shape[1])],1)/deg[:,None]
def sm(a,it,mask=None):
    a=a.copy()
    for _ in range(it):
        b=.5*a+.5*avg(a);a=b if mask is None else np.where(mask[:,None],b,a)
    return a
H=lambda h:np.array([int(h[i:i+2],16)/255 for i in(1,3,5)])
# brows: follow the sculpted ridge, not the old texture
d=((v-sm(v,150,(z>.9)&(z<.935)&(y<-.03)&(abs(x)<.055)))*nr).sum(1)
d=sm(d[:,None],3)[:,0];box=(z>.904)&(z<.9212)&(y<-.035)&(abs(x)>.0085)&(abs(x)<.0475)
print("RIDGE",np.percentile(d[brow],[5,25,50,75]).round(5),np.percentile(d[box&(lab==0)],[25,50,75,95]).round(5))
for _ in range(14):
    t=brow[e].any(1);k=brow.copy();k[e[t].ravel()]=True;brow=brow|(k&box&(d>.0006))
brow=sm(brow.astype(float)[:,None],6)[:,0]>.45
lab[brow]=1
# centre strip: straight edges
st=(lab==3)&(y<-.04)&(abs(x)<.035)
zs=np.linspace(.47,.755,40);E=[]
for q in zs:
    m=st&(abs(z-q)<.004);E.append((np.percentile(x[m],1.5),np.percentile(x[m],98.5)))
E=np.array(E);lo,hi=[np.polyval(np.polyfit(zs,E[:,i],2),z) for i in(0,1)];print("STRIP",E[::8].round(4).tolist())
np.savez(bpy.path.abspath("//strip.npz"),lo=np.polyfit(zs,E[:,0],2),hi=np.polyfit(zs,E[:,1],2));m=(y<-.035)&(z<.752)&(abs(x)<.045)&((lab==2)|(lab==3));lab[m]=np.where((x[m]>lo[m])&(x[m]<hi[m]),3,2)
# sleeve trims and piping: curvature-smoothed boundary
m=((lab==2)|(lab==3))&(abs(x)>.085);f=sm((lab==3).astype(float)[:,None],14)[:,0];lab[m]=np.where(f[m]>.5,3,2)
# colour from labels again where they changed
for k,h in((2,"#F0E8D8"),(3,"#2C4072")): c[lab==k]=H(h)
c[brow]=H("#7E3F27")
g=(lab==0)&(y<-.035)&(z>.9)&(z<.93)&(abs(c-H("#E0A384")).sum(1)>.12);c[g]=H("#E0A384")
shirt=(lab==2)|(lab==3)
pk=shirt&(x>.018)&(x<.088)&(y<-.02)&(z>.63)&(z<.765);pk&=x>hi+.002
def local(mask,it):                       # same smoothing, restricted to a patch, so many iterations stay cheap
    E2=e[mask[e].any(1)];ids,inv=np.unique(E2,return_inverse=True);inv=inv.reshape(-1,2);a=v[ids].copy();M=mask[ids];n=len(ids);dg=np.maximum(np.bincount(inv.ravel(),minlength=n),1)[:,None]
    for _ in range(it):
        b=np.stack([np.bincount(inv[:,0],a[inv[:,1],k],n)+np.bincount(inv[:,1],a[inv[:,0],k],n) for k in range(3)],1)/dg;a[M]=(.5*a+.5*b)[M]
    v[ids]=a
local(pk,4000);local((y>.02)&(z>.765)&(z<.812)&(abs(x)<.05)&(lab==2),60)
hard=shirt&((lab==3)|((z>.748)&(abs(x)<.078))|(z<.474))
hd=e[shirt[e].sum(1)==1];hard[hd[shirt[hd]]]=True
pinh=sm(hard.astype(float)[:,None],60,shirt)[:,0];pinh=np.clip(np.maximum(pinh*1.6,hard),0,1)
v=sm(v,6,(lab==2)&(z<.76))
t_=e[((lab[e[:,0]]==2)&(lab[e[:,1]]==3))|((lab[e[:,0]]==3)&(lab[e[:,1]]==2))];np.savez(bpy.path.abspath('//trim.npz'),e=t_)
# ---- cloth proxy ------------------------------------------------------------------------------
me.vertices.foreach_set("co",v.astype(np.float32).ravel())
bm=bmesh.new();bm.from_mesh(me);bm.verts.ensure_lookup_table()
bmesh.ops.delete(bm,geom=[q for q in bm.verts if not shirt[q.index]],context="VERTS")
pm=bpy.data.meshes.new("proxy");bm.to_mesh(pm);bm.free();p=bpy.data.objects.new("proxy",pm);bpy.context.collection.objects.link(p)
bpy.context.view_layer.objects.active=p;bpy.ops.object.select_all(action="DESELECT");p.select_set(True)
r=p.modifiers.new("r","DECIMATE");r.ratio=.1
m=p.modifiers.new("sm","SMOOTH");m.iterations=4;m.factor=.5
for k in("r","sm"): bpy.ops.object.modifier_apply(modifier=k)
pm=p.data;pm.transform(__import__("mathutils").Matrix.Scale(S,4));P0=arr(pm.vertices,"co",3).astype(np.float64);print("PROXY",len(P0))
col=p.copy();col.data=p.data.copy();bpy.context.collection.objects.link(col)
dm=col.modifiers.new("d","DISPLACE");dm.strength=-.016;dm.mid_level=0;bpy.context.view_layer.objects.active=col;bpy.ops.object.modifier_apply(modifier="d")
cm=col.modifiers.new("c","COLLISION");col.collision.thickness_outer=.003;col.collision.cloth_friction=12
bpy.context.view_layer.objects.active=p
z0=P0[:,2]/S;x0=abs(P0[:,0])/S;y0=P0[:,1]/S
kh=KDTree(int(shirt.sum()));si=np.where(shirt)[0]
for i in si: kh.insert(v[i],int(i))
kh.balance();pin=np.array([pinh[kh.find(q/S)[1]] for q in P0]);pin=np.maximum(pin,np.clip((z0-.765)/.04,0,1)*.8)
vg=p.vertex_groups.new(name="pin")
for i,w in enumerate(pin): vg.add([i],float(w),"REPLACE")
cl=p.modifiers.new("cloth","CLOTH");t=cl.settings;t.quality=8;t.mass=.35;t.tension_stiffness=t.compression_stiffness=18;t.shear_stiffness=8;t.bending_stiffness=.9;t.air_damping=2
t.vertex_group_mass="pin";t.pin_stiffness=1;t.shrink_min=-.055;t.shrink_max=-.055
cl.collision_settings.distance_min=.003;cl.collision_settings.collision_quality=3
s=bpy.context.scene;s.frame_start=1;s.frame_end=70;cl.point_cache.frame_end=70
for f in range(1,71): s.frame_set(f);bpy.context.view_layer.update()
ev=p.evaluated_get(bpy.context.evaluated_depsgraph_get());P1=arr(ev.data.vertices,"co",3).astype(np.float64)
D=(P1-P0)/S;n=np.linalg.norm(D,axis=1);print("DISP max",n.max().round(4),"p50",np.percentile(n,50).round(4),"p95",np.percentile(n,95).round(4),np.isnan(D).any())
kd=KDTree(len(P0))
for i,q in enumerate(P0/S): kd.insert(q,i)
kd.balance();dv=np.zeros_like(v)
for i in np.where(shirt)[0]:
    w=0
    for _,j,dd in kd.find_n(v[i],6): a=1/(dd+.0008)**2;dv[i]+=a*D[j];w+=a
    dv[i]/=w
# hem and cuffs are fused to trousers / arms: fade there, no tearing
L=np.linalg.norm(dv,axis=1,keepdims=True);dv*=(1-pinh[:,None])**.5*shirt[:,None];dv*=np.minimum(1,.013/np.maximum(L,1e-9))
dv=sm(dv,10,np.ones(N,bool))
v+=dv
me.vertices.foreach_set("co",v.astype(np.float32).ravel());me.color_attributes["Col"].data.foreach_set("color",np.c_[sm(c,1),np.ones(N)].astype(np.float32).ravel())
me.attributes["lab"].data.foreach_set("value",lab.astype(np.int32));me.attributes["brow"].data.foreach_set("value",brow.astype(np.int32))
for q in(p,col): bpy.data.objects.remove(q)
t_=np.load(bpy.path.abspath('//trim.npz'))['e'];np.savez(bpy.path.abspath('//trim.npz'),p=(v[t_[:,0]]+v[t_[:,1]])/2);me.update();bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath("//w4.blend"))
s.render.engine="BLENDER_WORKBENCH";s.render.resolution_x=s.render.resolution_y=800;s.display.shading.light="STUDIO";s.display.shading.color_type="SINGLE";s.display.shading.show_cavity=True
cam=bpy.data.objects.new("c",bpy.data.cameras.new("c"));s.collection.objects.link(cam);s.camera=cam;cam.data.type="ORTHO"
for n,a,zz,sc,ct in(("a",0,.62,.42,"SINGLE"),("b",.8,.62,.42,"SINGLE"),("c",3.14,.62,.42,"SINGLE"),("d",0,.62,.42,"VERTEX"),("e",0,.893,.15,"VERTEX"),("f",.7,.5,1.04,"VERTEX")):
    s.display.shading.color_type=ct;cam.data.ortho_scale=sc;t=Vector((0,0,zz));d=Vector((math.sin(a),-math.cos(a),0));cam.location=t+d;cam.rotation_euler=(-d).to_track_quat("-Z","Y").to_euler();s.render.filepath=bpy.path.abspath(f"//g1/l_{n}.png");bpy.ops.render.render(write_still=True)
