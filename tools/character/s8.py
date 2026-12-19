# hands that can act: every finger is its own volume with three joints, the thumb too; own small texture.
# face: brow and mouth shape keys on the approved neutral face. Runs on after.blend.
import bpy,bmesh,math,numpy as np
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree
S=1.85;ZW=.507;A=bpy.data.objects["rig"];skin=bpy.data.objects["skin"];body=bpy.data.objects["body"]
ss=lambda t:(lambda t:t*t*(3-2*t))(min(1,max(0,t)))
def act(o): bpy.ops.object.select_all(action="DESELECT");o.select_set(True);bpy.context.view_layer.objects.active=o
# ---- joints of the left hand (S=1): palm faces -x, fingers point down, index in front (-y) --------------
def chain(b,yaw,lens,curl):                                        # curl: lean toward the palm per phalanx, degrees
    p=[V(b)]
    for L,c in zip(lens,curl):
        y,c=math.radians(yaw),math.radians(c);p.append(p[-1]+V((-math.sin(c),math.sin(y)*math.cos(c),-math.cos(y)*math.cos(c)))*L)
    return p
F={"idx":(chain((.1500,-.0250,.4480),-7,(.0250,.0165,.0095),(3,8,13)),(.0082,.0078,.0074,.0068)),
   "mid":(chain((.1518,-.0093,.4455),-2,(.0270,.0185,.0100),(3,8,13)),(.0085,.0080,.0076,.0070)),
   "rng":(chain((.1510,.0060,.4470),4,(.0250,.0170,.0095),(4,9,14)),(.0081,.0076,.0072,.0066)),
   "pky":(chain((.1485,.0198,.4515),10,(.0195,.0130,.0085),(5,10,15)),(.0072,.0067,.0063,.0058)),
   "thb":([V((.1430,-.0150,.4830)),V((.1330,-.0330,.4600)),V((.1265,-.0420,.4405)),V((.1225,-.0455,.4290))],(.0118,.0094,.0086,.0076))}
PALM=V((-1,0,0));THUMB=V((-.45,.85,-.15)).normalized()
# ---- wrist ring, then the old hands go ---------------------------------------------------------------------
bm=bmesh.new();bm.from_mesh(skin.data);bm.normal_update();dl=bm.verts.layers.deform.verify();ul=bm.loops.layers.uv[0]
ring={};names=[g.name for g in skin.vertex_groups];N0={q:q.normal.copy() for q in bm.verts}
bmesh.ops.delete(bm,geom=[f for f in bm.faces if abs(f.calc_center_median().x)/S>.098 and f.calc_center_median().z/S<ZW-1e-5],context="FACES")
for s in(1,-1):
    left={e for e in bm.edges if e.is_boundary and all(abs(q.co.z/S-ZW)<3e-5 and q.co.x*s/S>.098 for q in e.verts)};e=left.pop();c=[e.verts[0],e.verts[1]]
    while left:
        n=next((k for k in c[-1].link_edges if k in left),None)
        if not n: break
        left.discard(n);c.append(n.other_vert(c[-1]))
    print("RING",s,len(c),"left",len(left),"closed",c[0] is c[-1])
    if c[0] is c[-1]: c=c[:-1]
    ring[s]=[(q.co/S,N0[q],{names[i]:k for i,k in q[dl].items()}) for q in c]
    if s==1: ruv=[next(l[ul].uv.copy() for l in q.link_loops) for q in c]
keepn=[N0[q] for q in bm.verts]
bm.to_mesh(skin.data);bm.free()
# ---- volume: spheres along the joints and a lofted wrist, fused by a voxel remesh ---------------------------
bm=bmesh.new()
def ball(p,r,sx=1.0):
    g=bmesh.ops.create_icosphere(bm,subdivisions=3,radius=r)["verts"]
    for q in g: q.co=V((q.co.x*sx,q.co.y,q.co.z))+p
def run(a,b,ra,rb,n=12,sx=1.0):
    for i in range(n+1): t=i/n;ball(a.lerp(b,t),ra+(rb-ra)*t,sx)
for k,(p,r) in F.items():
    for i in range(3): run(p[i],p[i+1],r[i],r[i+1],10)
    if k!="thb": ball(p[3]+V((-.0008,0,.0012)),r[3]*1.06)            # finger pad
    for i in(1,2): ball(p[i],r[i]*1.045)                             # joints
C0=sum((q[0] for q in ring[1]),V())/len(ring[1])
run(V((.1445,-.0095,.489)),F["thb"][0][1],.0125,.0098,14);run(V((.1425,-.0120,.478)),V((.1400,-.0180,.462)),.0110,.0085,8)   # ball of the thumb
for a,b in(("idx","mid"),("mid","rng"),("rng","pky")):              # webbing
    run(F[a][0][0]+V((0,0,.002)),F[b][0][0]+V((0,0,.002)),.0088,.0084,6)
prev=None
for i in range(15):                                                 # wrist opens into the palm in one sweep
    t=max(0,(i-1)/13);z=ZW+.006-.065*i/14;k=ss((t-.10)/.80);e=(1,.985,.95,.87)[max(0,i-11)];cy=C0.y+(-.0022-C0.y)*k;cx=C0.x+(.1500-C0.x)*k;hx,hy=.0186+(.0128-.0186)*k,.0212+(.0315-.0212)*k;cur=[]
    for q in ring[1]:
        o=q[0]-C0;a=math.atan2(o.y/hy,o.x/hx);c,s_=math.cos(a),math.sin(a);pw=1-.22*k;sq=V((cx+math.copysign(abs(c)**pw,c)*hx*e,cy+math.copysign(abs(s_)**pw,s_)*hy*e,z-.004*k*abs(s_)*-1));cur.append(bm.verts.new(V((C0.x+o.x,C0.y+o.y,z)).lerp(sq,ss(t/.25))))
    if prev:
        for j in range(len(cur)): bm.faces.new((prev[j],prev[(j+1)%len(cur)],cur[(j+1)%len(cur)],cur[j]))
    else: bm.faces.new(cur)
    prev=cur
bm.faces.new(prev[::-1]);bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
for q in bm.verts: q.co*=100                                        # remesh works in comfortable units
me=bpy.data.meshes.new("hand");bm.to_mesh(me);bm.free();h=bpy.data.objects.new("hand",me);bpy.context.collection.objects.link(h);act(h)
m=h.modifiers.new("r","REMESH");m.mode="VOXEL";m.voxel_size=.085;bpy.ops.object.modifier_apply(modifier="r")
m=h.modifiers.new("s","SMOOTH");m.factor=.5;m.iterations=10;bpy.ops.object.modifier_apply(modifier="s")
m=h.modifiers.new("d","DECIMATE");m.ratio=4600/max(1,sum(len(f.vertices)-2 for f in h.data.polygons));bpy.ops.object.modifier_apply(modifier="d")
# ---- nails, cut at the wrist, sewn to the ring of the arm ---------------------------------------------------
bm=bmesh.new();bm.from_mesh(h.data)
for q in bm.verts: q.co/=100
seen=set();best=[]                                                  # only the outer shell
for f0 in bm.faces:
    if f0 in seen: continue
    st=[f0];seen.add(f0);comp=[]
    while st:
        f=st.pop();comp.append(f)
        for e in f.edges:
            for g in e.link_faces:
                if g not in seen: seen.add(g);st.append(g)
    best.append(comp)
best.sort(key=len);bmesh.ops.delete(bm,geom=[f for c in best[:-1] for f in c],context="FACES")
bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],dist=1e-7,plane_co=(0,0,ZW-.0035),plane_no=(0,0,1),clear_outer=True)
E=[e for e in bm.edges if e.is_boundary];R=[bm.verts.new(q[0]) for q in ring[1]]
E2=[bm.edges.new((R[j],R[(j+1)%len(R)])) for j in range(len(R))];bmesh.ops.bridge_loops(bm,edges=E+E2)
bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3])
near=[q for q in bm.verts if ZW-.012<q.co.z<ZW-.0002 and q not in R]
for _ in range(6): bmesh.ops.smooth_vert(bm,verts=near,factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
bm.to_mesh(h.data);bm.free();act(h)
bpy.ops.object.mode_set(mode="EDIT");bpy.ops.mesh.select_all(action="SELECT");bpy.ops.uv.smart_project(angle_limit=math.radians(70),island_margin=.02);bpy.ops.object.mode_set(mode="OBJECT")
P=np.array([v.co[:] for v in h.data.vertices]);T=np.array([f.vertices[:] for f in h.data.polygons]);UV=np.array([u.uv[:] for u in h.data.uv_layers[0].data]).reshape(-1,3,2);print("HAND",len(P),len(T))
# ---- texture: skin of the arm at the wrist, warmer tips and knuckles, soft shade between the fingers, nails ------
im=bpy.data.images["t_col.png"];W=im.size[0];a=np.array(im.pixels[:],np.float32).reshape(W,W,4)
base=np.median([a[int(u.y*W)%W,int(u.x*W)%W,:3] for u in ruv],0);print("SKIN",base)
bvh=BVHTree.FromPolygons([V(q) for q in P],T.tolist());N=np.array([v.normal[:] for v in h.data.vertices]);rng=np.random.default_rng(3);ao=np.zeros(len(P))
D=rng.normal(size=(48,3));D/=np.linalg.norm(D,axis=1)[:,None]
for i in range(len(P)):
    n=V(N[i]);o=V(P[i])+n*.0007;k=0;t=0
    for d in D:
        d=V(d);c=d.dot(n)
        if c<=.05: continue
        t+=c;hit=bvh.ray_cast(o,d,.03)
        if hit[0] is None: k+=c
        else: k+=c*min(1,hit[3]/.03)**1.5
    ao[i]=k/t
HW=512;tex=np.zeros((HW,HW,3),np.float32);cov=np.zeros((HW,HW),bool)
def seg(p,a,b): ab=b-a;t=np.clip(((p-a)@ab)/(ab@ab),0,1);return np.linalg.norm(p-(a+t[:,None]*ab),axis=1),t
def colour(p,n,occ):
    c=np.tile(base,(len(p),1)).astype(np.float32);red=np.array([.06,-.055,-.05])
    for k,(q,r) in F.items():
        q=np.array([v[:] for v in q]);tip=np.exp(-(np.linalg.norm(p-q[3],axis=1)/.011)**2);c+=tip[:,None]*red*.9
        for j in(1,2): c+=(np.exp(-(np.linalg.norm(p-q[j],axis=1)/.006)**2)*np.clip(-(n@np.array(PALM if k!="thb" else -THUMB*-1)),0,1))[:,None]*red*.55
        d=q[3]-q[2];d/=np.linalg.norm(d);back=-(np.array(PALM) if k!="thb" else np.array(THUMB));back=back-d*(back@d);back/=np.linalg.norm(back);sd=np.cross(d,back)
        ctr=q[3]+back*r[3]*.9+d*.0005;e=p-ctr;u=(e@sd)/(r[3]*.66);v=(e@d)/(r[3]*.82);rr=(np.abs(u)**2.6+np.abs(v)**2.6)**(1/2.6);w=np.clip((1.06-rr)/.12,0,1)*(n@back>.25);edge=np.exp(-((rr-1.06)/.10)**2)*(n@back>.2)
        c=c*(1-edge[:,None]*.13);c=c*(1-w[:,None])+(base*np.array([1.05,1.02,1.04])+np.array([.03,.035,.04])+.05*np.clip(v,0,1)[:,None])*w[:,None]
    fade=np.clip((ZW-p[:,2])/.02,0,1)[:,None];c=base+(c-base)*fade;sh=1-(1-occ[:,None])*np.array([.42,.62,.66])*fade
    return np.clip(c*sh,0,1)
for t,uv in zip(T,UV*HW-.5):
    x0,y0=np.floor(uv.min(0)).astype(int)-1;x1,y1=np.ceil(uv.max(0)).astype(int)+1;X,Y=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1));X=X.ravel();Y=Y.ravel()
    d=(uv[1,0]-uv[0,0])*(uv[2,1]-uv[0,1])-(uv[2,0]-uv[0,0])*(uv[1,1]-uv[0,1])
    if abs(d)<1e-9: continue
    b=((X-uv[0,0])*(uv[2,1]-uv[0,1])-(Y-uv[0,1])*(uv[2,0]-uv[0,0]))/d;c=((uv[1,0]-uv[0,0])*(Y-uv[0,1])-(uv[1,1]-uv[0,1])*(X-uv[0,0]))/d;k=(b>-.08)&(c>-.08)&(b+c<1.08)&(X>=0)&(Y>=0)&(X<HW)&(Y<HW)
    if not k.any(): continue
    B=np.stack((1-b-c,b,c),1)[k];n=B@N[t];n/=np.linalg.norm(n,axis=1)[:,None];tex[Y[k],X[k]]=colour(B@P[t],n,np.clip(B@ao[t],0,1));cov[Y[k],X[k]]=True
for _ in range(10):                                                 # bleed past the islands
    s=np.zeros_like(tex);n=np.zeros((HW,HW),np.float32)
    for dy,dx in((0,1),(0,-1),(1,0),(-1,0)): c=np.roll(cov,(dy,dx),(0,1));s+=np.roll(tex,(dy,dx),(0,1))*c[...,None];n+=c
    k=~cov&(n>0);tex[k]=s[k]/n[k][:,None];cov|=k
tex[~cov]=base
i2=bpy.data.images.new("t_hand",HW,HW);i2.pixels=np.dstack((tex,np.ones((HW,HW),np.float32))).ravel();i2.filepath_raw=bpy.path.abspath("//t_hand.png");i2.file_format="PNG";i2.save()
mt=bpy.data.materials.new("hand");mt.use_nodes=True;nt=mt.node_tree;ti=nt.nodes.new("ShaderNodeTexImage");ti.image=i2;bs=next(n for n in nt.nodes if n.type=="BSDF_PRINCIPLED");bs.inputs["Roughness"].default_value=.52;nt.links.new(ti.outputs["Color"],bs.inputs["Base Color"])
# ---- bones: local X flexes, so a joint is one number in the browser ----------------------------------------------
act(A);bpy.ops.object.mode_set(mode="EDIT");eb=A.data.edit_bones
for s,x in(("L",1),("R",-1)):
    for n in("fingers","index","thumb"): eb.remove(eb[n+s])
    fl=lambda v:V((v.x*x,v.y,v.z))*S
    for k,(p,r) in F.items():
        par=eb["hand"+s]
        for j in range(3):
            b=eb.new(f"{k}{j+1}{s}");b.head=fl(p[j]);b.tail=fl(p[j+1]);b.align_roll(fl(PALM if k!="thb" else THUMB));b.parent=par;par=b
bpy.ops.object.mode_set(mode="OBJECT")
BN=[f"{k}{j}" for k in F for j in(1,2,3)]
# ---- weights: nearest chains, soft across each joint ----------------------------------------------------------------
ds=[];ws=[]
for k,(q,r) in F.items():
    q=np.array([v[:] for v in q]);best=np.full(len(P),9.);arc=np.zeros(len(P));acc=0
    for j in range(3):
        d,t=seg(P,q[j],q[j+1]);L=np.linalg.norm(q[j+1]-q[j]);m_=d<best;best[m_]=d[m_];t2=((P-q[j])@(q[j+1]-q[j]))/L if j==0 else t*L;arc[m_]=(acc+t2)[m_];acc+=L
    ds.append(best-r[1]);L1=np.linalg.norm(q[1]-q[0]);L2=np.linalg.norm(q[2]-q[1]);sm=lambda t:np.clip(t,0,1)**2*(3-2*np.clip(t,0,1));o=.0055
    r0=sm((arc+(.004 if k!="thb" else .006))/(.011 if k!="thb" else .016));a1=sm((arc-L1+o)/(2*o));a2=sm((arc-L1-L2+o*.8)/(1.6*o));ws.append(np.stack((r0*(1-a1),r0*a1*(1-a2),r0*a2),1))
ds=np.array(ds).T;g=np.exp(-np.clip(ds-ds.min(1,keepdims=True),0,None)/.0009);g/=g.sum(1,keepdims=True)
FW=np.concatenate([ws[i]*g[:,i:i+1] for i in range(5)],1)
# the ball of the thumb gives way gradually; skin at the root of the index belongs to the palm, not to the thumb
q0=np.array(F["idx"][0][0][:]);FW[:,12:]*=np.clip((np.linalg.norm(P-q0,axis=1)-.0105)/.013,0,1)[:,None]
ed=np.array([e.vertices[:] for e in h.data.edges]);deg=np.bincount(ed.ravel(),minlength=len(P))[:,None];root=np.array([ss((v[2]-.428)/.012) for v in P])[:,None]
for it in range(36):
    B=np.zeros_like(FW);np.add.at(B,ed[:,0],FW[ed[:,1]]);np.add.at(B,ed[:,1],FW[ed[:,0]]);k=root*.5 if it>2 else np.maximum(root*.5,.3);FW=FW*(1-k)+B/deg*k
rn=[V(q[0]) for q in ring[1]]
objs=[]
for s,x in(("L",1),("R",-1)):
    me=h.data.copy();me.materials.clear();me.materials.append(mt);o=bpy.data.objects.new("hand"+s+"_m",me);bpy.context.collection.objects.link(o)
    for q in me.vertices: q.co=V((q.co.x*x,q.co.y,q.co.z))*S
    if x<0: me.flip_normals()
    for b in A.data.bones: o.vertex_groups.new(name=b.name)
    rr=ring[x];fix={}
    for i in range(len(P)):
        w={};k=ss((ZW-P[i][2])/.034);fs=FW[i].sum()
        for n,v in zip(BN,FW[i]):
            if v>.01: w[n+s]=v
        w["hand"+s]=(1-fs)*k;w["twistB"+s]=(1-fs)*(1-k)
        if P[i][2]>ZW-2e-4:                                         # seam: the arm's own vertex, weights and normal
            c=V((P[i][0]*x,P[i][1],P[i][2]));j=min(range(len(rr)),key=lambda j:(rr[j][0]-c).length)
            me.vertices[i].co=(rr[j][0] if x>0 else V((c.x+(-C0.x-c.x)*.018,c.y+(C0.y-c.y)*.018,c.z+.0016)))*S;w=rr[j][2];fix[i]=rr[j][1]   # the right ring has other vertices: tuck it under the arm
        t=sum(sorted(w.values())[-4:])
        for n,v in sorted(w.items(),key=lambda z:-z[1])[:4]:
            if v>.001: o.vertex_groups[n].add([i],v/t,"REPLACE")
    me.polygons.foreach_set("use_smooth",[True]*len(me.polygons));me.update()
    nn=[fix.get(v.index,v.normal.copy()) for v in me.vertices];me.normals_split_custom_set_from_vertices([n[:] for n in nn])
    md=o.modifiers.new("Armature","ARMATURE");md.object=A;o.parent=A;objs.append(o)
bpy.data.objects.remove(h)
skin.data.polygons.foreach_set("use_smooth",[True]*len(skin.data.polygons));skin.data.normals_split_custom_set_from_vertices([n[:] for n in keepn])
act(objs[0]);objs[1].select_set(True);bpy.ops.object.join();objs[0].name="hands"
# ---- face ------------------------------------------------------------------------------------------------------------
act(body);bpy.ops.object.mode_set(mode="EDIT");bpy.ops.mesh.select_all(action="DESELECT");bpy.ops.object.mode_set(mode="OBJECT")
bm=bmesh.new();bm.from_mesh(body.data);seen=set();n=0;HM=[m.name for m in body.data.materials].index("hair")
for f0 in bm.faces:
    if f0 in seen or f0.material_index!=HM: continue
    st=[f0];seen.add(f0);comp=[]
    while st:
        f=st.pop();comp.append(f)
        for e in f.edges:
            for k in e.link_faces:
                if k not in seen: seen.add(k);st.append(k)
    q=np.array([v.co[:] for f in comp for v in f.verts])/S
    if abs(q[:,0]).max()<.06 and q[:,2].min()>.895 and q[:,2].max()<.945 and q[:,1].max()<-.02:
        n+=1;print("BROW",len(comp),q.min(0).round(4),q.max(0).round(4))
        for f in comp: f.select=True
bm.to_mesh(body.data);bm.free()
if not n: raise SystemExit("no brows found")
bpy.ops.object.mode_set(mode="EDIT");bpy.ops.mesh.separate(type="SELECTED");bpy.ops.object.mode_set(mode="OBJECT")
brows=[o for o in bpy.context.selected_objects if o is not body][0];brows.name="brows"
for o in(body,brows): act(o);bpy.ops.object.material_slot_remove_unused()
g2=lambda a,b,ra,rb:math.exp(-(a/ra)**2-(b/rb)**2)
MZ,MX=.8542,.018                                                    # mouth line, half width
hair=bpy.data.objects["body"];_h=[m.name for m in hair.data.materials].index("hair")
HT=BVHTree.FromPolygons([v.co/S for v in hair.data.vertices],[f.vertices[:] for f in hair.data.polygons if f.material_index==_h])
def field(k,p):
    x,y,z=p;ax=abs(x);sg=1 if x>0 else -1;front=ss((-.015-y)/.02);d=V((0,0,0))
    c=g2(ax-MX,z-MZ,.0130,.0095);ck=g2(ax-.031,z-.871,.013,.011);lip=g2(x,z-MZ,.017,.006)
    inn=ss((.030-ax)/.022)*ss((z-.902)/.010)*ss((.952-z)/.024);out=ss((ax-.012)/.02)*ss((.052-ax)/.012)*ss((z-.902)/.010)*ss((.952-z)/.024);br=ss((.050-ax)/.014)*ss((z-.902)/.010)*ss((.955-z)/.026)
    if k=="smile": d=V((sg*.0030*c+sg*.0006*ck,.0012*c-.0016*ck,.0050*c+.0030*ck-.0003*lip))
    if k=="sad": d=V((-sg*.0006*c,.0003*c,-.0036*c+.0010*lip))
    if k=="press": d=V((-sg*.0036*c,-.0006*c,.0006*c+.0010*lip*(1 if z<MZ else -.6)))
    if k in("browUpL","browUpR") : d=V((0,.0006,.0046))*br*(ss((x*(1 if k[-1]=="L" else -1)+.004)/.012))
    if k=="browDown": d=V((-sg*.0014*inn,-.0006*inn,-.0040*inn+.0008*out))
    if k=="browSad": d=V((0,.0004*inn,.0046*inn-.0016*out))
    return d*front
for o,ks in((skin,("smile","sad","press","browUpL","browUpR","browDown","browSad")),(brows,("browUpL","browUpR","browDown","browSad"))):
    if not o.data.shape_keys: o.shape_key_add(name="Basis")
    for k in ks:
        sk=o.shape_key_add(name=k,from_mix=False);m_=0
        for v in o.data.vertices:
            p=v.co/S
            if p.z<.8: continue
            d=field(k,p)
            if o is skin and k.startswith('brow'): d=d*ss((HT.find_nearest(p)[3]-.0012)/.006)*ss((.940-p.z)/.014)
            if d.length>2e-5: sk.data[v.index].co=v.co+d*S;m_+=1
        sk.value=0;print("KEY",o.name,k,m_)
# the arm inside the sleeve is never seen, only felt: it showed through the cloth when an arm crossed the chest
_rig=[o for o in bpy.data.objects if o.type=="ARMATURE"][0];_gi={g.index:g.name for g in skin.vertex_groups};_m=_rig.matrix_world.inverted()@skin.matrix_world;_cut=set()
for s in "LR":
    a_=_rig.data.bones["upperArm"+s].head_local;d_=_rig.data.bones["forearm"+s].head_local-a_
    for v in skin.data.vertices:
        if sum(g.weight for g in v.groups if _gi.get(g.group) in("upperArm"+s,"humerus"+s))>.4 and (_m@v.co-a_).dot(d_)/d_.length_squared<.65: _cut.add(v.index)
bm=bmesh.new();bm.from_mesh(skin.data);bm.verts.ensure_lookup_table();bmesh.ops.delete(bm,geom=[bm.verts[i] for i in _cut],context="VERTS");bm.to_mesh(skin.data);bm.free();print("HIDDEN ARM",len(_cut))
for o in bpy.data.objects:
    if o.type=="MESH": print("INVALID",o.name,o.data.validate(),"tris",sum(len(f.vertices)-2 for f in o.data.polygons))
bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath("//acting.blend"))
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=bpy.path.abspath("//jason_raw.glb"),export_format="GLB",export_yup=True,export_skins=True,export_animations=False,export_morph=True,export_morph_normal=True,export_normals=True,export_tangents=False,export_vertex_color="MATERIAL",export_image_format="AUTO")
