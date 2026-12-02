import numpy as np, sys
from PIL import Image
from scipy import ndimage as ndi
def metrics(path):
    a=np.array(Image.open(path).convert('RGBA')).astype(int); m=a[...,3]>128
    ys,xs=np.where(m); y0,y1,x0,x1=ys.min(),ys.max(),xs.min(),xs.max(); H=y1-y0+1; W=x1-x0+1
    rgb=a[...,:3]; r,g,b=rgb[...,0],rgb[...,1],rgb[...,2]
    skin=m&(r>150)&(r>g+15)&(g>b)&(r-b>40)&(r<256)
    # face = largest skin component in top 60%
    sk=skin.copy(); sk[y0+int(H*0.6):]=False
    lab,n=ndi.label(ndi.binary_closing(sk,iterations=2)); 
    if n==0: return None
    sz=ndi.sum(sk,lab,range(1,n+1)); face=lab==(1+np.argmax(sz))
    fys,fxs=np.where(face); fh=fys.max()-fys.min()+1; fw=fxs.max()-fxs.min()+1
    # head height: top of bbox to bottom of face (chin)
    head=fys.max()-y0+1
    # eyes: dark or white blobs fully inside face hull (holes in the face mask)
    filled=ndi.binary_fill_holes(face); holes=filled&~face
    lab2,n2=ndi.label(holes); s2=ndi.sum(holes,lab2,range(1,n2+1)) if n2 else []
    feat=sorted([int(s) for s in s2 if s>=3],reverse=True)[:4]
    cols=len(np.unique(rgb[m].reshape(-1,3),axis=0))
    edge=m&~ndi.binary_erosion(m); outline=(rgb[edge].mean(1)<70).mean()
    # effective pixel size: mean run length of identical colour along rows inside sprite
    runs=[]; 
    for y in range(y0,y1+1,3):
        row=rgb[y,x0:x1+1]; mm=m[y,x0:x1+1]; 
        ch=np.any(row[1:]!=row[:-1],axis=1)|~mm[1:]
        idx=np.flatnonzero(ch); 
        if len(idx)>1: runs+=list(np.diff(idx))
    return dict(H=H,W=W,head=head,head_ratio=round(head/H,2),face_w=fw,face_h=fh,face_px=int(face.sum()+holes.sum()),eye_blobs=feat,colours=cols,outline_dark=round(float(outline),2),run=round(float(np.mean(runs)),2))
if __name__=='__main__':
    for p in sys.argv[1:]: print(p.split('/')[-1] if '/' in p else p, metrics(p))
