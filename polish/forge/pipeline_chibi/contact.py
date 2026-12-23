#!/usr/bin/env python3
"""Contact sheet of every row of a built duel sheet (right side, 1x cells on a checker-free grey, row labels, strike frames marked).
usage: py contact.py <prefix(.json/.webp)> <out.png> [--scale 1] [--title TEXT]"""
import json, sys
from PIL import Image, ImageDraw
ROWS = ["idle", "run", "jump", "wave", "fail", "lp", "hp", "lk", "hk", "sp", "hit"]
a = sys.argv; pre, out = a[1], a[2]; S = int(a[a.index("--scale") + 1]) if "--scale" in a else 1; title = a[a.index("--title") + 1] if "--title" in a else pre
m = json.load(open(pre + ".json", encoding="utf-8")); at = Image.open(pre + ".webp").convert("RGBA"); W, H = m["cell"]; px, py = m["pivot"]
n = max(len(m["directions"]["right"][r]["frames"]) for r in ROWS); L = 60
img = Image.new("RGB", (L + n * W * S, 24 + len(ROWS) * H * S), (206, 210, 218)); d = ImageDraw.Draw(img); d.text((4, 4), title, fill=(0, 0, 0))
for k, r in enumerate(ROWS):
    row = m["directions"]["right"][r]; st = row.get("strike"); y0 = 24 + k * H * S; d.text((4, y0 + 4), r, fill=(0, 0, 0))
    for j, f in enumerate(row["frames"]):
        c = Image.new("RGBA", (W, H)); c.paste(at.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"]))
        x0 = L + j * W * S
        if st and st[0] <= j <= st[1]: d.rectangle((x0, y0, x0 + W * S - 1, y0 + H * S - 1), fill=(236, 214, 200))
        d.line((x0, y0 + py * S, x0 + W * S, y0 + py * S), fill=(150, 150, 160)); d.line((x0 + px * S, y0 + H * S - 8, x0 + px * S, y0 + H * S), fill=(150, 150, 160))
        img.paste(c.resize((W * S, H * S), Image.NEAREST), (x0, y0), c.resize((W * S, H * S), Image.NEAREST))
        if "tip" in f: tx, ty = f["tip"]; d.ellipse((x0 + tx * S - 3, y0 + ty * S - 3, x0 + tx * S + 3, y0 + ty * S + 3), outline=(220, 0, 0))
img.save(out); print(out, img.size)
