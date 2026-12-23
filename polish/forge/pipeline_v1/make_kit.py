#!/usr/bin/env python3
"""Build the pipeline_v1 style-kit boards from the approved consistent-group sheets (pinned commit; run once, output is frozen in kit/).
Exemplars (age groups): shiloh toddler, nora small kid, mars kid, bella older kid, inna woman, slavic man, grandpa elder.
Esther is deliberately NOT used (Dec 1 identity leak). Resize: LANCZOS only (never nearest).
  kit/style_board_color.png  7 exemplars, original colours (K1)
  kit/style_board_mono.png   same, desaturated to a neutral grey 'mannequin' palette (K2): keeps outline, cel shading, eye, proportions; drops hair/outfit colour identity
Source frames: each exemplar's own Luna guard cell (polish/forge/rebuild/<id>/ih/processed/player_actions-1.png, the raw
generated resolution, ~290 px tall) so the board shows the real generated line work, not a 170 px sheet frame upscaled.
usage: make_kit.py <duel_dir (for index.json heights)> <guard_dir (files <id>_guard.png)>"""
import json, sys
from pathlib import Path
from PIL import Image, ImageOps
sys.path.insert(0, str(Path(__file__).parent)); from qa import load_sheet_idle
EX = ["shiloh", "nora", "mars", "bella", "inna", "slavic", "grandpa"]
def board(d, mono=False):
    st = json.load(open(f"{d}/index.json"))["heights"]["standing_px"]; S = 2.6; figs = []
    for i in EX:
        c = Image.open(f"{G}/{i}_guard.png").convert("RGBA"); c = c.crop(c.getbbox()); h = round(st[i] * S); c = c.resize((round(c.width * h / c.height), h), Image.LANCZOS)
        if mono:
            g = ImageOps.grayscale(c.convert("RGB")); g = ImageOps.autocontrast(g, cutoff=1)
            col = ImageOps.colorize(g, black=(10, 10, 14), white=(236, 236, 240), mid=(150, 152, 160)); col.putalpha(c.getchannel("A")); c = col
        figs.append(c)
    gap = 40; W = sum(f.width for f in figs) + gap * (len(figs) + 1); H = max(f.height for f in figs) + 2 * gap
    b = Image.new("RGBA", (W, H), (255, 255, 255, 255)); x = gap
    for f in figs: b.alpha_composite(f, (x, H - gap - f.height)); x += f.width + gap
    return b.convert("RGB")
d = sys.argv[1]; G = sys.argv[2]; out = Path(__file__).parent / "kit"; out.mkdir(exist_ok=True)
board(d).save(out / "style_board_color.png"); board(d, True).save(out / "style_board_mono.png"); print("ok")
