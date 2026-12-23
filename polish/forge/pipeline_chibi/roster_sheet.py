#!/usr/bin/env python3
"""Roster sheet: every fighter's idle 0, heavy-punch contact frame (first strike frame) and a run frame, side by side at IN-GAME
relative size (each sheet x its index.json heights.scale, one uniform scale for baked sheets), feet on one ground line, sorted by height.
usage (repo root): py polish/forge/pipeline_chibi/roster_sheet.py <out.png> [--zoom 2] [--ids a,b,..] [--duel game/public/img/duel]"""
import json, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
a = sys.argv; out = a[1]; Z = float(a[a.index("--zoom") + 1]) if "--zoom" in a else 1.0; D = Path(a[a.index("--duel") + 1]) if "--duel" in a else Path("game/public/img/duel")
idx = json.loads((D / "index.json").read_text(encoding="utf-8")); H = idx["heights"]
ids = a[a.index("--ids") + 1].split(",") if "--ids" in a else sorted(idx["chars"], key=lambda i: (H["pct"][i], i))
def cell(m, at, row, k):
    f = m["directions"]["right"][row]["frames"][k]; c = Image.new("RGBA", tuple(m["cell"])); c.paste(at.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"])); return c
try: F = ImageFont.truetype("arial.ttf", 14)
except Exception: F = ImageFont.load_default()
COLW = int(190 * Z); BAND = int(215 * Z); top = 30
img = Image.new("RGB", (60 + COLW * len(ids), top + 3 * BAND + 20), (214, 218, 226)); d = ImageDraw.Draw(img)
d.text((6, 6), "in-game relative size (heights.scale %s, nearest), sorted by height; bands: idle / heavy punch contact / run" % ("uniform %.4f" % H["scale"][ids[0]] if H.get("baked") else "per fighter"), fill=(0, 0, 0), font=F)
for b, name in enumerate(["idle", "hp hit", "run"]): d.text((6, top + b * BAND + BAND // 2), name, fill=(0, 0, 0), font=F)
for k, i in enumerate(ids):
    m = json.loads((D / f"{i}.json").read_text(encoding="utf-8")); at = Image.open(D / f"{i}.webp").convert("RGBA"); s = H["scale"][i] / max(H["scale"].values()) * Z
    px, py = m["pivot"]; hp0 = m["directions"]["right"]["hp"].get("strike", [3, 4])[0]
    for b, (row, j) in enumerate([("idle", 0), ("hp", hp0), ("run", 2)]):
        c = cell(m, at, row, j); W, Hh = c.size; c = c.resize((max(1, round(W * s)), max(1, round(Hh * s))), Image.NEAREST)
        gx = 60 + k * COLW + COLW // 2 - round(px * s) - int(20 * Z); gy = top + (b + 1) * BAND - 8 - round(py * s)
        img.paste(c, (gx, gy), c); d.line((60 + k * COLW, top + (b + 1) * BAND - 8, 60 + (k + 1) * COLW - 4, top + (b + 1) * BAND - 8), fill=(120, 120, 130))
    d.text((60 + k * COLW + 4, top + 3 * BAND), f"{i} {H['ladder_pct'][i]:.0f}%", fill=(0, 0, 0), font=F)
img.save(out); print(out, img.size)
