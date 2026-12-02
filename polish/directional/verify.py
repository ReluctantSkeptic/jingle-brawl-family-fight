"""Checks after the directional-idle rebuild: exact left mirror, feet on the baseline,
every non-idle row's json untouched, and side-facing score per fighter."""
import sys,json,io,subprocess
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import numpy as np
from PIL import Image, ImageOps
from metrics import load, cell, crop, roster, sole
REPO=Path(__file__).resolve().parents[2]
def base(id):
    return json.loads(subprocess.run(['git','-C',str(REPO),'show',f'164a952:game/public/img/duel/{id}.json'],capture_output=True,check=True).stdout)
def upper_sym(im):
    a=np.asarray(im).astype(np.float32); m=a[...,3]>=128; ys,xs=np.nonzero(m)
    y0,y1=ys.min(),ys.max(); cut=y0+int((y1-y0)*0.55); mm=m[y0:cut]; cx=int(round(xs[ys<cut].mean()))
    half=min(cx,m.shape[1]-cx); l=mm[:,cx-half:cx]; r=mm[:,cx:cx+half][:,::-1]
    return float((l&r).sum()/max(1,(l|r).sum()))
bad=0
for id in roster():
    meta,atlas=load(id); W=meta['cell'][0]; R=meta['directions']['right']; L=meta['directions']['left']; B=base(id)
    for row in R:
        if row!='idle':
            for side in ('right','left'):
                o=[{k:f[k] for k in ('ox','oy','w','h','tip') if k in f} for f in B['directions'][side][row]['frames']]
                n=[{k:f[k] for k in ('ox','oy','w','h','tip') if k in f} for f in meta['directions'][side][row]['frames']]
                if o!=n or B['directions'][side][row]['ms']!=meta['directions'][side][row]['ms']: print(id,side,row,'CHANGED'); bad+=1
    assert meta['strike']==B['strike']
    for r,l in zip(R['idle']['frames'],L['idle']['frames'],strict=True):
        ea=ImageOps.mirror(crop(atlas,r)); la=crop(atlas,l)
        rgbd=np.abs(np.asarray(ea,float)-np.asarray(la,float))[np.asarray(la)[...,3]>=128][:,:3].mean()
        if ea.getchannel('A').tobytes()!=la.getchannel('A').tobytes() or rgbd>8 or l['ox']!=W-r['ox']-r['w'] or l['oy']!=r['oy']:
            print(id,'idle mirror mismatch'); bad+=1
        s=sole(np.asarray(cell(atlas,r,meta['cell']))[...,3])
        if s!=meta['pivot'][1]: print(id,'idle feet at',s); bad+=1
    syms=[upper_sym(cell(atlas,f,meta['cell'])) for f in R['idle']['frames']]
    runs=[upper_sym(cell(atlas,f,meta['cell'])) for f in R['run']['frames']]
    print(f"{id:11s} idle upper-symmetry {np.mean(syms):.2f} (run {np.mean(runs):.2f})")
print('PROBLEMS',bad)
