"""Fireside Den v5: rebuilt from first principles from Yuriy's original room photos.
- Source: cand_refine1.jpg (1:1 architectural recreation of Photo 1 + Photo 2 flames + Photo 3 hood wreath & kitchenette LEDs)
- Right 3-pane window raised to match left 3-pane window height (true floor-to-ceiling behind the Christmas tree)
- Dedicated 64-color cohesive 16-bit SNES/SF2 pixel palette tailored to the real room (pale ash-oak floor, light-gray concrete,
  warm oak slats, starry indigo winter night, festive holiday lights, orange + purple kitchenette LEDs)
- Clean glass-only window cutouts, cohesive starry winter night sky parallax layer, lifted animated wreath/stockings/fire,
  sleeping cat on the oak hearth bench, toy train, twinkling bulbs, and clean YF=218 floor parallax split.
"""
import json, math, random
from PIL import Image, ImageDraw
import numpy as np
from scipy import ndimage

GAME = "/workspace/projects/jb-polish-2p-2026-12-15/game"
W, H = 512, 270
M, MS = 16, 32
YF = 218
TRY = YF + 6  # toy train track row on the back edge of the pale hardwood floor

# 1. Load source and crop cleanly to 512x270 (M=16 on each side of 480x270 viewport)
src = Image.open("cand_refine1.jpg").convert("RGB")
src512 = src.resize((512, 288), Image.Resampling.LANCZOS).crop((0, 10, 512, 280))
R0 = np.asarray(src512).astype(int)
YY, XX = np.mgrid[0:H, 0:W]

# 2. Surgically raise the right 3-pane window top frame by 12 px so it matches the left 3-pane window's exact height!
R = R0.copy()
# Identify ONLY the warm golden star topper pixels (strictly r > b + 32 so neutral gray wall is NEVER kept!)
star_keep = np.zeros((H, W), bool)
for y in range(85, 101):
    for x in range(404, 421):
        # Above y=89, only the narrow top point of the star (x=410..416) exists; avoid old horizontal window trim
        if y < 89 and not (410 <= x <= 416):
            continue
        r, g, b = R0[y, x]
        if (r > b + 45 and r > 120 and g > 80) or (r > 210 and g > 175 and r > b + 30):
            star_keep[y, x] = True

frame_dark = np.array([14, 15, 18])
frame_mid = np.array([28, 30, 36])
trim_col = np.array([146, 134, 126])
sky_fill = np.array([18, 44, 98])

for x in range(381, 440):
    yt = int(round(73 + (x - 381) * (3.0 / 58.0)))
    R[yt - 1, x] = trim_col
    R[yt, x] = frame_mid
    R[yt + 1, x] = frame_dark
    R[yt + 2, x] = frame_dark
    for y in range(yt + 3, 92):
        if star_keep[y, x]:
            continue
        if x >= 433:
            R[y, x] = frame_dark if x <= 437 else frame_mid
        elif 389 <= x <= 390:
            R[y, x] = frame_dark
        else:
            R[y, x] = sky_fill

for y in range(75, 92):
    R[y, 440] = trim_col

# 3. Dedicated 64-color cohesive 16-bit SNES/SF2 pixel palette (46 room colors + 16 sky/holiday/LED/sprite accents)
q46 = Image.fromarray(R.astype(np.uint8)).quantize(colors=46, method=Image.Quantize.MEDIANCUT)
pal46 = np.array(q46.getpalette()[:46 * 3], dtype=int).reshape(-1, 3)

accents_hex = [
    "#0a1333",  # deep starry night sky top
    "#13265a",  # mid winter night sky
    "#203c7d",  # lower winter night sky
    "#476ba8",  # snowy pine mid blue
    "#8fb2db",  # snowy pine highlight
    "#dce8f8",  # crisp snow white-blue
    "#f6f2e8",  # warm snow / cuff white
    "#2a1610",  # crisp pixel outline dark brown
    "#e0393e",  # bright holiday red
    "#b31d2a",  # deep holiday red
    "#f2b632",  # bright gold / star / lights
    "#ff9a3c",  # cat orange / warm flame
    "#1f6b33",  # festive pine green
    "#7fd36b",  # bright holiday green bulb
    "#c84bff",  # kitchenette purple toe-kick LED bright
    "#8e2be2",  # kitchenette purple toe-kick LED glow
]
accents = np.array([[int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)] for h in accents_hex], dtype=int)

pal_list = [tuple(c) for c in pal46]
for c in accents:
    ct = tuple(int(v) for v in c)
    if all(np.sum((np.array(ct) - np.array(p)) ** 2) > 35 for p in pal_list):
        pal_list.append(ct)
pal = np.array(pal_list, dtype=int)
np.save("pal_v5.npy", pal)
print(f"Built dedicated v5 palette: {len(pal)} colors")

W_RGB = np.array([0.9, 1.77, 0.33])
def snap1(rgb):
    rgb = np.array(rgb, float)
    d = (((pal - rgb) ** 2) * W_RGB).sum(1)
    return tuple(int(v) for v in pal[d.argmin()])

def snap_arr(a):
    flat = a.reshape(-1, 3).astype(float)
    out = np.empty_like(flat, dtype=int)
    for i in range(0, len(flat), 8192):
        ch = flat[i:i + 8192]
        d = (((ch[:, None, :] - pal[None, :, :]) ** 2) * W_RGB).sum(2)
        out[i:i + 8192] = pal[d.argmin(1)]
    return out.reshape(a.shape)

def hexs(h):
    return snap1([int(h[1:3], 16), int(h[3:5], 16), int(h[5:7], 16)])

# Quantize room cleanly with subtle 2x2 Bayer dither on smooth surfaces only
bayer2 = np.array([[-3, 3], [1, -1]])
dith = np.tile(bayer2, (H // 2, W // 2))
luma = R.mean(2)
gx = np.abs(np.diff(luma, axis=1, prepend=luma[:, :1]))
gy = np.abs(np.diff(luma, axis=0, prepend=luma[:1, :]))
smooth = (gx + gy) < 10
R_dith = np.clip(R + (dith * smooth)[..., None], 0, 255)
Rq = snap_arr(R_dith)

# 4. Build spotless glass-only window cutout mask across ALL 3 windows
r0, g0, b0 = R[..., 0], R[..., 1], R[..., 2]
is_cool_glass = (b0 > r0 + 14) & (b0 > 38) & ((b0 - g0) > -18)
is_snow_glass = (b0 > r0 + 8) & (b0 > 95) & (g0 > 85)
cool = is_cool_glass | is_snow_glass

glass = np.zeros((H, W), bool)

# Window A: far-left window (x=13..31, full pane interior cleanly cut out)
for x in range(13, 32):
    yt = int(round(56 + (x - 13) * (13.0 / 19.0)))
    yb = int(round(175 - (x - 13) * (6.0 / 19.0)))
    glass[yt:yb, x] = True

# Window B: big left 3-pane back window (x=51..169, y=73..167)
# Exact vertical black mullions at x=92..94 and x=133..135; left garland hangs down x=46..58
for x in range(51, 170):
    if (92 <= x <= 94) or (133 <= x <= 135):
        continue
    yt = int(round(73 + (x - 51) * (4.0 / 118.0)))
    yb = 167
    if x >= 59:
        # Clean full glass pane (no leftover dark pine twigs!)
        glass[yt:yb, x] = True
    else:
        # Along x=51..58, keep warm/green garland opaque, cut out blue/dark glass
        is_garland = (r0[yt:yb, x] > b0[yt:yb, x] + 5) | (g0[yt:yb, x] > b0[yt:yb, x] + 5)
        glass[yt:yb, x] = ~is_garland

# Window C: tall floor-to-ceiling right 3-pane window (x=381..432, y=76..204)
for x in range(381, 433):
    if 389 <= x <= 390:
        continue
    yt = int(round(76 + (x - 381) * (3.0 / 58.0)))
    yb = 204
    for y in range(yt, yb):
        if star_keep[y, x]:
            continue
        rr, gg, bb = R[y, x]
        if (bb > rr + 16 and bb > 40) or (bb > rr + 10 and bb > 100 and gg > 85):
            glass[y, x] = True

# Remove tiny isolated specks (< 12 px) so blue ornaments on the tree stay opaque
lab_g, ng = ndimage.label(glass)
for i in range(1, ng + 1):
    if (lab_g == i).sum() < 12:
        glass[lab_g == i] = False

diag_g = Rq.copy()
diag_g[glass] = [255, 0, 220]
Image.fromarray(diag_g.astype(np.uint8)).resize((1024, 540), Image.Resampling.NEAREST).save("diag_glass_v5.png")

# 5. Paint cohesive 544x270 16-bit starry winter night sky & snowy pine yard layer (MS=32)
SW = W + MS
sky = np.zeros((H, SW, 3), dtype=int)
c_sky0 = hexs("#0a1333")
c_sky1 = hexs("#13265a")
c_sky2 = hexs("#203c7d")
c_hill = hexs("#476ba8")
c_snow1 = hexs("#8fb2db")
c_snow2 = hexs("#dce8f8")
c_pine_dk = hexs("#0a1333")
c_pine_md = hexs("#13265a")
c_pine_lt = hexs("#203c7d")

for y in range(H):
    if y < 96:
        c = c_sky0
    elif y < 128:
        c = c_sky1
    elif y < 160:
        c = c_sky2
    else:
        c = c_snow1
    sky[y, :] = c
for y in range(92, 100):
    for x in range(SW):
        if (x + y) % 2 == 0:
            sky[y, x] = c_sky1 if y >= 96 else c_sky0
for y in range(124, 132):
    for x in range(SW):
        if (x + y) % 2 == 0:
            sky[y, x] = c_sky2 if y >= 128 else c_sky1

# Twinkling pixel stars
rng_s = random.Random(2026)
for _ in range(200):
    sx = rng_s.randint(0, SW - 1)
    sy = rng_s.randint(35, 148)
    sky[sy, sx] = c_snow2 if rng_s.random() < 0.45 else c_snow1

# Crisp pixel moon centered cleanly in the middle pane of the left 3-pane window!
mxc, myc, mr = 130, 88, 7
c_m1, c_m2, c_m3 = hexs("#f6f2e8"), hexs("#dce8f8"), hexs("#8fb2db")
for y in range(myc - mr - 1, myc + mr + 2):
    for x in range(mxc - mr - 1, mxc + mr + 2):
        d = math.hypot(x - mxc, y - myc)
        if d <= mr:
            c = c_m1 if d < mr - 2 else c_m2
            if (x - mxc + 2) ** 2 + (y - myc - 1) ** 2 < 4 or (x - mxc - 2) ** 2 + (y - myc + 2) ** 2 < 3:
                c = c_m3
            sky[y, x] = c

# Gentle rolling snowy backyard hills
for x in range(SW):
    hy = int(157 + math.sin(x * 0.022) * 4 + math.cos(x * 0.055) * 2)
    sky[hy:hy + 4, x] = c_snow2
    sky[hy + 4:, x] = c_snow1
    for y in range(hy + 10, H):
        if (x * 3 + y) % 5 == 0:
            sky[y, x] = c_snow2

# Organic 16-bit snow-laden pine trees (irregular bough clusters, not rigid stripes)
def draw_snow_pine(cx, base_y, h, w, seed):
    rr = random.Random(seed)
    n_tiers = max(4, h // 11)
    for dy in range(h):
        y = base_y - h + dy
        if y < 0 or y >= H:
            continue
        t = dy / max(1, h - 1)
        tf = (dy * n_tiers) / max(1, h)
        tier_pos = tf - int(tf)
        jitter = rr.randint(-1, 1) if dy > 3 else 0
        hw = int(max(1, (t * 0.82 + 0.14) * w * (0.68 + 0.42 * tier_pos))) + jitter
        for dx in range(-hw, hw + 1):
            x = cx + dx
            if x < 0 or x >= SW:
                continue
            # Organic snow caps on upper part of each bough & right/left tips
            edge_dist = hw - abs(dx)
            snow_w = 0.34 if dx > 0 else 0.24
            if tier_pos < snow_w or (edge_dist <= 1 and tier_pos < 0.65):
                sky[y, x] = c_snow2 if (dx + dy + seed) % 3 != 0 else c_snow1
            elif tier_pos < snow_w + 0.18:
                sky[y, x] = c_hill
            else:
                sky[y, x] = c_pine_dk if dx < -hw // 4 else (c_pine_md if dx < hw // 3 else c_pine_lt)

# Distant pines
for idx, (cx, by, h, w) in enumerate([
    (28, 160, 52, 13), (78, 162, 58, 15), (122, 160, 44, 11), (168, 162, 56, 14),
    (225, 160, 50, 13), (392, 164, 58, 15), (438, 168, 64, 16), (482, 164, 54, 14), (522, 162, 50, 13),
]):
    draw_snow_pine(cx, by, h, w, 100 + idx)
# Closer tall hero pines visible through the windows
for idx, (cx, by, h, w) in enumerate([
    (48, 169, 78, 20), (184, 171, 82, 22), (414, 176, 80, 21), (458, 172, 74, 19),
]):
    draw_snow_pine(cx, by, h, w, 200 + idx)

Image.fromarray(sky.astype(np.uint8)).save("sky_layer_v5.png")

# 6. Lift animated wreath & 3 stockings cleanly off concrete hood/hearth with 2D polynomial background fill
wall = Rq.copy()
sprites = {}
pos = {}

def polyfit_bg(samp, deg, cx, cy, sx, sy):
    xs = (XX - cx) / sx
    ys = (YY - cy) / sy
    feats = [(xs ** i) * (ys ** j) for i in range(deg + 1) for j in range(deg + 1 - i)]
    A = np.stack(feats, -1)
    out = np.zeros(R.shape, float)
    for c in range(3):
        coef, _, _, _ = np.linalg.lstsq(A[samp], R[..., c][samp], rcond=None)
        out[..., c] = np.clip(A @ coef, 0, 255)
    return snap_arr(out)

WX0, WY0, WX1, WY1 = 313, 54, 365, 108
hood_box = (XX >= 299) & (XX <= 378) & (YY >= 48) & (YY <= 110)
w_cx, w_cy = 339.0, 81.0
dist_w = np.hypot(XX - w_cx, YY - w_cy)
pure_hood = hood_box & ((dist_w > 27.5) | (dist_w < 8.5))
bg_hood = polyfit_bg(pure_hood, 2, w_cx, w_cy, 40.0, 32.0)

diff_w = np.linalg.norm(R.astype(float) - bg_hood.astype(float), axis=2)
wm = (XX >= WX0) & (XX < WX1) & (YY >= WY0) & (YY < WY1) & (dist_w <= 27.5) & (diff_w > 20)
wm = ndimage.binary_closing(wm, iterations=1)
lab_w, nw = ndimage.label(wm)
if nw > 0:
    sizes = [int((lab_w == i).sum()) for i in range(1, nw + 1)]
    wm = lab_w == (np.argmax(sizes) + 1)

wm_fill = ndimage.binary_dilation(wm, iterations=1)
wall[wm_fill] = bg_hood[wm_fill]

def make_sprite(mask, x0, y0, x1, y1):
    a = np.zeros((y1 - y0, x1 - x0, 4), np.uint8)
    m = mask[y0:y1, x0:x1]
    a[..., :3] = Rq[y0:y1, x0:x1]
    a[..., 3] = m * 255
    return Image.fromarray(a, "RGBA")

sprites["wreath"] = make_sprite(wm, WX0, WY0, WX1, WY1)
pos["wreath"] = [WX0 - M, WY0]

hearth_box = (XX >= 176) & (XX <= 292) & (YY >= 191) & (YY <= 216)
r_s, g_s, b_s = R[..., 0], R[..., 1], R[..., 2]
sat_s = (R.max(2) - R.min(2)) / np.maximum(R.max(2), 1)
pure_hearth = hearth_box & (sat_s < 0.20) & (r_s > 95) & (r_s < 165) & (b_s > 80)
for sx0, sx1 in [(189, 213), (223, 247), (256, 279)]:
    pure_hearth &= ~((XX >= sx0) & (XX <= sx1) & (YY >= 186) & (YY <= 218))
bg_hearth = polyfit_bg(pure_hearth, 2, 234.0, 203.0, 55.0, 15.0)

stock_boxes = [
    (189, 187, 213, 218),
    (223, 186, 247, 217),
    (256, 184, 279, 216),
]
for k, (sx0, sy0, sx1, sy1) in enumerate(stock_boxes):
    box_m = (XX >= sx0) & (XX < sx1) & (YY >= sy0) & (YY < sy1)
    diff_s = np.linalg.norm(R.astype(float) - bg_hearth.astype(float), axis=2)
    is_green_garland = (g_s > r_s + 5) & (YY < 194)
    sm = box_m & (diff_s > 18) & ~is_green_garland
    lab_s, ns = ndimage.label(sm, structure=np.ones((3, 3)))
    if ns > 0:
        sizes = [int((lab_s == i).sum()) for i in range(1, ns + 1)]
        sm = lab_s == (np.argmax(sizes) + 1)
    sm = ndimage.binary_fill_holes(sm)
    sm_fill = ndimage.binary_dilation(sm, iterations=1) & (YY >= 191)
    wall[sm_fill] = bg_hearth[sm_fill]
    sprites[f"stock{k}"] = make_sprite(sm, sx0, sy0, sx1, sy1)
    pos[f"stock{k}"] = [sx0 - M, sy0]

sprites["stock3"] = Image.new("RGBA", (1, 1), (0, 0, 0, 0))
pos["stock3"] = [0, -10]

# 7. Twinkling string-light bulbs
mx = Rq.max(2)
mn = Rq.min(2)
Sat = np.where(mx > 0, (mx - mn) / np.maximum(mx, 1), 0)
Val = mx / 255.0
def rect_mask(x0, y0, x1, y1):
    m = np.zeros((H, W), bool)
    m[y0:y1, x0:x1] = True
    return m

bulbm = (Sat > 0.42) & (Val > 0.68) & ~glass
bulbm &= ~rect_mask(292, 138, 378, 174)
bulbm &= ~rect_mask(310, 52, 368, 110)
bulbm &= ~rect_mask(450, 0, 512, 270)
bulbm &= ~rect_mask(60, 0, 310, 110)     # exclude bare white ceiling/wall & top of slats
bulbm &= ~rect_mask(165, 100, 292, 174)  # exclude bare wood-slat wall
bulbm &= (YY < YF - 4)
lab_b, nb = ndimage.label(bulbm)
bulbs = []
for i, sl in enumerate(ndimage.find_objects(lab_b)):
    ys, xs = np.nonzero(lab_b[sl] == i + 1)
    if len(xs) < 1 or len(xs) > 10:
        continue
    cy = int(round(ys.mean())) + sl[0].start
    cx = int(round(xs.mean())) + sl[1].start
    c = Rq[cy, cx]
    bulbs.append([int(cx - M), int(cy), int(c[0]), int(c[1]), int(c[2])])

# 8. Fire: 4 crisp flickering frames lifted from the modern linear fireplace opening
FX0, FY0, FX1, FY1 = 300, 150, 370, 171
base_fire = wall[FY0:FY1, FX0:FX1].copy()
flame = (base_fire[..., 0] > 110) & (base_fire[..., 0] > base_fire[..., 2] + 55)
hot = np.array(hexs("#f6f2e8"))
gold = np.array(hexs("#f2b632"))
org = np.array(hexs("#ff9a3c"))
red = np.array(hexs("#b31d2a"))
fires = []
rng_f = random.Random(7)
for k in range(4):
    f = base_fire.copy()
    for yy, xx in zip(*np.nonzero(flame)):
        nn = math.sin(xx * 1.6 + k * 2.0) + math.sin(yy * 2.2 - k * 1.4 + xx * 0.35) + rng_f.uniform(-0.5, 0.5)
        if nn > 1.05:
            f[yy, xx] = hot
        elif nn > 0.35:
            f[yy, xx] = gold
        elif nn < -0.95:
            f[yy, xx] = red
    for yy, xx in zip(*np.nonzero(flame)):
        if yy > 0 and not flame[yy - 1, xx] and rng_f.random() < 0.32:
            f[yy - 1, xx] = org if rng_f.random() < 0.65 else red
    fires.append(Image.fromarray(f.astype(np.uint8)))
pos["fire"] = [FX0 - M, FY0]

# 9. Wall, Floor, and Low layers (YF = 218)
wallA = np.zeros((YF, W, 4), np.uint8)
wallA[..., :3] = wall[:YF]
wallA[..., 3] = 255
wallA[glass[:YF]] = 0

floor = wall[YF:].copy()

low = np.zeros((H - YF, W, 4), np.uint8)
low[..., :3] = wall[YF:]
lm = np.zeros((H, W), bool)
for y in range(YF, H):
    x_edge = int(round(59 - (y - YF) * (47.0 / 41.0)))
    if x_edge > 0:
        lm[y, :x_edge] = True
low[..., 3] = lm[YF:] * 255

rail = hexs("#5a4a3e")
tie = hexs("#2a1610")
for x in range(W):
    floor[TRY - YF, x] = rail
    if x % 4 == 0:
        floor[TRY - YF + 1, x] = tie

CATPOS = [212, 173]
ORN_POS = []

# 10. Animated sprites
KEY = {
    "s": "#dce8f8", "k": "#2a1610", "o": "#ff9a3c", "O": "#b31d2a", "w": "#f6f2e8",
    "p": "#e0393e", "g": "#7fd36b", "n": "#0a1333", "r": "#e0393e", "y": "#f2b632",
    "R": "#b31d2a", "G": "#1f6b33", "b": "#203c7d", "B": "#13265a", "z": "#f6f2e8",
    "m": "#8fb2db", "x": "#1f6b33", "c": "#8fb2db",
}
def art(rows):
    w = max(len(s) for s in rows)
    a = np.zeros((len(rows), w, 4), np.uint8)
    for y, s in enumerate(rows):
        for x, ch in enumerate(s):
            if ch in KEY:
                a[y, x, :3] = hexs(KEY[ch])
                a[y, x, 3] = 255
    return Image.fromarray(a, "RGBA")

CAT_SLEEP = [
    "......................",
    "...k...k..............",
    "..kok.kok.kkkkkk......",
    "..kooooookooooOOkk....",
    ".kooooooooOoooooOOk...",
    ".kokkookkooOooooooOk..",
    ".koooooooooooOooooOk..",
    ".kowwwwoooooooOoooOk..",
    "..kwwpwkoooooooooOkk..",
    "...kkkkooooooooooOkook",
    "....kkkkkkkkkkkkkkkkk.",
]
CAT_BREATH = [
    CAT_SLEEP[0],
    "...k...k..kkkkkk......",
    "..kok.kokkooooOOkk....",
    "..kooooookoooooOOOk...",
    ".kooooooooOooooooOk...",
    ".kokkookkooOooooooOk..",
    ".koooooooooooOooooOk..",
    ".kowwwwoooooooOoooOk..",
    "..kwwpwkoooooooooOkk..",
    "...kkkkooooooooooOkook",
    "....kkkkkkkkkkkkkkkkk.",
]
CAT_TWITCH = list(CAT_SLEEP)
CAT_TWITCH[1] = "........k............."
CAT_TWITCH[2] = "..kkk..kok.kkkkkk....."
CAT_AWAKE = [
    "..k....k..............",
    ".kok..kok.............",
    ".koookoook............",
    "kooooooook............",
    "kogkoogkok............",
    "koooppoooOk...........",
    ".kowwwwook.......k....",
    "..kwwwwoook.....kok...",
    "..kooooooookkkk.kok...",
    ".koooOoooOoooooOkok...",
    ".koooOoooOooooooOk....",
    ".koooooooooooooooOk...",
    ".kowwkooooooooowwOk...",
    "..kkk.kkkkkkkkkkkk....",
]
ZZZ = ["zzz", ".z.", "zzz"]
BANG = ["r", "r", "r", ".", "r"]
SLEIGH = [
    "...............................s.s...s.s.",
    "...............................ss....ss..",
    ".....s.....................s.s.ssssr.ssss",
    "....sss.......s.s..........ss..sss...sss.",
    "...sssss......ss.........ssss.sssssssss..",
    ".ssssssssss..ssss.......ssssssss.s.s..s..",
    "sssssssssssssssss.......s.s...s...s.s.s..",
    ".ssssssssssssss..ssssssssssssssssssssss..",
    "..s.........s............................",
    "yyyyyyyyyyyyyy...........................",
]
ENGINE = [
    "..kk............",
    "..kk......kkkk..",
    ".kkkk.....kcck..",
    "krrrrrrrrrkcck..",
    "krryrrryrrkrrk..",
    "kRRRRRRRRRkRRkk.",
    "kyyyyyyyyyyyyyyk",
    "kkkkkkkkkkkkkkkk",
    ".kmk..kmk..kmk..",
    "..k....k....k...",
]
ENGINE2 = [r for r in ENGINE[:8]] + [".kk...kk...kk...", "..m....m....m..."]
CAR1 = [
    "...r.......",
    "..rrr.ggg..",
    "kkkkkkkkkkk",
    "kgggggggggk",
    "kgyygggyygk",
    "kGGGGGGGGGk",
    "kkkkkkkkkkk",
    ".kmk...kmk.",
    "..k.....k..",
]
CAR2 = [s.replace("g", "b").replace("G", "B") for s in CAR1]
CAR2[1] = "..yyy.rrr.."
ORN = [".y.", "rrr", "rRr", ".r."]
ORNG = [".y.", "ggg", "gGg", ".g."]
ORNB = [".y.", "bbb", "bBb", ".b."]

for name, a in [
    ("cat0", CAT_SLEEP), ("cat1", CAT_BREATH), ("cat2", CAT_TWITCH), ("cat3", CAT_AWAKE),
    ("zzz", ZZZ), ("bang", BANG), ("sleigh", SLEIGH),
    ("eng0", ENGINE), ("eng1", ENGINE2), ("car1", CAR1), ("car2", CAR2),
    ("ornR", ORN), ("ornG", ORNG), ("ornB", ORNB),
]:
    sprites[name] = art(a)

def pile(seed, flip=False):
    im = Image.new("RGBA", (46, 22), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    specs = [
        (0, 8, 16, 14, "#b31d2a", "#f2b632"),
        (13, 4, 14, 18, "#1f6b33", "#e0393e"),
        (25, 10, 13, 12, "#203c7d", "#f6f2e8"),
        (35, 13, 11, 9, "#b31d2a", "#7fd36b"),
    ]
    for (x, y, w, h, c, rb) in specs:
        cc = hexs(c)
        dk = snap1(np.array(cc) * 0.62)
        rbc = hexs(rb)
        d.rectangle([x, y, x + w - 1, y + h - 1], fill=cc + (255,))
        d.rectangle([x, y + h - 3, x + w - 1, y + h - 1], fill=dk + (255,))
        d.line([(x + w // 2, y), (x + w // 2, y + h - 1)], fill=rbc + (255,))
        d.line([(x, y + h // 2 - 1), (x + w - 1, y + h // 2 - 1)], fill=rbc + (255,))
        d.point([(x + w // 2 - 1, y - 1), (x + w // 2 + 1, y - 1), (x + w // 2 - 2, y - 2), (x + w // 2 + 2, y - 2)], fill=rbc + (255,))
        d.rectangle([x, y, x + w - 1, y + h - 1], outline=hexs("#2a1610") + (255,))
    a = np.asarray(im).copy()
    m = a[..., 3] > 0
    a[m, :3] = snap_arr((a[m, :3].astype(float) * 0.80)).astype(np.uint8)
    im = Image.fromarray(a, "RGBA")
    return im.transpose(Image.FLIP_LEFT_RIGHT) if flip else im

sprites["fgL"] = pile(1)
sprites["fgR"] = pile(2, True)

# 11. Pack atlas & emit game assets + firesideAtlas.js
pieces = (
    [
        ("sky", Image.fromarray(sky.astype(np.uint8))),
        ("wall", Image.fromarray(wallA, "RGBA")),
        ("floor", Image.fromarray(floor.astype(np.uint8))),
        ("low", Image.fromarray(low, "RGBA")),
    ]
    + [(f"fire{i}", f) for i, f in enumerate(fires)]
    + list(sprites.items())
)
AW = 544
x = y = rowh = 0
rects = {}
place = []
for name, im in pieces:
    if x + im.width > AW:
        x = 0
        y += rowh + 1
        rowh = 0
    rects[name] = [x, y, im.width, im.height]
    place.append((name, im, x, y))
    x += im.width + 1
    rowh = max(rowh, im.height)

atlas = Image.new("RGBA", (AW, y + rowh), (0, 0, 0, 0))
for name, im, px, py in place:
    atlas.paste(im.convert("RGBA"), (px, py))

atlas.save(f"{GAME}/public/img/stages/fireside-v2.webp", lossless=True, method=6)
cols = set(map(tuple, np.asarray(atlas)[np.asarray(atlas)[..., 3] > 0][:, :3]))

still = Image.new("RGBA", (480, 270))
still.paste(Image.fromarray(sky.astype(np.uint8)).crop((MS, 0, MS + 480, 270)), (0, 0))
still.paste(Image.fromarray(floor.astype(np.uint8)).crop((M, 0, M + 480, H - YF)), (0, YF))
still.alpha_composite(Image.fromarray(wallA, "RGBA").crop((M, 0, M + 480, YF)), (0, 0))
still.alpha_composite(Image.fromarray(low, "RGBA").crop((M, 0, M + 480, H - YF)), (0, YF))
still.paste(fires[0], (FX0 - M, FY0))
for nm in ["wreath", "stock0", "stock1", "stock2", "stock3"]:
    still.alpha_composite(sprites[nm], tuple(pos[nm]))
still.alpha_composite(sprites["cat0"], (CATPOS[0], CATPOS[1] - sprites["cat0"].height))

still.convert("RGB").save(f"{GAME}/public/img/stages/fireside-v2-still.webp", lossless=True)
still.convert("RGB").save("still_v5.png")
still.convert("RGB").resize((960, 540), Image.Resampling.NEAREST).save("still_v5_2x.png")
Image.fromarray(wallA, "RGBA").resize((1024, YF * 2), Image.Resampling.NEAREST).save("diag_wall_clean.png")

man = {
    "W": 480, "H": 270, "YF": YF, "M": M, "MS": MS, "trackY": TRY,
    "rects": rects, "pos": pos, "bulbs": bulbs,
    "cat": CATPOS, "orn": ORN_POS, "glassTop": 72,
}
js = "// Generated by fireside/v5/build_v5.py: atlas rects and positions for the Fireside Den stage (art px, 480x270 grid).\nexport const FIRESIDE = " + json.dumps(man, separators=(",", ":")) + ";\n"
open(f"{GAME}/src/firesideAtlas.js", "w").write(js)

print(f"DONE v5: atlas={atlas.size} unique_colors={len(cols)} bulbs={len(bulbs)} glass_px={int(glass.sum())}")
