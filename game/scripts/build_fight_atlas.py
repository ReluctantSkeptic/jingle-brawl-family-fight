#!/usr/bin/env python3
"""build_fight_atlas.py <char_id> <extended-atlas.png> <extended-atlas.json> [--pad 1]
Packs a hatch-pet *extended* atlas (8 cols x 15 rows of 256x208: rows 0-8 official, 9-14 jab/big-punch/kick/big-kick/special/hit)
into public/img/fight/<id>.webp (trimmed frames, shelf-packed, 2px gutters) + <id>.json (per-frame rect, offset in cell, strike tip,
per-row ms) and registers the id in public/img/fight/index.json."""
import sys, json
from pathlib import Path
import numpy as np
from PIL import Image

ROWNAMES = ['idle', 'runR', 'runL', 'wave', 'jump', 'fail', 'wait', 'run', 'review', 'lp', 'hp', 'lk', 'hk', 'sp', 'hit']
STRIKE = {'lp': [2, 3], 'hp': [3, 4], 'lk': [3, 3], 'hk': [4, 5], 'sp': [2, 3]}
OUT = Path(__file__).resolve().parent.parent / 'public/img/fight'

def main(cid, png, js):
    meta_in = json.load(open(js)); CW, CH = meta_in['cell']
    atlas = np.array(Image.open(png).convert('RGBA'))
    frames = []  # (row, i, crop, ox, oy, tip)
    rows = {}
    for r in meta_in['rows']:
        name = ROWNAMES[r['row']]; fl = []
        for i in range(r['frames']):
            cell = atlas[r['row']*CH:(r['row']+1)*CH, i*CW:(i+1)*CW]
            ys, xs = np.where(cell[..., 3] > 0)
            x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
            tip = None
            if name in STRIKE:
                cols = np.where((cell[..., 3] > 0).any(0))[0]; xm = cols.max()
                ys2 = np.where((cell[:, max(0, xm-5):xm+1, 3] > 0).any(1))[0]
                tip = [int(xm), float(ys2.mean())]
            fl.append({'ox': int(x0), 'oy': int(y0), 'w': int(x1-x0), 'h': int(y1-y0), 'tip': tip, '_img': cell[y0:y1, x0:x1]})
        rows[name] = {'frames': fl, 'ms': r.get('ms')}
    # shelf pack
    AW, G = 2048, 2; x = y = sh = 0
    for rn, rr in rows.items():
        for f in rr['frames']:
            if x + f['w'] + G > AW: x = 0; y += sh + G; sh = 0
            f['x'], f['y'] = x, y; x += f['w'] + G; sh = max(sh, f['h'])
    AH = y + sh + G
    out = Image.new('RGBA', (AW, AH), (0, 0, 0, 0))
    for rr in rows.values():
        for f in rr['frames']:
            out.paste(Image.fromarray(f.pop('_img')), (f['x'], f['y']))
            if f['tip'] is None: f.pop('tip')
    OUT.mkdir(parents=True, exist_ok=True)
    out.save(OUT / f'{cid}.webp', lossless=True, quality=100, method=6)
    meta = {'cell': [CW, CH], 'pivot': [CW // 2, meta_in['floor_y']], 'strike': STRIKE, 'rows': rows}
    json.dump(meta, open(OUT / f'{cid}.json', 'w'), separators=(',', ':'))
    idx_p = OUT / 'index.json'
    idx = json.load(open(idx_p)) if idx_p.exists() else {'chars': []}
    if cid not in idx['chars']: idx['chars'].append(cid)
    json.dump(idx, open(idx_p, 'w'))
    print(cid, out.size, (OUT / f'{cid}.webp').stat().st_size // 1024, 'KB')

if __name__ == '__main__': main(*sys.argv[1:4])
