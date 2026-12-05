#!/usr/bin/env python3
"""Chibi post-process into the CURRENT duel contract (drop-in): runs polish/forge/build_full.py unchanged in logic
(11 rows, frame counts, feet y=203, pivot [128,203], sp = hp 0,2,3,4,6,7, left = exact mirror, tips = farthest pixel,
strike windows and ms copied from the current sheet) and adds ONE step before packing: the Nov 29 SpriteGrid
(build_duel_atlases.py / sprite_grid.py): BOX 1/2 -> one palette learned per fighter (<= 64 colours) -> binary alpha -> NEAREST x2,
so every cell sits on the same 2x2 world grid as the Nov 30 originals, then outline(): the Nov 30 dark silhouette outline restored on the native grid. Rows without a new sheet keep their current frames (rescaled, gridded; reported).
Output must go to a folder named "pixel" (<run>/<id>/pixel/<id>): sp_repoint.py only writes LOSSLESS WebP there (lossy WebP breaks the grid/palette, as the Nov 29 build also used lossless).
Baked heights (bake.py): the idle median height is the fighter's on-screen relative height in the cell (Roman 170 px .. Remi/Shiloh 85 px)
instead of 170 px for everyone; the game then draws every sheet at one uniform scale (index.json heights.scale), so the 2x blocks stay chunky.
usage (from polish/forge): py pipeline_chibi/build.py <id> --root <run_dir> --out <run_dir>/<id>/pixel/<id> [--review DIR]"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps
from scipy import ndimage as ndi
P = Path(__file__).resolve().parent; FORGE = P.parent
sys.path.insert(0, str(P)); from sprite_grid import SpriteGrid, PALETTE_SIZE; from bake import target_px
def outline(c, dark):
    """Nov 30 dark outline on the native grid: every silhouette-edge pixel (4-neighbour, holes included) that is not already dark
    (luma > 95, the qa ring test) takes the fighter's darkest palette colour. Inside the silhouette, so size and feet do not move.
    Needed because the baked kids (85-110 px) lose the generator's 1-2 px outline when they are scaled down."""
    a = np.array(c); n = a[0::2, 0::2].copy(); al = n[..., 3] > 0
    edge = al & ~ndi.binary_erosion(al, structure=np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]], bool), border_value=0)
    L = 0.299 * n[..., 0] + 0.587 * n[..., 1] + 0.114 * n[..., 2]; m = edge & (L > 95); n[m, :3] = dark
    return Image.fromarray(n.repeat(2, 0).repeat(2, 1))
def chibi(cells):
    right = [c for (d, r), cs in cells.items() if d == "right" for c in cs]
    W = 256 * len(right); mont = Image.new("RGBA", (W, 208))
    for k, c in enumerate(right): mont.paste(c, (256 * k, 0))
    grid = SpriteGrid(mont, limit=PALETTE_SIZE); out = {}
    g = np.array(grid.apply(mont)); op = g[..., 3] > 0; px = g[op][:, :3].astype(int)
    dark = tuple(px[np.argmin(0.299 * px[:, 0] + 0.587 * px[:, 1] + 0.114 * px[:, 2])])     # the darkest learned palette colour
    for (d, r), cs in cells.items():
        if d == "right": out[(d, r)] = [outline(grid.apply(c), dark) for c in cs]
    for (d, r), cs in cells.items():
        if d == "left": out[(d, r)] = [ImageOps.mirror(c) for c in out[("right", r)]]
    return out
src = (FORGE / "build_full.py").read_text(encoding="utf-8")
src = src.replace('ap.add_argument("id");', 'ap.add_argument("id"); ap.add_argument("--root", default="rebuild");', 1)
src = src.replace('root = Path(f"rebuild/{a.id}")', 'root = Path(a.root) / a.id', 1)
src = src.replace("atlas, pl = pack(cells);", "cells = CHIBI(cells); atlas, pl = pack(cells);", 1)
# dedicated special row (Dec 5, FGDF-22): if <root>/<id>/sp/sheet_raw.png exists (2x3 throw sheet), the sp row is those 6 frames
# (scaled/aligned like every other row) instead of sp = hp 0,2,3,4,6,7, sp_repoint.py is skipped and strike.sp = SP_STRIKE (release..end)
import json; _ID = sys.argv[1]; _RUSH = json.loads((P / "people.json").read_text(encoding="utf-8")).get(_ID, {}).get("sp_kind") == "rush"   # rush: 8-frame sp (2x4), strike = spin loop 3-6
SP_GRID, SP_N, SP_STRK = ((2, 4), 8, [3, 6]) if _RUSH else ((2, 3), 6, [4, 5])
SP_STRK = json.loads((P / "people.json").read_text(encoding="utf-8")).get(_ID, {}).get("sp_strike", SP_STRK)   # per-fighter loop (e.g. Esty's slide)
def DESPECK(c, near=12):
    """dedicated sp cells: drop stray bits cut in from a neighbouring generator cell (small pieces far from the figure);
    small pieces next to it (a sparkle, a leaf) stay"""
    import numpy as np; from scipy import ndimage as ndi; from PIL import Image
    a = np.asarray(c).copy(); al = a[..., 3] > 0; lab, n = ndi.label(al, structure=np.ones((3, 3), bool))
    if n <= 1: return c
    sizes = ndi.sum(al, lab, range(1, n + 1)); main = 1 + int(np.argmax(sizes)); ys, xs = np.nonzero(lab == main)
    x0, x1, y0, y1 = xs.min() - near, xs.max() + near, ys.min() - near, ys.max() + near
    for k in range(1, n + 1):
        if k == main or sizes[k - 1] >= 0.08 * sizes.max(): continue
        ky, kx = np.nonzero(lab == k)
        if kx.max() < x0 or kx.min() > x1 or ky.max() < y0 or ky.min() > y1: a[lab == k, 3] = 0
    return Image.fromarray(a)
src = src.replace("    cells = {}" + chr(10) + "    for row in ROWS:", "    if 'sp' in src: new['sp'] = [DESPECK(c) for c in new['sp']]" + chr(10) + "    cells = {}" + chr(10) + "    for row in ROWS:", 1)
src = src.replace('assert len(new[row]) == len(m["directions"]["right"][row]["frames"]), (row, len(new[row]))', 'assert len(new[row]) == len(m["directions"]["right"][row]["frames"]) or row == "sp", (row, len(new[row]))', 1)   # rush sp row: 8 frames
src = src.replace('"lk": (2, 4)}', '"lk": (2, 4), "sp": %r}' % (SP_GRID,), 1)
src = src.replace('"run": ("run", range(8))}', '"run": ("run", range(8)), "sp": ("sp", range(%d))}' % SP_N, 1)
src = src.replace('for row in ["hit", "jump", "wave", "fail", "lp", "hp", "lk", "hk", "run"]:', 'for row in ["hit", "jump", "wave", "fail", "lp", "hp", "lk", "hk", "run"] + (["sp"] if "sp" in src else []):', 1)
src = src.replace('    new["sp"] = [new["hp"][j].copy() for j in (0, 2, 3, 4, 6, 7)]', '    if "sp" not in new: new["sp"] = [new["hp"][j].copy() for j in (0, 2, 3, 4, 6, 7)]', 1)
src = src.replace('meta = {k: v for k, v in m.items() if k not in ("directions", "norm")};', 'meta = {k: v for k, v in m.items() if k not in ("directions", "norm")}; meta["strike"] = {**meta["strike"], "sp": SP_STRIKE} if "sp" in src else meta["strike"];', 1)
src = src.replace('    subprocess.run([sys.executable, str(Path(__file__).with_name("sp_repoint.py")), str(out)], check=True, capture_output=True)',
                  '    if "sp" not in src: subprocess.run([sys.executable, str(Path(__file__).with_name("sp_repoint.py")), str(out)], check=True, capture_output=True)\n    else: SAVE_LOSSLESS(out)', 1)
assert src.count('"sp": %r' % (SP_GRID,)) == 1 and src.count('["sp"] if "sp" in src') == 1 and "SP_STRIKE" in src and "SAVE_LOSSLESS" in src
src = src.replace('atlas.save(str(out) + ".webp", "WEBP", quality=90, method=6)', 'atlas.save(str(out) + ".webp", "WEBP", lossless=True, method=6)', 1)   # lossy WebP would break the 2x grid and palette
src = src.replace("TARGET_H, RUN_K, IDLE_CX, FOOT = 170,", "TARGET_H, RUN_K, IDLE_CX, FOOT = BAKED_H,", 1)
assert src.count("CHIBI(") == 1 and "= BAKED_H," in src and "a.root" in src and "lossless=True" in src
assert Path(sys.argv[sys.argv.index("--out") + 1]).parent.name == "pixel", "--out must be <...>/pixel/<id> (lossless WebP)"
# baked height: build_full scales the SOURCE idle median to BAKED_H, but binary alpha + the 2x grid can shave 1-3 px off the result,
# so re-run with a corrected request until the built idle median is within 1 px of the ladder target (height_scales.py checks it)
import json, statistics
code = compile(src, str(FORGE / "build_full.py"), "exec"); want = target_px(sys.argv[1]); ask = want; outp = Path(sys.argv[sys.argv.index("--out") + 1])
for k in range(4):
    exec(code, {"__name__": "__main__", "__file__": str(FORGE / "build_full.py"), "CHIBI": chibi, "BAKED_H": ask, "SP_STRIKE": SP_STRK, "DESPECK": DESPECK, "SAVE_LOSSLESS": lambda out: None})
    m = json.loads(Path(str(outp) + ".json").read_text(encoding="utf-8")); got = statistics.median(m["pivot"][1] + 1 - f["oy"] for f in m["directions"]["right"]["idle"]["frames"])
    print(json.dumps({"baked_target": round(want, 1), "asked": round(ask, 1), "built_median": got}))
    if abs(got - want) <= 1: break
    ask *= want / got
