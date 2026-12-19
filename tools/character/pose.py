# blender -b FILE --python pose.py -- outprefix [poses] : render rig test poses with the site's IK conventions
import bpy,sys,math,numpy as np
from mathutils import Vector as V,Quaternion as Q,Matrix as M
a=sys.argv[sys.argv.index("--")+1:];out=a[0];want=a[1].split(",") if len(a)>1 else None
A=bpy.data.objects["rig"];S=1.85
T=lambda x,y,z:V((x,-z,y)).normalized()           # three (his left, up, facing) -> blender
# per side: upper arm dir, forearm dir, fingers dir, palm normal
REST=((.28,-1,0),(.12,-1,.12),(0,-1,.05),(-1,0,0))
P={
 "rest":(REST,REST),
 "raise":(((.75,.62,.25),(-.35,.72,.45),(-.3,.9,.3),(-.5,-.1,.85)),((.5,-.85,.15),(.8,-.35,.45),(.85,-.3,.4),(.1,.6,.75))),  # the user's failing pose, left arm up
 "heart":(((.55,.95,.0),(-.8,.35,.1),(-.8,-.5,0),(.2,-1,0)),((.55,.95,0),(-.8,.35,.1),(-.8,-.5,0),(.2,-1,0))),
 "present":(((.75,-.55,.3),(.85,.15,.5),(.9,.1,.4),(.1,.75,.65)),((.35,-.9,.25),(-.1,.15,1),(-.2,.1,1),(0,1,.1))),
 "point":(((.85,-.15,.45),(.97,.2,.15),(.97,.15,.1),(.1,-.45,.9)),((.35,-.95,.1),(-.3,-.1,.9),(-.5,.1,.8),(-.6,.6,.2))),
 "orb":(((.6,-.6,.5),(.3,.85,.4),(.35,.2,.9),(0,1,-.2)),((.5,-.85,.2),(.7,-.45,.55),(.9,-.2,.4),(0,.5,.85))),
}
B=A.data.bones
def basis(d,n):
    y=d.normalized();z=(n-y*n.dot(y)).normalized();x=y.cross(z);return M((x,y,z)).transposed().to_quaternion()
def setpose(p):
    for b in A.pose.bones: b.rotation_mode="QUATERNION";b.rotation_quaternion=(1,0,0,0)
    cur={}
    def drive(n,d):  # d: rotation applied on top of rest, armature space
        b=B[n];par=b.parent;pd=Q()
        while par is not None:
            if par.name in cur: pd=cur[par.name];break
            par=par.parent
        r=b.matrix_local.to_quaternion();A.pose.bones[n].rotation_quaternion=r.inverted()@pd.inverted()@d@r;cur[n]=d
    for s,x,q in(("L",1,p[0]),("R",-1,p[1])):
        u,f,h,pl=[T(v[0]*x,v[1],v[2]) for v in q]
        hd=lambda n:B[n].head_local
        ru=(hd("forearm"+s)-hd("upperArm"+s)).normalized();rf=(hd("hand"+s)-hd("forearm"+s)).normalized();rh=(hd("fingers"+s)-hd("hand"+s)).normalized();rp=V((-x,0,0))
        el=math.acos(max(-1,min(1,ru.dot(u))))
        new="humerus"+s in B
        if new:
            k=max(0,el-math.radians(35))*.38;drive("clav"+s,Q(ru.cross(u).normalized(),k))
            sw=ru.rotation_difference(u);drive("upperArm"+s,sw)
            hr=ru.cross(rf).normalized();h1=u.cross(f);h0=sw@hr
            if h1.length>.05:
                h1.normalize();ht=math.atan2(h0.cross(h1).dot(u),h0.dot(h1))
            else: ht=0
            be_=u.angle(f);ht*=max(0,min(1,(math.degrees(be_)-8)/30))
            hq=Q(u,ht)@sw;drive("humerus"+s,hq);fq=(hq@rf).rotation_difference(f)@hq;drive("forearm"+s,fq)
        else: drive("upperArm"+s,ru.rotation_difference(u));fq=rf.rotation_difference(f);ht=0
        a0=fq@rp;a0=(a0-f*a0.dot(f)).normalized();a1=(pl-f*pl.dot(f)).normalized();tw=math.atan2(a0.cross(a1).dot(f),a0.dot(a1))
        if new: drive("twistA"+s,Q(f,tw*.45)@fq);drive("twistB"+s,Q(f,tw*.88)@fq)
        else: drive("forearm"+s,Q(f,tw*.5)@fq)
        drive("hand"+s,basis(h,pl)@basis(rh,rp).inverted())
        sh=bpy.data.objects["sleeves"].data.shape_keys if "sleeves" in bpy.data.objects else None;sk=bpy.data.objects["skin"].data.shape_keys
        be=math.degrees(u.angle(f));el=math.degrees(el);ss=lambda t:(lambda t:t*t*(3-2*t))(max(0,min(1,t)))
        for kk in(sh,sk):
            if kk:
                for n,v in(("raise"+s,ss((el-25)/75)),("bend"+s,ss(be/100))):
                    if n in kk.key_blocks: kk.key_blocks[n].value=v
        print(s,"turn",round(math.degrees(ht)),"elev",round(el),"bend",round(be),"twist",round(math.degrees(tw)))
sc=bpy.context.scene;sc.render.engine="BLENDER_EEVEE";sc.eevee.taa_render_samples=16
w=bpy.data.worlds.new("W");sc.world=w;w.use_nodes=True;w.node_tree.nodes["Background"].inputs[0].default_value=(.55,.6,.65,1);w.node_tree.nodes["Background"].inputs[1].default_value=.55
for loc,e in(((-2,-3,3.2),160),((2.5,-2,2),50),((0,3,3),80)):
    l=bpy.data.lights.new("l","AREA");l.energy=e;l.size=1.2;o=bpy.data.objects.new("l",l);sc.collection.objects.link(o);o.location=loc;o.rotation_euler=(V((0,0,1.2))-V(loc)).to_track_quat("-Z","Y").to_euler()
sc.view_settings.view_transform="Standard"
cam=bpy.data.cameras.new("c");co=bpy.data.objects.new("c",cam);sc.collection.objects.link(co);sc.camera=co
def shot(fn,at,frm,ang,res):
    cam.angle=math.radians(ang);co.location=frm;co.rotation_euler=(V(at)-V(frm)).to_track_quat("-Z","Y").to_euler();sc.render.resolution_x,sc.render.resolution_y=res;sc.render.filepath=fn;bpy.ops.render.render(write_still=True)
for n,p in P.items():
    if want and n not in want: continue
    print(n);setpose(p);bpy.context.view_layer.update()
    shot(f"{out}_{n}_0.png",(0,0,1.3),(0,-3.2,1.35),25,(620,620))
    shot(f"{out}_{n}_3.png",(0,0,1.3),(1.6,2.8,1.35),25,(620,620))
    e=A.pose.bones["forearmL"].head;d=V((.35,-1,.1)).normalized()
    shot(f"{out}_{n}_1.png",e,e+d*1.3,22,(620,620))
    h=A.pose.bones["handL"].head;shot(f"{out}_{n}_2.png",h,h+V((.1,-1,.15)).normalized()*1.3,17,(620,620))
