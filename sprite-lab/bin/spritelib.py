"""spritelib: pixel-grid recovery / palette lock / anchoring helpers for the Jingle Brawl attack-row pipeline.
Roles of external tools:
  - unfake.js CLI (MIT)       : used to recover the native grid of canonical-base.png + cross-check the pitch finder
  - proper-pixel-art (MIT)    : cross-check of grid recovery
  - own comb/phase pitch finder (this file): per-image pitch+phase because gen images are 3:4 / 4:3 w/ ~9px pitch.
"""
import numpy as np, json
from PIL import Image
from scipy import ndimage as ndi

import os as _os
BG_THRESH = int(_os.environ.get('BG_THRESH', 60))  # b - max(r,g) above this => chroma-blue background

def bg_mask(rgb):
    a = rgb.astype(int)
    return (a[..., 2] - np.maximum(a[..., 0], a[..., 1])) > BG_THRESH

# ---------- colour ----------
def srgb2lab(rgb):
    a = np.asarray(rgb, float) / 255.0
    a = np.where(a > 0.04045, ((a + 0.055) / 1.055) ** 2.4, a / 12.92)
    M = np.array([[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]])
    xyz = a @ M.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    L = 116 * f[..., 1] - 16
    return np.stack([L, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)

class Palette:
    def __init__(self, colors):
        self.rgb = np.array(colors, np.uint8)
        self.lab = srgb2lab(self.rgb)
    def map(self, rgb):
        """rgb (...,3) -> palette index (...)"""
        lab = srgb2lab(rgb)
        d = ((lab[..., None, :] - self.lab) ** 2).sum(-1)
        return d.argmin(-1)
    def quant(self, rgb):
        return self.rgb[self.map(rgb)]

def kmeans_palette(rgb_pixels, k, seed=1, iters=40):
    lab = srgb2lab(rgb_pixels)
    rng = np.random.default_rng(seed)
    cent = [lab[rng.integers(len(lab))]]
    for _ in range(k - 1):
        d = np.min(((lab[:, None] - np.array(cent)[None]) ** 2).sum(-1), 1)
        cent.append(lab[rng.choice(len(lab), p=d / d.sum())])
    cent = np.array(cent)
    for _ in range(iters):
        lab_idx = ((lab[:, None] - cent[None]) ** 2).sum(-1).argmin(1)
        for j in range(k):
            m = lab_idx == j
            if m.any(): cent[j] = lab[m].mean(0)
    # report representative rgb = pixel median of cluster
    out = []
    lab_idx = ((lab[:, None] - cent[None]) ** 2).sum(-1).argmin(1)
    for j in range(k):
        m = lab_idx == j
        if m.any(): out.append(np.median(rgb_pixels[m], 0).astype(np.uint8))
    return np.array(out, np.uint8)

# ---------- pitch / phase ----------
def _profiles(rgb, mask_fig):
    a = rgb.astype(float)
    gx = np.abs(np.diff(a, axis=1)).sum(2); gy = np.abs(np.diff(a, axis=0)).sum(2)
    fx = mask_fig[:, 1:] | mask_fig[:, :-1]; fy = mask_fig[1:] | mask_fig[:-1]
    # only inside the figure bbox neighbourhood & drop the strong blue/figure silhouette edges (clip)
    gx = np.clip(gx, 0, 60) * fx; gy = np.clip(gy, 0, 60) * fy
    return gx.sum(0), gy.sum(1)

def _fold(g, p):
    x = np.arange(len(g)); ph = 2 * np.pi * x / p
    c = (g * np.cos(ph)).sum(); s = (g * np.sin(ph)).sum()
    return np.hypot(c, s) / max(g.sum(), 1e-9), np.arctan2(s, c)

def find_grid(rgb, lo=6.5, hi=11.5, step=0.01, prior=None, tol=0.02):
    """Return (px, py, ox, oy). Searches pitch per axis; if the best px/py are within 4% of each other
    (square-pixel generations, e.g. 3:4 / 4:3 canvases) both are tied to their joint best."""
    fig = ~ndi.binary_opening(bg_mask(rgb), iterations=2)
    fig = ndi.binary_dilation(fig, iterations=3)
    gx, gy = _profiles(rgb, fig)
    if prior is not None:   # batch prior (median pitch of images with the same canvas size): only refine within +-tol
        psx = np.arange(prior[0] * (1 - tol), prior[0] * (1 + tol), 0.005); psy = np.arange(prior[1] * (1 - tol), prior[1] * (1 + tol), 0.005)
        sx = np.array([_fold(gx, p)[0] for p in psx]); sy = np.array([_fold(gy, p)[0] for p in psy])
        px, py = psx[sx.argmax()], psy[sy.argmax()]
    else:
        ps = np.arange(lo, hi, step)
        sx = np.array([_fold(gx, p)[0] for p in ps]); sy = np.array([_fold(gy, p)[0] for p in ps])
        px, py = ps[sx.argmax()], ps[sy.argmax()]
        if abs(px - py) / max(px, py) < 0.04:
            j = (sx * sy).argmax(); px = py = ps[j]
    _, ax = _fold(gx, px); _, ay = _fold(gy, py)
    ox = (ax * px / (2 * np.pi) + 1) % px; oy = (ay * py / (2 * np.pi) + 1) % py
    return px, py, ox, oy, float(sx.max() * sy.max())

# ---------- sampling ----------
def sample_native(rgb, px_, py_, ox, oy, pal: Palette, cover=0.5):
    """Sample each pitch-sized cell: colour = palette index of median of centre pixels (non-bg); alpha = fg fraction."""
    H, W, _ = rgb.shape
    nx0 = int(np.floor(-ox / px_)); ny0 = int(np.floor(-oy / py_))
    ncols = int(np.ceil((W - ox) / px_)) - nx0; nrows = int(np.ceil((H - oy) / py_)) - ny0
    bg = bg_mask(rgb)
    out = np.zeros((nrows, ncols, 4), np.uint8)
    for r in range(nrows):
        y0 = oy + (ny0 + r) * py_; y1 = y0 + py_
        cy0 = int(round(y0 + 0.2 * py_)); cy1 = max(cy0 + 1, int(round(y1 - 0.2 * py_)))
        fy0 = max(0, int(round(y0))); fy1 = min(H, int(round(y1)))
        if fy1 <= 0 or fy0 >= H: continue
        for c in range(ncols):
            x0 = ox + (nx0 + c) * px_; x1 = x0 + px_
            fx0 = max(0, int(round(x0))); fx1 = min(W, int(round(x1)))
            if fx1 <= 0 or fx0 >= W: continue
            cell_bg = bg[fy0:fy1, fx0:fx1]
            if cell_bg.size == 0: continue
            if (1 - cell_bg.mean()) < cover: continue
            cx0 = int(round(x0 + 0.2 * px_)); cx1 = max(cx0 + 1, int(round(x1 - 0.2 * px_)))
            cc = rgb[max(cy0, 0):max(cy1, 1), max(cx0, 0):max(cx1, 1)]
            cb = bg[max(cy0, 0):max(cy1, 1), max(cx0, 0):max(cx1, 1)]
            px = cc[~cb]
            if len(px) == 0:
                px = rgb[fy0:fy1, fx0:fx1][~cell_bg]
            col = np.median(px, 0)
            out[r, c, :3] = col; out[r, c, 3] = 255
    # palette lock
    m = out[..., 3] > 0
    if m.any():
        out[m, :3] = pal.quant(out[m, :3])
    return out

def cleanup_native(img, min_comp=10):
    a = img[..., 3] > 0
    # fill 1-px alpha holes
    filled = ndi.binary_fill_holes(a)
    # remove tiny components (stray generator specks)
    lab, n = ndi.label(filled, structure=np.ones((3, 3)))
    if n:
        sizes = ndi.sum(filled, lab, range(1, n + 1))
        keep = np.isin(lab, [i + 1 for i, s in enumerate(sizes) if s >= min_comp])
    else:
        keep = filled
    # remove single-pixel spurs (opaque px with <=1 opaque 4-neighbours)
    nb = ndi.convolve(keep.astype(int), np.array([[0, 1, 0], [1, 0, 1], [0, 1, 0]]), mode='constant')
    keep &= ~((nb <= 1))
    out = img.copy()
    newly = keep & ~(img[..., 3] > 0)
    if newly.any():  # filled holes -> take nearest opaque colour
        idx = ndi.distance_transform_edt(~(img[..., 3] > 0), return_indices=True)[1]
        out[newly, :3] = img[idx[0][newly], idx[1][newly], :3]
    out[~keep] = 0
    out[keep, 3] = 255
    return out

def trim(img):
    ys, xs = np.where(img[..., 3] > 0)
    return img[ys.min():ys.max() + 1, xs.min():xs.max() + 1], (xs.min(), ys.min())

def _tone_class(rgb):
    """0 = other (hair, outline, eyes: never touched), 1 = skin, 2 = neutral grey (shirt/pants)."""
    r, g, b = [rgb[..., i].astype(int) for i in range(3)]
    cls = np.zeros(rgb.shape[:2], np.uint8)
    cls[(r > 195) & (g > 120) & (b < 150) & (r - b > 70)] = 1
    cls[(abs(r - g) < 9) & (abs(g - b) < 12) & (r > 70) & (r < 235)] = 2
    return cls

def despeckle_tones(img, iters=2):
    """Generator output dithers neighbouring shades of one flat tone (skin / shirt / pants). Majority-filter inside each tone
    class only (3x3, needs >=4 votes and own colour <=2 votes), so outlines, hair strands and eye detail are never touched."""
    out = img.copy()
    for _ in range(iters):
        cls = _tone_class(out[..., :3]); cls[out[..., 3] == 0] = 0
        H, W = cls.shape; new = out.copy()
        for y in range(1, H - 1):
            for x in range(1, W - 1):
                k = cls[y, x]
                if not k: continue
                blk = out[y-1:y+2, x-1:x+2, :3].reshape(9, 3); ck = cls[y-1:y+2, x-1:x+2].reshape(9)
                cand = blk[ck == k]
                cols, cnt = np.unique(cand, axis=0, return_counts=True)
                own = int(cnt[(cols == out[y, x, :3]).all(1)].sum())
                j = cnt.argmax()
                if cnt[j] >= 4 and own <= 2 and not (cols[j] == out[y, x, :3]).all():
                    new[y, x, :3] = cols[j]
        out = new
    return out
