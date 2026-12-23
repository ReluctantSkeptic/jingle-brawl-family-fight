"""Neutralise Grandma St's taupe trousers to plain grey in processed Luna frames (pixels with low saturation 0.06-0.235, red/magenta hue, value 0.2-0.85 -> grey of the same value).
The mauve cardigan (sat ~0.4+), skin, hair and shoes are outside the window; the top 38% of each figure (head, hair) is never touched. usage: py st_grey.py <sheet_dir> [...]   (keeps processed_orig/)"""
import sys, shutil
from pathlib import Path
import numpy as np
from PIL import Image
for d in map(Path, sys.argv[1:]):
    p = d / "processed"; o = d / "processed_orig"
    if not o.exists(): shutil.copytree(p, o)
    n = 0
    for f in sorted(o.glob("*-[0-9]*.png")):
        a = np.asarray(Image.open(f).convert("RGBA")).astype(np.float32); rgb = a[..., :3] / 255; mx = rgb.max(-1); mn = rgb.min(-1); s = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1e-6), 0)
        r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]; redmax = (r >= g) & (r >= b); hue_ok = redmax & (np.abs(g - b) <= 0.5 * (mx - mn) + 0.02)   # hue within ~ -30..+30 deg of red
        al = a[..., 3] > 127; ys = np.nonzero(al.any(1))[0]; body = np.zeros(al.shape, bool); body[ys[0] + int(0.38 * (ys[-1] - ys[0])):] = True   # below the head (top 38% of the figure is never touched)
        m = (a[..., 3] > 0) & body & hue_ok & (s >= 0.06) & (s <= 0.235) & (mx >= 0.2) & (mx <= 0.85)
        v = (0.299 * r + 0.587 * g + 0.114 * b) * 255; out = a.copy(); out[..., 0][m] = v[m] * 0.98; out[..., 1][m] = v[m] * 0.99; out[..., 2][m] = v[m] * 1.03
        Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).save(p / f.name); n += int(m.sum())
    print(d, "recoloured px", n)
