"""Rebuild each fighter's duel idle row as a right-facing side stance.
Upper body (head, torso, guard arms) comes from the fighter's OWN side-facing run cel,
scaled to the idle's size and partly straightened; legs come from the fighter's own idle.
A 6-cel breathing loop bobs the upper body 0-2 px. Left = exact mirror. No new art."""
import sys,json,io,subprocess
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1])); sys.path.insert(0,str(Path(__file__).resolve().parent))
import numpy as np
from PIL import Image
from metrics import DUEL, load, cell, roster
from rebuild import append_mirrored_tiles, mirror_frame, tile, check_mirror_source
from hyb2 import hybrid, M, bbox
CFG=json.load(open(Path(__file__).with_name('idle_cfg.json')))
BOB=[0,0,1,2,2,1]
BASE='164a952'  # source sheets: the polished sheets prod runs; rebuilds always start from these
REPO=Path(__file__).resolve().parents[2]
SRC_BYTES={}
def load_src(id):
    blob=lambda p: subprocess.run(['git','-C',str(REPO),'show',f'{BASE}:game/public/img/duel/{id}.{p}'],capture_output=True,check=True).stdout
    meta=json.loads(blob('json')); SRC_BYTES[id]=blob('webp'); atlas=Image.open(io.BytesIO(SRC_BYTES[id])).convert('RGBA')
    return meta,atlas
def pick_frame(run, idle0, s, frac, lean=0.4):
    best=None
    for k,x in enumerate(run):
        hang=hybrid(x,idle0,s,frac,lean,diag=True)
        h=hybrid(x,idle0,s,frac,lean); m=M(h); ys,xs=np.nonzero(m)
        y0,y1=ys.min(),ys.max(); sy=int(y0+(y1-y0)*frac)
        uy,ux=np.nonzero(m[y0:sy]); cx=xs.mean()
        back=cx-ux.min()
        sc=hang*0.5+back
        if best is None or sc<best[0]: best=(sc,k)
    return best[1]
def build(id, write=True):
    c=CFG[id]; meta,atlas=load_src(id); r=meta['directions']['right']; l=meta['directions']['left']; C=meta['cell']
    run=[cell(atlas,f,C) for f in r['run']['frames']]; idle0=cell(atlas,r['idle']['frames'][0],C)
    k=c.get('frame'); k=pick_frame(run,idle0,c['s'],c['frac'],c.get('lean',0.4)) if k is None else k
    cels=[hybrid(run[k],idle0,c['s'],c['frac'],lean=c.get('lean',0.4),bob=b) for b in BOB]
    for im in cels:
        a=np.asarray(im); assert int(np.flatnonzero((a[...,3]>=128).sum(1)>=3)[-1])==int(np.flatnonzero((np.asarray(idle0)[...,3]>=128).sum(1)>=3)[-1]), 'feet moved'
    old_tiles={tile(f) for d in meta['directions'].values() for f in d['idle']['frames']}
    mt={}
    atlas2,frames=append_mirrored_tiles(atlas,cels,mt)
    n=len(r['idle']['frames']); assert n==6
    r['idle']['frames']=frames
    l['idle']['frames']=[{**mirror_frame(f,C[0]),**dict(zip(('x','y','w','h'),mt[tile(f)]))} for f in frames]
    if write:
        # Blank the replaced idle tiles that no other row still references.
        used={tile(f) for d in meta['directions'].values() for row in d.values() for f in row['frames']}
        for t in old_tiles-used:
            x,y,w,h=t; atlas2.paste((0,0,0,0),(x,y,x+w,y+h))
        budget=max(len(SRC_BYTES[id])*1.25,len(SRC_BYTES[id])+120_000)
        for q in (86,82,78,74):
            buf=io.BytesIO(); atlas2.save(buf,'WEBP',quality=q,method=4)
            if buf.tell()<=budget: break
        print(id,'q',q,len(SRC_BYTES[id]),'->',buf.tell())
        (DUEL/f'{id}.webp').write_bytes(buf.getvalue())
        (DUEL/f'{id}.json').write_text(json.dumps(meta,separators=(',',':'))+'\n')
    return k,cels
if __name__=='__main__':
    for id in sys.argv[1:] or roster():
        k,_=build(id); print(id,'run cel',k)
