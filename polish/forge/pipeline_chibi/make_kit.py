#!/usr/bin/env python3
"""Rebuild kit/style_kit.png from git (no binary in the commit): right-facing idle frame 0 of the Nov 30 duel sheets at 9299d54,
trimmed, NEAREST x2, on white, two rows of 7 (kit/exemplars.json). Run from the repo root or polish/forge.
usage: py pipeline_chibi/make_kit.py"""
import io, json, subprocess
from pathlib import Path
from PIL import Image
P = Path(__file__).resolve().parent; E = json.loads((P / "kit/exemplars.json").read_text(encoding="utf-8"))
def git(path): return subprocess.check_output(["git", "show", f"{E['commit']}:{path}"], cwd=P)
def idle0(cid):
    m = json.loads(git(f"game/public/img/duel/{cid}.json")); sh = Image.open(io.BytesIO(git(f"game/public/img/duel/{cid}.webp"))).convert("RGBA")
    f = m["directions"]["right"]["idle"]["frames"][0]; c = Image.new("RGBA", tuple(m["cell"])); c.paste(sh.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"])); return c.crop(c.getbbox())
cells = [idle0(c) for c in E["kids"] + E["adults"]]; rows = [cells[:7], cells[7:]]; S, pad = 2, 24; H = max(c.height for c in cells) * S
W = max(sum(c.width * S + pad for c in r) for r in rows) + pad; board = Image.new("RGB", (W, (H + pad) * 2 + pad), "white"); y = pad
for r in rows:
    x = pad
    for c in r:
        im = c.resize((c.width * S, c.height * S), Image.NEAREST); board.paste(im, (x, y + H - im.height), im); x += im.width + pad
    y += H + pad
(P / "kit").mkdir(exist_ok=True); board.save(P / "kit/style_kit.png"); print("kit/style_kit.png", board.size)
