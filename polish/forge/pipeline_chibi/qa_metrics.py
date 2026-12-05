"""chibi QA metrics on one 256x208 guard cell (right-facing idle frame 0)."""
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
def measure(cell):
    a=np.asarray(cell.convert('RGBA')); al=a[...,3]>127; rgb=a[...,:3].astype(int)
    ys,xs=np.where(al); h=ys.max()-ys.min()+1; w=xs.max()-xs.min()+1
    p=al[:,1:]&al[:,:-1]; eqx=(np.abs(np.diff(rgb,axis=1)).sum(-1)==0)&p
    grid2=float(eqx[:,0::2].sum()/max(1,p[:,0::2].sum()))      # 1.0 = exact 2x2 pixel blocks
    n=a[0::2,0::2]; nal=n[...,3]>127; nrgb=n[...,:3].astype(int)
    edge=nal&~ndi.binary_erosion(nal)
    L=0.299*nrgb[...,0]+0.587*nrgb[...,1]+0.114*nrgb[...,2]
    ring=float((L[edge]<95).mean())
    cols=len(np.unique(rgb[al],axis=0))
    top=float(al[ys.min():ys.min()+h//2].sum()/al.sum())
    semi=float(((a[...,3]>0)&(a[...,3]<255)).sum())
    return dict(h=int(h),w=int(w),w_h=round(w/h,3),grid2=round(grid2,3),ring=round(ring,3),colors=cols,top_mass=round(top,3),semi_alpha=int(semi))
