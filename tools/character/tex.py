# final textures: AO folded into colour (warm occlusion on skin = cheap subsurface), normals cleaned
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
L=lambda n:np.asarray(Image.open(f"bake_{n}.png").convert("RGB")).astype(np.float32)/255
c,n,a=L("col"),L("nrm"),L("ao")[...,:1]
m=c.sum(2)>0
P=np.load("bake_pos.npy")-np.array([.5,.5,0]);x,y,z=P[...,0],P[...,1],P[...,2]
CR,NV=np.array([0xF0,0xE8,0xD8])/255,np.array([0x2C,0x40,0x72])/255
isc=np.abs(c-CR).sum(2);isn=np.abs(c-NV).sum(2);cloth=m&((isc<.12)|(isn<.12)|((c[...,2]>.40)&(c[...,0]<.95)&(np.abs((c-NV)@(CR-NV)/((CR-NV)@(CR-NV))-.5)<.5)&(c[...,0]-c[...,2]<.12)))
def paint(mask,d):                                   # d: signed distance to the border, navy where > 0
    k=np.clip(d/.0007+.5,0,1)[...,None];c[mask]=(CR*(1-k)+NV*k)[mask]
st=np.load("strip.npz");lo,hi=np.polyval(st["lo"],z),np.polyval(st["hi"],z)
paint(cloth&(y<-.035)&(z<.747)&(np.abs(x)<.045)&(z>.4585),np.minimum(x-lo,hi-x))
near=ndi.binary_dilation(m&(isn<.12),iterations=7)
for s in(-1,1):
    w=cloth&(x*s>.10)&(z<.68);q=np.load('trim.npz')['p'];q=q[(q[:,0]*s>.10)&(q[:,2]<.68)];n0=len(q)
    for _ in range(6):
        A=np.c_[q[:,0],q[:,1],np.ones(len(q))];k,*_=np.linalg.lstsq(A,q[:,2],rcond=None);r=np.abs(A@k-q[:,2]);q=q[r<max(.0025,np.percentile(r,80))]
    d=k[0]*x+k[1]*y+k[2]-z;print("trim",s,n0,len(q),k.round(3));paint(w&(np.abs(d)<.007)&near,d)
a=ndi.gaussian_filter(a,(1.2,1.2,0));a=np.clip(a/np.percentile(a[m],85),0,1)
rg=c[...,0]/np.maximum(c[...,1],1e-3);skin=((rg>1.15)&(rg<1.75)&(c[...,0]>.6)&(c[...,2]<.65))[...,None]
t=np.where(skin,np.array([.80,.54,.46]),np.array([.36,.34,.38]));occ=(1-a)**1.1
out=c*(1-occ*(1-t))
i=ndi.distance_transform_edt(~m,return_distances=False,return_indices=True);out=out[i[0],i[1]]
v=n*2-1;bad=(v[...,2]<.62);bad=ndi.binary_dilation(bad,iterations=2);w=ndi.gaussian_filter(bad.astype(np.float32),1.5)[...,None];w=np.clip(w*1.6,0,1)
v=v*(1-w)+np.array([0,0,1])*w;v=np.where(m[...,None],v,np.array([0,0,1]));v/=np.linalg.norm(v,axis=2,keepdims=True)
Image.fromarray((out.clip(0,1)*255+.5).astype(np.uint8)).save("t_col.png");Image.fromarray(((v*.5+.5).clip(0,1)*255+.5).astype(np.uint8)).save("t_nrm.png");print("bad normal texels",round(float(bad[m].mean()),4))
