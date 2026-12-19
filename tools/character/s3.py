# repair holes, open the eye sockets, label regions, repaint clean colours
import bpy,bmesh,numpy as np,math
bpy.ops.wm.open_mainfile(filepath="w2.blend")
o=bpy.data.objects["work"];me=o.data
EC=np.array([.0221,-.0375,.8961]);ER=.0134
bm=bmesh.new();bm.from_mesh(me)
def clean():
    for _ in range(12):
        bad=[q for q in bm.verts if sum(k.is_boundary for k in q.link_edges)>2 or not q.link_faces]
        if not bad: break
        bmesh.ops.delete(bm,geom=bad,context="VERTS")
b0=[q for q in bm.verts if q.is_boundary]
bmesh.ops.delete(bm,geom=b0,context="VERTS");clean()
def loops():
    L=[];seen=set()
    for k in bm.edges:
        if k.is_boundary and k not in seen:
            st=[k];seen.add(k);l=[k]
            while st:
                for q in st.pop().verts:
                    for n in q.link_edges:
                        if n.is_boundary and n not in seen: seen.add(n);st.append(n);l.append(n)
            L.append(l)
    return L
for l in loops():
    c=sum((q.co for k in l for q in k.verts),l[0].verts[0].co*0)/(2*len(l));f=bmesh.ops.contextual_create(bm,geom=l)["faces"]
    print("HOLE",len(l),[round(i,3) for i in c],len(f))
    r=bmesh.ops.triangulate(bm,faces=f)["faces"]
    r=bmesh.ops.subdivide_edges(bm,edges=list({e for k in r for e in k.edges if e.calc_length()>.0015}),cuts=3,use_grid_fill=True) if r else None
bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3])
def smooth(test,it):
    q=[k for k in bm.verts if test(k.co)]
    for _ in range(it): bmesh.ops.smooth_vert(bm,verts=q,factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
smooth(lambda p:.003<p.x<.014 and -.072<p.y<-.052 and .876<p.z<.892,30)                       # side of the nose
smooth(lambda p:abs(p.x)>.046 and -.034<p.y<.0035 and .8955<p.z<.9115 ,120)                       # temple stubs
smooth(lambda p:.03<p.x<.068 and p.y<-.058 and .655<p.z<.735,200)                                # ghost chest pocket
# open the sockets: drop the old eyeball bulge, lids stay
dead=[]
for q in bm.verts:
    p=np.array([abs(q.co.x),q.co.y,q.co.z])
    if abs(np.linalg.norm(p-EC)-ER)<.0011 and p[1]<-.04 and ((p[0]-.0224)/.0092)**2+((p[2]-.8961)/.0063)**2<1: dead.append(q)
print("EYE verts",len(dead));bmesh.ops.delete(bm,geom=dead,context="VERTS")
isl=[q for q in bm.verts if not q.link_faces];bmesh.ops.delete(bm,geom=isl,context="VERTS");clean()
for l in loops():
    if len(l)<40: bmesh.ops.triangulate(bm,faces=bmesh.ops.contextual_create(bm,geom=l)["faces"])
bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
for l in loops():
    p=np.array([q.co[:] for k in l for q in k.verts]);print("LOOP",len(l),p.min(0).round(4),p.max(0).round(4))
    q=list({q for k in l for q in k.verts})
    for _ in range(45):                                   # even lid rim
        new={a:sum((e.other_vert(a).co for e in a.link_edges if e.is_boundary),a.co*0)/2 for a in q}
        for a,co in new.items(): a.co=a.co.lerp(co,.5)
bm.to_mesh(me);bm.free()
def arr(a,k,n,t=np.float32):
    b=np.empty(len(a)*n,t);a.foreach_get(k,b);return b.reshape(-1,n) if n>1 else b
v=arr(me.vertices,"co",3);c=arr(me.color_attributes["Col"].data,"color",4)[:,:3];e=arr(me.edges,"vertices",2,np.int32);nr=arr(me.vertices,"normal",3)
x,y,z=v.T;N=len(v);mx=c.max(1);sat=(mx-c.min(1))/np.maximum(mx,1e-4);rg=c[:,0]/np.maximum(c[:,1],1e-3);blue=c[:,2]>c[:,0]*1.15
deg=np.bincount(e.ravel(),minlength=N)
NAMES=["skin","hair","cream","navy","trousers","shoes"];lab=np.full(N,-1)
hd=z>.852
lab[hd&(rg>1.9)]=1;lab[hd&(rg<=1.9)&(sat>.25)&(mx>.45)]=0
lo=~hd&(z>.44)
lab[lo&(sat<.24)&(mx>.5)]=2;lab[lo&blue&(mx<.55)]=3;lab[lo&~blue&(sat>.27)&(mx>.45)&(rg<1.9)]=0;lab[lo&(z>.82)&(rg>1.9)]=1
lab[(z>.44)&(z<.575)&(abs(x)<.118)&blue&(mx<.4)&(z<.46)]=4
hem=np.percentile(z[lab==2],.3);print("HEM",hem)
lab[(z<=.44)]=4;lab[(z<=.44)&(abs(x)>.118)]=0
lab[(z<.062)]=np.where((sat<.3)&(mx>.4),5,4)[z<.062]
lab[(z>.44)&(z<hem+.002)&(lab!=0)&(abs(x)<.12)]=4
lab[(z>.35)&(z<.5)&(abs(x)>.118)&(lab!=3)]=0
face=(y<-.03)&(abs(x)<.05)&(z>.852)&(z<.912);lab[face&(lab==-1)]=0
def vote(l,it,only=None):
    for _ in range(it):
        S=np.zeros((N,6),np.float32)
        for k in range(6):
            m=(l==k).astype(np.float32);S[:,k]=np.bincount(e[:,0],m[e[:,1]],N)+np.bincount(e[:,1],m[e[:,0]],N)+m*1.01
        w=S.argmax(1);ok=S.max(1)>0
        l=np.where(ok&((l==-1) if only else True),w,l)
    return l
lab=vote(lab,80,True);lab[lab<0]=0;lab=vote(lab,14)
def comps(m):
    q=np.arange(N);E=e[m[e].all(1)]
    while True:
        t=np.minimum(q[E[:,0]],q[E[:,1]]);old=q.copy();np.minimum.at(q,E[:,0],t);np.minimum.at(q,E[:,1],t);q=q[q]
        if (q==old).all(): return q
for _ in range(2):
    for k in range(6):
        m=lab==k;q=comps(m);u,i,n=np.unique(q[m],return_inverse=True,return_counts=True);s=np.zeros(N,bool);s[np.where(m)[0]]=n[i]<500
        print(NAMES[k],m.sum(),sorted(n)[::-1][:8]);lab[s]=-1
    lab=vote(lab,200,True)
# soft label weights keep boundaries antialiased at vertex scale
def sm(a,it):
    for _ in range(it): a=.5*a+.5*(np.stack([np.bincount(e[:,0],a[e[:,1],k],N)+np.bincount(e[:,1],a[e[:,0],k],N) for k in range(a.shape[1])],1)/deg[:,None])
    return a
W=sm(np.eye(6,dtype=np.float32)[lab],2)
H=lambda h:np.array([int(h[i:i+2],16)/255 for i in(1,3,5)],np.float32)
pal=np.stack([H("#E0A384"),H("#9A4F31"),H("#F0E8D8"),H("#2C4072"),H("#232E4B"),H("#F3F0E8")])
L=(c@[.3,.59,.11])[:,None]
# hair keeps the painted strand shading, every other region is flat + procedural tint
base=pal[lab].copy();h=lab==1;med=np.median(L[h]);base[h]*=np.clip(sm(L,2)[h]/med,.72,1.22)**.8
g=lambda cx,cy,cz,r:np.exp(-(((abs(x)-cx)**2+(y-cy)**2+(z-cz)**2)/r**2))
sk=(lab==0)
blush=(.55*g(.034,-.045,.874,.013)+.5*g(0,-.077,.880,.009)+.55*g(.064,.008,.888,.016))[:,None]*sk[:,None]
base=base*(1-blush*.55)+H("#D9785C")*blush*.55
mz=.8556+.0016*(np.minimum(abs(x),.018)/.0165)**2;m=(y<-.045)&(abs(x)<.0175)&sk
lip=np.where(m,np.exp(-((z-mz)/.0034)**2)*np.clip((.0185-abs(x))/.006,0,1),0)[:,None];line=np.where(m,np.exp(-((z-mz)/.0008)**2),0)[:,None]
base=base*(1-lip*.4)+H("#C9735F")*lip*.4;base=base*(1-line*.6)+H("#7C3A30")*line*.6
brow=(lab==1)&(abs(x)<.05)&(y<-.035)&(z<.932)&(z>.902);q=comps(lab==1);big=np.bincount(q[lab==1],minlength=N).argmax();brow&=q!=big
print("BROW",brow.sum());base[brow]=H("#7E3F27")
out=np.zeros_like(base)
for k in range(6):
    pass
col=sm(base,1)
a=me.color_attributes["Col"];a.data.foreach_set("color",np.c_[col,np.ones(N)].astype(np.float32).ravel())
for n,d in(("lab",lab),("brow",brow.astype(int))):
    t=me.attributes.new(n,"INT","POINT");t.data.foreach_set("value",d.astype(np.int32))
bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath("//w3.blend"))
s=bpy.context.scene;s.render.engine="BLENDER_WORKBENCH";s.render.resolution_x=s.render.resolution_y=800;s.display.shading.light="STUDIO";s.display.shading.color_type="VERTEX"
cam=bpy.data.objects.new("c",bpy.data.cameras.new("c"));s.collection.objects.link(cam);s.camera=cam;cam.data.type="ORTHO"
from mathutils import Vector
for n,a,zz,sc in(("a",0,.893,.15),("b",.8,.893,.15),("c",3.14,.89,.2),("d",0,.5,1.04),("e",.7,.65,.45),("f",3.14,.5,1.04)):
    cam.data.ortho_scale=sc;t=Vector((0,-.03 if zz>.8 else 0,zz));d=Vector((math.sin(a),-math.cos(a),0));cam.location=t+d;cam.rotation_euler=(-d).to_track_quat("-Z","Y").to_euler();s.render.filepath=bpy.path.abspath(f"//g1/l_{n}.png");bpy.ops.render.render(write_still=True)
