#!/usr/bin/env python3
"""2-up comparison: Method A cells vs Method B cells, in-game scale (x1.25) and an animated side-by-side.
usage: py compare.py <a_dir_with_idle_N.png> <b_dir_with_idle_N.png> <outdir> <a_ms> <b_ms>"""
import sys
from pathlib import Path
from PIL import Image, ImageDraw

def load(d): return [Image.open(p).convert("RGBA") for p in sorted(Path(d).glob("idle_*.png"), key=lambda p: int(p.stem.split("_")[1]))]
a, b = load(sys.argv[1]), load(sys.argv[2]); out = Path(sys.argv[3]); out.mkdir(parents=True, exist_ok=True)
ams, bms = int(sys.argv[4]), int(sys.argv[5]); z = 1.25; cw, ch = int(256 * z), int(208 * z); bg = (52, 56, 68)
n = max(len(a), len(b)); im = Image.new("RGB", (cw * n + 160, ch * 2 + 40), bg); d = ImageDraw.Draw(im)
for r, (lab, cells) in enumerate((("A: trimmed skill + Luna", a), ("B: agent-sprite-forge", b))):
    y = 20 + r * (ch + 10); d.text((8, y + ch // 2), lab, fill="white")
    for k, c in enumerate(cells):
        cc = c.resize((cw, ch), Image.NEAREST); im.paste(cc, (150 + k * cw, y), cc)
    d.line((150, y + int(203 * z), im.width, y + int(203 * z)), fill=(255, 90, 90))
im.save(out / "compare_2up_ingame.png")
# animated: one tick = 10 ms, each side advances on its own timing
total = max(len(a) * ams, len(b) * bms); frames = []; t = 0; step = 30
while t < total * 2:
    f = Image.new("RGB", (512 * 2 + 30, 416 + 30), bg); dd = ImageDraw.Draw(f)
    for k, (lab, cells, ms) in enumerate((("A trimmed+Luna", a, ams), ("B agent-sprite-forge", b, bms))):
        c = cells[(t // ms) % len(cells)].resize((512, 416), Image.NEAREST); f.paste(c, (10 + k * 522, 26), c); dd.text((14 + k * 522, 6), lab, fill="white")
    frames.append(f.convert("P", palette=Image.ADAPTIVE)); t += step
frames[0].save(out / "compare_2up_loop.gif", save_all=True, append_images=frames[1:], duration=step, loop=0)
print("ok", len(a), len(b), len(frames))
