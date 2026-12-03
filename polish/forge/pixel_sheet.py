#!/usr/bin/env python3
"""Pixel version of a Jingle Brawl duel sheet, filtered locally from the HD (realistic) sheet's own cells.
Each fighter's right-facing cells (sp skipped: it reuses hp) go through agent-sprite-forge
finish_frames.py pixel as ONE clip (one scale, one OKLab palette, temporal hysteresis, cleanup, outline) at
1/BLOCK of the cell size (default 1: native cell resolution, like the Ares sheets), then come back up by nearest-neighbour xBLOCK onto the same 256x208 cell at the same
feet anchor. No model or network calls. Same rows, frame counts, ms, strike windows, pivot; left = exact mirror.
usage: py pixel_sheet.py <duel_dir> <out_dir> <work_dir> <id> [<id> ...] [--colors 48] [--block 1 | --scale 0.8] [--shade-gap G]"""
import argparse, json, shutil, subprocess, sys, os
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps

FF = Path(r"C:\Users\ystasyuk\Apps\KIDS\agent-sprite-forge-src\skills\video2dsprite\scripts\finish_frames.py")
ROWS = ["idle", "run", "jump", "wave", "fail", "lp", "hp", "lk", "hk", "sp", "hit"]
ATTACK = {"lp", "hp", "lk", "hk", "sp"}


def cells_of(m, at):
    out = {}
    for r in ROWS:
        cs = []
        for f in m["directions"]["right"][r]["frames"]:
            c = Image.new("RGBA", (256, 208)); c.paste(at.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"])); cs.append(c)
        out[r] = cs
    return out


def tip_of(c):
    a = np.asarray(c)[..., 3] > 0; cols = np.nonzero(a.any(0))[0]; x = int(cols.max()); ys = np.nonzero(a[:, x])[0]
    return [x, int(round(ys.mean()))]


def pack(cells_by_row):
    items = []
    for d in ("right", "left"):
        for row, cells in cells_by_row.items():
            for i, c in enumerate(cells):
                c = c if d == "right" else ImageOps.mirror(c); bb = c.getbbox() or (0, 0, 1, 1)
                items.append((d, row, i, c.crop(bb), bb))
    W = 2048; x = y = sh = 2; pl = {}
    for it in sorted(items, key=lambda t: -t[3].height):
        im = it[3]
        if x + im.width + 2 > W: x = 2; y += sh + 2; sh = 0
        pl[(it[0], it[1], it[2])] = (x, y, im, it[4]); x += im.width + 2; sh = max(sh, im.height)
    atlas = Image.new("RGBA", (W, y + sh + 2))
    for (x, y, im, bb) in pl.values(): atlas.paste(im, (x, y))
    return atlas, pl


def ff(frames, out, target, colors, gap=None):
    if out.exists(): shutil.rmtree(out)
    r = subprocess.run([sys.executable, str(FF), "pixel", "--frames", str(frames), "--output-dir", str(out), "--target-height", f"{target:.4f}",
                        "--colors", str(colors), "--loop-policy", "oneshot"] + (["--shade-gap", str(gap)] if gap else []), capture_output=True, text=True, env=dict(os.environ, PYTHONUTF8="1"))
    if r.returncode: raise SystemExit(r.stderr[-1500:] + r.stdout[-500:])
    return json.loads((out / "finish.json").read_text(encoding="utf-8"))


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("duel"); ap.add_argument("out"); ap.add_argument("work"); ap.add_argument("ids", nargs="+")
    ap.add_argument("--colors", type=int, default=48); ap.add_argument("--block", type=int, default=1); ap.add_argument("--shade-gap", type=float)
    ap.add_argument("--scale", type=float, help="finish scale (e.g. 0.8: ~1.25 px logical pixels); overrides --block"); a = ap.parse_args()
    f_ = a.scale or 1.0 / a.block
    duel, outd, work = Path(a.duel), Path(a.out), Path(a.work); outd.mkdir(parents=True, exist_ok=True); work.mkdir(parents=True, exist_ok=True)
    report = {}
    for id in a.ids:
        m = json.loads((duel / f"{id}.json").read_text(encoding="utf-8")); at = Image.open(duel / f"{id}.webp").convert("RGBA")
        cells = cells_of(m, at)
        hp_arr = [np.asarray(c, np.int16) for c in cells["hp"]]
        sp_map = [int(np.argmin([np.abs(np.asarray(c, np.int16) - h).mean() for h in hp_arr])) for c in cells["sp"]]
        fd = work / id / "frames"; shutil.rmtree(work / id, ignore_errors=True); fd.mkdir(parents=True)
        order = []
        for r in ROWS:
            if r == "sp": continue
            for i, c in enumerate(cells[r]): c.save(fd / f"frame_{len(order):06d}.png"); order.append((r, i))
        fj = ff(fd, work / id / "px", 100.0, a.colors, a.shade_gap)        # probe: learn the clip's rest height and scale rule
        target = min(100.0 * f_ / fj["scale"], fj["rest"]["heightPx"] * f_)  # -> scale f_, never above 1
        fj = ff(fd, work / id / "px", target, a.colors, a.shade_gap)
        s = fj["scale"]; k = 1.0 / f_
        ax, ay = fj["anchorSource"]; ox, oy = fj["anchor"]
        px = {}
        for n, (r, i) in enumerate(order):
            f = Image.open(work / id / "px" / "frames" / f"frame_{n:06d}.png").convert("RGBA")
            up = f.resize((int(round(f.width * k)), int(round(f.height * k))), Image.NEAREST)
            c = Image.new("RGBA", (256, 208)); x0 = int(round(ax - ox * k)); y0 = int(round(ay - (oy + 1) * k + 1))
            c.paste(up, (x0, y0), up); px.setdefault(r, []).append(c)
        px["sp"] = [px["hp"][j] for j in sp_map]
        px = {r: px[r] for r in ROWS}
        atlas, pl = pack(px)
        meta = {"version": 2, "cell": m["cell"], "pivot": m["pivot"], "strike": m["strike"], "directions": {"right": {}, "left": {}}}
        for d in ("right", "left"):
            for row in ROWS:
                fl = []
                for i, c in enumerate(px[row]):
                    x, y, im, bb = pl[(d, row, i)]; e = {"ox": bb[0], "oy": bb[1], "w": im.width, "h": im.height}
                    if row in ATTACK:
                        t = tip_of(c); e["tip"] = t if d == "right" else [255 - t[0], t[1]]
                    e.update(x=x, y=y); fl.append(e)
                meta["directions"][d][row] = {"frames": fl, "ms": m["directions"]["right"][row].get("ms")}
        atlas.save(outd / f"{id}.webp", "WEBP", lossless=True, quality=100, method=6)
        (outd / f"{id}.json").write_text(json.dumps(meta, separators=(",", ":")), encoding="utf-8")
        def ncol(img):
            a_ = np.asarray(img); op = a_[..., 3] > 0; return int(len(np.unique(a_[op][:, :3], axis=0)))
        hd_h = np.median([c.getbbox()[3] - c.getbbox()[1] for c in cells["idle"]]); px_h = np.median([c.getbbox()[3] - c.getbbox()[1] for c in px["idle"]])
        report[id] = {"scale": round(s, 4), "colors_px": ncol(atlas), "colors_hd": ncol(at), "idle_h_hd": float(hd_h), "idle_h_px": float(px_h),
                      "sp_map": sp_map, "warnings": len(fj.get("qa", {}).get("warnings", []) if isinstance(fj.get("qa"), dict) else [])}
        print(id, json.dumps(report[id]), flush=True)
    (work / "pixel_report.json").write_text(json.dumps(report, indent=1), encoding="utf-8")

main()
