# adaptive low poly + UV + bake (normal, colour with AO)
import bpy,bmesh,numpy as np,math,time
bpy.ops.wm.open_mainfile(filepath="w4.blend")
hi=bpy.data.objects["work"];hi.name="hi"
def arr(a,k,n,t=np.float32):
    b=np.empty(len(a)*n,t);a.foreach_get(k,b);return b.reshape(-1,n) if n>1 else b
v=arr(hi.data.vertices,"co",3);lab=arr(hi.data.attributes["lab"].data,"value",1,np.int32)
for zz in np.arange(.38,.64,.02):
    m=(lab==0)&(abs(v[:,2]-zz)<.003)&(v[:,0]>.09);
    if m.any(): print("ARM",round(zz,2),v[m].mean(0).round(4),v[m].min(0).round(3),v[m].max(0).round(3))
for zz in(.66,.70,.74,.76):
    m=(abs(v[:,2]-zz)<.003);print("TORSO",zz,v[m].min(0).round(3),v[m].max(0).round(3))
for zz in(.05,.08,.25,.42):
    m=(abs(v[:,2]-zz)<.003)&(v[:,0]>0.0);print("LEG",zz,v[m].mean(0).round(3))
lo=hi.copy();lo.data=hi.data.copy();lo.name="body";bpy.context.collection.objects.link(lo)
bpy.ops.object.select_all(action="DESELECT");lo.select_set(True);bpy.context.view_layer.objects.active=lo
EC=np.array([.0221,-.047,.8961])
def dec(test,target):
    me=lo.data;p=arr(me.vertices,"co",3);q=p.copy();q[:,0]=abs(q[:,0]);m=test(q,np.linalg.norm(q-EC,axis=1))
    bpy.ops.object.mode_set(mode="OBJECT")
    f=arr(me.polygons,"vertices",3,np.int32);ms=m[f].all(1);n=ms.sum()
    me.polygons.foreach_set("select",ms);me.vertices.foreach_set("select",m)
    ed=arr(me.edges,"vertices",2,np.int32);me.edges.foreach_set("select",m[ed].all(1));me.update()
    bpy.ops.object.mode_set(mode="EDIT");bpy.ops.mesh.select_mode(type="FACE");bpy.ops.mesh.decimate(ratio=target/n);bpy.ops.object.mode_set(mode="OBJECT")
    print("DEC",n,"->",target,"total",len(lo.data.polygons))
head=lambda p:(p[:,2]>.832)&(p[:,0]<.09)
dec(lambda p,r:(r<.017),2600)
dec(lambda p,r:head(p)&(r>=.017)&(p[:,1]<-.02)&(p[:,2]<.925),7000)
dec(lambda p,r:head(p)&(r>=.017)&~((p[:,1]<-.02)&(p[:,2]<.925)),17000)
arm=lambda p:(p[:,0]>.118)&(p[:,2]<.50)
dec(lambda p,r:arm(p),5200)
dec(lambda p,r:~head(p)&~arm(p)&(p[:,2]>.44),13500)
dec(lambda p,r:(p[:,2]<=.44)&~arm(p),8000)
bpy.ops.object.mode_set(mode="EDIT");bpy.ops.mesh.select_all(action="SELECT");bpy.ops.mesh.dissolve_degenerate(threshold=1e-6);bpy.ops.mesh.quads_convert_to_tris();bpy.ops.object.mode_set(mode="OBJECT")
me=lo.data;print("LOW",len(me.vertices),len(me.polygons))
# material slot per region (same textures, different clay response)
L=arr(me.attributes["lab"].data,"value",1,np.int32);f=arr(me.polygons,"vertices",3,np.int32);fl=np.sort(L[f],1)[:,1]
for n in("skin","hair","cream","navy","trousers","shoes"): me.materials.append(bpy.data.materials.new(n))
me.polygons.foreach_set("material_index",fl);me.polygons.foreach_set("use_smooth",np.ones(len(fl),bool))
# seams on region borders, then smart project
bpy.ops.object.mode_set(mode="EDIT");bpy.ops.mesh.select_all(action="SELECT");bpy.ops.uv.smart_project(angle_limit=math.radians(86),island_margin=0,area_weight=.3,correct_aspect=True,scale_to_bounds=False)
bpy.ops.uv.select_all(action="SELECT");bpy.ops.uv.average_islands_scale();bpy.ops.object.mode_set(mode="OBJECT")

def islands(me):
    f=arr(me.polygons,"vertices",3,np.int32);u=arr(me.uv_layers[0].data,"uv",2).reshape(-1,3,2);ed={}
    n=len(f);q=np.arange(n)
    def find(a):
        while q[a]!=a: q[a]=q[q[a]];a=q[a]
        return a
    adj=[]
    for i in range(n):
        for k in range(3):
            a,b=int(f[i,k]),int(f[i,(k+1)%3]);ua,ub=u[i,k],u[i,(k+1)%3];key=(min(a,b),max(a,b));w=(ua,ub) if a<b else (ub,ua)
            if key in ed:
                j,w2=ed[key];adj.append((i,j,key))
                if abs(w[0]-w2[0]).sum()+abs(w[1]-w2[1]).sum()<2e-6: q[find(i)]=find(j)
            else: ed[key]=(i,w)
    return np.unique([find(i) for i in range(n)],return_inverse=True)[1],adj
isl,adj=islands(me);A=np.array([(i,j) for i,j,_ in adj]);print("RAW ISLANDS",isl.max()+1)
for lim in(8,25,70,140):
    for _ in range(12):
        cnt=np.bincount(isl);small=cnt[isl]<lim
        if not small.any(): break
        votes={}
        for i,j in A:
            a,b=isl[i],isl[j]
            if a!=b:
                for p,r in((a,b),(b,a)):
                    if cnt[p]<lim: votes.setdefault(p,{});votes[p][r]=votes[p].get(r,0)+1
        new=isl.copy()
        for p,d in votes.items():
            r=max(d,key=lambda k:d[k]*(1 if cnt[k]>cnt[p] or (cnt[k]==cnt[p] and k>p) else .0))
            if cnt[r]>cnt[p] or (cnt[r]==cnt[p] and r>p): new[isl==p]=r
        if (new==isl).all(): break
        isl=np.unique(new,return_inverse=True)[1]
seam={k for i,j,k in adj if isl[i]!=isl[j]}
ev=np.sort(arr(me.edges,"vertices",2,np.int32),1);me.edges.foreach_set("use_seam",np.array([(int(a),int(b)) in seam for a,b in ev]));me.update()
bpy.ops.object.mode_set(mode="EDIT");bpy.ops.mesh.select_all(action="SELECT");bpy.ops.uv.unwrap(method="ANGLE_BASED",fill_holes=False,margin=0)
bpy.ops.uv.select_all(action="SELECT");bpy.ops.uv.average_islands_scale();bpy.ops.object.mode_set(mode="OBJECT")
isl,_=islands(me);k=isl.max()+1
uv=me.uv_layers[0];u=arr(uv.data,"uv",2);co=arr(me.vertices,"co",3);ctr=co[f].mean(1)
hf=np.repeat((ctr[:,2]>.832)&(abs(ctr[:,0])<.09),3);ff=np.repeat((ctr[:,2]>.84)&(ctr[:,1]<-.02)&(abs(ctr[:,0])<.055)&(ctr[:,2]<.93),3)
# islands must scale as a whole: use the island's mean face position
cnt=np.bincount(isl);zc=np.stack([np.bincount(isl,ctr[:,i])/cnt for i in range(3)],1)
sc=np.where((zc[:,2]>.832)&(abs(zc[:,0])<.09),1.7,1.0);sc=np.where((zc[:,2]>.84)&(zc[:,1]<-.025)&(zc[:,2]<.94)&(abs(zc[:,0])<.055),2.3,sc);sc=np.where(zc[:,2]<.44,.8,sc)
print("ISLANDS",k);u*=sc[np.repeat(isl,3)][:,None];uv.data.foreach_set("uv",u.astype(np.float32).ravel())
bpy.ops.object.mode_set(mode="EDIT");bpy.ops.mesh.select_all(action="SELECT");bpy.ops.uv.select_all(action="SELECT");bpy.ops.uv.pack_islands(rotate=True,scale=True,margin=.0022,margin_method="FRACTION",shape_method="CONCAVE");bpy.ops.object.mode_set(mode="OBJECT")
uv=me.uv_layers[0];u=arr(uv.data,"uv",2);a=u.reshape(-1,3,2);print("UV fill",(abs(np.cross(a[:,1]-a[:,0],a[:,2]-a[:,0]))/2).sum().round(3))
# ---- bake ----
s=bpy.context.scene;s.render.engine="CYCLES";s.cycles.samples=32;s.cycles.use_denoising=False
try:
    pr=bpy.context.preferences.addons["cycles"].preferences;pr.compute_device_type="METAL";pr.get_devices()
    for d in pr.devices: d.use=True
    s.cycles.device="GPU"
except Exception as ex: print("cpu",ex)
hm=bpy.data.materials.new("himat");hm.use_nodes=True;nt=hm.node_tree;nt.nodes.clear();hi.data.materials.clear();hi.data.materials.append(hm)
at=nt.nodes.new("ShaderNodeVertexColor");at.layer_name="Col";em=nt.nodes.new("ShaderNodeEmission");out=nt.nodes.new("ShaderNodeOutputMaterial");df=nt.nodes.new("ShaderNodeBsdfDiffuse");nt.links.new(at.outputs[0],em.inputs[0]);nt.links.new(em.outputs[0],out.inputs[0])
w=bpy.data.worlds.new("w");s.world=w;w.light_settings.distance=.05
SZ=2048;ims={}
for n in("col","nrm","ao"):
    im=bpy.data.images.new(n,SZ,SZ,float_buffer=False);im.colorspace_settings.name="Non-Color";ims[n]=im
for m in me.materials:
    m.use_nodes=True;t=m.node_tree.nodes.new("ShaderNodeTexImage");t.name="BAKE"
b=s.render.bake;b.use_selected_to_active=True;b.cage_extrusion=.0035;b.max_ray_distance=.009;b.margin=8
hi.select_set(True);lo.select_set(True);bpy.context.view_layer.objects.active=lo
s.view_settings.view_transform="Raw"
geo=nt.nodes.new("ShaderNodeNewGeometry");vm=nt.nodes.new("ShaderNodeVectorMath");vm.operation="ADD";vm.inputs[1].default_value=(.5,.5,0);nt.links.new(geo.outputs["Position"],vm.inputs[0])
im=bpy.data.images.new("pos",SZ,SZ,float_buffer=True);im.colorspace_settings.name="Non-Color";nt.links.new(vm.outputs[0],em.inputs[0])
for m in me.materials: m.node_tree.nodes["BAKE"].image=im;m.node_tree.nodes.active=m.node_tree.nodes["BAKE"]
s.cycles.samples=1;bpy.ops.object.bake(type="EMIT");q=np.empty(SZ*SZ*4,np.float32);im.pixels.foreach_get(q);np.save(bpy.path.abspath("//bake_pos.npy"),q.reshape(SZ,SZ,4)[::-1,:,:3]);nt.links.new(at.outputs[0],em.inputs[0]);s.cycles.samples=32
for n,ty in(("col","EMIT"),("nrm","NORMAL"),("ao","AO")):
    for m in me.materials: m.node_tree.nodes["BAKE"].image=ims[n];m.node_tree.nodes.active=m.node_tree.nodes["BAKE"]
    if ty=="AO": nt.links.new(df.outputs[0],out.inputs[0]);s.cycles.samples=96
    t=time.time();bpy.ops.object.bake(type=ty);ims[n].filepath_raw=bpy.path.abspath(f"//bake_{n}.png");ims[n].file_format="PNG";ims[n].save();print("BAKE",n,round(time.time()-t,1))
bpy.data.objects.remove(hi);bpy.ops.wm.save_as_mainfile(filepath=bpy.path.abspath("//w5.blend"))
