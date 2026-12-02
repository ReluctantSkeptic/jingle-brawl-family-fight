#!/usr/bin/env python3
"""pack_duel.py <fighter_dir> <id> -> <fighter_dir>/out/<id>.webp + <id>.json  (Jingle Brawl duel atlas v2)
Same schema as game/public/img/duel/*.json: cell 256x208, pivot [128,203], strike windows, right + mirrored left,
trimmed frames shelf-packed with 2px gutters, identical frames deduped, tip=[max-x col, mean y of that col] on strike rows."""
import sys, os, json
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from moves import ROWS, STRIKE, MS
CW, CH = 256, 208; MAXW = 2048; GUT = 2
STRIKES = set(STRIKE)

def trim(im):
    a = np.array(im)[..., 3]; ys, xs = np.where(a > 0)
    return im.crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)), int(xs.min()), int(ys.min())

def tip_of(im, ox, oy):
    a = np.array(im)[..., 3] > 0; xs = np.where(a.any(0))[0]; xm = xs.max()
    ys = np.where(a[:, xm])[0]; return [ox + int(xm), oy + int(round(ys.mean()))]

def main(fd, cid):
    uniq = {}; order = []               # key -> (img, ox, oy)
    def add(key, im):
        if key not in uniq: uniq[key] = im; order.append(key)
    rows = {}
    for d in ('right', 'left'):
        rows[d] = {}
        for row, fr in ROWS.items():
            lst = []
            for st, i in fr:
                cell = Image.open(os.path.join(fd, 'frames', f'{st}_{i}.png')).convert('RGBA')
                if d == 'left': cell = cell.transpose(Image.FLIP_LEFT_RIGHT)
                key = (d, st, i); t, ox, oy = trim(cell); add(key, t)
                f = {'ox': ox, 'oy': oy, 'w': t.width, 'h': t.height, 'key': key}
                if row in STRIKES:
                    tp = tip_of(t, ox, oy)
                    if d == 'left':  # leading edge is the min-x column
                        a = np.array(t)[..., 3] > 0; xs = np.where(a.any(0))[0]; xm = xs.min()
                        tp = [ox + int(xm), oy + int(round(np.where(a[:, xm])[0].mean()))]
                    f['tip'] = tp
                lst.append(f)
            rows[d][row] = lst
    # shelf pack, tallest first
    keys = sorted(order, key=lambda k: -uniq[k].height); pos = {}; x = y = GUT; shelf = 0
    for k in keys:
        im = uniq[k]
        if x + im.width + GUT > MAXW: x = GUT; y += shelf + GUT; shelf = 0
        pos[k] = (x, y); x += im.width + GUT; shelf = max(shelf, im.height)
    H = y + shelf + GUT; W = max(pos[k][0] + uniq[k].width for k in keys) + GUT
    atlas = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    for k in keys: atlas.paste(uniq[k], pos[k])
    out = {'version': 2, 'cell': [CW, CH], 'pivot': [128, 203], 'strike': STRIKE, 'directions': {}}
    for d in ('right', 'left'):
        out['directions'][d] = {}
        for row, lst in rows[d].items():
            frames = []
            for f in lst:
                k = f.pop('key'); f['x'], f['y'] = pos[k]
                frames.append({kk: f[kk] for kk in ('ox', 'oy', 'w', 'h', 'tip', 'x', 'y') if kk in f})
            out['directions'][d][row] = {'frames': frames, 'ms': MS[row]}
    od = os.path.join(fd, 'out'); os.makedirs(od, exist_ok=True)
    atlas.save(os.path.join(od, cid + '.webp'), lossless=True, quality=100, method=6)
    json.dump(out, open(os.path.join(od, cid + '.json'), 'w'), separators=(',', ':'))
    print(od, atlas.size, len(keys), 'unique frames')

if __name__ == '__main__': main(sys.argv[1], sys.argv[2])
