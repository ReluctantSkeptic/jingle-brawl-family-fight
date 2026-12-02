import sys;from pathlib import Path; sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from metrics import load,cell,roster
import numpy as np
from scipy import ndimage
from PIL import Image
def M(im,t=128): return np.asarray(im)[...,3]>=t
def bbox(im):
    ys,xs=np.nonzero(M(im)); return xs.min(),ys.min(),xs.max(),ys.max()
def band_cx(im,y0,y1):
    m=M(im)[max(0,y0):y1]; ys,xs=np.nonzero(m); return xs.mean() if len(xs) else im.size[0]/2
def scaled(up,s):
    if abs(s-1)<1e-3: return up
    w,h=up.size; im=up.resize((round(w*s),round(h*s)),Image.LANCZOS)
    out=Image.new('RGBA',up.size); out.paste(im,((w-im.size[0])//2,h-im.size[1])); return out
def shear(im,k,yref):
    # x_src = x_dst + k*(yref - y)  -> moves rows above yref by -k*(yref-y)
    return im.transform(im.size,Image.AFFINE,(1,-k,k*yref,0,1,0),resample=Image.BICUBIC)
def hybrid(up,lo,s=1.0,frac=0.58,lean=0.4,overlap=8,bob=0,dx_extra=0,diag=False):
    up=scaled(up,s)
    ux0,uy0,ux1,uy1=bbox(up); lx0,ly0,lx1,ly1=bbox(lo)
    sy=int(ly0+(ly1-ly0)*frac); dy=ly0-uy0; usy=sy-dy
    # lean: head center vs waist center in upper
    hc=band_cx(up,uy0,uy0+int((usy-uy0)*0.35)); wc=band_cx(up,usy-12,usy)
    k=(hc-wc)/max(1,(usy-uy0))*(1-lean)   # remove (1-lean) of the lean
    if abs(k)>1e-3: up=shear(up,k,usy)
    dx=int(round(band_cx(lo,sy,sy+10)-band_cx(up,usy-10,usy)))+dx_extra
    up2=Image.new('RGBA',up.size); up2.paste(up,(dx,dy+bob),up)
    a_up=np.asarray(up2).astype(float); a_lo=np.asarray(lo).astype(float)
    H=a_up.shape[0]; yy=np.arange(H)[:,None]
    # legs only: rows from the split down; in the first 22 rows keep just the hip span
    # measured below it, so the old frontal pose's hands, elbows and hair never show.
    lm=a_lo[...,3]>=128
    ref=np.flatnonzero(lm[sy+22:sy+28].any(0))
    hx0,hx1=(ref.min()-3,ref.max()+3) if len(ref) else (0,a_lo.shape[1])
    xx=np.arange(a_lo.shape[1])[None,:]
    legs=(yy>=sy)&(((yy>=sy+22))|((xx>=hx0)&(xx<=hx1)))
    lo_a=a_lo[...,3]/255*legs
    # upper: full above sy; in [sy, sy+overlap] only on top of leg pixels, fading out
    fade=np.clip((sy+overlap-yy)/overlap,0,1)
    lom=(a_lo[...,3]>=128)&legs
    span=np.zeros(lom.shape,bool)
    for y in range(sy,min(H,sy+overlap)):
        xs=np.flatnonzero(lom[y])
        if len(xs): span[y,xs.min():xs.max()+1]=True
    keep=lom
    if diag:
        um=a_up[...,3]>=128
        hang=int((um[sy:sy+22]&~lom[sy:sy+22]).sum())
        return hang
    wu=np.where(yy<sy,1.0,fade*keep)
    # Arms that hang past the seam, outside the hip span, continue down instead of
    # being cut flat: keep upper pixels there that connect to the body above the seam.
    um=a_up[...,3]>=128
    outside=~((xx>=hx0)&(xx<=hx1))
    region=(um&(yy<sy))|(um&(yy>=sy)&(yy<sy+34)&outside)
    lab,_=ndimage.label(region)
    top=set(np.unique(lab[max(0,sy-3):sy][lab[max(0,sy-3):sy]>0]))
    arm=np.isin(lab,list(top))&(yy>=sy)
    wu=np.where(arm,1.0,wu)
    au=a_up[...,3]/255*wu
    A=au+lo_a*(1-au)
    rgb=(a_up[...,:3]*au[...,None]+a_lo[...,:3]*(lo_a*(1-au))[...,None])/np.maximum(A,1e-6)[...,None]
    out=np.zeros_like(a_up); out[...,:3]=rgb; out[...,3]=A*255
    out[out[...,3]<40]=0
    # Drop thin horizontal slivers the cut leaves near the seam (column runs <= 3 px).
    am=out[...,3]>0
    for x in range(am.shape[1]):
        col=am[:,x]; y=max(0,sy-8)
        while y<min(H,sy+overlap+2):
            if col[y]:
                y2=y
                while y2<H and col[y2]: y2+=1
                y1=y
                while y1>0 and col[y1-1]: y1-=1
                if y2-y1<=3: out[y1:y2,x]=0
                y=y2
            else: y+=1
    return Image.fromarray(out.clip(0,255).astype(np.uint8))
def parts(id):
    m,a=load(id);r=m['directions']['right'];C=m['cell']
    return m,a,[cell(a,f,C) for f in r['run']['frames']],[cell(a,f,C) for f in r['idle']['frames']]
