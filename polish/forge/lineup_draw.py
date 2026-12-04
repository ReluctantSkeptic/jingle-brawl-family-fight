#!/usr/bin/env python3
"""29-fighter lineup at DRAW scale (index.json scale x 1.25): right idle 0 on one ground line, sorted by height; label = stage height / head h (head_table marks).
usage: py polish/forge/lineup_draw.py <out.png>"""
import json, re, sys
from PIL import Image, ImageDraw
D = "game/public/img/duel"; idx = json.load(open(f"{D}/index.json")); sc = idx["heights"]["scale"]
tab = {}
for l in open("polish/forge/_pack2/rebuild/head_table.md", encoding="utf-8"):
    c = [x.strip() for x in l.split("|")]
    if len(c) > 9 and c[1] not in ("fighter", "---"): tab[c[1]] = (c[3], c[5])
cells = []
for i in idx["chars"]:
    m = json.load(open(f"{D}/{i}.json")); at = Image.open(f"{D}/{i}.webp").convert("RGBA"); f = m["directions"]["right"]["idle"]["frames"][0]
    c = Image.new("RGBA", (256, 208)); c.paste(at.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"])); s = sc[i] * 1.25
    c = c.resize((round(256 * s), round(208 * s)), Image.LANCZOS); bb = c.getbbox(); cells.append((bb[3] - bb[1], i, c.crop((bb[0], 0, bb[2], bb[3]))))
cells.sort(); G = 300; W = sum(c[2].width for c in cells) + 8 * len(cells) + 20
b = Image.new("RGBA", (W, G + 60), (40, 44, 56, 255)); d = ImageDraw.Draw(b); x = 10
for h, i, c in cells:
    b.alpha_composite(c, (x, G - c.height)); hh = tab.get(i, ("?", "?"))
    d.text((x, G + 6), i, fill="white"); d.text((x, G + 20), f"h {hh[0]}", fill=(255, 220, 120)); d.text((x, G + 34), f"head {hh[1]}", fill=(140, 220, 255)); x += c.width + 8
d.line((0, G, W, G), fill=(255, 90, 90)); b.save(sys.argv[1]); print(sys.argv[1], b.size)
