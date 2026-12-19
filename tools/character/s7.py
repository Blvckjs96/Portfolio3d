# shoulders, sleeves, elbows and wrists: sleeves become their own shells, arms are rebuilt from anatomy,
# twist is spread over four bones, and two correctives per arm (raise, bend) hold the volume
import bpy,bmesh,numpy as np,math
from mathutils import Vector as V,Quaternion as Q
S=1.85;A=bpy.data.objects["rig"];body=bpy.data.objects["body"];skin=bpy.data.objects["skin"]
for i in bpy.data.images:
    if i.name in("t_col.png","t_nrm.png"): i.filepath="//"+i.name;i.reload()
print("IMG",[(i.name,i.filepath,bool(i.packed_file)) for i in bpy.data.images])
ss=lambda t:(lambda t:t*t*(3-2*t))(min(1,max(0,t)))
def act(o): bpy.ops.object.select_all(action="DESELECT");o.select_set(True);bpy.context.view_layer.objects.active=o
# ---- bones: the upper arm swings, the humerus turns inside the sleeve, the forearm only hinges, two twist bones carry the hand
act(A);bpy.ops.object.mode_set(mode="EDIT");eb=A.data.edit_bones
for s in "LR":
    u,f,h=eb["upperArm"+s],eb["forearm"+s],eb["hand"+s];b=eb.new("humerus"+s);b.head=u.head;b.tail=u.tail;b.roll=u.roll;b.parent=u;f.parent=b;p=f
    for n,t in(("twistA",.45),("twistB",.8)): b=eb.new(n+s);b.head=f.head.lerp(h.head,t);b.tail=b.head+(h.head-f.head)*.15;b.roll=f.roll;b.parent=f
    h.parent=f
bpy.ops.object.mode_set(mode="OBJECT");B={b.name:(b.head_local/S,b.tail_local/S) for b in A.data.bones}
for o in(body,skin):
    for s in "LR":
        for n in("humerus","twistA","twistB"): o.vertex_groups.new(name=n+s)
def wset(q,dl,o,w):
    d=q[dl];d.clear();t=sum(w.values())
    for n,k in w.items():
        if k>.004: d[o.vertex_groups[n].index]=k/t
def trunk(z,s): k=ss((z-.655)/.075);return {"clav"+s:k,"chest":1-k}
# ---- torso: cut at the armhole seam, close it, give it torso weights only -----------------------------
bm=bmesh.new();bm.from_mesh(body.data);dl=bm.verts.layers.deform.verify();ul=bm.loops.layers.uv[0];SH=[m.name for m in body.data.materials].index("shirt");XS=.1005
seen=set();kill=[]
for f0 in bm.faces:
    if f0 in seen or f0.material_index!=SH: continue
    st=[f0];seen.add(f0);comp=[]
    while st:
        f=st.pop();comp.append(f)
        for e in f.edges:
            for g in e.link_faces:
                if g not in seen: seen.add(g);st.append(g)
    c=sum((f.calc_center_median() for f in comp),V())/len(comp)/S
    if abs(c.x)>.09 and len(comp)<1500: kill+=comp;print("band",len(comp),c.x)
bmesh.ops.delete(bm,geom=kill,context="FACES")
cream=min((f for f in bm.faces if f.material_index==SH),key=lambda f:(f.calc_center_median()/S-V((.06,-.08,.56))).length).loops[0][ul].uv.copy()
navy=min((f for f in bm.faces if f.material_index==SH),key=lambda f:(f.calc_center_median()/S-V((0,-.08,.62))).length).loops[0][ul].uv.copy()
inz=lambda q:.615<q.co.z/S<.82
for s in(1,-1):
    fs=[f for f in bm.faces if f.material_index==SH and all(inz(q) for q in f.verts) and f.calc_center_median().x*s>.08*S]
    bmesh.ops.bisect_plane(bm,geom=list({q for f in fs for q in f.verts})+list({e for f in fs for e in f.edges})+fs,dist=1e-6,plane_co=(XS*S*s,0,0),plane_no=(1,0,0))
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.material_index==SH and f.calc_center_median().x*s>(XS+1e-5)*S and inz(f.calc_center_median() and f.verts[0])],context="FACES")
loops={}
for s in(1,-1):
    E=[e for e in bm.edges if e.is_boundary and e.link_faces[0].material_index==SH and all(q.co.x*s/S>.07 and .60<q.co.z/S<.80 for q in e.verts)]
    ch=[];left=set(E)
    while left:                                                    # chain the boundary into ordered loops
        e=left.pop();c=[e.verts[0],e.verts[1]]
        while True:
            n=next((k for k in c[-1].link_edges if k in left),None)
            if not n: break
            left.discard(n);c.append(n.other_vert(c[-1]))
        ch.append(c)
    ch.sort(key=len);print("armhole",s,[len(c) for c in ch]);c=ch[-1];c=c[:-1] if c[0] is c[-1] else c
    for k in ch[:-1]:
        if len(k)>3: bmesh.ops.holes_fill(bm,edges=[e for e in E if e.is_valid and e.verts[0] in k and e.verts[1] in k],sides=0)
    loops[s]=[q.co/S for q in c];m=sum((q.co for q in c),V())/len(c);prev=c
    for k in(.82,.6,.35,0):
        cur=[bm.verts.new(m+(q.co-m)*k+V((s*.007*S*(1-k*k),0,0))) for q in c] if k else [bm.verts.new(m+V((s*.007*S,0,0)))]*len(c)
        for i in range(len(c)):
            j=(i+1)%len(c);vs=(prev[i],prev[j],cur[j],cur[i]) if k else (prev[i],prev[j],cur[0])
            f=bm.faces.new(vs);f.material_index=SH;f.smooth=True
            for l in f.loops: l[ul].uv=cream
        prev=cur
gi={g.name:g.index for g in body.vertex_groups};names=list(gi);arms=[gi[n+s] for n in("upperArm","forearm","hand","thumb","index","fingers") for s in "LR"]
tv=[q for q in bm.verts if q.link_faces and any(f.material_index==SH for f in q.link_faces)]
for q in tv:
    d=q[dl];z=q.co.z/S;s="L" if q.co.x>0 else "R";w={names[i]:k for i,k in d.items() if i not in arms};lost=1-sum(w.values())
    if lost>1e-4:
        for n,k in trunk(z,s).items(): w[n]=w.get(n,0)+k*lost
    wset(q,dl,body,w)
side=[q for q in tv if abs(q.co.x)/S>.075 and .55<q.co.z/S<.80]
for _ in range(12):                                                # no hard step between chest and shoulder
    new={}
    for q in side:
        w={}
        for o in [q,q]+[e.other_vert(q) for e in q.link_edges]:
            for i,k in o[dl].items(): w[i]=w.get(i,0)+k
        new[q]=w
    for q,w in new.items():
        t=sum(w.values());d=q[dl];d.clear()
        for i,k in sorted(w.items(),key=lambda a:-a[1])[:4]: d[i]=k/t
low=[q for q in side if q.co.z/S<.69 and abs(q.co.x)/S>.088]
for _ in range(8): bmesh.ops.smooth_vert(bm,verts=low,factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
bmesh.ops.recalc_face_normals(bm,faces=[f for f in bm.faces if f.material_index==SH])
bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3]);bm.to_mesh(body.data);bm.free()
# ---- linear skinning in numpy form, used to turn a wanted posed shape into a bind-space corrective ----------
def mats(clav,swing,s):                                            # (R,t) per bone for a pose of the shoulder
    c0=B["clav"+s][0];u0=B["upperArm"+s][0];cR=clav.to_matrix();uR=swing.to_matrix();c=lambda p:c0+cR@(p-c0);u1=c(u0)
    return {"chest":lambda p:p.copy(),"clav"+s:c,"upperArm"+s:lambda p:u1+uR@(p-u0)},{"chest":V,"clav"+s:lambda d:cR@d,"upperArm"+s:lambda d:uR@d},{"clav"+s:cR,"upperArm"+s:uR}
def unskin(target,w,M,R):                                          # solve sum w_i (R_i p + t_i) = target
    L=np.zeros((3,3));t=np.zeros(3)
    for n,k in w.items():
        o=np.array(M[n](V((0,0,0))));L+=k*(np.array([M[n](V(e)) for e in((1,0,0),(0,1,0),(0,0,1))])-o).T;t+=k*o
    U,D,W=np.linalg.svd(L);D=np.maximum(D,.35);return V((W.T@np.diag(1/D)@U.T@(np.array(target)-t)).tolist())
def newobj(n,verts,faces,uvs,mat,wts,keys):
    me=bpy.data.meshes.new(n);me.from_pydata([tuple(p*S) for p in verts],[],faces);me.materials.append(bpy.data.materials[mat]);u=me.uv_layers.new(name=body.data.uv_layers[0].name)
    for p,c in zip(me.polygons,uvs):
        p.use_smooth=True
        for l in p.loop_indices: u.data[l].uv=c
    o=bpy.data.objects.new(n,me);bpy.context.collection.objects.link(o)
    for g in A.data.bones: o.vertex_groups.new(name=g.name)
    for i,w in enumerate(wts):
        t=sum(w.values())
        for k,x in w.items():
            if x>.004: o.vertex_groups[k].add([i],x/t,"REPLACE")
    md=o.modifiers.new("Armature","ARMATURE");md.object=A;o.parent=A
    o.shape_key_add(name="Basis")
    for k,ps in keys.items():
        sk=o.shape_key_add(name=k,from_mix=False)
        for i,p in ps.items(): sk.data[i].co=p*S
    return o
# ---- sleeves ------------------------------------------------------------------------------------------
N=44;verts,faces,uvs,wts=[],[],[],[];keys={"raiseL":{},"raiseR":{}}
HB=.034;RX,RY=.0372,.0412;CY,CZ=.019,.713;KR=13
for s,x in(("L",1),("R",-1)):
    sh,el=B["upperArm"+s];u=(sh-el).normalized();ex=V((x,0,0));ex=(ex-u*ex.dot(u)).normalized();ey=V((0,1,0));ey=(ey-u*ey.dot(u)-ex*ey.dot(ex)).normalized();H=el+u*HB
    lp=loops[x];an=np.array([math.atan2(p.y-CY,p.z-CZ) for p in lp]);rr=np.array([math.hypot(p.y-CY,p.z-CZ) for p in lp]);o_=np.argsort(an);an,rr=an[o_],rr[o_]
    R0=np.interp(np.linspace(-math.pi,math.pi,181),np.r_[an-2*math.pi,an,an+2*math.pi],np.r_[rr,rr,rr]);k_=np.hanning(13);k_/=k_.sum();R0=np.convolve(np.r_[R0[-31:-1],R0,R0[1:31]],k_,"same")[30:-30]
    rad=lambda a:float(np.interp((a+math.pi)%(2*math.pi)-math.pi,np.linspace(-math.pi,math.pi,181),R0))
    def ends(a):                                                   # armhole point, hem point for a column (a=0 is the top / outside)
        r=rad(a)*1.025;p0=V((x*(XS-.0015),CY+math.sin(a)*r,max(CZ+math.cos(a)*r,.6545+.004*abs(math.sin(a)))));return p0,H+u*.0255+ex*math.cos(a)*RX*1.0+ey*math.sin(a)*RY*1.0
    def herm(p0,p1,t0,t1,t): return p0*(2*t**3-3*t*t+1)+t0*(t**3-2*t*t+t)+p1*(-2*t**3+3*t*t)+t1*(t**3-t*t)
    def fold(a,t,amp): return amp*math.sin(t*math.pi)*(math.sin(a*2+t*9)*.5+math.sin(a*3-t*6+1)*.5)*(.6-.4*math.cos(a))
    def shell(F0,F1,D0,D1,amp):                                    # F: point maps of both ends, D: direction maps
        out=[]
        for i in range(KR+1):
            t=i/KR
            for j in range(N):
                a=2*math.pi*j/N;p0,p1=ends(a);q0,q1=F0(p0),F1(p1);L=(q1-q0).length;c=math.cos(a);k=.95+.25*c
                p=herm(q0,q1,D0(V((x,0,.10*c))).normalized()*L*k,D1(-u)*L*(.75+.15*c),t)
                n=D1(ex*math.cos(a)+ey*math.sin(a))*t+D0(V((0,math.sin(a),math.cos(a))))*(1-t);out.append(p+n.normalized()*fold(a,t,amp))
        return out
    I=lambda p:p.copy();base=len(verts);P=shell(I,I,I,I,.0016);W=[]
    for i in range(KR+1):
        t=i/KR
        for j in range(N):
            k=ss(t*1.12);tw=trunk(P[j].z,s);w={n:v*(1-k) for n,v in tw.items()};w["upperArm"+s]=k;W.append(w)
    # corrective, solved at ~105 degrees of elevation, out and a little forward
    r0=(el-sh).normalized();d=V((x*.93,-.32,.26)).normalized();ang=r0.angle(d);ax=r0.cross(d).normalized();cl=Q(ax,max(0,ang-math.radians(35))*.38);sw=Q(ax,ang);M,D,_=mats(cl,sw,s)
    def F0(p): w=trunk(p.z,s);return sum((M[n](p)*k for n,k in w.items()),V())
    D0=lambda d_:D["clav"+s](d_)*.5+d_*.5
    T=shell(F0,M["upperArm"+s],D0,D["upperArm"+s],.0026)
    for i,(t_,w) in enumerate(zip(T,W)): keys["raise"+s][base+i]=unskin(t_,w,M,D)
    verts+=P;wts+=W
    idx=lambda i,j:base+i*N+j%N
    def quad(a_,b_,c_,d_,uv): faces.append((a_,b_,c_,d_) if x>0 else (d_,c_,b_,a_));uvs.append(uv)
    for i in range(KR):
        for j in range(N): quad(idx(i,j),idx(i,j+1),idx(i+1,j+1),idx(i+1,j),cream)
    # cuff: raised band, rolled edge, lining that closes onto the arm
    prev=None
    for dh,k in((.0255,.985),(.0262,1.035),(.0245,1.05),(.013,1.05),(.0015,1.05),(-.0015,1.02),(-.0015,.955),(.004,.93),(.016,.90),(.034,.66)):
        b0=len(verts)
        for j in range(N):
            a=2*math.pi*j/N
            verts.append(H+u*dh+ex*math.cos(a)*RX*k+ey*math.sin(a)*RY*k);wts.append({"upperArm"+s:1.0})
        if prev is not None:
            for j in range(N): quad(prev+j,prev+(j+1)%N,b0+(j+1)%N,b0+j,navy)
        prev=b0
slv=newobj("sleeves",verts,faces,uvs,"shirt",wts,keys)
# ---- arms: keep the hands, rebuild wrist to shoulder -------------------------------------------------------
ZW=.507
for s in "LR": skin.shape_key_add(name="bend"+s,from_mix=False)
bm=bmesh.new();bm.from_mesh(skin.data);dl=bm.verts.layers.deform.verify();ul=bm.loops.layers.uv[0]
arm=lambda q:abs(q.co.x)/S>.098 and .30<q.co.z/S<.72
reg=[f for f in bm.faces if all(arm(q) for q in f.verts)]
bmesh.ops.bisect_plane(bm,geom=list({q for f in reg for q in f.verts})+list({e for f in reg for e in f.edges})+reg,dist=1e-5,plane_co=(0,0,ZW*S),plane_no=(0,0,1))
bmesh.ops.delete(bm,geom=[f for f in bm.faces if abs(f.calc_center_median().x)/S>.07 and ZW<f.calc_center_median().z/S<.74],context="FACES")
lays={k:bm.verts.layers.shape[k] for k in bm.verts.layers.shape.keys()}
for q in bm.verts:
    for s in "LR": q[lays["bend"+s]]=q.co
gi={g.name:g.index for g in skin.vertex_groups};names=list(gi)
for q in bm.verts:                                                 # wrist: 3 cm of blend, then the hand is rigid to the hand bones
    if not arm(q): continue
    s="L" if q.co.x>0 else "R";z=q.co.z/S;h=ss((ZW-z)/.034);w={}
    for i,k in q[dl].items():
        n=names[i]
        if n.startswith(("upperArm","forearm")): n="hand"+s
        w[n]=w.get(n,0)+k
    t=sum(w.values()) or 1;w={n:k/t*h for n,k in w.items()};w["twistB"+s]=1-h;wset(q,dl,skin,w)
D=.027;LU=.088;LF=.0
def prof(t):                                                       # t: metres from the elbow (S=1), - up the arm; half depth, half width
    T_=[-.10,-.06,-.03,-.012,0,.014,.030,.046,.062,.078,.095];a=[.0285,.0283,.0272,.0262,.0262,.0272,.0285,.0278,.0255,.0228,.0212];b=[.0275,.0270,.0256,.0250,.0256,.0276,.0288,.0272,.0238,.0204,.0184]
    f=lambda y:float(np.interp(t,np.linspace(-.1,.095,60),np.convolve(np.pad(np.interp(np.linspace(-.1,.095,60),T_,y),3,"edge"),np.hanning(9)[1:-1]/np.hanning(9).sum(),"valid")));return f(a),f(b)
for s,x in(("L",1),("R",-1)):
    E,Wr=B["forearm"+s][0],B["hand"+s][0];uu=(B["upperArm"+s][0]-E).normalized();f0=(Wr-E).normalized();hx=(-uu).cross(f0).normalized()   # hinge
    ring=[e for e in bm.edges if e.is_boundary and all(abs(q.co.z/S-ZW)<3e-5 and q.co.x*x/S>.098 for q in e.verts)];left=set(ring);e=left.pop();c=[e.verts[0],e.verts[1]]
    while left:
        n=next((k for k in c[-1].link_edges if k in left),None)
        if not n: print("OPEN RING",len(left));break
        left.discard(n);c.append(n.other_vert(c[-1]))
    if c[0] is c[-1]: c=c[:-1]
    c0=sum((q.co for q in c),V())/len(c)/S;tw=(c0-E).dot(f0);side=c0-(E+f0*tw);n=len(c)
    out=lambda dr:dr.cross(hx).normalized()                        # extensor side (olecranon), in the bend plane
    e1=out(f0);off=[q.co/S-c0 for q in c];ph=[math.atan2(o.dot(hx),o.dot(e1)) for o in off]
    sg_=1 if math.sin(ph[1]-ph[0])>0 else -1;un=[math.remainder(2*math.pi*j/n*sg_,2*math.pi) for j in range(n)];sh_=math.atan2(sum(math.sin(a-b) for a,b in zip(ph,un)),sum(math.cos(a-b) for a,b in zip(ph,un)));un=[a+sh_ for a in un]
    ts=[tw-.005,tw-.011,tw-.018,tw-.026,tw-.035,.047,.038,.030,.024,.019,.0145,.0105,.007,.0035,0,-.0035,-.007,-.0105,-.0145,-.019,-.024,-.031,-.040,-.052,-.066,-.080,-.088]
    def shape(f,K):                                                # f: forearm direction, K: 0 straight .. 1 fully bent
        o=[];bis=(f+uu).normalized();cut=(f-uu).normalized()
        for t in ts:
            if abs(t)<D: k=(t+D)/(2*D);p=(E+uu*D)*(1-k)**2+E*2*k*(1-k)+(E+f*D)*k*k;d=((E-(E+uu*D))*(1-k)+(E+f*D-E)*k).normalized()
            else: p=E+(f*t if t>0 else uu*-t);d=f if t>0 else -uu
            g=ss((t-.02)/max(.02,tw-.03));R_=f0.rotation_difference(f);p=p+(R_@side)*g;a,b=prof(t);e_=out(d);m=ss((tw-t)/.024) if t>.03 else 1;row=[]
            for j in range(n):
                a_j=ph[j]+math.remainder(un[j]-ph[j],2*math.pi)*(ss((tw-t)/.05) if t>.03 else 1);cs,sn=math.cos(a_j),math.sin(a_j);ba=(1+.05*math.exp(-((t-.024)/.016)**2)*max(0,x*sn)+.03*math.exp(-((t-.028)/.018)**2)*max(0,-cs))   # forearm muscle: outside and flexor side
                ol=.0042*K+.0012;ba+=ol/a*math.exp(-((t-.002)/.011)**2)*max(0,cs)**3                                         # olecranon
                ba+=K*(.11*math.exp(-((t-.017)/.008)**2)+.09*math.exp(-((t+.016)/.009)**2)-.10*math.exp(-(t/.0055)**2))*max(0,-cs)**1.5   # flesh either side of the crease
                q=p+(e_*cs*a+hx*sn*b)*ba
                if abs(t)<.05:                                     # the two halves meet at the crease, they never pass through each other
                    v=(q-E).dot(cut);sg=1 if t>0 else -1
                    if t!=0 and v*sg<.0006: q=q-cut*(v-sg*.0006)
                row.append(q if m>=1 else q*m+(p+R_@off[j])*(1-m))
            o.append(row)
        return o
    rest=shape(f0,0);be=math.radians(105);r=Q(hx,be-(-uu).angle(f0));fb=r@f0;pose=shape(fb,1);uv0={}
    M={"humerus"+s:lambda p:p.copy(),"forearm"+s:lambda p,r=r:E+r@(p-E)};M["twistA"+s]=M["twistB"+s]=M["forearm"+s];L_=(Wr-E).length
    prev=c;first=True;euv=[]
    for i in range(n):
        e=bm.edges.get((c[i],c[(i+1)%n]));fa=e.link_faces[0];euv.append([next(l[ul].uv.copy() for l in fa.loops if l.vert is q) for q in(c[i],c[(i+1)%n])]);fl=next(l.vert is c[i] for l in e.link_loops)
    for k,t in enumerate(ts):
        fw=ss((t+.019)/.038);q_=t/L_;a_=ss((q_-.22)/.34);b_=ss((q_-.56)/.30);w={"humerus"+s:1-fw,"forearm"+s:fw*(1-a_),"twistA"+s:fw*a_*(1-b_),"twistB"+s:fw*a_*b_};cur=[]
        for j in range(n):
            v=bm.verts.new(rest[k][j]*S);cur.append(v);wset(v,dl,skin,w)
            for l in lays.values(): v[l]=v.co
            v[lays["bend"+s]]=unskin(pose[k][j],{a:b for a,b in w.items() if b>.004},M,None)*S
        for i in range(n):
            j=(i+1)%n;vs=[prev[i],prev[j],cur[j],cur[i]];uvq=[euv[i][0],euv[i][1],euv[i][1],euv[i][0]]
            if fl: vs.reverse();uvq.reverse()
            f=bm.faces.new(vs);f.material_index=0;f.smooth=True
            for l,u_ in zip(f.loops,uvq): l[ul].uv=u_
        prev=cur
    m=bm.verts.new(sum((v.co for v in prev),V())/n);wset(m,dl,skin,{"humerus"+s:1})
    for l in lays.values(): m[l]=m.co
    for i in range(n):
        vs=[prev[i],prev[(i+1)%n],m]
        if fl: vs.reverse()
        f=bm.faces.new(vs);f.smooth=True
        for l in f.loops: l[ul].uv=euv[i][0]
    print("ARM",s,n,"tw",round(tw,4),"normal ok",None)
bmesh.ops.triangulate(bm,faces=[f for f in bm.faces if len(f.verts)>3]);bm.to_mesh(skin.data);bm.free()
for s in "LR":
    if "bend"+s not in skin.data.shape_keys.key_blocks: print("NO KEY",s)
for o in(body,skin,slv):
    act(o);me=o.data;print("INVALID fixed",o.name,me.validate(verbose=False))
    if me.has_custom_normals: bpy.ops.mesh.customdata_custom_splitnormals_clear()
    me.polygons.foreach_set("use_smooth",[True]*len(me.polygons));me.update()
print("KEYS",[k.name for k in skin.data.shape_keys.key_blocks],"TRIS",{o.name:sum(len(f.vertices)-2 for f in o.data.polygons) for o in bpy.data.objects if o.type=="MESH"})
bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath("//after.blend"))
for o in bpy.data.objects: o.select_set(True)
bpy.ops.export_scene.gltf(filepath=bpy.path.abspath("//jason_raw.glb"),export_format="GLB",export_yup=True,export_skins=True,export_animations=False,export_morph=True,export_morph_normal=True,export_normals=True,export_tangents=False,export_vertex_color="MATERIAL",export_image_format="AUTO")
