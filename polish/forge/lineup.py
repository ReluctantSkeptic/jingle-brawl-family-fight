#!/usr/bin/env python3
"""In-game-size lineup (x1.25) of every fighter in duel/index.json: idle 0 and run 0, sorted by height tier.
Forge-built fighters are labelled. usage: py lineup.py <repo_root> <out.png> [forge ids comma]"""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(sys.argv[1]); out = sys.argv[2]; forge = set((sys.argv[3] if len(sys.argv) > 3 else "").split(","))
duel = root / "game/public/img/duel"; ids = json.load(open(duel / "index.json"))["chars"]
tiers = json.load(open(root / "polish/forge/tiers.json"))["tiers"]; pct = {i: t["pct"] for t in tiers for i in t["ids"]}
ids.sort(key=lambda i: (pct.get(i, 0), i))

def cel(id, row, i=0):
    m = json.load(open(duel / f"{id}.json")); a = Image.open(duel / f"{id}.webp").convert("RGBA")
    f = m["directions"]["right"][row]["frames"][i]; c = Image.new("RGBA", (256, 208)); c.paste(a.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"])); return c

z = 1.25; cw = int(150 * z); ch = int(208 * z); per = 15
rows = [ids[k:k + per] for k in range(0, len(ids), per)]
im = Image.new("RGB", (cw * per + 20, (ch * 2 + 40) * len(rows)), (52, 56, 68)); d = ImageDraw.Draw(im)
for r, chunk in enumerate(rows):
    y0 = r * (ch * 2 + 40)
    for k, id in enumerate(chunk):
        for j, row in enumerate(("idle", "run")):
            c = cel(id, row).crop((53, 0, 203, 208)).resize((cw, ch), Image.LANCZOS); im.paste(c, (10 + k * cw, y0 + 20 + j * ch), c)
        d.text((12 + k * cw, y0 + 4), f"{id}{' *forge' if id in forge else ''} {pct.get(id, '?')}%", fill=(255, 220, 120) if id in forge else "white")
    for j in range(2): d.line((0, y0 + 20 + j * ch + int(203 * z), im.width, y0 + 20 + j * ch + int(203 * z)), fill=(255, 90, 90))
im.save(out); print(out, len(ids))
