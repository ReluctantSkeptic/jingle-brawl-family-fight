"""prep_char.py <id> [--official path] : per-character setup for the attack-row pipeline
  chars/<id>/palette.json   32-colour Lab-kmeans palette of the official sheet (opaque px)
  chars/<id>/official_clean.png   official 8x9 sheet without AA / chroma fringe (clean_official.py)
  chars/<id>/idle00.png, base.png   identity reference (idle frame 0, 5x nearest on #0000FF)
  chars/<id>/char.json   hair colours (top rows of the idle frames) used for head-size normalisation + airborne anchoring
"""
import sys, json, os
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from spritelib import kmeans_palette, Palette, srgb2lab
from clean_official import clean_cell, main as clean_main

cid = sys.argv[1]
src = sys.argv[2] if len(sys.argv) > 2 else f'pack/runs/{cid}/final/spritesheet.webp'
d = f'chars/{cid}'; os.makedirs(d, exist_ok=True)
Image.open(src).convert('RGBA').save(f'{d}/official_raw.png')
clean_main(f'{d}/official_raw.png', f'{d}/official_clean.png')
sh = np.array(Image.open(f'{d}/official_clean.png'))
px = sh[sh[..., 3] > 0][:, :3]
rng = np.random.default_rng(0); sub = px[rng.choice(len(px), min(len(px), 60000), replace=False)]
pal = kmeans_palette(sub, 32); json.dump(pal.tolist(), open(f'{d}/palette.json', 'w'))
P = Palette(pal)
idle = sh[0:208, 0:192]
Image.fromarray(idle).save(f'{d}/idle00.png')
bg = Image.new('RGBA', (192, 208), (0, 0, 255, 255)); bg.alpha_composite(Image.fromarray(idle))
bg.convert('RGB').resize((960, 1040), Image.NEAREST).save(f'{d}/base.png')
# hair colours: palette colours of the top 15% of the figure in the 6 idle frames
cnt = np.zeros(len(pal)); allc = np.zeros(len(pal))
for i in range(6):
    c = sh[0:208, i*192:(i+1)*192]; ys, xs = np.where(c[..., 3] > 0)
    y0, y1 = ys.min(), ys.max(); band = (c[..., 3] > 0); band[:y0 + int(0.15 * (y1 - y0))] |= False
    top = np.zeros_like(band); top[y0:y0 + int(0.15 * (y1 - y0))] = True
    m = band & top; idx = P.map(c[m][:, :3]); cnt += np.bincount(idx, minlength=len(pal))
    a = band; allc += np.bincount(P.map(c[a][:, :3]), minlength=len(pal))
L = srgb2lab(pal)[:, 0]
hair = [i for i in range(len(pal)) if cnt[i] >= 0.07 * cnt.sum() and L[i] > 14]
json.dump({'id': cid, 'hair_rgb': [pal[i].tolist() for i in hair], 'hair_idx_share': [float(cnt[i] / cnt.sum()) for i in hair]}, open(f'{d}/char.json', 'w'))
sw = Image.new('RGB', (40 * len(pal), 80)); 
for i, c in enumerate(pal): sw.paste(tuple(int(v) for v in c), (i * 40, 0, i * 40 + 40, 40))
for j, i in enumerate(hair): sw.paste(tuple(int(v) for v in pal[i]), (j * 40, 40, j * 40 + 40, 80))
sw.save(f'{d}/swatch.png'); print(cid, 'palette', len(pal), 'hair colours', len(hair), [pal[i].tolist() for i in hair])
