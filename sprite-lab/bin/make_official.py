"""make_official.py <id> : build chars/<id>/official_raw.png (8 cols x 9 rows of 192x208) from gen/<id>/off_*.jpg
Rows: idle(6) running-right(8) running-left(8, mirrored) waving(4) jumping(5) failed(8) waiting(6) running(6) review(6)
Env BG_THRESH (default 120 here) = blue-key threshold.  Figure scale: one factor S per character (idle height -> 190px)."""
import sys, os, numpy as np
from PIL import Image
from scipy import ndimage as ndi
cid = sys.argv[1]; G = f'gen/{cid}'; CW, CH = 192, 208
THR = int(os.environ.get('BG_THRESH', 120)); TARGET_H = 190; BASE_Y = 202; MAXW = 176

def load(name):
    rgb = np.array(Image.open(f'{G}/{name}.jpg').convert('RGB')).astype(int)
    d = rgb[..., 2] - np.maximum(rgb[..., 0], rgb[..., 1])
    bg = d > THR
    bg = ndi.binary_opening(bg, iterations=1)
    fg = ~bg
    fg = ndi.binary_opening(fg, iterations=2)
    lab, n = ndi.label(fg)
    if n > 1:
        sizes = ndi.sum(fg, lab, range(1, n + 1)); keep = np.argmax(sizes) + 1
        # keep components >= 2% of the largest (hands/hair strands), drop dust
        ok = [i + 1 for i, s in enumerate(sizes) if s >= 0.02 * sizes.max()]
        fg = np.isin(lab, ok)
    # edge colour fill: erode 2px, take nearest interior colour for the rim
    inner = ndi.binary_erosion(fg, iterations=3)
    idx = ndi.distance_transform_edt(~inner, return_distances=False, return_indices=True)
    rgb2 = rgb.astype(np.uint8)[idx[0], idx[1]]
    rgb2 = np.where(inner[..., None], rgb.astype(np.uint8), rgb2)
    return rgb2, fg

def bbox(m):
    ys, xs = np.where(m); return ys.min(), ys.max() + 1, xs.min(), xs.max() + 1

cache = {}
def frame(name):
    if name in cache: return cache[name]
    rgb, fg = load(name); y0, y1, x0, x1 = bbox(fg)
    cache[name] = (rgb[y0:y1, x0:x1], fg[y0:y1, x0:x1]); return cache[name]

_, fg0 = frame('off_idle_a'); S0 = TARGET_H / fg0.shape[0]

def cell(name, mirror=False):
    rgb, fg = frame(name); h, w = fg.shape
    S = min(S0, MAXW / w, (BASE_Y - 4) / h)
    nw, nh = max(1, round(w * S)), max(1, round(h * S))
    im = Image.fromarray(np.dstack([rgb, fg.astype(np.uint8) * 255])).convert('RGBA')
    # premultiplied-style box downscale: resize rgb and alpha separately
    r = Image.fromarray(rgb).resize((nw, nh), Image.BOX); a = Image.fromarray((fg * 255).astype(np.uint8)).resize((nw, nh), Image.BOX)
    arr = np.dstack([np.array(r), (np.array(a) >= 128).astype(np.uint8) * 255])
    if mirror: arr = arr[:, ::-1]
    out = np.zeros((CH, CW, 4), np.uint8)
    x = (CW - nw) // 2; y = BASE_Y - nh + 1
    out[max(y, 0):max(y, 0) + min(nh, CH), x:x + nw] = arr[: CH - max(y, 0)] if y >= 0 else arr[-y:]
    return out

R = [
 ['off_idle_a','off_idle_a','off_idle_a','off_idle_b','off_idle_a','off_idle_a'],
 ['off_run_0','off_run_1','off_run_2','off_run_3','off_run_0','off_run_1','off_run_2','off_run_3'],
 'MIRROR1',
 ['off_wave_0','off_wave_1','off_wave_0','off_wave_1'],
 ['off_jump_0','off_jump_1','off_jump_2','off_jump_3','off_jump_0'],
 ['off_fail_0','off_fail_1','off_fail_2','off_fail_3','off_fail_3','off_fail_2','off_fail_3','off_fail_3'],
 ['off_idle_a','off_idle_a','off_idle_b','off_idle_a','off_idle_a','off_idle_b'],
 ['off_run_0','off_run_1','off_run_2','off_run_3','off_run_1','off_run_3'],
 ['off_idle_b','off_wave_0','off_idle_a','off_wave_1','off_idle_a','off_idle_b'],
]
sheet = np.zeros((9 * CH, 8 * CW, 4), np.uint8)
for r, names in enumerate(R):
    mir = False
    if names == 'MIRROR1': names = R[1]; mir = True
    for c, n in enumerate(names):
        sheet[r*CH:(r+1)*CH, c*CW:(c+1)*CW] = cell(n, mirror=mir)
Image.fromarray(sheet).save(f'chars/{cid}/official_raw.png'); print('wrote', f'chars/{cid}/official_raw.png', 'S0', round(S0, 3))
