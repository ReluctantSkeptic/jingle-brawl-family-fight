"""Pixel UI sprites for the arcade front end (title logo, VS mark, callout words,
rank letters, countdown digits, touch-pad buttons, 9-slice frames, cursor).
UI-only art: no fighter, stage or portrait art is touched.

    pip install pillow fonttools brotli
    python scripts/build_ui_sprites.py      # writes public/img/ui/px/*.png

Round 3 ("32x32 era" density): every sprite is authored at the 960x540 arcade
board (exact 2x on 1080p, 4x on 4K), one sprite pixel = one board pixel, and
drawn rather than scaled up: 8-10 colour hand ramps with ordered dithering
between steps, a chrome horizon line, per-stroke inner bevels (lit top-left,
shaded bottom-right), specular glints, two-tone outline rings with a lit rim,
and a dithered drop shadow.
"""
import io, random
from pathlib import Path
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/img/ui/px"
OUT.mkdir(parents=True, exist_ok=True)
random.seed(7)

BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]
INK = (14, 6, 30)


def font(name, size):
    f = TTFont(ROOT / "public/fonts" / name)
    f.flavor = None
    buf = io.BytesIO(); f.save(buf); buf.seek(0)
    return ImageFont.truetype(buf, size)


LUCKY = lambda s: font("luckiest-guy.woff2", s)
NEO = lambda s=16: font("neodgm.woff2", s)


def hexc(h):
    h = h.lstrip("#"); return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def ramp(*hs):
    return [hexc(h) for h in hs]


# ---------------------------------------------------------------- masks
def text_mask(text, fnt, shear=0.0, track=0, pad=16):
    """Binary (0/255) glyph mask with optional italic shear (1px stair steps) and tracking."""
    w = int(sum(fnt.getlength(ch) for ch in text) + abs(track) * len(text) + pad * 2 + 60)
    h = int(fnt.size * 1.6 + pad * 2)
    m = Image.new("L", (w, h), 0); d = ImageDraw.Draw(m)
    x = pad + 30
    for ch in text:
        d.text((x, pad), ch, font=fnt, fill=255)
        x += fnt.getlength(ch) + track
    m = m.point(lambda v: 255 if v > 118 else 0)
    m = m.crop(m.getbbox())
    if shear:
        k = -shear; o = Image.new("L", (m.width + int(k * m.height) + 2, m.height), 0)
        for y in range(m.height):
            o.paste(m.crop((0, y, m.width, y + 1)), (int(round(k * (m.height - 1 - y))), y))
        m = o.crop(o.getbbox())
    return clean(m)


def clean(m):
    """Remove single-pixel nubs and pinholes left by thresholding (hand-cleaned look)."""
    px = m.load(); w, h = m.size
    for _ in range(2):
        for y in range(h):
            for x in range(w):
                n = sum(1 for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)) if 0 <= x + dx < w and 0 <= y + dy < h and px[x + dx, y + dy])
                if px[x, y] and n <= 1: px[x, y] = 0
                elif not px[x, y] and n >= 4: px[x, y] = 255
    return m


def dilate(m, r):
    if not r: return m
    # rounded dilation: square for r<=1, a disc for bigger rings (no blocky corners)
    if r == 1: return m.filter(ImageFilter.MaxFilter(3))
    out = m
    for _ in range(r):
        a = out.filter(ImageFilter.MaxFilter(3))
        cross = ImageChops.lighter(ImageChops.lighter(shift(out, 1, 0), shift(out, -1, 0)), ImageChops.lighter(shift(out, 0, 1), shift(out, 0, -1)))
        out = ImageChops.lighter(out, cross) if _ % 2 else a
    return out


def pad_img(m, p):
    o = Image.new(m.mode, (m.width + 2 * p, m.height + 2 * p), 0); o.paste(m, (p, p)); return o


def shift(m, dx, dy):
    o = Image.new(m.mode, m.size, 0); o.paste(m, (dx, dy)); return o


def solid(mask, rgb, a=255):
    img = Image.new("RGBA", mask.size, (*rgb, 255))
    img.putalpha(mask if a == 255 else mask.point(lambda v: v * a // 255))
    return img


def edge(m, dx, dy):
    """Pixels of m whose neighbour at (dx, dy) is outside m."""
    return ImageChops.subtract(m, shift(m, -dx, -dy))


# ---------------------------------------------------------------- fills
def dither_fill(mask, cols, spread=0.7, horizon=None, curve=1.0):
    """Vertical ramp across the mask bbox, ordered-dithered between steps.
    horizon=(k, light, dark): a chrome line at fraction k (1px light, 1px dark below)."""
    w, h = mask.size; box = mask.getbbox() or (0, 0, w, h)
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0)); px = img.load(); mk = mask.load()
    top, bot = box[1], box[3] - 1
    n = len(cols)
    hy = None
    if horizon: hy = int(round(top + horizon[0] * (bot - top)))
    for y in range(top, bot + 1):
        k = ((y - top) / max(1, bot - top)) ** curve
        for x in range(w):
            if not mk[x, y]: continue
            p = k * (n - 1) + (BAYER[y % 4][x % 4] / 16 - 0.5) * spread
            i = max(0, min(n - 1, int(round(p))))
            c = cols[i]
            if hy is not None:
                if y == hy: c = horizon[1]
                elif y == hy + 1: c = horizon[2]
            px[x, y] = (*c, 255)
    return img


def bevel(canvas, m, light, light2, dark, dark2, glint=(255, 255, 255)):
    """Inner bevel on a glyph mask: 2-step lit top/left, 2-step shaded bottom/right, glints on corners."""
    up1 = ImageChops.lighter(edge(m, 0, -1), edge(m, -1, 0))
    inner = ImageChops.subtract(m, up1)
    up2 = ImageChops.subtract(ImageChops.lighter(edge(inner, 0, -1), edge(inner, -1, 0)), up1)
    dn1 = ImageChops.lighter(edge(m, 0, 1), edge(m, 1, 0))
    inner2 = ImageChops.subtract(m, dn1)
    dn2 = ImageChops.subtract(edge(inner2, 0, 1), up1)
    canvas.alpha_composite(solid(ImageChops.subtract(up2, dn1), light2))
    canvas.alpha_composite(solid(ImageChops.subtract(dn2, up1), dark2))
    canvas.alpha_composite(solid(ImageChops.subtract(dn1, up1), dark))
    canvas.alpha_composite(solid(up1, light))
    # glints: top-left convex corners get a white pixel + a 1px tail
    corner = ImageChops.multiply(edge(m, 0, -1), edge(m, -1, 0))
    px = corner.load(); cp = canvas.load(); w, h = m.size
    for y in range(h):
        for x in range(w):
            if px[x, y] and random.random() < 0.55:
                cp[x, y] = (*glint, 255)
                if x + 1 < w and random.random() < 0.6: cp[x + 1, y] = (*glint, 255)


def ring_fill(ring_mask, inner_mask, top_col, bot_col, rim):
    """Outline ring in two tones (lit upper half, darker lower half) with a lit top rim."""
    w, h = ring_mask.size; box = ring_mask.getbbox() or (0, 0, w, h)
    mid = (box[1] + box[3]) // 2
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0)); px = img.load(); mk = ring_mask.load()
    for y in range(h):
        for x in range(w):
            if mk[x, y]:
                t = y < mid or (y == mid and (x + y) % 2 == 0) or (y == mid + 1 and (x + y) % 4 == 0)
                px[x, y] = (*(top_col if t else bot_col), 255)
    rimm = ImageChops.subtract(edge(ring_mask, 0, -1), inner_mask)
    img.alpha_composite(solid(rimm, rim))
    return img


def dshadow(mask, off, col=(10, 4, 26)):
    """Hard drop shadow with a 1px dithered fringe."""
    s = shift(mask, *off)
    core = Image.new("RGBA", mask.size, (0, 0, 0, 0)); core.alpha_composite(solid(s, col, 235))
    fr = ImageChops.subtract(shift(dilate(mask, 1), off[0] + 1, off[1] + 1), s)
    px = fr.load(); w, h = fr.size
    for y in range(h):
        for x in range(w):
            if px[x, y] and (x + y) % 2: px[x, y] = 0
    core.alpha_composite(solid(fr, col, 170))
    return core


def styled(mask, fill, rings, shadow=(4, 5), bev=None, horizon=None, spread=0.7, curve=1.0):
    """Arcade logo treatment. rings: list of (width, top_col, bot_col, rim) from inside out."""
    total = sum(r[0] for r in rings) + max(shadow) + 3
    m = pad_img(mask, total)
    canvas = Image.new("RGBA", m.size, (0, 0, 0, 0))
    outer = m; ringset = []
    for spec in rings:
        prev = outer; outer = dilate(outer, spec[0]); ringset.append((outer, prev, spec))
    canvas.alpha_composite(dshadow(outer, shadow))
    for msk, prev, (_, top, bot, rim) in reversed(ringset):
        canvas.alpha_composite(ring_fill(msk, prev, top, bot, rim))
    canvas.alpha_composite(dither_fill(m, fill, spread=spread, horizon=horizon, curve=curve))
    if bev: bevel(canvas, m, *bev)
    canvas.outer = outer
    return canvas, m, total


# ---------------------------------------------------------------- palettes (hand-picked ramps)
GOLD = ramp("#fffef0", "#fff6c0", "#ffe98a", "#ffd651", "#ffbf2e", "#ffa01f", "#f27a17", "#d75514", "#b23a12")
GOLD_HZ = (0.47, hexc("#fffbe0"), hexc("#c45a10"))
GOLD_BEV = (hexc("#ffffff"), hexc("#fff3b0"), hexc("#8e2c0c"), hexc("#c44c12"))
RED = ramp("#fff0f0", "#ffc2c6", "#ff8a92", "#ff5a66", "#f2304a", "#d81c3a", "#b4122f", "#8c0c27", "#64061d")
RED_HZ = (0.48, hexc("#ffd8dc"), hexc("#7a0a22"))
RED_BEV = (hexc("#ffffff"), hexc("#ffc8cc"), hexc("#46031a"), hexc("#7a0a22"))
ICE = ramp("#ffffff", "#f0fbff", "#d2f0ff", "#ade2ff", "#82ceff", "#5fb2fa", "#4590ec", "#3570d6", "#2850b0")
ICE_HZ = (0.5, hexc("#ffffff"), hexc("#2a5ec0"))
ICE_BEV = (hexc("#ffffff"), hexc("#e8f8ff"), hexc("#14286e"), hexc("#2a4ea8"))
STEEL = ramp("#ffffff", "#eef0ff", "#d6daf2", "#bcc1e2", "#a2a8d0", "#888ebc", "#7076a6", "#5a5e8e", "#444874")
STEEL_HZ = (0.5, hexc("#ffffff"), hexc("#3c3f6a"))
STEEL_BEV = (hexc("#ffffff"), hexc("#f4f5ff"), hexc("#262848"), hexc("#3e416c"))
FIRE = ramp("#fffde8", "#fff3b0", "#ffe070", "#ffc43c", "#ffa224", "#ff7e1c", "#f25618", "#d63618", "#a8201e", "#7a1020")
FIRE_HZ = (0.44, hexc("#fffbe0"), hexc("#b8301a"))


def ring(w, top, bot=None, rim=None):
    top = hexc(top) if isinstance(top, str) else top
    bot = hexc(bot) if isinstance(bot, str) else (bot or top)
    rim = hexc(rim) if isinstance(rim, str) else (rim or top)
    return (w, top, bot, rim)


K = "#0e061e"


def word(name, text, size, fill, rings, bev, horizon, shear=-0.14, track=0, shadow=(4, 5), spread=0.7, glow=None):
    m = text_mask(text, LUCKY(size), shear=shear, track=track)
    img, mm, off = styled(m, fill, rings, shadow=shadow, bev=bev, horizon=horizon, spread=spread)
    if glow: sparkle(img, mm, glow)
    img = img.crop(img.getbbox()); img.save(OUT / f"{name}.png"); print(name, img.size)
    return img


def sparkle(img, m, n):
    """A few 4-point twinkles on the upper strokes."""
    px = m.load(); w, h = m.size; ip = img.load(); pts = []
    box = m.getbbox()
    for _ in range(400):
        x = random.randint(box[0] + 4, box[2] - 5); y = random.randint(box[1] + 1, box[1] + max(3, (box[3] - box[1]) // 3))
        if px[x, y] and len(pts) < n and all(abs(x - a) > 20 for a, _ in pts): pts.append((x, y))
    for x, y in pts:
        for d, c in ((0, (255, 255, 255)), (1, (255, 255, 255)), (2, (255, 246, 200))):
            for dx, dy in ((d, 0), (-d, 0), (0, d), (0, -d)):
                if 0 <= x + dx < w and 0 <= y + dy < h: ip[x + dx, y + dy] = (*c, 255)


# ---------------------------------------------------------------- logo
def snow_cap(canvas, outer, inner):
    """Snow piled on top of each letter's outline: bumpy 4-tone drifts with an ink edge,
    blue under-shadow, and icicles hanging into the letter that catch the light."""
    w, h = outer.size; mk = outer.load(); ik = inner.load(); px = canvas.load()
    SNOW = [(255, 255, 255), (240, 248, 255), (214, 234, 255), (168, 202, 246), (120, 156, 222)]
    tops = {}
    for x in range(w):
        for y in range(h):
            if mk[x, y]: tops[x] = y; break
    xs = sorted(tops)
    for x in xs:
        y = tops[x]
        # only on flat-ish tops (skip steep sides)
        if abs(tops.get(x - 1, y) - y) > 2 or abs(tops.get(x + 1, y) - y) > 2: continue
        bump = (1 if (x // 5) % 3 else 2) + (1 if (x // 11) % 2 == 0 else 0)
        depth = 5 + ((x * 7) // 9) % 2
        top = y - bump
        if top - 1 >= 0: px[x, top - 1] = (*INK, 255)
        for k in range(depth + bump):
            yy = top + k
            if yy >= h: break
            col = SNOW[0] if k < 2 else SNOW[1] if k < depth + bump - 2 else SNOW[2] if k < depth + bump - 1 else SNOW[3]
            if k == 1 and (x % 4 == 0): col = SNOW[1]
            px[x, yy] = (*col, 255)
        yy = top + depth + bump
        if yy < h and mk[x, yy]: px[x, yy] = (*SNOW[4], 255) if (x % 2) else px[x, yy]
        # icicles drip from the snow into the letter body
        if random.random() < 0.07:
            L = random.randint(5, 11); y0 = top + depth + bump
            for k in range(L):
                yy = y0 + k
                if yy >= h or not mk[x, yy]: break
                px[x, yy] = (*(SNOW[0] if k < 2 else SNOW[2] if k < L - 2 else SNOW[3]), 255)
                if k < L - 4 and x + 1 < w: px[x + 1, yy] = (*SNOW[3], 255)
                if x - 1 >= 0 and k < L - 1: px[x - 1, yy] = (*INK, 255) if k > 0 else px[x - 1, yy]
            if x + 2 < w and y0 + L - 4 > y0: px[x + 2, y0 + 1] = (*INK, 255)


def ribbon(text, f):
    tw = int(f.getlength(text)) + 2
    w, h = tw + 44, 26
    img = Image.new("RGBA", (w + 28, h + 10), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    INKA = (*INK, 255)
    # folded tails (back), with a fold shadow
    for side in (0, 1):
        x0 = 0 if side == 0 else w + 28 - 22
        if side == 0: pts = [(x0, 10), (x0 + 22, 10), (x0 + 22, h + 10), (x0, h + 10), (x0 + 8, h // 2 + 10)]
        else: pts = [(x0, 10), (x0 + 22, 10), (x0 + 14, h // 2 + 10), (x0 + 22, h + 10), (x0, h + 10)]
        d.polygon(pts, fill=(132, 12, 34, 255), outline=INKA)
        fx = x0 + 21 if side == 0 else x0 + 1
        d.line((fx, 11, fx, h + 9), fill=(84, 6, 24, 255))
        d.line((x0 + (2 if side else 6), 12, x0 + (18 if side else 20), 12), fill=(178, 30, 50, 255))
    # fold corners
    d.polygon([(14, h + 10), (22, h + 10), (22, h + 4)], fill=(60, 4, 18, 255))
    d.polygon([(w + 6, h + 10), (w + 14, h + 10), (w + 6, h + 4)], fill=(60, 4, 18, 255))
    # band
    x0, x1 = 14, w + 13
    d.rectangle((x0, 0, x1, h), fill=(214, 30, 52, 255), outline=INKA)
    rows = [(1, (255, 140, 146)), (2, (246, 74, 90)), (h - 2, (150, 14, 38)), (h - 1, (112, 8, 30))]
    for y, c in rows: d.line((x0 + 1, y, x1 - 1, y), fill=(*c, 255))
    for y in range(3, h - 2):
        for x in range(x0 + 1, x1):
            if y > h * 0.62 and BAYER[y % 4][x % 4] < (y - h * 0.62) * 3: img.putpixel((x, y), (178, 18, 42, 255))
    # gold piping with stitch dots
    for y in (4, h - 4):
        d.line((x0 + 2, y, x1 - 2, y), fill=(255, 214, 82, 255))
        for x in range(x0 + 3, x1 - 2, 4): img.putpixel((x, y), (255, 250, 210, 255))
        d.line((x0 + 2, y + 1, x1 - 2, y + 1), fill=(176, 70, 14, 255))
    # tiny holly at both ends
    for cx in (x0 + 9, x1 - 9):
        for dx, dy, c in ((-2, 0, (60, 170, 80)), (2, 0, (60, 170, 80)), (-3, 1, (30, 110, 50)), (3, 1, (30, 110, 50)), (0, 0, (255, 60, 70)), (0, 1, (190, 20, 40)), (-1, 0, (255, 255, 255))):
            img.putpixel((cx + dx, h // 2 + dy), (*c, 255))
    ty = (h - 16) // 2 + 1
    d.text((x0 + 22 + 1, ty + 1), text, font=f, fill=(60, 4, 18, 255))
    d.text((x0 + 22, ty), text, font=f, fill=(255, 255, 255, 255))
    # binarize text antialias
    a = img.split()[3].point(lambda v: 255 if v > 100 else 0); img.putalpha(a)
    return img


def logo():
    jingle = text_mask("JINGLE", LUCKY(111), shear=-0.2, track=-1)
    brawl = text_mask("BRAWL", LUCKY(156), shear=-0.2, track=-3)
    j, jm, _ = styled(jingle, ICE, [ring(1, K), ring(3, "#ff4d64", "#c4183a", "#ffb4bc"), ring(1, K), ring(2, "#1a2470", "#101850", "#3a4cb0"), ring(1, K)],
                      shadow=(5, 6), bev=ICE_BEV, horizon=ICE_HZ)
    snow_cap(j, j.outer, jm)
    b, bm, _ = styled(brawl, FIRE, [ring(1, K), ring(4, "#ffe25c", "#e89a1c", "#fffbe0"), ring(1, K), ring(2, "#7a0c22", "#4a0616", "#b02a40"), ring(1, K)],
                      shadow=(5, 7), bev=GOLD_BEV, horizon=FIRE_HZ)
    sparkle(b, bm, 4)
    W = max(j.width, b.width) + 36
    OV = 26
    H = j.height + b.height - OV
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    out.alpha_composite(b, ((W - b.width) // 2 + 12, j.height - OV))
    out.alpha_composite(j, ((W - j.width) // 2 - 40, 0))
    rib = ribbon("CHRISTMAS SHOWDOWN", NEO(16))
    out2 = Image.new("RGBA", (max(W, rib.width + 36), H + rib.height), (0, 0, 0, 0))
    out2.alpha_composite(out, ((out2.width - W) // 2, 0))
    out2.alpha_composite(rib, ((out2.width - rib.width) // 2 + 14, H - 12))
    out2 = out2.crop(out2.getbbox())
    out2.save(OUT / "logo.png")
    print("logo", out2.size)


# ---------------------------------------------------------------- words
def callouts():
    word("vs", "VS", 165, GOLD, [ring(1, K), ring(4, "#ffffff", "#c8d2f0", "#ffffff"), ring(1, K), ring(3, "#b0142a", "#6a0618", "#ff5a6a"), ring(1, K)], GOLD_BEV, GOLD_HZ, shear=-0.2, shadow=(5, 7), glow=3)
    word("w_fight", "FIGHT!", 126, RED, [ring(1, K), ring(4, "#ffe25c", "#e8901c", "#fffbe0"), ring(1, K), ring(2, "#5a0414", "#3a020c", "#9a1028"), ring(1, K)], RED_BEV, RED_HZ, shadow=(5, 7), glow=3)
    word("w_ko", "K.O.", 156, RED, [ring(1, K), ring(4, "#ffffff", "#c8d2f0", "#ffffff"), ring(1, K), ring(3, "#5a0414", "#3a020c", "#9a1028"), ring(1, K)], RED_BEV, RED_HZ, shear=-0.1, shadow=(6, 7), glow=2)
    word("w_perfect", "PERFECT", 90, GOLD, [ring(1, K), ring(3, "#ffffff", "#c8d2f0", "#ffffff"), ring(1, K), ring(2, "#8a2a0c", "#5a1a06", "#c04a14"), ring(1, K)], GOLD_BEV, GOLD_HZ, glow=4)
    word("w_time", "TIME OVER", 84, ICE, [ring(1, K), ring(3, "#ffffff", "#c8d2f0", "#ffffff"), ring(1, K), ring(2, "#14246e", "#0c1648", "#3a52b8"), ring(1, K)], ICE_BEV, ICE_HZ)
    word("w_youwin", "YOU WIN", 117, GOLD, [ring(1, K), ring(4, "#ff4d64", "#c4183a", "#ffb4bc"), ring(1, K), ring(2, "#8a2a0c", "#5a1a06", "#c04a14"), ring(1, K)], GOLD_BEV, GOLD_HZ, shadow=(5, 7), glow=4)
    word("w_youlose", "YOU LOSE", 105, STEEL, [ring(1, K), ring(3, "#8a78e0", "#5a48b0", "#c8beff"), ring(1, K), ring(2, "#241a52", "#140e34", "#4a3c8c"), ring(1, K)], STEEL_BEV, STEEL_HZ)
    word("w_draw", "DRAW GAME", 84, STEEL, [ring(1, K), ring(3, "#ffffff", "#c8d2f0", "#ffffff"), ring(1, K), ring(2, "#241a52", "#140e34", "#4a3c8c"), ring(1, K)], STEEL_BEV, STEEL_HZ)
    word("w_continue", "CONTINUE?", 90, GOLD, [ring(1, K), ring(3, "#ff4d64", "#c4183a", "#ffb4bc"), ring(1, K), ring(2, "#8a2a0c", "#5a1a06", "#c04a14"), ring(1, K)], GOLD_BEV, GOLD_HZ)
    word("w_gameover", "GAME OVER", 99, STEEL, [ring(1, K), ring(3, "#e8304c", "#a01430", "#ff9aa6"), ring(1, K), ring(2, "#2a0a20", "#18040e", "#5a1a3a"), ring(1, K)], STEEL_BEV, STEEL_HZ)
    word("w_clear", "ARCADE CLEAR", 81, GOLD, [ring(1, K), ring(3, "#ff4d64", "#c4183a", "#ffb4bc"), ring(1, K), ring(2, "#8a2a0c", "#5a1a06", "#c04a14"), ring(1, K)], GOLD_BEV, GOLD_HZ, glow=5)
    for n in "12345":
        word(f"w_round{n}", f"ROUND {n}", 87, ICE, [ring(1, K), ring(3, "#ffffff", "#c8d2f0", "#ffffff"), ring(1, K), ring(2, "#14246e", "#0c1648", "#3a52b8"), ring(1, K)], ICE_BEV, ICE_HZ)
    word("w_final", "FINAL ROUND", 81, RED, [ring(1, K), ring(3, "#ffe25c", "#e8901c", "#fffbe0"), ring(1, K), ring(2, "#5a0414", "#3a020c", "#9a1028"), ring(1, K)], RED_BEV, RED_HZ)
    for r, fill, bev, hz in (("S", GOLD, GOLD_BEV, GOLD_HZ), ("A", RED, RED_BEV, RED_HZ), ("B", ICE, ICE_BEV, ICE_HZ), ("C", STEEL, STEEL_BEV, STEEL_HZ)):
        word(f"rank_{r}", r, 180, fill, [ring(1, K), ring(4, "#ffffff", "#c8d2f0", "#ffffff"), ring(1, K), ring(3, "#2a1b5e", "#160e3a", "#5a4cb0"), ring(1, K)], bev, hz, shear=-0.12, shadow=(6, 8), glow=2 if r == "S" else 0)
    for dg in "0123456789":
        word(f"d_{dg}", dg, 180, GOLD, [ring(1, K), ring(4, "#ffffff", "#c8d2f0", "#ffffff"), ring(1, K), ring(3, "#8a2a0c", "#5a1a06", "#c04a14"), ring(1, K)], GOLD_BEV, GOLD_HZ, shear=-0.08, shadow=(6, 8))


# ---------------------------------------------------------------- touch-pad buttons
def disc(size, r, cx=None, cy=None):
    m = Image.new("L", (size, size), 0); px = m.load()
    cx = (size - 1) / 2 if cx is None else cx; cy = (size - 1) / 2 if cy is None else cy
    for y in range(size):
        for x in range(size):
            if (x - cx) ** 2 + (y - cy) ** 2 <= r * r: px[x, y] = 255
    return m


def shade_disc(img, mask, cols, cx, cy, r, light=(-0.55, -0.7)):
    """Fill a disc with a dithered spherical ramp lit from the upper left."""
    px = img.load(); mk = mask.load(); n = len(cols)
    lx, ly = light
    for y in range(img.height):
        for x in range(img.width):
            if not mk[x, y]: continue
            dx, dy = (x - cx) / r, (y - cy) / r
            d = ((dx - lx * 0.6) ** 2 + (dy - ly * 0.6) ** 2) ** 0.5 / 1.45
            p = min(1, d) * (n - 1) + (BAYER[y % 4][x % 4] / 16 - 0.5) * 0.8
            px[x, y] = (*cols[max(0, min(n - 1, int(round(p))))], 255)


def pad_button(S, cols, state):
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    c = (S - 1) / 2; u = S / 72
    img.alpha_composite(solid(disc(S, 35 * u), INK))
    # bezel: a lit-top steel ring
    bz = disc(S, 34 * u); bzimg = Image.new("RGBA", (S, S)); shade_disc(bzimg, bz, ramp("#8a86c8", "#6a66a8", "#4a4680", "#34305e", "#242048"), c, c, 34 * u)
    img.alpha_composite(bzimg)
    img.alpha_composite(solid(disc(S, 30.5 * u), INK))
    img.alpha_composite(solid(disc(S, 29.5 * u, cy=c + 1 * u), (8, 4, 20)))
    press = 0 if state == 0 else round(4 * u)
    if state: cols = cols[1:] + cols[-1:]  # pressed: one step darker, cap sunk into the bezel
    # skirt (side of the plunger)
    sk = disc(S, 26 * u, cy=c + 3 * u)
    img.alpha_composite(solid(sk, cols[-1]))
    skin = ImageChops.subtract(sk, disc(S, 26 * u, cy=c + 1.5 * u))
    img.alpha_composite(solid(skin, cols[-2]))
    top = disc(S, 25 * u, cy=c - 2 * u + press)
    timg = Image.new("RGBA", (S, S)); shade_disc(timg, top, cols[:-1], c, c - 2 * u + press, 25 * u)
    img.alpha_composite(timg)
    # concave dish: a darker inner ring and a crisp rim highlight
    rim = ImageChops.subtract(top, disc(S, 24 * u, cx=c + 0.6 * u, cy=c - 1.4 * u + press))
    img.alpha_composite(solid(ImageChops.multiply(rim, disc(S, 25 * u, cx=c - 8 * u, cy=c - 10 * u + press)), cols[0]))
    dish = ImageChops.subtract(disc(S, 18 * u, cy=c - 1 * u + press), disc(S, 17 * u, cx=c - 1 * u, cy=c - 2 * u + press))
    img.alpha_composite(solid(ImageChops.multiply(dish, top), cols[3]))
    spec = ImageChops.multiply(disc(S, 5 * u, cx=c - 11 * u, cy=c - 13 * u + press), top)
    img.alpha_composite(solid(spec, (255, 255, 255)))
    spec2 = ImageChops.multiply(disc(S, 2 * u, cx=c - 4 * u, cy=c - 17 * u + press), top)
    img.alpha_composite(solid(spec2, (255, 255, 255)))
    return img


PADCOLS = {
    "red": ramp("#ffd0d4", "#ff8e98", "#ff5a6a", "#e8304c", "#c4183a", "#9a1030", "#64061d"),
    "blue": ramp("#d6ecff", "#9ccaff", "#62a4ff", "#3a80ee", "#245cc8", "#16409a", "#0c225a"),
    "yellow": ramp("#fffbe0", "#fff09a", "#ffd651", "#ffb72e", "#ec8e1a", "#c06414", "#6a3008"),
    "green": ramp("#e0ffe4", "#a8f4b4", "#6ade84", "#3ec064", "#24984c", "#14703a", "#08401e"),
    "purple": ramp("#f6e0ff", "#dcaaff", "#bc78f6", "#9a52e0", "#7838c0", "#561e94", "#2e0c5a"),
    "steel": ramp("#ffffff", "#e2e4f6", "#bcc0e0", "#9298c4", "#6c72a4", "#4c5084", "#262848"),
}


def pad_buttons():
    """Arcade buttons for the 1P touch pad: [normal | pressed] per colour row."""
    for name, S in (("pad_buttons", 72), ("pad_buttons_lg", 112)):
        sheet = Image.new("RGBA", (S * 2, S * len(PADCOLS)), (0, 0, 0, 0))
        for row, cols in enumerate(PADCOLS.values()):
            for state in (0, 1):
                sheet.alpha_composite(pad_button(S, cols, state), (state * S, row * S))
        sheet.save(OUT / f"{name}.png"); print(name, sheet.size, list(PADCOLS))


def dpad():
    S = 108
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    def cross(off, col, grow=0):
        a, b = 36 - grow, 72 + grow
        d.rectangle((a + off, 3 - grow + off, b + off - 1, S - 4 + grow + off), fill=col)
        d.rectangle((3 - grow + off, a + off, S - 4 + grow + off, b + off - 1), fill=col)
    cross(0, (*INK, 255), 2); cross(3, (10, 6, 22, 255)); cross(0, (70, 70, 110, 255))
    d.rectangle((38, 5, 69, 69), fill=(96, 98, 140, 255)); d.rectangle((5, 38, 69, 69), fill=(96, 98, 140, 255))
    d.line((38, 5, 69, 5), fill=(170, 172, 214, 255)); d.line((5, 38, 36, 38), fill=(170, 172, 214, 255))
    img.save(OUT / "dpad.png")


# ---------------------------------------------------------------- 9-slice frames
def frames():
    """27x27 9-slice frames, slice 9: ink / 2-step lit bevel / metal / ink / inner lip / fill, riveted corners."""
    def make(name, metal, fill, lip):
        S, B = 27, 9
        hl, hl2, mid, mid2, sh2, sh = metal
        img = Image.new("RGBA", (S, S), (0, 0, 0, 0)); px = img.load()
        for y in range(S):
            for x in range(S):
                d = min(x, y, S - 1 - x, S - 1 - y)
                tl = (x <= y and x < S - 1 - y) or (y < x and y < S - 1 - x)  # nearer the top/left edge
                tl = (min(x, y) <= min(S - 1 - x, S - 1 - y))
                if d == 0: c = INK
                elif d == 1: c = hl if tl else sh
                elif d == 2: c = hl2 if tl else sh2
                elif d in (3, 4): c = mid if (d == 3 or tl) else mid2
                elif d == 5: c = mid2 if tl else sh2
                elif d == 6: c = INK
                elif d == 7: c = lip
                else: c = None
                if c is None:
                    a = fill[3]; c = fill[:3]
                    # faint top glow inside
                    if y == 8 and 8 <= x <= S - 9: c = tuple(min(255, v + 18) for v in c)
                    px[x, y] = (*c, a)
                else:
                    px[x, y] = (*c, 255)
        # dithered transition between metal steps on the long edges
        for i in range(S):
            if (i % 2) == 0:
                for (x, y) in ((i, 3), (3, i)):
                    if 3 <= i <= S - 4: px[x, y] = (*hl2, 255)
        # domed rivets in each corner
        for (cx, cy) in ((3, 3), (S - 4, 3), (3, S - 4), (S - 4, S - 4)):
            dome = {(-1, -1): hl, (0, -1): hl, (1, -1): mid, (-1, 0): hl, (0, 0): hl2, (1, 0): sh2, (-1, 1): mid, (0, 1): sh2, (1, 1): sh}
            for (dx, dy), c in dome.items(): px[cx + dx, cy + dy] = (*c, 255)
            px[cx - 1, cy - 1] = (255, 255, 255, 255)
        img.save(OUT / f"frame_{name}.png")
    make("gold", ramp("#fffbe0", "#ffe98a", "#ffc43c", "#f29a1c", "#c45a10", "#7a2c08"), (*hexc("#140c34"), 236), hexc("#3a2a10"))
    make("steel", ramp("#f2f4ff", "#c4c8ec", "#8c92c4", "#6a70a4", "#40446e", "#22244a"), (*hexc("#120c34"), 236), hexc("#24204e"))
    make("red", ramp("#ffe0e2", "#ff9aa4", "#f2304a", "#c4183a", "#8c0c27", "#46031a"), (*hexc("#1e0820"), 240), hexc("#4a0a22"))


# ---------------------------------------------------------------- cursor
def cursor():
    """24x24 gold pointer in 2 frames (the second squashed for the bob), 6-step shading."""
    S = 24
    sheet = Image.new("RGBA", (S * 2, S), (0, 0, 0, 0))
    cols = ramp("#ffffff", "#fff6c0", "#ffe25c", "#ffc43c", "#f29a1c", "#c45a10", "#7a2c08")
    for f in (0, 1):
        img = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
        sx = 1 if f else 0; sq = 1 if f else 0
        tri = [(1 + sx, 1 + sq), (21 + sx, 12), (1 + sx, 22 - sq)]
        d.polygon([(p[0] + 1, p[1] + 2) for p in tri], fill=(10, 4, 26, 150))  # soft drop shadow
        d.polygon(tri, fill=(*INK, 255))
        inner = [(2 + sx, 3 + sq), (19 + sx, 12), (2 + sx, 20 - sq)]
        m = Image.new("L", (S, S), 0); ImageDraw.Draw(m).polygon(inner, fill=255)
        px = img.load(); mk = m.load()
        for y in range(S):
            for x in range(S):
                if not mk[x, y]: continue
                k = (y - 3) / 17
                p = k * (len(cols) - 2) + 1 + (BAYER[y % 4][x % 4] / 16 - 0.5) * 0.9
                c = cols[max(1, min(len(cols) - 1, int(round(p))))]
                if y == 12: c = cols[0]
                elif y == 13: c = cols[5]
                px[x, y] = (*c, 255)
        # lit upper edge + notch
        for x in range(2 + sx, 18 + sx):
            for y in range(S):
                if mk[x, y]: px[x, y] = (255, 255, 255, 255) if x < 12 + sx else (*cols[1], 255); break
        for y in range(4 + sq, 20 - sq):
            if mk[2 + sx, y]: px[2 + sx, y] = (*cols[1], 255)
        for x in range(2 + sx, 19 + sx):
            for y in range(S - 1, -1, -1):
                if mk[x, y]: px[x, y] = (*cols[6], 255); break
        px[3 + sx, 5 + sq] = (255, 255, 255, 255); px[4 + sx, 5 + sq] = (255, 255, 255, 255)
        sheet.alpha_composite(img, (f * S, 0))
    sheet.save(OUT / "cursor.png"); print("cursor", sheet.size)


if __name__ == "__main__":
    logo(); callouts(); pad_buttons(); dpad(); frames(); cursor()
