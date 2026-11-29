"""build_atlas.py --round roundN --official-clean scratch/official_clean.png --out DIR [--cell-w 256]
Packs: rows 0-8 = cleaned official rows (centred in the cell), rows 9-14 = jab, big-punch, kick, big-kick, special, hit.
Writes ares-extended-atlas-<cellw>.png/.webp + .json (cell size, row/frame counts, per-frame ms, floor line)."""
import argparse, json
from pathlib import Path
from PIL import Image
ap = argparse.ArgumentParser()
ap.add_argument('--round', required=True); ap.add_argument('--official-clean', required=True)
ap.add_argument('--out', required=True); ap.add_argument('--cell-w', type=int, default=256)
a = ap.parse_args()
CW, CH, COLS = a.cell_w, 208, 8
man = json.load(open(Path(a.round) / 'manifest.json'))['moves']
order = ['jab', 'big-punch', 'kick', 'big-kick', 'special', 'hit']
OFF = ['idle', 'running-right', 'running-left', 'waving', 'jumping', 'failed', 'waiting', 'running', 'review']
OFF_N = [6, 8, 8, 4, 5, 8, 6, 6, 6]
rows = len(OFF) + len(order)
atlas = Image.new('RGBA', (CW * COLS, CH * rows), (0, 0, 0, 0))
off = Image.open(a.official_clean).convert('RGBA')
meta = {'cell': [CW, CH], 'cols': COLS, 'floor_y': 203, 'rows': []}
for r, n in enumerate(OFF_N):
    for c in range(n):
        atlas.alpha_composite(off.crop((c*192, r*208, (c+1)*192, (r+1)*208)), (c*CW + (CW-192)//2, r*CH))
    meta['rows'].append({'row': r, 'name': OFF[r], 'frames': n, 'source': 'official (fringe-cleaned)'})
for i, mv in enumerate(order):
    r = len(OFF) + i; fr = man[mv]['frames']
    for c, f in enumerate(fr):
        im = Image.open(Path(a.round) / 'frames' / mv / f'{c:02d}.png').convert('RGBA')
        assert im.size == (CW, CH), (im.size, CW)
        atlas.alpha_composite(im, (c*CW, r*CH))
    meta['rows'].append({'row': r, 'name': mv, 'frames': len(fr), 'ms': [f['ms'] for f in fr], 'source': 'generated, grid-recovered, palette-locked'})
out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
atlas.save(out / f'ares-extended-atlas-{CW}.png'); atlas.save(out / f'ares-extended-atlas-{CW}.webp', lossless=True)
json.dump(meta, open(out / f'ares-extended-atlas-{CW}.json', 'w'), indent=1)
print(atlas.size)
