"""Pixel UI sprites for the arcade front end (title logo, VS mark, callout words,
touch-pad buttons, frames). UI-only art: no fighter, stage or portrait art is touched.

    pip install pillow fonttools brotli
    python scripts/build_ui_sprites.py      # writes public/img/ui/px/*.png

Every sprite is authored at the arcade board resolution (640x360) and shown
with nearest-neighbour scaling, so one sprite pixel is one board pixel.
"""
import io, os, random
from pathlib import Path
from fontTools.ttLib import TTFont
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageChops

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "public/img/ui/px"
OUT.mkdir(parents=True, exist_ok=True)
random.seed(7)


def font(name, size):
    f = TTFont(ROOT / "public/fonts" / name)
    f.flavor = None
    buf = io.BytesIO(); f.save(buf); buf.seek(0)
    return ImageFont.truetype(buf, size)


LUCKY = lambda s: font("luckiest-guy.woff2", s)
PRESS = lambda s: font("press-start-2p.woff2", s)
JERSEY = lambda s: font("jersey10.woff2", s)


def text_mask(text, fnt, shear=0.0, track=0, pad=12):
    """Binary (0/255) glyph mask with optional italic shear and letter tracking."""
    w = int(sum(fnt.getlength(ch) for ch in text) + track * len(text) + pad * 2 + 40)
    h = int(fnt.size * 1.5 + pad * 2)
    m = Image.new("L", (w, h), 0); d = ImageDraw.Draw(m)
    x = pad + 20
    for ch in text:
        d.text((x, pad), ch, font=fnt, fill=255)
        x += fnt.getlength(ch) + track
    m = m.point(lambda v: 255 if v > 120 else 0)
    m = m.crop(m.getbbox())
    if shear:  # italic: shift each row right in proportion to its height (pixel stair-steps)
        k = -shear; o = Image.new("L", (m.width + int(k * m.height) + 2, m.height), 0)
        for y in range(m.height):
            o.paste(m.crop((0, y, m.width, y + 1)), (int(round(k * (m.height - 1 - y))), y))
        m = o.crop(o.getbbox())
    return m


def dilate(m, r):
    return m.filter(ImageFilter.MaxFilter(2 * r + 1)) if r else m


def pad_img(m, p):
    o = Image.new(m.mode, (m.width + 2 * p, m.height + 2 * p), 0); o.paste(m, (p, p)); return o


def shift(m, dx, dy):
    o = Image.new(m.mode, m.size, 0); o.paste(m, (dx, dy)); return o


def banded(mask, bands):
    """Fill a mask with flat horizontal colour bands: [(stop 0..1, rgb), ...]."""
    w, h = mask.size; box = mask.getbbox() or (0, 0, w, h)
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0)); px = img.load(); mk = mask.load()
    top, bot = box[1], box[3]
    for y in range(h):
        k = (y - top) / max(1, bot - top)
        col = bands[-1][1]
        for stop, c in bands:
            if k <= stop: col = c; break
        for x in range(w):
            if mk[x, y]: px[x, y] = (*col, 255)
    return img


def solid(mask, rgb, a=255):
    img = Image.new("RGBA", mask.size, (*rgb, a)); img.putalpha(ImageChops.multiply(mask, Image.new("L", mask.size, a))); return img


def layer(fill_mask, fill_bands, rings, shadow=(3, 4), hi=(255, 255, 255), lo=None):
    """Arcade logo treatment: banded fill, 1px top highlight, outline rings, hard drop shadow."""
    total = sum(r for r, _ in rings) + max(shadow) + 2
    m = pad_img(fill_mask, total)
    canvas = Image.new("RGBA", m.size, (0, 0, 0, 0))
    outer = m
    ring_masks = []
    for r, col in rings:
        outer = dilate(outer, r); ring_masks.append((outer, col))
    sh = shift(outer, *shadow)
    canvas.alpha_composite(solid(sh, (12, 4, 28), 230))
    for msk, col in reversed(ring_masks):
        canvas.alpha_composite(solid(msk, col))
    canvas.alpha_composite(banded(m, fill_bands))
    edge = ImageChops.subtract(m, shift(m, 0, 1))
    canvas.alpha_composite(solid(edge, hi, 255))
    if lo:
        bottom = ImageChops.subtract(m, shift(m, 0, -1))
        canvas.alpha_composite(solid(bottom, lo, 255))
    return canvas, m, total


def snow_cap(canvas, m, off):
    """White snow drifts sitting on the top edge of each letter, with a few drips."""
    w, h = m.size; mk = m.load(); px = canvas.load()
    for x in range(w):
        y = 0
        while y < h - 1:
            if mk[x, y] and (y == 0 or not mk[x, y - 1]):
                depth = 2 + (1 if (x // 3) % 3 == 0 else 0)
                if random.random() < 0.06: depth += random.randint(3, 6)
                for k in range(-1, depth):
                    yy = y + k
                    if 0 <= yy < h and (mk[x, yy] or k < 0):
                        px[x, yy] = (255, 255, 255, 255) if k < depth - 1 else (190, 226, 255, 255)
                y += 6
            y += 1


def logo():
    jingle = text_mask("JINGLE", LUCKY(74), shear=-0.2, track=-1)
    brawl = text_mask("BRAWL", LUCKY(104), shear=-0.2, track=-2)
    ice = [(.18, (255, 255, 255)), (.42, (214, 244, 255)), (.7, (134, 206, 255)), (1, (70, 132, 230))]
    fire = [(.16, (255, 250, 200)), (.36, (255, 220, 70)), (.6, (255, 160, 30)), (.82, (238, 82, 26)), (1, (178, 26, 40))]
    j, jm, jo = layer(jingle, ice, [(2, (16, 24, 74)), (2, (226, 52, 74)), (1, (14, 6, 30))], lo=(40, 70, 170))
    snow_cap(j, jm, jo)
    b, bm, bo = layer(brawl, fire, [(2, (90, 10, 24)), (3, (255, 214, 72)), (1, (14, 6, 30))], lo=(110, 14, 30))
    W = max(j.width, b.width) + 24
    OV = 16
    H = j.height + b.height - OV
    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    out.alpha_composite(b, ((W - b.width) // 2 + 8, j.height - OV))
    out.alpha_composite(j, ((W - j.width) // 2 - 26, 0))
    # ribbon
    rib = ribbon("CHRISTMAS SHOWDOWN")
    out2 = Image.new("RGBA", (max(W, rib.width + 24), H + rib.height), (0, 0, 0, 0))
    out2.alpha_composite(out, ((out2.width - W) // 2, 0))
    out2.alpha_composite(rib, ((out2.width - rib.width) // 2 + 10, H - 7))
    out2 = out2.crop(out2.getbbox())
    out2.save(OUT / "logo.png")
    print("logo", out2.size)


def ribbon(text):
    f = PRESS(8)
    tw = int(f.getlength(text)) + 2
    w, h = tw + 28, 16
    img = Image.new("RGBA", (w + 16, h + 6), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    # folded tails
    for side in (0, 1):
        x0 = 0 if side == 0 else w + 16 - 14
        pts = [(x0, 6), (x0 + 14, 6), (x0 + 14, h + 6), (x0, h + 6), (x0 + 5, h // 2 + 6)] if side == 0 else [(x0, 6), (x0 + 14, 6), (x0 + 9, h // 2 + 6), (x0 + 14, h + 6), (x0, h + 6)]
        d.polygon(pts, fill=(120, 10, 30, 255), outline=(14, 6, 30, 255))
    d.rectangle((8, 0, w + 7, h), fill=(214, 30, 52, 255), outline=(14, 6, 30, 255))
    d.line((9, 1, w + 6, 1), fill=(255, 120, 120, 255))
    d.line((9, h - 1, w + 6, h - 1), fill=(140, 12, 34, 255))
    d.line((9, 3, w + 6, 3), fill=(255, 210, 80, 255))
    d.line((9, h - 3, w + 6, h - 3), fill=(255, 210, 80, 255))
    d.text((8 + 14 + 1, 5), text, font=f, fill=(40, 4, 14, 255))
    d.text((8 + 14, 4), text, font=f, fill=(255, 255, 255, 255))
    return img


def word(name, text, fnt, bands, rings, shear=-0.14, track=0, shadow=(3, 4), lo=None):
    m = text_mask(text, fnt, shear=shear, track=track)
    img, _, _ = layer(m, bands, rings, shadow=shadow, lo=lo)
    img = img.crop(img.getbbox()); img.save(OUT / f"{name}.png"); print(name, img.size)


GOLD = [(.18, (255, 252, 214)), (.4, (255, 226, 92)), (.66, (255, 170, 34)), (1, (214, 86, 20))]
RED = [(.2, (255, 214, 214)), (.45, (255, 90, 90)), (.75, (220, 26, 48)), (1, (130, 8, 30))]
ICE = [(.2, (255, 255, 255)), (.5, (200, 236, 255)), (.8, (110, 180, 255)), (1, (60, 110, 220))]
STEEL = [(.25, (240, 240, 255)), (.5, (180, 186, 214)), (.8, (120, 124, 160)), (1, (80, 80, 120))]
DARK = (14, 6, 30)


def callouts():
    L = lambda s: LUCKY(s)
    word("vs", "VS", L(110), GOLD, [(2, (120, 14, 20)), (3, (255, 255, 255)), (1, DARK)], shear=-0.2, lo=(140, 40, 10))
    word("w_fight", "FIGHT!", L(84), RED, [(2, (60, 4, 14)), (3, (255, 220, 70)), (1, DARK)], lo=(100, 6, 20))
    word("w_ko", "K.O.", L(104), RED, [(2, (60, 4, 14)), (3, (255, 255, 255)), (1, DARK)], shear=-0.1, lo=(100, 6, 20))
    word("w_perfect", "PERFECT", L(60), GOLD, [(2, (100, 30, 10)), (2, (255, 255, 255)), (1, DARK)])
    word("w_time", "TIME OVER", L(56), ICE, [(2, (14, 24, 80)), (2, (255, 255, 255)), (1, DARK)])
    word("w_youwin", "YOU WIN", L(78), GOLD, [(2, (100, 30, 10)), (3, (226, 40, 60)), (1, DARK)], lo=(150, 60, 10))
    word("w_youlose", "YOU LOSE", L(70), STEEL, [(2, (30, 20, 60)), (2, (110, 90, 190)), (1, DARK)])
    word("w_draw", "DRAW GAME", L(56), STEEL, [(2, (30, 20, 60)), (2, (255, 255, 255)), (1, DARK)])
    word("w_continue", "CONTINUE?", L(60), GOLD, [(2, (100, 30, 10)), (2, (226, 40, 60)), (1, DARK)])
    word("w_gameover", "GAME OVER", L(66), STEEL, [(2, (40, 10, 30)), (2, (200, 30, 50)), (1, DARK)])
    word("w_clear", "ARCADE CLEAR", L(54), GOLD, [(2, (100, 30, 10)), (2, (226, 40, 60)), (1, DARK)], lo=(150, 60, 10))
    for n in "12345":
        word(f"w_round{n}", f"ROUND {n}", L(58), ICE, [(2, (14, 24, 80)), (2, (255, 255, 255)), (1, DARK)])
    word("w_final", "FINAL ROUND", L(54), RED, [(2, (60, 4, 14)), (2, (255, 220, 70)), (1, DARK)])
    for r, bands in (("S", GOLD), ("A", RED), ("B", ICE), ("C", STEEL)):
        word(f"rank_{r}", r, L(120), bands, [(2, DARK), (3, (255, 255, 255)), (1, DARK)], shear=-0.12)
    # Big countdown digits for CONTINUE.
    for d in "0123456789":
        word(f"d_{d}", d, L(120), GOLD, [(2, (90, 20, 10)), (3, (255, 255, 255)), (1, DARK)], shear=-0.08, lo=(150, 50, 10))


def circle_mask(size, r, cx=None, cy=None):
    m = Image.new("L", (size, size), 0); px = m.load()
    cx = (size - 1) / 2 if cx is None else cx; cy = (size - 1) / 2 if cy is None else cy
    for y in range(size):
        for x in range(size):
            if (x - cx) ** 2 + (y - cy) ** 2 <= r * r: px[x, y] = 255
    return m


def pad_buttons():
    """Arcade-style round buttons for the 1P touch pad: [normal | pressed] per colour."""
    S = 48
    cols = {
        "red": ((255, 120, 120), (232, 40, 56), (150, 14, 34)),
        "blue": ((140, 200, 255), (40, 120, 236), (20, 50, 150)),
        "yellow": ((255, 246, 170), (255, 200, 40), (190, 110, 10)),
        "green": ((170, 255, 170), (40, 190, 90), (14, 100, 50)),
        "purple": ((236, 180, 255), (160, 70, 230), (80, 20, 140)),
        "steel": ((230, 232, 250), (130, 136, 176), (60, 60, 100)),
    }
    sheet = Image.new("RGBA", (S * 2, S * len(cols)), (0, 0, 0, 0))
    for row, (name, (hi, mid, lo)) in enumerate(cols.items()):
        for state in (0, 1):
            img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
            body_off = 0 if state == 0 else 3
            ring = circle_mask(S, 22.5)
            img.alpha_composite(solid(ring, (14, 6, 30)))
            bezel = circle_mask(S, 21, cy=(S - 1) / 2)
            img.alpha_composite(solid(bezel, (36, 30, 60)))
            img.alpha_composite(solid(circle_mask(S, 19.5, cy=(S - 1) / 2 + 1), (10, 6, 22)))
            # cap: skirt then top
            skirt = circle_mask(S, 17, cy=(S - 1) / 2 + 2)
            img.alpha_composite(solid(skirt, lo))
            top = circle_mask(S, 16, cy=(S - 1) / 2 - 2 + body_off)
            img.alpha_composite(solid(top, mid))
            shine = circle_mask(S, 11, cx=(S - 1) / 2 - 4, cy=(S - 1) / 2 - 7 + body_off)
            img.alpha_composite(solid(ImageChops.multiply(shine, top), hi))
            spot = circle_mask(S, 3, cx=(S - 1) / 2 - 8, cy=(S - 1) / 2 - 10 + body_off)
            img.alpha_composite(solid(ImageChops.multiply(spot, top), (255, 255, 255)))
            sheet.alpha_composite(img, (state * S, row * S))
    sheet.save(OUT / "pad_buttons.png"); print("pad_buttons", sheet.size, list(cols))


def dpad():
    S = 72
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    def cross(off, col, grow=0):
        a, b = 24 - grow, 48 + grow
        d.rectangle((a + off, 2 - grow + off, b + off - 1, S - 3 + grow + off), fill=col)
        d.rectangle((2 - grow + off, a + off, S - 3 + grow + off, b + off - 1), fill=col)
    cross(0, (14, 6, 30, 255), 2); cross(2, (10, 6, 22, 255)); cross(0, (70, 70, 110, 255)); cross(0, (70, 70, 110, 255))
    d.rectangle((26, 4, 45, 45), fill=(96, 98, 140, 255)); d.rectangle((4, 26, 45, 45), fill=(96, 98, 140, 255))
    img.save(OUT / "dpad.png")


def frames():
    """9-slice frames: gold bevel and dark steel, 18x18, slice 6."""
    def bevel(name, ring, outer, light, mid, dark, inner):
        S = 18; img = Image.new("RGBA", (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
        d.rectangle((0, 0, S - 1, S - 1), fill=outer)
        d.rectangle((1, 1, S - 2, S - 2), fill=mid)
        d.line((1, 1, S - 2, 1), fill=light); d.line((1, 1, 1, S - 2), fill=light)
        d.line((1, S - 2, S - 2, S - 2), fill=dark); d.line((S - 2, 1, S - 2, S - 2), fill=dark)
        d.rectangle((3, 3, S - 4, S - 4), fill=ring)
        d.rectangle((4, 4, S - 5, S - 5), fill=inner)
        for (x, y) in ((2, 2), (S - 3, 2), (2, S - 3), (S - 3, S - 3)): d.point((x, y), fill=(255, 255, 255, 255))
        img.save(OUT / f"frame_{name}.png")
    bevel("gold", (60, 20, 10, 255), (14, 6, 30, 255), (255, 246, 180, 255), (255, 196, 50, 255), (170, 90, 14, 255), (18, 12, 44, 235))
    bevel("steel", (10, 8, 30, 255), (14, 6, 30, 255), (220, 226, 255, 255), (120, 128, 180, 255), (50, 50, 90, 255), (18, 14, 46, 235))
    bevel("red", (60, 4, 14, 255), (14, 6, 30, 255), (255, 170, 170, 255), (220, 34, 54, 255), (120, 10, 28, 255), (30, 8, 28, 240))


def cursor():
    """A chunky gold pointer, 2 frames (squash for the bob)."""
    sheet = Image.new("RGBA", (32, 16), (0, 0, 0, 0)); d = ImageDraw.Draw(sheet)
    for f in (0, 1):
        ox = f * 16 + (1 if f else 0)
        d.polygon([(ox + 1, 1), (ox + 13, 8), (ox + 1, 15)], fill=(14, 6, 30, 255))
        d.polygon([(ox + 2, 3), (ox + 11, 8), (ox + 2, 13)], fill=(255, 196, 40, 255))
        d.polygon([(ox + 2, 3), (ox + 11, 8), (ox + 2, 8)], fill=(255, 240, 150, 255))
        d.point((ox + 3, 5), fill=(255, 255, 255, 255))
    sheet.save(OUT / "cursor.png")


if __name__ == "__main__":
    logo(); callouts(); pad_buttons(); dpad(); frames(); cursor()
