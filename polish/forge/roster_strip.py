"""usage: py roster_strip.py <out.png> <dir> id [id ...]  -> one line per fighter: idle0 | run 0-7 | jump2 | wave1 | fail6 | lp3 | hp4 | lk3 | hk5 | hit1"""
import json, sys
from PIL import Image, ImageDraw
out, D, ids = sys.argv[1], sys.argv[2], sys.argv[3:]
import os
pick = [tuple((p.split(":")[0], int(p.split(":")[1]))) for p in os.environ["PICK"].split(",")] if os.environ.get("PICK") else [("idle", 0)] + [("run", k) for k in range(8)] + [("jump", 2), ("wave", 1), ("fail", 6), ("lp", 3), ("hp", 4), ("lk", 3), ("hk", 5), ("hit", 1)]
z = 0.42; cw, ch = int(170 * z), int(208 * z); b = Image.new("RGBA", (70 + len(pick) * cw, ch * len(ids)), (52, 56, 68, 255)); d = ImageDraw.Draw(b)
for r, i in enumerate(ids):
    m = json.load(open(f"{D}/{i}.json")); at = Image.open(f"{D}/{i}.webp").convert("RGBA"); d.text((3, r * ch + ch // 2), i, fill="white")
    for k, (row, j) in enumerate(pick):
        f = m["directions"]["right"][row]["frames"][j]; c = Image.new("RGBA", (256, 208)); c.paste(at.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"]))
        b.alpha_composite(c.crop((43, 0, 213, 208)).resize((cw, ch), Image.LANCZOS), (70 + k * cw, r * ch))
b.save(out)

