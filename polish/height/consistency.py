#!/usr/bin/env python3
"""Per-fighter head/body size consistency across rows (Yuriy t63u: "full consistency of head and body
size in all poses"). Head = hand-checked head boxes in head_marks.tsv (one or more frames per row, both
facings where marked), compared with that fighter's run-row median. Body = figure height per frame
for upright rows (idle, wave, hit, lp, hp, sp) vs run median, and figure width of idle vs run.
A uniform rescale (normalize_heights.py) does not change these ratios, so run it on the
unnormalized sheets that carry the marks:
    py polish/height/consistency.py --src git:58040b6 [--limit 0.08]
Writes polish/review/height/consistency.md."""
import argparse, io, json, statistics as st, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
UPRIGHT = ("idle", "wave", "hit", "lp", "hp", "sp")


def reader(spec):
    if spec.startswith("git:"):
        rev = spec[4:]
        return lambda n: subprocess.run(["git", "-C", str(ROOT), "show", f"{rev}:game/public/img/duel/{n}"], check=True, capture_output=True).stdout
    d = Path(spec); return lambda n: (d / n).read_bytes()


def fig_h(a, f):
    t = np.asarray(a.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])))[..., 3] >= 128
    ys = np.where(t.any(1))[0]; xs = np.where(t.any(0))[0]
    return (ys[-1] - ys[0] + 1, xs[-1] - xs[0] + 1) if len(ys) else (0, 0)


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--src", default="git:58040b6"); ap.add_argument("--limit", type=float, default=0.08)
    ap.add_argument("--out", type=Path, default=ROOT / "polish/review/height/consistency.md"); a = ap.parse_args()
    rd = reader(a.src); ids = json.loads(rd("index.json"))["chars"]
    lines = (ROOT / "polish/height/head_marks.tsv").read_text(encoding="utf-8-sig").splitlines()
    hd = lines[0].split("\t"); marks = [dict(zip(hd, l.split("\t"))) for l in lines[1:] if l.strip()]
    rows = []
    for fid in ids:
        m = json.loads(rd(f"{fid}.json")); at = Image.open(io.BytesIO(rd(f"{fid}.webp"))).convert("RGBA")
        heads = {}
        for k in marks:
            if k["fighter"] != fid: continue
            f = m["directions"][k["facing"]][k["row"]]["frames"][int(k["frame"])]
            if (int(k["tile_w"]), int(k["tile_h"])) != (f["w"], f["h"]): continue
            heads.setdefault(k["row"], []).append(int(k["y1"]) - int(k["y0"]))
        if "run" not in heads: continue
        ref = st.median(heads["run"])
        hdev = {r: st.median(v) / ref - 1 for r, v in heads.items() if r != "run"}
        R = m["directions"]["right"]
        run_h = st.median(fig_h(at, f)[0] for f in R["run"]["frames"]); run_w = st.median(fig_h(at, f)[1] for f in R["run"]["frames"])
        bdev = {r: st.median(fig_h(at, f)[0] for f in R[r]["frames"]) / run_h - 1 for r in UPRIGHT if r in R}
        worst_h = max(hdev.items(), key=lambda kv: abs(kv[1])); worst_b = max(bdev.items(), key=lambda kv: abs(kv[1]))
        flag_h = [f"{r} {v:+.0%}" for r, v in sorted(hdev.items(), key=lambda kv: -abs(kv[1])) if abs(v) > a.limit]
        flag_b = [f"{r} {v:+.0%}" for r, v in sorted(bdev.items(), key=lambda kv: -abs(kv[1])) if abs(v) > a.limit]
        rows.append((max(abs(worst_h[1]), abs(worst_b[1])), fid, ref, worst_h, worst_b, flag_h, flag_b, run_h))
    rows.sort(reverse=True)
    L = ["# Head/body consistency per fighter (vs own run-row median)", "",
         f"Source {a.src}. Head = marked head box height per row (median of marked frames, both facings). "
         f"Body = median figure height of upright rows. Flag limit +-{a.limit:.0%}. Worst first.", "",
         "| fighter | run head px | run height px | worst head row | worst body row | head rows over limit | body rows over limit |", "|---|---|---|---|---|---|---|"]
    for w, fid, ref, wh, wb, fh, fb, rh in rows:
        L.append(f"| {fid} | {ref:.0f} | {rh:.0f} | {wh[0]} {wh[1]:+.0%} | {wb[0]} {wb[1]:+.0%} | {', '.join(fh) or '-'} | {', '.join(fb) or '-'} |")
    a.out.parent.mkdir(parents=True, exist_ok=True); a.out.write_text("\n".join(L) + "\n", encoding="utf-8")
    print("\n".join(L))


if __name__ == "__main__":
    main()
