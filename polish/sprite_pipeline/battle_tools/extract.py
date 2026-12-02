#!/usr/bin/env python3
"""extract.py <fighter_dir> [strip ...]
raw/<strip>.jpg (guard + N poses, cyan bg) -> frames/<strip>_<i>.png  (256x208 RGBA cells, 1x, binary alpha)
One shared transform per fighter: scale = GUARD_H / height of the strip's own guard frame (frame 0), so every
strip is normalised to the same body size; feet on y=203 relative to the strip's floor line; rear-foot x anchor."""
import sys, os, glob, json
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
sys.path.insert(0, '/workspace/projects/jb-sprite-pipeline')
from make_sprite import key_background
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from moves import STRIPS
CW, CH, FLOOR = 256, 208, 203
GUARD_H = 190            # guard stance height in game px (shipped fighters: 188-200)
GUARD_CX = 118           # guard bbox centre x (shipped Yuriy duel idle: 58..180)

def components(rgb, n):
    fg, bg = key_background(rgb, 96.0)
    lab, k = ndi.label(fg)
    sizes = ndi.sum(fg, lab, range(1, k + 1))
    keep = [i + 1 for i in np.argsort(sizes)[::-1][:n]]
    # merge small detached bits (hands/feet split by key) into nearest kept comp by x-range
    objs = []
    for L in keep:
        ys, xs = np.where(lab == L); objs.append([L, xs.min(), xs.max(), ys.min(), ys.max()])
    objs.sort(key=lambda o: (o[1] + o[2]) / 2)
    masks = []
    for L, x0, x1, y0, y1 in objs:
        m = lab == L
        for j in range(1, k + 1):
            if j in keep or sizes[j - 1] < 40: continue
            ys, xs = np.where(lab == j); cx = xs.mean()
            if x0 - 10 <= cx <= x1 + 10: m |= lab == j
        masks.append(m)
    return masks, bg

def resize_rgba(rgb, mask, s):
    ys, xs = np.where(mask); x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
    a = mask[y0:y1, x0:x1].astype(float)[..., None]; c = rgb[y0:y1, x0:x1].astype(float)
    pm = np.dstack([c * a, a * 255]).clip(0, 255).astype(np.uint8)
    size = (max(1, round((x1 - x0) * s)), max(1, round((y1 - y0) * s)))
    r = np.array(Image.fromarray(pm, 'RGBA').resize(size, Image.LANCZOS)).astype(float)
    al = r[..., 3:4] / 255; col = np.where(al > 0, r[..., :3] / np.maximum(al, 1e-6), 0).clip(0, 255)
    return np.dstack([col.astype(np.uint8), ((r[..., 3] >= 128) * 255).astype(np.uint8)]), (x0, y0, x1, y1)

def rear_foot_x(alpha):
    ys, xs = np.where(alpha > 0); yb = ys.max(); low = ys >= yb - max(3, int(0.06 * (yb - ys.min())))
    return xs[low].min()

def extract(fd, strip):
    n = 1 + len(STRIPS[strip])
    rgb = np.array(Image.open(os.path.join(fd, 'raw', strip + '.jpg')).convert('RGB'))
    masks, bg = components(rgb, n)
    if len(masks) != n: raise SystemExit(f'{strip}: found {len(masks)} figures, expected {n}')
    gys, gxs = np.where(masks[0]); floor_raw = gys.max(); s = GUARD_H / (gys.max() - gys.min() + 1)
    out = []
    g_rf = None
    for i, m in enumerate(masks):
        spr, (x0, y0, x1, y1) = resize_rgba(rgb, m, s)
        al = spr[..., 3]
        lift = (floor_raw - (y1 - 1)) * s                       # >0 = airborne in the strip
        top = int(round(FLOOR - lift - spr.shape[0] + 1))
        if i == 0:
            left = int(round(GUARD_CX - spr.shape[1] / 2)); g_rf = left + rear_foot_x(al)
        elif lift < 6 and strip.rstrip('1234') in ('idle','lp','hp','lk','hk'):
            left = int(g_rf - rear_foot_x(al))
        else:                                                  # airborne: keep centre of mass over the guard's
            cx = np.where(al > 0)[1].mean(); left = int(round(GUARD_CX - cx))
        if left < 0 or left + spr.shape[1] > CW or top < 0:
            print(f'  clamp {strip}_{i}: left={left} w={spr.shape[1]} top={top}')
            left = min(max(left, 0), CW - spr.shape[1]); top = max(top, 0)
        cell = Image.new('RGBA', (CW, CH), (0, 0, 0, 0))
        # spill guard: background-coloured pixels -> transparent
        d = np.sqrt(((spr[..., :3].astype(float) - bg) ** 2).sum(-1)); spr[d < 77, 3] = 0
        im = Image.fromarray(spr, 'RGBA')
        if left < 0 or left + im.width > CW or top < 0:
            print(f'  warn {strip}_{i}: clipped (left={left}, w={im.width}, top={top})')
        cell.alpha_composite(im, (left, top)) if 0 <= left and left + im.width <= CW and top >= 0 else cell.paste(im, (left, top), im)
        os.makedirs(os.path.join(fd, 'frames'), exist_ok=True)
        cell.save(os.path.join(fd, 'frames', f'{strip}_{i}.png')); out.append(cell)
    return out

if __name__ == '__main__':
    fd = sys.argv[1]
    strips = sys.argv[2:] or sorted(os.path.basename(p)[:-4] for p in glob.glob(os.path.join(fd, 'raw', '*.jpg')))
    for s in strips: extract(fd, s); print('ok', s)
