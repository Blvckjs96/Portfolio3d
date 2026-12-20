# eyes, glasses, rig (same bone names as the previous character), shape keys, export
import bpy,bmesh,numpy as np,math
from mathutils import Vector as V,Matrix
bpy.ops.wm.open_mainfile(filepath="w5.blend");S=1.85
body=bpy.data.objects["body"]
def arr(a,k,n,t=np.float32):
    b=np.empty(len(a)*n,t);a.foreach_get(k,b);return b.reshape(-1,n) if n>1 else b
def act(*o):
    bpy.ops.object.select_all(action="DESELECT")
    for q in o:q.select_set(True)
    bpy.context.view_layer.objects.active=o[-1]
for i in list(bpy.data.images): bpy.data.images.remove(i)
col=bpy.data.images.load(bpy.path.abspath("//t_col.png"));nrm=bpy.data.images.load(bpy.path.abspath("//t_nrm.png"));nrm.colorspace_settings.name="Non-Color"
def mat(n,rgb=None,rough=.5,tex=False,vc=False):
    m=bpy.data.materials.get(n) or bpy.data.materials.new(n);m.use_nodes=True;nt=m.node_tree;nt.nodes.clear()
    b=nt.nodes.new("ShaderNodeBsdfPrincipled");o=nt.nodes.new("ShaderNodeOutputMaterial");nt.links.new(b.outputs[0],o.inputs[0]);b.inputs["Roughness"].default_value=rough
    if rgb: b.inputs[0].default_value=(*rgb,1)
    if tex:
        t=nt.nodes.new("ShaderNodeTexImage");t.image=col;nt.links.new(t.outputs[0],b.inputs[0]);q=nt.nodes.new("ShaderNodeTexImage");q.image=nrm;k=nt.nodes.new("ShaderNodeNormalMap");nt.links.new(q.outputs[0],k.inputs[1]);nt.links.new(k.outputs[0],b.inputs["Normal"])
    if vc: t=nt.nodes.new("ShaderNodeVertexColor");t.layer_name="Col";nt.links.new(t.outputs[0],b.inputs[0])
    return m
for n,r in(("skin",.5),("hair",.45),("cream",.85),("navy",.8),("trousers",.85),("shoes",.5)): mat(n,rough=r,tex=True)
me=body.data;TRIM=np.array([q.material_index==3 for q in me.polygons]);me.polygons.foreach_set("material_index",[2 if q.material_index==3 else q.material_index for q in me.polygons]);me.color_attributes.remove(me.color_attributes["Col"])
for n in("lab","brow","glasses"):
    if n in me.attributes: me.attributes.remove(me.attributes[n])
nv=arr(me.vertices,"normal",3);me.normals_split_custom_set_from_vertices(nv.tolist())
# ---- open the relaxed hands: uncurl the fingers joint by joint from the tip up, then fan them a little
HP=arr(me.vertices,"co",3).astype(np.float64)
for x_ in(1,-1):
    q=HP*np.array([x_,1,1]);th_=(q[:,0]<.138)&(q[:,2]>.421);hand_=(q[:,0]>.098)&(q[:,2]<.470)&(q[:,2]>.36)&(q[:,1]>-.06)&(q[:,1]<.05);sel=hand_&~th_
    skv=np.zeros(N_:=len(q),bool);fv_=arr(me.polygons,"vertices",3,np.int32);skv[fv_[arr(me.polygons,"material_index",1,np.int32)==0].ravel()]=True;sel&=skv
    y0=q[:,1].copy();wk=np.zeros(N_)
    for jx,jz,tx,tz,ang in((.1415,.4045,.80,-.60,18),(.1500,.4240,.35,-.94,17),(.1530,.4440,.10,-1.,9)):
        u=(q[:,0]-jx)*-tx*1+(q[:,2]-jz)*tz;w=np.clip(u/.012+.5,0,1);w=w*w*(3-2*w)*sel;a=np.radians(ang)*w;dx,dz=q[:,0]-jx,q[:,2]-jz
        q[:,0]=jx+dx*np.cos(a)-dz*np.sin(a);q[:,2]=jz+dx*np.sin(a)+dz*np.cos(a);wk=np.maximum(wk,w)
    f_=np.radians(9)*np.clip((y0+.004)/.026,-1,1)*wk;dz=q[:,2]-.444;q[:,1]+=-np.sin(f_)*dz
    tw=np.clip((.462-q[:,2])/.02,0,1)*(hand_&th_&skv);q[:,1]-=.008*tw;q[:,0]-=.004*tw
    HP=q*np.array([x_,1,1])
me.vertices.foreach_set("co",HP.astype(np.float32).ravel());me.update()
# ---- eyes: one object, vertex-coloured iris, glossy material ---------------------------------
EC=V((.0221,-.0375,.8961));R=.01318
th=[0,.05,.10,.15,.19,.215,.235,.27,.31,.35,.385,.41,.435,.47,.55,.7,.95,1.25,1.7];SEG=40
H=lambda h:np.array([((int(h[i:i+2],16)/255+.055)/1.055)**2.4 for i in(1,3,5)])
def tint(a,ph):
    if a<.20: return H("#0B0706")
    if a<.395:                                                     # iris: lighter toward the bottom
        k=.5-.5*math.cos(ph);u=(a-.2)/.195;f=.82+.18*math.sin(ph*9)*(.6 if u<.8 else .2)
        return (H("#3A1D10")*(1-k*u)+H("#8A4A22")*k*u)*f
    if a<.43: return H("#1E100A")
    return H("#F4EFEA")*(1 if a<.8 else .9)
vs,fs,cs,uv0=[],[],[],[]
for sx in(-1,1):
    b0=len(vs);yaw=math.radians(2.5)*-sx
    for a in th:
        for j in range(SEG if a else 1):
            ph=2*math.pi*j/SEG;d=V((math.sin(a)*math.sin(ph),-math.cos(a),math.sin(a)*math.cos(ph)));d.rotate(Matrix.Rotation(yaw,3,"Z"))
            r=R*(1+.018*max(0,1-(a/.43)**2));vs.append((EC.x*sx+d.x*r,EC.y+d.y*r,EC.z+d.z*r));cs.append((*tint(a,ph),1))
    I=lambda i,j:b0 if i==0 else b0+1+(i-1)*SEG+j%SEG
    for i in range(1,len(th)):
        for j in range(SEG):
            fs.append((I(0,0),I(1,j),I(1,j+1)) if i==1 else (I(i-1,j),I(i,j),I(i,j+1),I(i-1,j+1)))
em=bpy.data.meshes.new("eyes");em.from_pydata(vs,[],fs);em.polygons.foreach_set("use_smooth",[True]*len(fs));em.color_attributes.new("Col","FLOAT_COLOR","POINT").data.foreach_set("color",np.array(cs,np.float32).ravel());em.materials.append(mat("eye",rough=.06,vc=True))
eyes=bpy.data.objects.new("eyes",em);bpy.context.collection.objects.link(eyes)
bm=bmesh.new();bm.from_mesh(em);bmesh.ops.recalc_face_normals(bm,faces=bm.faces);bm.to_mesh(em);bm.free()
fn=arr(em.polygons,"normal",3);fc=arr(em.polygons,"center",3)
if (fn[:,1]).mean()>0: em.flip_normals()
eyes.shape_key_add(name="Basis")
P=np.array(vs)
for nm,ax,ang in(("lookX","Z",.30),("lookY","X",-.24)):          # + = his left / up
    k=eyes.shape_key_add(name=nm,from_mix=False)
    for i,p in enumerate(P):
        c=V((EC.x*np.sign(p[0]),EC.y,EC.z));k.data[i].co=Matrix.Rotation(ang,3,ax)@(V(p)-c)+c
# ---- glasses ----------------------------------------------------------------------------------
gm=mat("glasses",(.012,.012,.014),.18);lm=mat("lens",(1,1,1),.02);lm.node_tree.nodes["Principled BSDF" if "Principled BSDF" in lm.node_tree.nodes else 0].inputs["Alpha"].default_value=.12
parts=[]
def curve(pts,rad,cyc=False,flat=1,res=3):
    cu=bpy.data.curves.new("c","CURVE");cu.dimensions="3D";cu.bevel_depth=1;cu.bevel_resolution=res;cu.resolution_u=6;cu.use_fill_caps=True
    sp=cu.splines.new("NURBS" if not cyc else "POLY");sp.points.add(len(pts)-1)
    for q,p in zip(sp.points,pts): q.co=(*p[:3],1);q.radius=p[3] if len(p)>3 else rad
    sp.use_cyclic_u=cyc;sp.use_endpoint_u=True;sp.order_u=4
    o=bpy.data.objects.new("g",cu);bpy.context.collection.objects.link(o);act(o);bpy.ops.object.convert(target="MESH");o=bpy.context.object;o.data.materials.clear();o.data.materials.append(gm)
    o.data.polygons.foreach_set("use_smooth",[True]*len(o.data.polygons));parts.append(o);return o
RC=V((.0257,-.0612,.8934));RR=.0180;TR=.0025;wrap=math.radians(12)
for sx in(-1,1):
    M=Matrix.Rotation(wrap*sx,3,"Z")
    pt=lambda a,r=RR,dy=0:V((RC.x*sx,RC.y,RC.z))+M@V((math.cos(a)*r,dy,math.sin(a)*r))
    curve([tuple(pt(2*math.pi*i/56)) for i in range(56)],TR,True)
    h=pt(math.radians(22) if sx>0 else math.radians(158),RR+.0012)
    # hinge block, temple, ear hook
    curve([(*h,.0021),(sx*.0492,h.y+.0045,.9012,.0022),(sx*.0520,h.y+.013,.9018,.0019),(sx*.0548,-.030,.9022,.0017),(sx*.0568,-.012,.9022,.0017),(sx*.0580,.003,.9016,.0017),(sx*.0584,.012,.8985,.0016),(sx*.0580,.018,.892,.0014)],1)
    lv=[tuple(pt(0,0,.0))]+[tuple(pt(2*math.pi*i/40,RR-.0008)) for i in range(40)]
    q=bpy.data.meshes.new("l");q.from_pydata(lv,[],[(0,1+i,1+(i+1)%40) for i in range(40)]);q.materials.append(lm);q.polygons.foreach_set("use_smooth",[True]*40);q.update()
    if q.polygons[0].normal.y>0: q.flip_normals()
    o=bpy.data.objects.new("l",q);bpy.context.collection.objects.link(o);parts.append(o)
bx=RC.x-RR*math.cos(math.radians(22));bz=RC.z+RR*math.sin(math.radians(22));by=RC.y-RR*math.sin(wrap)-.0008
curve([(-bx,by,bz,.0018),(-bx*.55,by-.0016,bz+.0026,.0017),(0,by-.0020,bz+.0034,.0017),(bx*.55,by-.0016,bz+.0026,.0017),(bx,by,bz,.0018)],1)
act(*parts);bpy.ops.object.join();gl=bpy.context.object;gl.name="glasses";gl.data.materials.clear() if False else None
# ---- blink on the skin ------------------------------------------------------------------------
body.shape_key_add(name="Basis");k=body.shape_key_add(name="blink",from_mix=False);p=arr(me.vertices,"co",3).astype(np.float64);q=p.copy()
cx,cz,hw,hh=.0229,.89535,.0090,.00585
for sx in(-1,1):
    u=(p[:,0]*sx-cx)/hw;e=np.sqrt(np.clip(1-(u/1.06)**2,0,1));w=p[:,2]-cz;near=(p[:,1]<-.036)&(abs(u)<1.06)&(p[:,0]*sx>0)
    up=near&(w>=-.0005);t=np.clip((w-hh*e)/.0080,0,1);wt=np.where(up,(1-t)**2*(1+2*t),0);t2=np.clip((-w-hh*e)/.0055,0,1);wl=np.where(near&~up,(1-t2)**2*(1+2*t2),0)
    q[:,2]+=-wt*2*hh*e*.86+wl*2*hh*e*.16
    r=.0134+.0011;dx=p[:,0]*sx-EC.x;dz=q[:,2]-EC.z;ys=EC.y-np.sqrt(np.clip(r*r-dx**2-dz**2,1e-9,None))
    m=np.maximum(wt,wl)*np.clip(e*2.2,0,1);q[:,1]=np.where(near,np.minimum(q[:,1],q[:,1]*(1-m)+ys*m),q[:,1])
k.data.foreach_set("co",q.astype(np.float32).ravel());print("BLINK verts",(abs(q-p).max(1)>1e-5).sum())
# ---- scale to metres, armature ------------------------------------------------------------------
for o in(body,eyes,gl): act(o);o.scale=(S,)*3;bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
B={};b=lambda n,par,h,t:B.__setitem__(n,(par,V(h)*S,V(t)*S))
b("root",None,(0,0,0),(0,0,.054));b("hips","root",(0,.008,.455),(0,.008,.52));b("spine","hips",(0,.008,.52),(0,.010,.62));b("chest","spine",(0,.010,.62),(0,.014,.775));b("neck","chest",(0,.014,.775),(0,.012,.842));b("head","neck",(0,.012,.842),(0,.010,1.0))
for s,x in(("L",1),("R",-1)):
    b("eye"+s,"head",(EC.x*x,EC.y,EC.z),(EC.x*x,EC.y-.01,EC.z))
    b("clav"+s,"chest",(.018*x,.010,.765),(.095*x,.012,.748));b("upperArm"+s,"clav"+s,(.095*x,.012,.748),(.1415*x,.022,.600));b("forearm"+s,"upperArm"+s,(.1415*x,.022,.600),(.1490*x,.003,.492))
    b("hand"+s,"forearm"+s,(.1490*x,.003,.492),(.148*x,-.004,.445));b("thumb"+s,"hand"+s,(.134*x,-.012,.472),(.128*x,-.026,.440));b("index"+s,"hand"+s,(.146*x,-.016,.442),(.140*x,-.022,.405));b("fingers"+s,"hand"+s,(.148*x,-.004,.445),(.146*x,-.004,.400))
    b("thigh"+s,"hips",(.050*x,.008,.445),(.057*x,.010,.245));b("shin"+s,"thigh"+s,(.057*x,.010,.245),(.066*x,.028,.055));b("foot"+s,"shin"+s,(.066*x,.028,.055),(.078*x,-.055,.022))
ad=bpy.data.armatures.new("rig");A=bpy.data.objects.new("rig",ad);bpy.context.collection.objects.link(A);act(A);bpy.ops.object.mode_set(mode="EDIT")
for n,(par,h,t) in B.items(): e=ad.edit_bones.new(n);e.head=h;e.tail=t;e.use_deform=not(n=="root" or n.startswith("eye"))
for n,(par,h,t) in B.items():
    if par: ad.edit_bones[n].parent=ad.edit_bones[par]
bpy.ops.object.mode_set(mode="OBJECT")
# heat weights are solved on a watertight voxel copy, then looked up by position
px=body.copy();px.data=body.data.copy();bpy.context.collection.objects.link(px);act(px);px.shape_key_clear()
bm=bmesh.new();bm.from_mesh(px.data);bmesh.ops.holes_fill(bm,edges=[e for e in bm.edges if e.is_boundary],sides=0);bm.to_mesh(px.data);bm.free()
r=px.modifiers.new("r","REMESH");r.mode="VOXEL";r.voxel_size=.009;bpy.ops.object.modifier_apply(modifier="r");print("PX",len(px.data.vertices))
act(px,A);bpy.ops.object.parent_set(type="ARMATURE_AUTO")
from mathutils.kdtree import KDTree
g={x.name:x.index for x in px.vertex_groups};N=len(me.vertices);PW=np.zeros((len(px.data.vertices),len(g)));kd=KDTree(len(PW))
for i,vx in enumerate(px.data.vertices):
    kd.insert(vx.co,i)
    for q_ in vx.groups: PW[i,q_.group]=q_.weight
kd.balance();print("PXZERO",(PW.sum(1)<.01).sum());W=np.zeros((N,len(g)))
for i,vx in enumerate(me.vertices):
    for _,j,dd in kd.find_n(vx.co,4): W[i]+=PW[j]/(dd+1e-4)
W/=np.maximum(W.sum(1,keepdims=True),1e-9);bpy.data.objects.remove(px)
am=body.modifiers.new("Armature","ARMATURE");am.object=A;body.parent=A
print("UNWEIGHTED",(W.sum(1)<.01).sum(),"of",N)
p=arr(me.vertices,"co",3)/S;order=list(g)
def only(mask,names):
    keep=[g[n] for n in names];o=np.zeros_like(W);o[:,keep]=W[:,keep];z=o.sum(1)<1e-4;o[z,keep[0]]=1;W[mask]=o[mask]
# heat weights leak across touching surfaces: restrict by body region
t=np.clip((p[:,2]-.822)/.028,0,1);hd=(p[:,2]>.80)&(abs(p[:,0])<.09)
mi=arr(me.polygons,"material_index",1,np.int32);fv=arr(me.polygons,"vertices",3,np.int32);sk=np.zeros(N,bool);sk[fv[mi<=1].ravel()]=True;cl=np.zeros(N,bool);cl[fv[(mi==2)|(mi==3)].ravel()]=True
nk=sk&hd;W[nk]=0;W[nk,g["head"]]=t[nk];W[nk,g["neck"]]=(1-t)[nk]
tor=cl&(p[:,2]>.44);ax=abs(p[:,0])
for s_,x in(("L",1),("R",-1)):
    other="R" if s_=="L" else "L";m=p[:,0]*x>0
    for n in g:
        if n.endswith(other): W[m&(ax>.02),g[n]]=0
    for n in("hand","thumb","index","fingers"): W[cl,g[n+s_]]=0
    arm=sk&(ax>.112)&(p[:,2]<.66)&m;only(arm,["upperArm"+s_,"forearm"+s_,"hand"+s_,"thumb"+s_,"index"+s_,"fingers"+s_])
# sleeves and torso are separate shells below the armpit: use that, then diffuse across the shoulder
ed=arr(me.edges,"vertices",2,np.int32);dg=np.maximum(np.bincount(ed.ravel(),minlength=N),1)
for zc_ in np.arange(.650,.600,-.003):                  # highest cut where both sleeves hang free of the torso
  low=cl&(p[:,2]<zc_);q_=np.arange(N);E_=ed[low[ed].all(1)]
  while True:
    t_=np.minimum(q_[E_[:,0]],q_[E_[:,1]]);old=q_.copy();np.minimum.at(q_,E_[:,0],t_);np.minimum.at(q_,E_[:,1],t_);q_=q_[q_]
    if (q_==old).all(): break
  _,ii,nn=np.unique(q_[low],return_inverse=True,return_counts=True);mx_=np.bincount(ii,p[low,0])/nn
  if ((mx_>.1)&(nn>80)).any() and ((mx_<-.1)&(nn>80)).any(): break
print("SLEEVE cut",round(zc_,3))
u_,i_,n_=np.unique(q_[low],return_inverse=True,return_counts=True);cx_=np.bincount(i_,p[low,0])/n_;sl=np.zeros(N,bool);sl[np.where(low)[0]]=abs(cx_)[i_]>.07
print("SLEEVE comps",sorted(zip(n_.tolist(),cx_.round(3).tolist()),reverse=True)[:5])
A0=np.zeros(N);A0[sl|(low&(abs(p[:,0])>.119)&(p[:,2]>.565))]=1;A0[cl&(abs(p[:,0])>.128)&(p[:,2]>=zc_)]=1;fix=(low|(cl&(abs(p[:,0])>.128))|(cl&(abs(p[:,0])<.078))|~cl)
for _ in range(400):
    B_=(np.bincount(ed[:,0],A0[ed[:,1]],N)+np.bincount(ed[:,1],A0[ed[:,0]],N))/dg;A0=np.where(fix,A0,B_)
for s_,x in(("L",1),("R",-1)):
    m=cl&(p[:,0]*x>0);f_=np.clip((.632-p[:,2])/.05,0,1)*0;keep=np.array([W[:,g[n]] for n in("hips","spine","chest","clav"+s_,"neck")]).T;keep/=np.maximum(keep.sum(1,keepdims=True),1e-6)
    W[m]=0
    for i,n in enumerate(("hips","spine","chest","clav"+s_,"neck")): W[m,g[n]]=(keep[:,i]*(1-A0))[m]
    W[m,g["upperArm"+s_]]=(A0*(1-f_))[m];W[m,g["forearm"+s_]]=(A0*f_)[m]
legs=mi>=4;lg=np.zeros(N,bool);lg[fv[legs].ravel()]=True;lg&=p[:,2]<.455
only(lg,["hips"]+[a+s_ for a in("thigh","shin","foot") for s_ in "LR"])
z=W.sum(1)<1e-4;W[z,g["chest"]]=1
ed=arr(me.edges,"vertices",2,np.int32);dg=np.bincount(ed.ravel(),minlength=N)
for _ in range(5):
    A_=np.stack([np.bincount(ed[:,0],W[ed[:,1],i],N)+np.bincount(ed[:,1],W[ed[:,0],i],N) for i in range(W.shape[1])],1)/dg[:,None];W=np.where((cl|(sk&~hd))[:,None],.5*W+.5*A_,W)
top=np.argsort(-W,1)[:,:4];K=np.zeros_like(W);np.put_along_axis(K,top,np.take_along_axis(W,top,1),1);K[K<.015]=0;K/=K.sum(1,keepdims=True)
body.vertex_groups.clear()
for n in order:
    vg=body.vertex_groups.new(name=n);i=g[n]
    for j in np.where(K[:,i]>0)[0]: vg.add([int(j)],float(K[j,i]),"REPLACE")
for o,n in((gl,["head"]),(eyes,["head"])):
    vg=o.vertex_groups.new(name="head");vg.add(list(range(len(o.data.vertices))),1,"REPLACE");md=o.modifiers.new("Armature","ARMATURE");md.object=A;o.parent=A
for x in A.data.bones: x.use_deform=True
# the generated shell fuses arm and sleeve at the elbow: cut the arm clean below the hem, drop all fused skin above it
bm=bmesh.new();bm.from_mesh(me);bm.faces.ensure_lookup_table();dl=bm.verts.layers.deform.verify();ul=bm.loops.layers.uv[0];ZC=.566
trim=[f for f in bm.faces if TRIM[f.index] and abs(f.calc_center_median().x)/S>.095 and .55<f.calc_center_median().z/S<.70]
near_=lambda q,x,y,z:(q-V((x,y,z))).length
navy=min((f for f in bm.faces if f.material_index==2),key=lambda f:near_(f.calc_center_median()/S,0,-.08,.62)).loops[0][ul].uv.copy()
cream=min((f for f in bm.faces if f.material_index==2),key=lambda f:near_(f.calc_center_median()/S,.06,-.08,.56)).loops[0][ul].uv.copy()
HB,RX,RY=.050,.0345,.0385                               # hem height above the elbow, hem radii
fr={s_:(V((.1415*s_,.022,.600)),(V((.095*s_,.012,.748))-V((.1415*s_,.022,.600))).normalized()) for s_ in(1,-1)}
for q in bm.verts:
    i=q.index
    if not cl[i] or A0[i]<.01 or q.co.z/S<.55: continue
    s_=1 if q.co.x>0 else -1;b_,u_=fr[s_];c_=q.co/S;t=float(np.clip((.715-c_.z)/.11,0,1));t=t*t*(3-2*t)
    h_=(c_-b_).dot(u_);r=c_-(b_+u_*h_);r-=V((.012*s_,0,0))*t;r-=u_*r.dot(u_);h2=max(h_+.045*t,HB+.004)
    e=math.hypot(r.x/RX,r.y/RY);k=np.clip((h2-HB)/.05,0,1);lim=.90+.50*k
    if e>lim: r*=lim/e
    n_=(b_+u_*h2+r)*S;q.co=q.co.lerp(n_,float(np.clip(A0[i]*1.15,0,1)))
reg=[f for f in bm.faces if f.material_index==0 and abs(f.calc_center_median().x)/S>.098 and .5<f.calc_center_median().z/S<.70]
gm_=list({q for f in reg for q in f.verts})+list({e for f in reg for e in f.edges})+reg
bmesh.ops.bisect_plane(bm,geom=gm_,dist=1e-6,plane_co=(0,0,ZC*S),plane_no=(0,0,1))
drop=[f for f in bm.faces if f.material_index==0 and abs(f.calc_center_median().x)/S>.098 and ZC<f.calc_center_median().z/S<.70]
bmesh.ops.delete(bm,geom=drop+trim,context="FACES")
# close what the removed trim left open on the body side
hole=[e for e in bm.edges if e.is_boundary and e.link_faces[0].material_index==2 and all(abs(q.co.x)/S>.07 and .53<q.co.z/S<.70 for q in e.verts)]
for f in bmesh.ops.holes_fill(bm,edges=hole,sides=0)["faces"]:
    print("FILL",len(f.verts));f.material_index=2;f.smooth=True
    for l in f.loops: l[ul].uv=cream
# relax the patched armpit; its rim still samples the old trim and its shadow
for f in {f for e in hole if e.is_valid for q in e.verts for f in q.link_faces if f.material_index==2}:
    for l in f.loops: l[ul].uv=cream
pit=[q for q in bm.verts if q.link_faces and all(f.material_index==2 for f in q.link_faces) and .085<abs(q.co.x)/S<.135 and .50<q.co.z/S<.69]
bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>4],ngon_method="BEAUTY")
for _ in range(14): bmesh.ops.smooth_vert(bm,verts=pit,factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
# crumbs the cuts left around the sleeves
seen=set();bm.faces.ensure_lookup_table();crumbs=[]
for f0 in bm.faces:
    if f0 in seen or f0.material_index not in(0,2): continue
    st_=[f0];seen.add(f0);comp=[]
    while st_:
        f=st_.pop();comp.append(f)
        for e in f.edges:
            for g_ in e.link_faces:
                if g_ not in seen: seen.add(g_);st_.append(g_)
    if len(comp)<150 and abs(comp[0].calc_center_median().x)/S>.07 and comp[0].calc_center_median().z/S<.75: crumbs+=comp
crumbs=list(set(crumbs)|{f for f in bm.faces if f.material_index==1 and f.calc_center_median().z/S<.75})   # hair mislabelled in the armpit
print("CRUMBS",len(crumbs));bmesh.ops.delete(bm,geom=crumbs,context="FACES")
# hem band: outer wall, rolled edge, lining that closes onto the arm
for s_,n in((1,"L"),(-1,"R")):
    b_,u_=fr[s_];ex=V((1,0,0));ex=(ex-u_*ex.dot(u_)).normalized();ey=u_.cross(ex);vi=body.vertex_groups["upperArm"+n].index;prev=None
    for dh,k in((.027,.99),(.022,1.045),(.012,1.05),(.002,1.05),(-.002,1.02),(-.002,.96),(.003,.93),(.014,.90),(.028,.70)):
        cur=[bm.verts.new((b_+u_*(HB+dh)+ex*math.cos(2*math.pi*j/36)*RX*k+ey*math.sin(2*math.pi*j/36)*RY*k)*S) for j in range(36)]
        for q in cur: q[dl][vi]=1.0
        if prev:
            for j in range(36):
                f=bm.faces.new((prev[j],cur[j],cur[(j+1)%36],prev[(j+1)%36]));f.material_index=2;f.smooth=True
                for l in f.loops: l[ul].uv=navy
        prev=cur
sh=[bm.verts.layers.shape[k] for k in bm.verts.layers.shape.keys()]
for s_,n in((1,"L"),(-1,"R")):
    ring=[e for e in bm.edges if e.is_boundary and e.link_faces[0].material_index==0 and all(abs(q.co.z/S-ZC)<2e-5 and q.co.x*s_/S>.098 for q in e.verts)]
    vs_=list({q for e in ring for q in e.verts});c0=sum((q.co for q in vs_),V())/len(vs_);d_=(V((.095*s_,.012,.748))-V((.1415*s_,.022,.600))).normalized()
    gu,gf=body.vertex_groups["upperArm"+n].index,body.vertex_groups["forearm"+n].index;uvof={q:next(l[ul].uv.copy() for l in q.link_loops) for q in vs_};prev={q:q for q in vs_};print("RING",n,[round(c/S,3) for c in c0],len(ring),len(vs_))
    w0={q:dict(q[dl].items()) for q in vs_}
    for h_,r_ in((.008,1.0),(.016,1.0),(.024,1.0),(.033,1.0),(.043,1.0),(.056,.98),(.07,.94),(.085,.85),(.095,.5)):
        cur={}
        for q in vs_:
            nv_=bm.verts.new(c0+(q.co-c0)*r_+d_*h_*S);cur[q]=nv_;t_=min(1,h_/.056);u0=w0[q].get(gu,0);nv_[dl][gu]=u0+(1-u0)*t_
            if t_<1: nv_[dl][gf]=(1-u0)*(1-t_)
        for e in ring:
            lp=e.link_loops[0] if h_==.008 else None;A_,B_=(e.verts[0],e.verts[1])
            L0=[l for l in e.link_loops if l.face.is_valid]
            if h_==.008: dirs.update({e:(L0[0].vert is A_)}) if "dirs" in globals() else globals().__setitem__("dirs",{e:(L0[0].vert is A_)})
            if h_==.008: euv=globals().setdefault('euv',{});euv[e]={l.vert:l[ul].uv.copy() for l in e.link_faces[0].loops}
            p_,q2=(B_,A_) if dirs[e] else (A_,B_)
            f=bm.faces.new((prev[p_],prev[q2],cur[q2],cur[p_]));f.material_index=0;f.smooth=True
            for l,o_ in zip(f.loops,(p_,q2,q2,p_)): l[ul].uv=euv[e][o_]
        prev=cur
        for nv_ in cur.values():
            for k_ in sh: nv_[k_]=nv_.co
for q in bm.verts:                                                   # cut verts created by the bisect need shape data too
    for k_ in sh:
        if abs(q.co.x)/S>.09 and q.co.z/S<.8: q[k_]=q.co
# cloth never follows the forearm, otherwise the armpit patch is dragged out as a sliver when the elbow bends
for q in {q for f in bm.faces if f.material_index==2 for q in f.verts}:
    for n in "LR":
        w=0
        for h in("forearm","hand","thumb","index","fingers"):
            i=body.vertex_groups[h+n].index
            if i in q[dl]: w+=q[dl][i];del q[dl][i]
        if w: i=body.vertex_groups["upperArm"+n].index;q[dl][i]=q[dl].get(i,0)+w
bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3]);bm.normal_update()
bm.to_mesh(me);bm.free();me.update();mi=arr(me.polygons,"material_index",1,np.int32);me.normals_split_custom_set_from_vertices(arr(me.vertices,"normal",3).tolist())
# only the skin carries the blink target
bpy.data.materials["cream"].name="shirt"
act(body);bpy.ops.object.mode_set(mode="EDIT");bpy.ops.mesh.select_all(action="DESELECT");bpy.ops.object.mode_set(mode="OBJECT");me.polygons.foreach_set("select",mi==0);bpy.ops.object.mode_set(mode="EDIT");bpy.ops.mesh.separate(type="SELECTED");bpy.ops.object.mode_set(mode="OBJECT")
skin=[o for o in bpy.data.objects if o.type=="MESH" and o.name.startswith("body.")][0];skin.name="skin";act(body);body.shape_key_clear()
for o in(body,skin): act(o);bpy.ops.object.material_slot_remove_unused()
if "Col" in gl.data.color_attributes: pass
print("TRIS",{o.name:sum(len(f.vertices)-2 for f in o.data.polygons) for o in bpy.data.objects if o.type=="MESH"})
bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath("//w6.blend"))
for o in bpy.data.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=bpy.path.abspath("//jason_raw.glb"),export_format="GLB",use_selection=False,export_yup=True,export_skins=True,export_animations=False,export_morph=True,export_morph_normal=False,export_normals=True,export_tangents=False,export_vertex_color="MATERIAL",export_image_format="AUTO")
