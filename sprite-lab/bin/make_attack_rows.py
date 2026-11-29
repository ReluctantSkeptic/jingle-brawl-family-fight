#!/usr/bin/env python3
"""make_attack_rows.py  --  Jingle Brawl attack-row pipeline (roll-out-able to every hatch-pet character).

  python make_attack_rows.py build  --manifest round3/manifest.json --out round3 [--official pack/runs/ares/final/spritesheet.png]

manifest.json:
 { "palette": "palette.json",
   "moves": { "jab": {"frames":[{"file":"gen/r3/jab_00.jpg","anchor":"feet","dx":0,"lift":0,"ms":90}, ...]}, ...}}
Per frame:  chroma-key -> detect the generator's own pixel grid (pitch+phase) -> sample one colour per cell
            -> lock to the character palette -> clean specks/holes -> trim -> anchor (rear-foot x / floor y, or torso for airborne)
            -> render at a head-size-normalised integer-ish scale into a 192x208 cell (nearest neighbour, binary alpha).
"""
import sys, json, argparse, os
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, str(Path(__file__).parent))
from spritelib import *

DESPECKLE = False
NORM_POWER = 1.0   # 1 = full hair-area head-size correction (Ares); <1 damps a noisy hair measure
CELL_W, CELL_H = 192, 208   # CELL_W is overridden by --cell-w (256 = 'wide' attack cells)
FLOOR = 203          # official idle: lowest opaque row is y=202
HAIR_G, HAIR_B = 0.63, 0.30

HAIR_RGB = None        # per-character hair colours (palette-locked sprites => exact match); None = legacy Ares ratio test
ANCHOR_MASK = 'shirt'  # 'shirt' (Ares) or 'hair' (generic: airborne frames anchor on the hair centroid)

def hair_mask(rgb, alpha):
    if HAIR_RGB is not None:
        m = np.zeros(alpha.shape, bool)
        for c in HAIR_RGB: m |= (rgb == np.array(c, np.uint8)).all(-1)
        return m & (alpha > 0)
    r = rgb[..., 0].astype(float) + 1e-6
    return (alpha > 0) & (rgb[..., 0] > 60) & (rgb[..., 1] / r < HAIR_G) & (rgb[..., 2] / r < HAIR_B)

def shirt_mask(rgb, alpha):
    a = rgb.astype(int)
    mx = a.max(-1); mn = a.min(-1)
    return (alpha > 0) & (mx - mn < 14) & (mx > 135) & (mx < 215)

def calibrate(paths):
    """free pitch detection on every image, then the median per canvas size = batch prior (generator draws on a fixed internal grid)."""
    byshape = {}
    for p in paths:
        rgb = np.array(Image.open(p).convert('RGB'))
        px, py, *_ = find_grid(rgb)
        byshape.setdefault(rgb.shape[:2], []).append((px, py))
    return {k: (float(np.median([a for a, b in v])), float(np.median([b for a, b in v]))) for k, v in byshape.items()}

def load_frame(path, pal, priors=None):
    rgb = np.array(Image.open(path).convert('RGB'))
    px, py, ox, oy, sc = find_grid(rgb, prior=(priors or {}).get(rgb.shape[:2]))
    nat = sample_native(rgb, px, py, ox, oy, pal)
    nat = cleanup_native(nat)
    if DESPECKLE: nat = despeckle_tones(nat)
    sp, (x0, y0) = trim(nat)
    info = dict(pitch_x=round(float(px), 3), pitch_y=round(float(py), 3), score=round(sc, 5), native_wh=[int(sp.shape[1]), int(sp.shape[0])])
    info['cell_area'] = float(px * py)
    return sp, info

def frame_stats(sp):
    rgb, al = sp[..., :3], sp[..., 3]
    h, w = al.shape
    bottom = al[max(0, h - 8):]
    cols = np.where(bottom.any(0))[0]
    rear_x = cols.min() if len(cols) else 0
    sm = hair_mask(rgb, al) if ANCHOR_MASK == 'hair' else shirt_mask(rgb, al); ys, xs = np.where(sm)
    tx, ty = (xs.mean(), ys.mean()) if len(xs) else (w / 2, h / 2)
    return dict(hair=int(hair_mask(rgb, al).sum()), rear_x=float(rear_x), floor_y=float(h), tx=float(tx), ty=float(ty))

def render(sp, st, sy, aspect, anchor, ax, lift, dx, torso_out, W=None):
    W = W or CELL_W
    """nearest-neighbour render of a native sprite into a 192x208 cell.
    sy = out px per native row, aspect = native cell width/height. lift/dx/torso_out are in cell pixels."""
    sx = sy * aspect
    if anchor == 'feet':
        ay_n, ay, ax_n = st['floor_y'], FLOOR - lift, st['rear_x']
    else:  # torso anchored (airborne): torso centroid sits torso_out + lift above the floor
        ay_n, ay, ax_n = st['ty'], FLOOR - (torso_out + lift), st['tx']
    X = np.arange(W)[None, :]; Y = np.arange(CELL_H)[:, None]
    nx = np.floor(ax_n + (X - (ax + dx)) / sx).astype(int)
    ny = np.floor(ay_n + (Y - ay) / sy).astype(int)
    h, w = sp.shape[:2]
    ok = (nx >= 0) & (nx < w) & (ny >= 0) & (ny < h)
    out = sp[np.clip(ny, 0, h - 1), np.clip(nx, 0, w - 1)]
    out[~ok] = 0
    return out

def bbox(img):
    ys, xs = np.where(img[..., 3] > 0)
    return (xs.min(), ys.min(), xs.max(), ys.max()) if len(xs) else (0, 0, 0, 0)

def official_hair_area(sheet):
    cell = sheet[0:208, 0:192]
    return int(hair_mask(cell[..., :3], cell[..., 3] > 128).sum())

def build(args):
    man = json.load(open(args.manifest)); out = Path(args.out); out.mkdir(parents=True, exist_ok=True)
    pal = Palette(json.load(open(man.get('palette', 'palette.json'))))
    sheet = np.array(Image.open(args.official).convert('RGBA'))
    global HAIR_RGB, ANCHOR_MASK, NORM_POWER
    NORM_POWER = man.get('norm_power', 1.0); HAIR_RGB = man.get('hair_rgb'); ANCHOR_MASK = man.get('anchor_mask', 'shirt')
    A_off = official_hair_area(sheet)
    sprites, stats, infos = {}, {}, {}
    priors = calibrate([f['file'] for d in man['moves'].values() for f in d['frames']])
    for k, v in (man.get('pitch_priors') or {}).items():      # "HxW": [px, py]  (known generator canvases override the noisy median)
        h, w = map(int, k.split('x')); priors[(h, w)] = tuple(v)
    print('pitch priors per canvas (h,w):', priors)
    for mv, d in man['moves'].items():
        for i, f in enumerate(d['frames']):
            sp, info = load_frame(f['file'], pal, priors)
            sprites[(mv, i)] = sp; stats[(mv, i)] = frame_stats(sp); infos[(mv, i)] = info
    gen_area = {k: stats[k]['hair'] * infos[k]['cell_area'] for k in stats}      # hair area in generator pixels
    A_med = float(np.median(list(gen_area.values())))
    ref = man.get('ref_standing'); ref_key = tuple(ref)
    # cell px per generator px: the reference standing frame is scaled so its figure is exactly as tall as the official idle (198 px)
    g_base = 198.0 / (sprites[ref_key].shape[0] * infos[ref_key]['pitch_y'])
    A_ref = gen_area[ref_key]
    def py_of(k): return infos[k]['pitch_y']
    torso_gen = ((stats[ref_key]['floor_y'] - stats[ref_key]['ty']) * py_of(ref_key)) if ref_key else 40.0 / g_base
    torso_out = torso_gen * g_base
    report = dict(official_hair_px=A_off, gen_hair_area_median=A_med, g_base=g_base, torso_out_px=torso_out, frames={})
    shrunk = {}; lowered = {}
    for mv, d in man['moves'].items():
        sy_l, asp_l = [], []
        for i, f in enumerate(d['frames']):
            k = (mv, i)
            r = float(np.clip((A_ref / max(gen_area[k], 1)) ** (0.5 * NORM_POWER), 0.75, 1.3))
            sy_l.append(g_base * r * infos[k]['pitch_y']); asp_l.append(infos[k]['pitch_x'] / infos[k]['pitch_y'])
        boxes = []
        for i, f in enumerate(d['frames']):
            safe_w = CELL_W - 6
            for _ in range(24):      # fit-to-cell: shrink a frame that cannot fit the cell (safe area (cell-6) x 200); torso-anchored frames lower their lift first
                im = render(sprites[(mv, i)], stats[(mv, i)], sy_l[i], asp_l[i], f.get('anchor', 'feet'), 300, f.get('lift', 0), f.get('dx', 0), torso_out, W=600)
                b = bbox(im); w = b[2] - b[0] + 1; h = b[3] - b[1] + 1
                fx = safe_w / w if w > safe_w else 1.0; fy = 200.0 / (FLOOR - b[1] + 0) if (f.get('anchor', 'feet') == 'feet' and FLOOR - b[1] > 200) else 1.0
                if f.get('anchor', 'feet') == 'torso' and b[1] < 2:
                    f['lift'] = int(f.get('lift', 0) - ((2 - b[1]) if b[1] > 0 else 12)); lowered[(mv, i)] = int(f['lift']); continue
                fac = min(fx, fy)
                if fac >= 0.999: break
                sy_l[i] *= fac * 0.995; shrunk[(mv, i)] = round(sy_l[i] / (g_base * infos[(mv, i)]['pitch_y']), 3)
            boxes.append(bbox(im))
        umin = min(b[0] for b in boxes); umax = max(b[2] for b in boxes)
        ax = 300 + CELL_W / 2 - (umin + umax) / 2 + d.get('shift', 0)   # pass 1 rendered at ax=300
        (out / 'frames' / mv).mkdir(parents=True, exist_ok=True); (out / 'native' / mv).mkdir(parents=True, exist_ok=True)
        for i, f in enumerate(d['frames']):
            k = (mv, i)
            im = render(sprites[k], stats[k], sy_l[i], asp_l[i], f.get('anchor', 'feet'), ax, f.get('lift', 0), f.get('dx', 0), torso_out)
            Image.fromarray(im).save(out / 'frames' / mv / f'{i:02d}.png')
            Image.fromarray(sprites[k]).save(out / 'native' / mv / f'{i:02d}.png')
            b = bbox(im)
            report['frames'][f'{mv}/{i:02d}'] = dict(head_norm_x_fit=shrunk.get(k), lift_used=lowered.get(k), scale_y=round(sy_l[i], 3), scale_x=round(sy_l[i] * asp_l[i], 3), bbox=[int(v) for v in b], **infos[k],
                hair=stats[k]['hair'], clipped=bool(b[0] <= 0 or b[2] >= CELL_W - 1 or b[1] <= 0 or b[3] >= CELL_H - 1), cell=[CELL_W, CELL_H],
                colors=int(len(np.unique(im[im[..., 3] > 0][:, :3], axis=0))))
    json.dump(report, open(out / 'report.json', 'w'), indent=1)
    print(json.dumps({k: v for k, v in report.items() if k != 'frames'}))
    print('clipped:', [k for k, v in report['frames'].items() if v['clipped']])

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); sub = ap.add_subparsers(dest='cmd')
    b = sub.add_parser('build'); b.add_argument('--manifest'); b.add_argument('--out'); b.add_argument('--official', default='pack/runs/ares/final/spritesheet.png'); b.add_argument('--cell-w', type=int, default=192); b.add_argument('--despeckle', action='store_true')
    a = ap.parse_args()
    if a.cmd == 'build':
        CELL_W = a.cell_w; DESPECKLE = a.despeckle
        build(a)
