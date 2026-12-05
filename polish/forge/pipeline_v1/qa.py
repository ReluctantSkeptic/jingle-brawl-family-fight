#!/usr/bin/env python3
"""Style QA for Jingle Brawl duel frames (pipeline_v1). Pure numpy/scipy/PIL, no model.
Metrics on one RGBA frame of a standing guard pose, normalised to 170 px tall (LANCZOS) first:
  ring   share of the outer 2 px silhouette ring that is dark (L<70)   -> outline coverage
  thick  dark-outline thickness in px (dark px within 4 px of the edge / edge length)
  flat   share of interior pixels with strong luminance gradient (>28) -> lower = flatter cel shading
  colors distinct colours after 4-bit/channel quantisation (interior)   -> palette size
  spill  share of figure pixels with the magenta key hue (pink tint bleeding into hair/skin/clothes)
  w_rel  guard width / 170 (body-scale drift between sheets of one fighter)
Head:body and eye size are NOT measured here: pixel heuristics proved unreliable on guard poses (fists at the chin,
long hair, beards); they are checked on the face strip (qa_run.py) by eye and, when available, by a vision model.
usage: qa.py frame.png [...]  |  qa.py --sheet <duel_dir> id [...]   prints JSON lines"""
import json, sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

def load_sheet_idle(d, i, row="idle", j=0):
    m = json.load(open(f"{d}/{i}.json")); at = Image.open(f"{d}/{i}.webp").convert("RGBA"); f = m["directions"]["right"][row]["frames"][j]
    c = Image.new("RGBA", (max(256, f["ox"] + f["w"]), max(208, f["oy"] + f["h"]))); c.paste(at.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"]))
    return c

def norm(im, H=170):
    im = im.convert("RGBA"); im = im.crop(im.getbbox()); s = H / im.height
    return im.resize((max(1, round(im.width * s)), H), Image.LANCZOS)

def lum(a): return 0.299 * a[..., 0] + 0.587 * a[..., 1] + 0.114 * a[..., 2]

def measure(im):
    im = norm(im); a = np.asarray(im).astype(float); al = a[..., 3] > 128; L = lum(a)
    er = ndi.binary_erosion(al, iterations=1); edge = al & ~er; P = max(1, edge.sum())
    dist = ndi.distance_transform_edt(al)
    ring2 = al & (dist <= 2.0); dark = al & (L < 70)
    ring = (dark & ring2).sum() / max(1, ring2.sum())
    thick = (dark & (dist <= 4)).sum() / P
    inner = al & (dist > 4)
    g = np.hypot(*np.gradient(L)); flat = float((g[inner] > 28).mean()) if inner.any() else 0
    q = (a[..., :3][inner] // 16).astype(int); colors = len({tuple(c) for c in q})
    alpha = a[..., 3]; part = ((alpha > 10) & (alpha < 245)).sum() / P
    R, G, B = a[..., 0], a[..., 1], a[..., 2]
    mx = a[..., :3].max(-1); mn = a[..., :3].min(-1); sat = (mx - mn) / np.maximum(mx, 1)
    hue = np.where(mx == R, ((G - B) / np.maximum(mx - mn, 1)) % 6, np.where(mx == G, (B - R) / np.maximum(mx - mn, 1) + 2, (R - G) / np.maximum(mx - mn, 1) + 4)) / 6
    spill = float((al & (hue > 0.80) & (hue < 0.95) & (sat > 0.25) & (mx > 150)).sum() / max(1, al.sum()))   # magenta/purple key tint in hair/skin/clothes (maroon ~0.96 and red excluded)
    return dict(ring=round(float(ring), 3), thick=round(float(thick), 2), flat=round(flat, 3), colors=colors, spill=round(spill, 4), w_rel=round(im.width / 170, 3))

if __name__ == "__main__":
    if sys.argv[1] == "--sheet":
        d = sys.argv[2]
        for i in sys.argv[3:]: print(json.dumps({"id": i, **measure(load_sheet_idle(d, i))}))
    else:
        for p in sys.argv[1:]: print(json.dumps({"file": p, **measure(Image.open(p))}))
