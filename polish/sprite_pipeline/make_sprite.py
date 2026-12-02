#!/usr/bin/env python3
"""Photo-derived chibi render -> Jingle Brawl sprite cell, the SAME way the original fighters were made.

Mirrors Codex hatch-pet `extract_strip_frames.py` (key -> crop -> LANCZOS fit into 192x208 at 1x, centred)
plus the binary alpha the in-game atlases use. Deliberately does NOT palette-quantize and does NOT
downscale-then-nearest-upscale (those two steps were what destroyed the faces in rounds 1-2).

usage: make_sprite.py raw.png out.png [--threshold 96]
"""
import argparse, numpy as np
from PIL import Image
from scipy import ndimage as ndi

CELL_W, CELL_H = 192, 208          # game/hatch-pet cell
MAX_W, MAX_H = CELL_W - 10, CELL_H - 10   # hatch-pet fit_to_cell box (182 x 198)

def key_background(rgb, threshold):
    """Remove the chroma background. Background colour is sampled from the image border
    (image models rarely hit exact #00FFFF; ours came back ~#00C0FF)."""
    h, w, _ = rgb.shape
    border = np.concatenate([rgb[:6].reshape(-1, 3), rgb[-6:].reshape(-1, 3),
                             rgb[:, :6].reshape(-1, 3), rgb[:, -6:].reshape(-1, 3)]).astype(float)
    bg = np.median(border, 0)
    d = np.sqrt(((rgb.astype(float) - bg) ** 2).sum(-1))
    near = d <= threshold
    lab, _ = ndi.label(near)
    edge_labels = np.unique(np.concatenate([lab[0], lab[-1], lab[:, 0], lab[:, -1]]))
    bgmask = np.isin(lab, edge_labels[edge_labels > 0])
    # enclosed pockets (between arm and body) that are clearly background colour
    tight = d <= threshold * 0.6
    lab2, n2 = ndi.label(tight & ~bgmask)
    if n2:
        sizes = ndi.sum(tight, lab2, range(1, n2 + 1))
        bgmask |= np.isin(lab2, 1 + np.flatnonzero(sizes >= 30))
    fg = ~bgmask
    # keep the largest component(s) only (drop specks)
    lab3, n3 = ndi.label(fg)
    if n3 > 1:
        sizes = ndi.sum(fg, lab3, range(1, n3 + 1))
        fg = np.isin(lab3, 1 + np.flatnonzero(sizes >= sizes.max() * 0.02))
    # drop the JPEG/anti-alias fringe (background-tinted ring) so the dark outline is the true edge
    fg = ndi.binary_erosion(fg, iterations=max(1, round(min(h, w) / 512)))
    return fg, bg

def make(raw, out, threshold=96.0):
    im = Image.open(raw).convert('RGB'); rgb = np.array(im)
    fg, bg = key_background(rgb, threshold)
    ys, xs = np.where(fg)
    crop = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
    rgba = np.dstack([rgb, (fg * 255).astype(np.uint8)])
    spr = Image.fromarray(rgba, 'RGBA').crop(crop)
    scale = min(MAX_W / spr.width, MAX_H / spr.height, 1.0)
    size = (max(1, round(spr.width * scale)), max(1, round(spr.height * scale)))
    # premultiplied LANCZOS so the background colour cannot bleed into the outline
    p = np.array(spr).astype(float); a = p[..., 3:4] / 255
    pm = Image.fromarray(np.dstack([p[..., :3] * a, p[..., 3:]]).clip(0, 255).astype(np.uint8), 'RGBA')
    pm = np.array(pm.resize(size, Image.LANCZOS)).astype(float)
    al = pm[..., 3:4] / 255
    col = np.where(al > 0, pm[..., :3] / np.maximum(al, 1e-6), 0).clip(0, 255)
    alpha = (pm[..., 3] >= 128).astype(np.uint8) * 255      # in-game atlases use binary alpha
    # last guard: any surviving pixel that is still basically background colour (spill between spikes/arms)
    spill = np.sqrt(((col - bg) ** 2).sum(-1)) < threshold * 0.8
    alpha[spill] = 0
    small = Image.fromarray(np.dstack([col.astype(np.uint8), alpha]), 'RGBA')
    cell = Image.new('RGBA', (CELL_W, CELL_H), (0, 0, 0, 0))
    left = (CELL_W - small.width) // 2
    top = 203 - small.height + 1          # feet on y=203 (== hatch-pet centring for a 198-px sprite)
    cell.alpha_composite(small, (left, top))
    cell.save(out)
    return size

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('raw'); ap.add_argument('out')
    ap.add_argument('--threshold', type=float, default=96.0)
    a = ap.parse_args(); print(a.out, make(a.raw, a.out, a.threshold))
