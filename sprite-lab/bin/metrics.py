import sys, json, glob, numpy as np
from PIL import Image
sys.path.insert(0,'bin')
from make_attack_rows import hair_mask
out=sys.argv[1]
rows=[]
for mv in ['jab','big-punch','kick','big-kick','special','hit']:
    for f in sorted(glob.glob(f'{out}/frames/{mv}/*.png')):
        a=np.array(Image.open(f)); m=hair_mask(a[...,:3],a[...,3]); ys,xs=np.where(m)
        rows.append((mv,f[-6:-4],int(m.sum()),int(xs.max()-xs.min()+1),int(ys.max()-ys.min()+1)))
import statistics
areas=[r[2] for r in rows]; med=statistics.median(areas)
for r in rows: print(r, f'{r[2]/med:.2f}')
print('hair-area spread (std/median):', round(np.std(areas)/med,3))
