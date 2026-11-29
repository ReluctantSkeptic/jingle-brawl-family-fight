"""clean_official.py <in spritesheet.png> <out.png> [--cell 192x208]
Removes anti-alias / chroma fringe from an official 8x9 hatch-pet sheet WITHOUT re-gridding it:
  1. alpha is binarised at 128 (no semi-transparent edge pixels left)
  2. every pixel whose source alpha < 250 (the blended edge band, where the blue key bleeds in) takes the colour of its
     nearest fully-opaque interior pixel (distance-transform fill) -> blue / white / grey halos vanish
Interior shading is untouched, so the official look is preserved.
"""
import sys, numpy as np
from PIL import Image
from scipy import ndimage as ndi

def clean_cell(c):
    a = c[..., 3]
    solid = a >= 250
    if solid.sum() == 0: return c * 0
    idx = ndi.distance_transform_edt(~solid, return_distances=False, return_indices=True)
    rgb = c[..., :3][idx[0], idx[1]]
    out = np.zeros_like(c)
    keep = a >= 128
    out[keep, :3] = rgb[keep]; out[keep, 3] = 255
    # 3. despill: Ares has no blue in his palette, so any blue excess left in solid pixels (navy outline pixels) is key bleed
    o = out[..., :3].astype(int); mx = np.maximum(o[..., 0], o[..., 1])
    import os
    sp = keep & (o[..., 2] > mx + 6) & (os.environ.get('NO_DESPILL') != '1')
    o[..., 2] = np.where(sp, mx + 2, o[..., 2]); out[..., :3] = o.astype(np.uint8)
    return out

def main(src, dst, cw=192, ch=208):
    sh = np.array(Image.open(src).convert('RGBA')); out = np.zeros_like(sh)
    for r in range(sh.shape[0] // ch):
        for c in range(sh.shape[1] // cw):
            out[r*ch:(r+1)*ch, c*cw:(c+1)*cw] = clean_cell(sh[r*ch:(r+1)*ch, c*cw:(c+1)*cw])
    Image.fromarray(out).save(dst)

if __name__ == '__main__': main(sys.argv[1], sys.argv[2])
