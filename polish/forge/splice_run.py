#!/usr/bin/env python3
"""Splice a stills-made run cycle (8 keyed frames from generate2dsprite process) into a duel sheet's run row.
- one scale for all 8 frames: the fighter's idle head size (top of hair to chin, measured on skin) / the new frames' head size
- one placement per sheet row: each source row's lowest foot -> FOOT_Y (203), so contact frames plant on the pivot line and
  flight frames keep their real lift; x: the new frames' median body centre -> the old run row's median centre
- right run row replaced; left run row = exact mirror; every other row (and each facing's own art) kept as-is
- --pixel: for pixel-art sheets, nearest-neighbour scale, binary alpha, and colours snapped to that sheet's own palette
usage: py splice_run.py <id> <frames_dir> [--duel DIR] [--out PREFIX] [--pixel] [--review DIR]"""
import argparse, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps

ROWS = ["idle", "run", "jump", "wave", "fail", "lp", "hp", "lk", "hk", "sp", "hit"]
ATTACK = {"lp", "hp", "lk", "hk", "sp"}
FOOT_Y = 203


def sheet_cells(m, at):
    out = {}
    for d in ("right", "left"):
        for r in ROWS:
            cs = []
            for f in m["directions"][d][r]["frames"]:
                c = Image.new("RGBA", (256, 208)); c.paste(at.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"])); cs.append(c)
            out[(d, r)] = cs
    return out


def head(im):
    """(top-of-hair-to-chin px, face width px) from skin pixels in the top third of the silhouette"""
    a = np.asarray(im.convert("RGBA")).astype(int); al = a[..., 3] > 127; ys, xs = np.nonzero(al); top = ys.min(); H = ys.max() - top
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    skin = al & (r > 140) & (r > g) & (g > b) & (r - b > 45) & (r - b < 150); band = np.zeros_like(al); band[top:int(top + 0.34 * H)] = True
    sk = skin & band; sy = np.nonzero(sk.sum(1) >= 3)[0]; sx = np.nonzero(sk.any(0))[0]
    return (int(sy.max() - top), int(np.ptp(sx)) if len(sx) else 0) if len(sy) else (None, None)


def tip_of(c):
    a = np.asarray(c)[..., 3] > 0; cols = np.nonzero(a.any(0))[0]; x = int(cols.max()); ys = np.nonzero(a[:, x])[0]
    return [x, int(round(ys.mean()))]


def pack(cells):
    items = []
    for (d, row), cs in cells.items():
        for i, c in enumerate(cs):
            bb = c.getbbox() or (0, 0, 1, 1); items.append((d, row, i, c.crop(bb), bb))
    W = 2048; x = y = sh = 2; pl = {}
    for it in sorted(items, key=lambda t: -t[3].height):
        im = it[3]
        if x + im.width + 2 > W: x = 2; y += sh + 2; sh = 0
        pl[(it[0], it[1], it[2])] = (x, y, im, it[4]); x += im.width + 2; sh = max(sh, im.height)
    atlas = Image.new("RGBA", (W, y + sh + 2))
    for (x, y, im, bb) in pl.values(): atlas.paste(im, (x, y))
    return atlas, pl


def snap_palette(img, pal):
    a = np.asarray(img).copy(); op = a[..., 3] > 0
    px = a[op][:, :3].astype(np.int32); d = ((px[:, None, :] - pal[None, :, :]) ** 2).sum(-1); a[op, :3] = pal[d.argmin(1)]
    return Image.fromarray(a.astype(np.uint8))


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("id"); ap.add_argument("frames"); ap.add_argument("--duel", default="../../game/public/img/duel")
    ap.add_argument("--out"); ap.add_argument("--pixel", action="store_true"); ap.add_argument("--review"); a = ap.parse_args()
    duel = Path(a.duel); m = json.loads((duel / f"{a.id}.json").read_text(encoding="utf-8")); at = Image.open(duel / f"{a.id}.webp").convert("RGBA")
    cells = sheet_cells(m, at)
    src = [Image.open(p).convert("RGBA") for p in sorted(Path(a.frames).glob("*-[0-9].png"), key=lambda p: int(p.stem.split("-")[-1]))]
    assert len(src) == 8, len(src)
    ih = [head(c)[0] for c in cells[("right", "idle")]]; ih = float(np.median([h for h in ih if h]))
    nh = [head(c)[0] for c in src]; nh = float(np.median([h for h in nh if h])); s = ih / nh
    old = cells[("right", "run")]; oc = float(np.median([(c.getbbox()[0] + c.getbbox()[2]) / 2 for c in old]))
    rows_src = [src[:4], src[4:]]; new = []
    pal = None
    if a.pixel:
        A = np.asarray(at); pal = np.unique(A[A[..., 3] > 0][:, :3], axis=0).astype(np.int32)
    cx = float(np.median([(im.getbbox()[0] + im.getbbox()[2]) / 2 for im in src])) * s
    for rs in rows_src:
        scaled = []
        for im in rs:
            w, h = round(im.width * s), round(im.height * s)
            r = im.resize((w, h), Image.NEAREST if a.pixel else Image.LANCZOS); t = np.asarray(r).copy(); t[..., 3] = np.where(t[..., 3] >= 128, 255, 0)
            r = Image.fromarray(t)
            if pal is not None: r = snap_palette(r, pal)
            scaled.append(r)
        ground = max(r.getbbox()[3] for r in scaled)          # lowest foot of the row, after scaling
        for r in scaled:
            c = Image.new("RGBA", (256, 208)); c.paste(r, (round(oc - cx), FOOT_Y + 1 - ground), r); new.append(c)
    cells[("right", "run")] = new; cells[("left", "run")] = [ImageOps.mirror(c) for c in new]
    atlas, pl = pack(cells)
    meta = {k: m[k] for k in m if k != "directions"}; meta["directions"] = {"right": {}, "left": {}}
    for d in ("right", "left"):
        for row in ROWS:
            fl = []
            for i, c in enumerate(cells[(d, row)]):
                x, y, im, bb = pl[(d, row, i)]; e = {"ox": bb[0], "oy": bb[1], "w": im.width, "h": im.height}
                old_f = m["directions"][d][row]["frames"][i]
                if "tip" in old_f: e["tip"] = old_f["tip"]
                e.update(x=x, y=y); fl.append(e)
            meta["directions"][d][row] = {**{k: v for k, v in m["directions"][d][row].items() if k != "frames"}, "frames": fl}
    out = Path(a.out or duel / a.id)
    atlas.save(str(out) + ".webp", "WEBP", lossless=True) if a.pixel else atlas.save(str(out) + ".webp", "WEBP", quality=90, method=6)
    Path(str(out) + ".json").write_text(json.dumps(meta, separators=(",", ":")), encoding="utf-8")
    hd = [head(c) for c in new]; bots = [c.getbbox()[3] - 1 for c in new]
    rep = {"id": a.id, "scale": round(s, 4), "idle_head_px": ih, "new_head_px": [h[0] for h in hd], "idle_face_w": float(np.median([head(c)[1] for c in cells[("right", "idle")]])),
           "new_face_w": [h[1] for h in hd], "unique_frames": len(set(c.tobytes() for c in new)), "feet_bottom_y": bots,
           "height_old_run": float(np.median([c.getbbox()[3] - c.getbbox()[1] for c in old])), "height_new_run": float(np.median([c.getbbox()[3] - c.getbbox()[1] for c in new]))}
    if a.review:
        rv = Path(a.review); rv.mkdir(parents=True, exist_ok=True); (rv / f"{a.id}_splice.json").write_text(json.dumps(rep, indent=1))
        for k, c in enumerate(new): c.save(rv / f"{a.id}_newrun_{k}.png")
    print(json.dumps(rep))

main()
