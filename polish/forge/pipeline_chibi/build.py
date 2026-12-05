#!/usr/bin/env python3
"""Chibi post-process into the CURRENT duel contract (drop-in): runs polish/forge/build_full.py unchanged in logic
(11 rows, frame counts, guard 170 px, feet y=203, pivot [128,203], sp = hp 0,2,3,4,6,7, left = exact mirror, tips = farthest pixel,
strike windows and ms copied from the current sheet) and adds ONE step before packing: the Nov 29 SpriteGrid
(build_duel_atlases.py / sprite_grid.py): BOX 1/2 -> one palette learned per fighter (<= 64 colours) -> binary alpha -> NEAREST x2,
so every cell sits on the same 2x2 world grid as the Nov 30 originals. Rows without a new sheet keep their current frames (rescaled, gridded; reported).
Output must go to a folder named "pixel" (<run>/<id>/pixel/<id>): sp_repoint.py only writes LOSSLESS WebP there (lossy WebP breaks the grid/palette, as the Nov 29 build also used lossless).
usage (from polish/forge): py pipeline_chibi/build.py <id> --root <run_dir> --out <run_dir>/<id>/pixel/<id> [--review DIR]"""
import sys
from pathlib import Path
from PIL import Image, ImageOps
P = Path(__file__).resolve().parent; FORGE = P.parent
sys.path.insert(0, str(P)); from sprite_grid import SpriteGrid, PALETTE_SIZE
def chibi(cells):
    right = [c for (d, r), cs in cells.items() if d == "right" for c in cs]
    W = 256 * len(right); mont = Image.new("RGBA", (W, 208))
    for k, c in enumerate(right): mont.paste(c, (256 * k, 0))
    grid = SpriteGrid(mont, limit=PALETTE_SIZE); out = {}
    for (d, r), cs in cells.items():
        if d == "right": out[(d, r)] = [grid.apply(c) for c in cs]
    for (d, r), cs in cells.items():
        if d == "left": out[(d, r)] = [ImageOps.mirror(c) for c in out[("right", r)]]
    return out
src = (FORGE / "build_full.py").read_text(encoding="utf-8")
src = src.replace('ap.add_argument("id");', 'ap.add_argument("id"); ap.add_argument("--root", default="rebuild");', 1)
src = src.replace('root = Path(f"rebuild/{a.id}")', 'root = Path(a.root) / a.id', 1)
src = src.replace("atlas, pl = pack(cells);", "cells = CHIBI(cells); atlas, pl = pack(cells);", 1)
src = src.replace('atlas.save(str(out) + ".webp", "WEBP", quality=90, method=6)', 'atlas.save(str(out) + ".webp", "WEBP", lossless=True, method=6)', 1)   # lossy WebP would break the 2x grid and palette
assert src.count("CHIBI(") == 1 and "a.root" in src and "lossless=True" in src
assert Path(sys.argv[sys.argv.index("--out") + 1]).parent.name == "pixel", "--out must be <...>/pixel/<id> (lossless WebP)"
exec(compile(src, str(FORGE / "build_full.py"), "exec"), {"__name__": "__main__", "__file__": str(FORGE / "build_full.py"), "CHIBI": chibi})
