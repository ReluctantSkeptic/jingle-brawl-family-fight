# Round 3 art edit (scene coords; layer x = scene x + 16).
# 1) the right sliding door becomes floor-to-ceiling (top frame lifted from y86 to y52)
# 2) the old tree + presents spot on the left becomes the tall corner window from the reference photo
#    (continued to the left edge, down to the window-seat height) over oak lower cabinets
# 3) the tree and its presents move to stand in front of the right window (the tree's cut-off left side is
#    completed by mirroring its visible right side)
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

L = lambda sx: sx + 16
TREE_DX = 366          # layer shift to the right
WIN = (-12, 33)        # new left corner window, outer frame edges (scene x)
WTOP, WSILL = 57, 176  # outer top of the frame, sill

def tree_mask(R):
    r, g, b = R[..., 0], R[..., 1], R[..., 2]; mx = R.max(2)
    H, W, _ = R.shape
    X = np.arange(W)[None, :] - 16 + np.zeros((H, 1)); Y = np.arange(H)[:, None] + np.zeros((1, W))
    blue = (b > r + 10) & (mx < 120)
    poly = Image.new('L', (W, H)); d = ImageDraw.Draw(poly)
    pts = [(-1, 46), (9, 46), (9, 66), (14, 80), (16, 100), (20, 120), (25, 140), (30, 158), (34, 176), (40, 196), (44, 214), (47, 222),
           (84, 222), (84, 269), (-1, 269)]
    d.polygon([(x + 16, y) for x, y in pts], fill=255)
    pm = np.asarray(poly) > 0
    peach = (r > 150) & (g > 95) & (b > 70) & (r > b + 40)
    win = blue & (X >= 8)
    m = pm & ~peach & ~win
    m = ndimage.binary_opening(m, iterations=1) | (pm & ~peach & ~win & (Y > 200))
    m[:46] = False
    return m

def edit(R):
    R = R.copy(); H, W, _ = R.shape
    src = R.copy()
    tm = tree_mask(R)
    # ---- 1. right door -> floor-to-ceiling
    top = src[86:94, L(352):L(416)].copy()
    for y in range(60, 100):
        R[y, L(352):L(416)] = src[100 + (y - 60), L(352):L(416)]
    R[52:60, L(352):L(416)] = top
    # ---- 2. old tree spot -> corner window + oak cabinets + floor
    x0, x1 = WIN
    # wall to the left of the window: copy the plaster pier between the corner window and the big window
    for sx in range(-16, x0):
        R[36:176, L(sx)] = src[36:176, L(34 + (sx - x0) % 6)]
    # window: frames from the corner window's own right frame, glass from its clean glass columns
    frame_cols = [src[100, L(29)], src[100, L(30)], src[100, L(31)]]
    GLASS = src[100, L(15)].copy()
    for sx in range(x0, x1 + 1):
        for y in range(WTOP, WSILL):
            edge = min(sx - x0, x1 - sx)
            if edge < 3 or y < WTOP + 3 or y >= WSILL - 3:
                R[y, L(sx)] = frame_cols[min(edge, 2)] if edge < 3 else frame_cols[min(y - WTOP, WSILL - 1 - y, 2)]
            else:
                R[y, L(sx)] = GLASS
    # snow on the sill inside
    R[WSILL - 5:WSILL - 3, L(x0 + 3):L(x1 - 2)] = src[WSILL - 5:WSILL - 3, L(20):L(21)]
    # sill band, oak cabinets, kick, floor
    seat = src[176:180, L(36):L(46)]
    cab = src[180:214, L(60):L(100)]
    flo = src[222:270, L(100):L(130)]
    for sx in range(-16, 46):
        R[176:180, L(sx)] = seat[:, (sx + 16) % seat.shape[1]]
        R[180:214, L(sx)] = cab[:, (sx + 16) % cab.shape[1]]
        R[214:222, L(sx)] = src[214:222, L(112)]
        R[222:270, L(sx)] = flo[:, (sx + 16) % flo.shape[1]]
    # ---- 3. completed tree sprite: visible part + mirrored left side (upper tree only)
    ys, xs = np.nonzero(tm)
    pieces = []   # (y, x_layer, colour)
    for y, x in zip(ys, xs):
        pieces.append((y, x, src[y, x]))
    AX = L(4)     # centre line of the tree (the star sits on it)
    for y, x in zip(ys, xs):
        if y >= 204 or y < 46: continue
        mx_ = 2 * AX - x
        if mx_ < x:
            pieces.append((y, mx_, src[y, x]))
    for y, x, c in pieces:
        nx = x + TREE_DX
        if 0 <= nx < W: R[y, nx] = c
    return R, tm
