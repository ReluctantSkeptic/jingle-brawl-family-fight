#!/usr/bin/env python3
"""Splice stills-made frames (keyed frames from generate2dsprite process --scale-strategy registered) into ONE row of a duel sheet.
- scale: the fighter's idle head (top of hair to chin, skin pixels) / the new frames' median head
- feet: --ground each   every frame's lowest pixel -> 203 (standing/attack rows: one foot always planted)
        --ground jump   frames --contact (default first,last) set the ground; the others keep their drawn lift (never below 203)
        --ground shared lowest pixel of the whole set -> 203 (fail / knockdown rows)
- x: new frames' median head centre -> the old row's median head centre
- right row replaced, left row = exact mirror; tips recomputed (right: rightmost pixel, left: 255-x); everything else kept
usage: py splice_row.py <id> <row> <frames_dir> [--pick 0,1,2] [--scale-from 5,6] [--match-height] [--ground each|jump|shared] [--src PREFIX] [--out PREFIX] [--pixel] [--review DIR]"""
import argparse, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps
src_txt = Path(__file__).with_name("splice_run.py").read_text(encoding="utf-8").replace("\nmain()\n", "\n")
ns = {}; exec(compile(src_txt, "splice_run.py", "exec"), ns)
ROWS, FOOT_Y, sheet_cells, head, pack, snap_palette = ns["ROWS"], ns["FOOT_Y"], ns["sheet_cells"], ns["head"], ns["pack"], ns["snap_palette"]

def head_cx(im):
    a = np.asarray(im)[..., 3] > 127; ys = np.nonzero(a.any(1))[0]; t, b = ys[0], ys[-1]; band = a[t:int(t + 0.25 * (b - t))]
    xs = np.nonzero(band.any(0))[0]; return (xs[0] + xs[-1]) / 2

def main():
    ap = argparse.ArgumentParser(); ap.add_argument("id"); ap.add_argument("row"); ap.add_argument("frames"); ap.add_argument("--pick"); ap.add_argument("--scale-from", help="frame indices (of all frames, before --pick) whose head sets the scale; default the picked frames")
    ap.add_argument("--ground", default="each"); ap.add_argument("--contact"); ap.add_argument("--src"); ap.add_argument("--out"); ap.add_argument("--pixel", action="store_true"); ap.add_argument("--review"); ap.add_argument("--match-height", action="store_true", help="scale = idle frame 0 height / median height of the --scale-from frames (guard cells), instead of the head ratio")
    ap.add_argument("--duel", default="../../game/public/img/duel"); a = ap.parse_args()
    srcp = Path(a.src) if a.src else Path(a.duel) / a.id
    m = json.loads(Path(str(srcp) + ".json").read_text(encoding="utf-8")); at = Image.open(str(srcp) + ".webp").convert("RGBA"); cells = sheet_cells(m, at)
    allf = sorted(Path(a.frames).glob("*-[0-9]*.png"), key=lambda p: int(p.stem.split("-")[-1]))
    src = [Image.open(p).convert("RGBA") for p in allf]
    ref = [src[int(k)] for k in a.scale_from.split(",")] if a.scale_from else None
    if a.pick: src = [src[int(k)] for k in a.pick.split(",")]
    ref = ref or src
    old = cells[("right", a.row)]; assert len(src) == len(old), (len(src), len(old))
    ih = float(np.median([h for h in (head(c)[0] for c in cells[("right", "idle")]) if h]))
    nh = float(np.median([h for h in (head(c)[0] for c in ref) if h])); s = ih / nh
    if a.match_height:
        b0 = cells[("right", "idle")][0].getbbox(); s = (b0[3] - b0[1]) / float(np.median([r.getbbox()[3] - r.getbbox()[1] for r in ref]))
    pal = None
    if a.pixel: A = np.asarray(at); pal = np.unique(A[A[..., 3] > 0][:, :3], axis=0).astype(np.int32)
    scaled = []
    for im in src:
        r = im.resize((round(im.width * s), round(im.height * s)), Image.NEAREST if a.pixel else Image.LANCZOS); t = np.asarray(r).copy(); t[..., 3] = np.where(t[..., 3] >= 128, 255, 0); r = Image.fromarray(t)
        if pal is not None: r = snap_palette(r, pal)
        scaled.append(r)
    bots = [r.getbbox()[3] for r in scaled]
    if a.ground == "jump":
        ck = [int(k) for k in a.contact.split(",")] if a.contact else [0, len(scaled) - 1]; g = max(bots[k] for k in ck)
        shifts = [FOOT_Y + 1 - b if b > g else FOOT_Y + 1 - g for b in bots]
    elif a.ground == "shared": g = max(bots); shifts = [FOOT_Y + 1 - g] * len(bots)
    else: shifts = [FOOT_Y + 1 - b for b in bots]
    ocx = float(np.median([head_cx(c) for c in old])); ncx = float(np.median([head_cx(r) for r in scaled]))
    new = []
    for r, dy in zip(scaled, shifts):
        c = Image.new("RGBA", (256, 208)); c.paste(r, (round(ocx - ncx), dy), r); new.append(c)
    cells[("right", a.row)] = new; cells[("left", a.row)] = [ImageOps.mirror(c) for c in new]
    atlas, pl = pack(cells)
    meta = {k: m[k] for k in m if k != "directions"}; meta["directions"] = {"right": {}, "left": {}}
    for d in ("right", "left"):
        for row in ROWS:
            fl = []
            for i, c in enumerate(cells[(d, row)]):
                x, y, im, bb = pl[(d, row, i)]; e = {"ox": bb[0], "oy": bb[1], "w": im.width, "h": im.height}; old_f = m["directions"][d][row]["frames"][i]
                if "tip" in old_f:
                    if row == a.row:
                        al = np.asarray(cells[("right", row)][i])[..., 3] > 0; cols = np.nonzero(al.any(0))[0]; tx = int(cols.max()); ty = int(round(np.nonzero(al[:, tx])[0].mean()))
                        e["tip"] = [tx, ty] if d == "right" else [255 - tx, ty]
                    else: e["tip"] = old_f["tip"]
                e.update(x=x, y=y); fl.append(e)
            meta["directions"][d][row] = {**{k: v for k, v in m["directions"][d][row].items() if k != "frames"}, "frames": fl}
    out = Path(a.out or Path(a.duel) / a.id)
    atlas.save(str(out) + ".webp", "WEBP", lossless=True) if a.pixel else atlas.save(str(out) + ".webp", "WEBP", quality=90, method=6)
    Path(str(out) + ".json").write_text(json.dumps(meta, separators=(",", ":")), encoding="utf-8")
    rep = {"id": a.id, "row": a.row, "scale": round(s, 4), "idle_head_px": ih, "new_head_px": [head(c)[0] for c in new], "unique_frames": len(set(c.tobytes() for c in new)),
           "feet_bottom_y": [c.getbbox()[3] - 1 for c in new], "height_old": float(np.median([c.getbbox()[3] - c.getbbox()[1] for c in old])), "height_new": float(np.median([c.getbbox()[3] - c.getbbox()[1] for c in new]))}
    if a.review:
        rv = Path(a.review); rv.mkdir(parents=True, exist_ok=True); (rv / f"{a.id}_{a.row}_splice.json").write_text(json.dumps(rep, indent=1))
    print(json.dumps(rep))

main()
