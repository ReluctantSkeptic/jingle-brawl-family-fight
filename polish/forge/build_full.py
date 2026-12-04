#!/usr/bin/env python3
"""Assemble a full duel sheet (11 rows) from Luna-stills sheets made by full_prep.py + luna_batch.py.
- every sheet is keyed/sliced with generate2dsprite process --scale-strategy registered (one scale per sheet, jump lift kept)
- one sheet scale per Luna sheet: idle frames -> TARGET_H px median standing height; every other sheet's cell 0 (guard)
  -> the new idle frame 0 height; run -> median run height = RUN_K x idle height
- feet: lowest pixel -> 203 per frame (standing rows), jump keeps its lift (contacts = crouch/landing), run keeps flight per sheet row
- x: idle body centre -> IDLE_CX; other rows: median head centre -> the idle's; run: body centre -> idle body centre
- sp = hp frames 0,2,3,4,6,7 (sp_repoint.py: sp entries point at the hp atlas rects, no separate sp pixels); left = exact mirror; tips = farthest pixel; strike/ms kept from the current sheet
- a row whose Luna sheet is missing keeps its current frames, rescaled about the pivot to the new idle height (reported)
usage: py build_full.py <id> [--run-dir DIR] [--out PREFIX] [--review DIR]"""
import argparse, json, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps
ns = {}; exec(compile(Path(__file__).with_name("splice_run.py").read_text(encoding="utf-8").replace("\nmain()\n", "\n"), "splice_run.py", "exec"), ns)
ROWS, sheet_cells, pack = ns["ROWS"], ns["sheet_cells"], ns["pack"]
GEN = r"C:\Users\ystasyuk\Apps\KIDS\agent-sprite-forge-src\skills\generate2dsprite\scripts\generate2dsprite.py"
TARGET_H, RUN_K, IDLE_CX, FOOT = 170, 0.99, 120, 203
GRID = {"ih": (2, 5), "jw": (2, 5), "run": (2, 4), "fail": (2, 4), "hp": (2, 4), "hk": (3, 3), "lp": (2, 3), "lk": (2, 4)}
MAP = {"idle": ("ih", range(0, 6)), "hit": ("ih", range(6, 10)), "jump": ("jw", range(1, 6)), "wave": ("jw", range(6, 10)), "fail": ("fail", range(8)),
       "hp": ("hp", range(8)), "hk": ("hk", range(9)), "lp": ("lp", range(6)), "lk": ("lk", range(7)), "run": ("run", range(8))}
TIPS = {"lp", "hp", "lk", "hk", "sp"}
def frames(d, sh):
    p = d / "processed"
    if not list(p.glob("*-1.png")):
        r, c = GRID[sh]
        subprocess.run([sys.executable, GEN, "process", "--input", str(d / "sheet_raw.png"), "--target", "player", "--mode", "player_walk" if sh == "run" else "player_actions",
                        "--output-dir", str(p), "--key", "magenta", "--key-quality", "soft", "--rows", str(r), "--cols", str(c), "--cell-size", "384", "--fit-scale", "0.85",
                        "--scale-strategy", "registered", "--grid-rounding", "nearest"], check=True, capture_output=True)
    fs = sorted(p.glob("*-[0-9]*.png"), key=lambda q: int(q.stem.split("-")[-1])); return [Image.open(q).convert("RGBA") for q in fs]
def bb(im): return im.getbbox()
def hgt(im): b = bb(im); return b[3] - b[1]
def head_cx(im):
    a = np.asarray(im)[..., 3] > 127; ys = np.nonzero(a.any(1))[0]; t, b = ys[0], ys[-1]; xs = np.nonzero(a[t:int(t + 0.22 * (b - t))].any(0))[0]; return (xs[0] + xs[-1]) / 2
def body_cx(im):
    a = np.asarray(im)[..., 3] > 127; ys = np.nonzero(a.any(1))[0]; t, b = ys[0], ys[-1]; xs = np.nonzero(a[int(t + 0.3 * (b - t)):b + 1].any(0))[0]; return (xs[0] + xs[-1]) / 2
def scaled(im, s):
    r = im.resize((max(1, round(im.width * s)), max(1, round(im.height * s))), Image.LANCZOS); t = np.asarray(r).copy(); t[..., 3] = np.where(t[..., 3] >= 128, 255, 0)
    return Image.fromarray(t).crop(Image.fromarray(t).getbbox())
def place(ims, xs, bots):
    out = []
    for im, x, b in zip(ims, xs, bots):
        c = Image.new("RGBA", (256, 208)); c.paste(im, (round(x), FOOT + 1 - b), im); out.append(c)
    return out
def main():
    ap = argparse.ArgumentParser(); ap.add_argument("id"); ap.add_argument("--run-dir"); ap.add_argument("--out"); ap.add_argument("--review"); ap.add_argument("--duel", default="../../game/public/img/duel"); a = ap.parse_args()
    duel = Path(a.duel); m = json.loads((duel / f"{a.id}.json").read_text(encoding="utf-8")); at = Image.open(duel / f"{a.id}.webp").convert("RGBA"); old = sheet_cells(m, at)
    root = Path(f"rebuild/{a.id}"); src = {}
    for sh in GRID:
        d = root / sh
        if sh == "run" and a.run_dir: src[sh] = [Image.open(q).convert("RGBA") for q in sorted(Path(a.run_dir).glob("*-[0-9].png"), key=lambda q: int(q.stem.split("-")[-1]))]
        elif (d / "sheet_raw.png").exists(): src[sh] = frames(d, sh)
    assert "ih" in src, "idle sheet missing"
    rep = {"id": a.id, "rows": {}, "kept_old": []}
    idle_src = src["ih"][:6]; s_ih = TARGET_H / float(np.median([hgt(f) for f in idle_src]))
    idle = [scaled(f, s_ih) for f in idle_src]; idle_h0 = hgt(idle[0])
    cx_off = IDLE_CX - float(np.median([body_cx(f) for f in idle]))
    idle_cells = place(idle, [cx_off] * 6, [hgt(f) for f in idle])
    hcx = float(np.median([head_cx(c) for c in idle_cells])); bcx = float(np.median([body_cx(c) for c in idle_cells]))
    new = {"idle": idle_cells}; sheet_scale = {"ih": s_ih}
    for row in ["hit", "jump", "wave", "fail", "lp", "hp", "lk", "hk", "run"]:
        sh, idxs = MAP[row]
        if sh not in src or len(src[sh]) < max(idxs) + 1:
            k = TARGET_H / float(np.median([hgt(c) for c in old[("right", "idle")]])); cs = []
            for c in old[("right", row)]:
                b = bb(c); im = scaled(c.crop(b), k); x = 128 + (b[0] - 128) * k; y = 203 + (b[1] - 203) * k
                cc = Image.new("RGBA", (256, 208)); cc.paste(im, (round(x), round(y)), im); cs.append(cc)
            new[row] = cs; rep["kept_old"].append(row); continue
        fr = src[sh]
        if sh not in sheet_scale:
            sheet_scale[sh] = (RUN_K * TARGET_H / float(np.median([hgt(f) for f in fr]))) if sh == "run" else idle_h0 / hgt(fr[0])
        s = sheet_scale[sh]; ims = [scaled(fr[k], s) for k in idxs]
        if sh == "run" or sh == "jw" and row == "jump":
            raw = [fr[k] for k in idxs]; tops = []
            for k, f in zip(idxs, raw): tops.append(bb(f)[3] * s)              # lowest foot in the processed (registered) cell, scaled
            if row == "jump": g = max(tops[0], tops[4]); bots = [round(hgt(im) + (g - t)) if t < g else hgt(im) for im, t in zip(ims, tops)]
            else:
                bots = []
                for half in (range(0, 4), range(4, 8)):
                    g = max(tops[j] for j in half); bots += [round(hgt(ims[j]) + (g - tops[j])) for j in half]
        else: bots = [hgt(im) for im in ims]
        tmp = place(ims, [0] * len(ims), [hgt(im) for im in ims])
        if row == "run": xo = bcx - float(np.median([body_cx(c) for c in tmp]))
        else: xo = hcx - float(np.median([head_cx(c) for c in tmp]))
        new[row] = place(ims, [xo] * len(ims), bots)
        rep["rows"][row] = {"sheet": sh, "scale": round(s, 4), "h": [hgt(c) for c in new[row]], "bottom": [bb(c)[3] - 1 for c in new[row]]}
    new["sp"] = [new["hp"][j].copy() for j in (0, 2, 3, 4, 6, 7)]
    cells = {}
    for row in ROWS:
        assert len(new[row]) == len(m["directions"]["right"][row]["frames"]), (row, len(new[row]))
        cells[("right", row)] = new[row]; cells[("left", row)] = [ImageOps.mirror(c) for c in new[row]]
    atlas, pl = pack(cells); meta = {k: v for k, v in m.items() if k not in ("directions", "norm")}; meta["directions"] = {"right": {}, "left": {}}
    for d in ("right", "left"):
        for row in ROWS:
            fl = []
            for i, c in enumerate(cells[(d, row)]):
                x, y, im, b = pl[(d, row, i)]; e = {"ox": b[0], "oy": b[1], "w": im.width, "h": im.height}
                if row in TIPS:
                    al = np.asarray(cells[("right", row)][i])[..., 3] > 0; cols = np.nonzero(al.any(0))[0]; tx = int(cols.max()); ty = int(round(np.nonzero(al[:, tx])[0].mean()))
                    e["tip"] = [tx, ty] if d == "right" else [255 - tx, ty]
                e.update(x=x, y=y); fl.append(e)
            meta["directions"][d][row] = {**{k: v for k, v in m["directions"][d][row].items() if k != "frames"}, "frames": fl}
    out = Path(a.out or duel / a.id)
    atlas.save(str(out) + ".webp", "WEBP", quality=90, method=6); Path(str(out) + ".json").write_text(json.dumps(meta, separators=(",", ":")), encoding="utf-8")
    subprocess.run([sys.executable, str(Path(__file__).with_name("sp_repoint.py")), str(out)], check=True, capture_output=True)   # sp frames point at hp rects
    rep["idle_h"] = [hgt(c) for c in idle_cells]; rep["sheet_scale"] = {k: round(v, 4) for k, v in sheet_scale.items()}
    rep["run_unique"] = len({c.tobytes() for c in new["run"]})
    if a.review: Path(a.review).mkdir(parents=True, exist_ok=True); (Path(a.review) / f"{a.id}_build.json").write_text(json.dumps(rep, indent=1))
    print(json.dumps({k: rep[k] for k in ("id", "idle_h", "sheet_scale", "kept_old", "run_unique")}))
main()

