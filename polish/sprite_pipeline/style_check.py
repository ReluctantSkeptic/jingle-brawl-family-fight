#!/usr/bin/env python3
"""Compare new sprite cells against the ORIGINAL in-game sprites (refs/*.png = idle frame 0 of each
game/public/img/fight/<id>.webp). Prints each metric next to the originals' range and PASS/FAIL.

usage: style_check.py out/yuriy.png [more.png ...]
"""
import sys, glob, os
import numpy as np
from sprite_metrics import metrics
HERE = os.path.dirname(os.path.abspath(__file__))
refs = {os.path.basename(p)[:-4]: metrics(p) for p in sorted(glob.glob(os.path.join(HERE, 'refs', '*.png')))}
def band(k, f=lambda v: v):
    v = [f(m[k]) for m in refs.values() if m]; return round(float(np.percentile(v,10)),2), float(np.median(v)), max(v)
eye = lambda e: min(e[:2]) if len(e) >= 2 else 0
# rules: derived from the originals (min of the originals, with a little slack)
RULES = [
    ('height_px',  lambda m: m['H'],               lambda v: 188 <= v <= 198, 'H'),
    ('head_ratio', lambda m: m['head_ratio'],      lambda v: v >= 0.38,       'head_ratio'),
    ('eye_px',     lambda m: eye(m['eye_blobs']),  lambda v: v >= 80,         'eye_blobs'),
    ('face_px',    lambda m: m['face_px'],         lambda v: v >= 2300,       'face_px'),
    ('outline',    lambda m: m['outline_dark'],    lambda v: v >= 0.9,        'outline_dark'),
    ('pixel_run',  lambda m: m['run'],             lambda v: v <= 1.2,        'run'),
    ('colours',    lambda m: m['colours'],         lambda v: v >= 1500,       'colours'),
]
def check(p):
    m = metrics(p); ok = True; print(f'\n{p}')
    for name, get, rule, key in RULES:
        v = get(m); f = (eye if key == 'eye_blobs' else (lambda x: x))
        lo, med, hi = band(key, f); good = rule(v); ok &= good
        print(f'  {name:11s} {v!s:>8}   originals p10 {lo} / max {hi} (median {med:g})   {"PASS" if good else "FAIL"}')
    print('  =>', 'PASS - matches original style' if ok else 'FAIL - does not match originals')
    return ok
if __name__ == '__main__':
    res = [check(p) for p in sys.argv[1:]]; sys.exit(0 if all(res) else 1)
