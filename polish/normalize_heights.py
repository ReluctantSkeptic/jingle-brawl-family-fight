#!/usr/bin/env python3
"""Deterministic height tiers and head-size normalization for the duel sheets.

Reads UNNORMALIZED duel sheets (default: git revision 58040b6), scales each fighter's whole sheet
uniformly about the feet pivot (128,203) to its tier height (polish/height/tiers.json), scales
ox/oy/tip, applies a small strike-reach floor in data, scales each facing from its own art (exact
mirrors stay exact mirrors), repacks
the atlas and writes game/public/img/duel/<id>.webp/.json. Picker previews, HUD faces and win art
are not touched. Also writes a head-size before/after report.

Re-run on other sheets (for example Sol's regenerated idles, branch art/sol-directional-regen):
    py polish/normalize_heights.py --src git:<commit-with-unnormalized-sheets>
    py polish/normalize_heights.py --src path\\to\\duel_folder
The source must be unnormalized (no "norm" key in the json); the script refuses otherwise.
Head sizes are measured from polish/height/head_marks.tsv (hand-checked head boxes, top of hair to
chin, in trimmed-tile coordinates) on the run and attack rows; a mark is used only when its tile size
still matches the sheet, so regenerated idle rows are simply skipped. Use --measure to only report.
"""
import argparse, io, json, statistics as st, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[1]
DUEL = ROOT / "game/public/img/duel"
HERE = ROOT / "polish/height"
PX, PY = 128, 203
MEASURE_ROWS = ("run", "lp", "hp", "lk", "hk", "sp")
REACH_MOVES = ("lp", "hp", "lk", "hk")


class Source:
    def __init__(self, spec):
        self.rev = spec[4:] if spec.startswith("git:") else None
        self.dir = None if self.rev else Path(spec)

    def read(self, name):
        if self.rev:
            return subprocess.run(["git", "-C", str(ROOT), "show", f"{self.rev}:game/public/img/duel/{name}"],
                                  check=True, capture_output=True).stdout
        return (self.dir / name).read_bytes()


def load(src, fid):
    meta = json.loads(src.read(f"{fid}.json"))
    raw = src.read(f"{fid}.webp")
    return meta, Image.open(io.BytesIO(raw)).convert("RGBA"), len(raw)


def tiers():
    cfg = json.loads((HERE / "tiers.json").read_text())
    out = {}
    for t in cfg["tiers"]:
        for i in t["ids"]:
            out[i] = (t["pct"], t["group"], i in t.get("guess", []))
    return cfg, out


def marks():
    rows = (HERE / "head_marks.tsv").read_text(encoding="utf-8-sig").splitlines()
    head = rows[0].split("\t")
    for line in rows[1:]:
        if line.strip():
            yield dict(zip(head, line.split("\t")))


def standing_height(meta):
    return st.median(f["h"] for f in meta["directions"]["right"]["idle"]["frames"])


def head_height(meta, fid, scale=1.0):
    hs = []
    for m in MARKS.get(fid, []):
        f = meta["directions"]["right"][m["row"]]["frames"][int(m["frame"])]
        if (int(m["tile_w"]), int(m["tile_h"])) != (f["_w0"], f["_h0"]):
            continue
        hs.append((int(m["y1"]) - int(m["y0"])) * scale)
    return st.median(hs) if hs else None, len(hs)


def scale_tile(tile, ox, oy, s):
    """Resample a trimmed tile placed at (ox,oy) in the cell, scaled by s about the pivot."""
    w, h = tile.size
    X0 = int(np.floor(PX + (ox - PX) * s)); X1 = int(np.ceil(PX + (ox + w - PX) * s))
    Y0 = int(np.floor(PY + (oy - PY) * s)); Y1 = int(np.ceil(PY + (oy + h - PY) * s))
    pad = 4
    a = np.asarray(tile, dtype=np.float32) / 255
    pm = np.zeros((h + 2 * pad, w + 2 * pad, 4), np.float32)
    pm[pad:-pad, pad:-pad, :3] = a[..., :3] * a[..., 3:4]
    pm[pad:-pad, pad:-pad, 3] = a[..., 3]
    box = tuple(float(v) for v in ((X0 - PX) / s + PX - ox + pad, (Y0 - PY) / s + PY - oy + pad,
                                   (X1 - PX) / s + PX - ox + pad, (Y1 - PY) / s + PY - oy + pad))
    size = (X1 - X0, Y1 - Y0)
    ch = [Image.fromarray(pm[..., c]).resize(size, Image.LANCZOS, box=box) for c in range(4)]
    out = np.stack([np.asarray(c) for c in ch], -1)
    al = np.clip(out[..., 3], 0, 1)
    rgb = np.clip(out[..., :3] / np.maximum(al[..., None], 1e-4), 0, 1)
    # Binary alpha like the shipped sheets: crisp edge, no halo, no faint fringe.
    keep = al >= 0.5
    # Edge pixels came from partial coverage: pull them toward the darkest neighbour so the dark
    # outline stays a solid line after downscaling instead of turning grey.
    img = np.zeros((*al.shape, 4), np.uint8)
    img[..., :3] = np.rint(rgb * 255)
    img[..., 3] = keep * 255
    im = Image.fromarray(img, "RGBA")
    rgbim = im.convert("RGB").filter(ImageFilter.UnsharpMask(radius=0.8, percent=60, threshold=2))
    im = Image.merge("RGBA", (*rgbim.split(), im.getchannel("A")))
    edge = keep & ~np.asarray(Image.fromarray(keep.astype(np.uint8) * 255).filter(ImageFilter.MinFilter(3))).astype(bool)
    dark = np.asarray(im.convert("RGB").filter(ImageFilter.MinFilter(3)))
    arr = np.asarray(im).copy()
    arr[edge, :3] = np.minimum(arr[edge, :3], ((arr[edge, :3].astype(int) + dark[edge].astype(int)) // 2)).astype(np.uint8)
    arr[~keep] = 0
    im = Image.fromarray(arr, "RGBA")
    bb = im.getbbox()
    if not bb:
        return im, X0, Y0
    return im.crop(bb), X0 + bb[0], Y0 + bb[1]


def pack(tiles, width=2048, padding=2):
    """Shelf-pack (key -> image); returns atlas and key -> (x, y)."""
    order = sorted(tiles, key=lambda k: -tiles[k].height)
    pos, x, y, shelf = {}, padding, padding, 0
    for k in order:
        t = tiles[k]
        if x + t.width + padding > width:
            x, y, shelf = padding, y + shelf + padding, 0
        pos[k] = (x, y); x += t.width + padding; shelf = max(shelf, t.height)
    atlas = Image.new("RGBA", (width, y + shelf + padding), (0, 0, 0, 0))
    for k, (px, py) in pos.items():
        atlas.paste(tiles[k], (px, py))
    return atlas, pos


def encode(atlas, src_bytes):
    budget = max(src_bytes * 1.25, src_bytes + 120_000)
    for q in (92, 88, 84, 80, 76, 72):
        buf = io.BytesIO(); atlas.save(buf, "WEBP", quality=q, method=6, alpha_quality=100)
        if buf.tell() <= budget:
            break
    return buf.getvalue(), q


def normalize(fid, meta, atlas, s, reach_floor):
    """Scale both facings. Each left frame is scaled from its OWN source art (mirrored into
    right-facing space, scaled with the same pivot maths, mirrored back), so sheets whose left art
    was a mirror stay exact mirrors, and sheets with separately drawn left art keep it."""
    tiles, cache, rows = {}, {}, {"right": {}, "left": {}}
    for d in ("right", "left"):
        for row, r in meta["directions"][d].items():
            frames = []
            for f in r["frames"]:
                key = (d, f["x"], f["y"], f["w"], f["h"], f["ox"], f["oy"])
                if key not in cache:
                    tile = atlas.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"]))
                    ox = f["ox"] if d == "right" else 256 - f["ox"] - f["w"]
                    if d == "left":
                        tile = ImageOps.mirror(tile)
                    t, nox, noy = (tile, ox, f["oy"]) if s == 1.0 else scale_tile(tile, ox, f["oy"], s)
                    if d == "left":
                        t, nox = ImageOps.mirror(t), 256 - nox - t.width
                    cache[key] = (t, nox, noy); tiles[key] = t
                t, nox, noy = cache[key]
                nf = {"key": key, "w": t.width, "h": t.height, "ox": nox, "oy": noy}
                if "tip" in f:
                    tx = f["tip"][0] if d == "right" else 255 - f["tip"][0]
                    tx = round(PX + (tx - PX) * s)
                    nf["tip"] = [tx if d == "right" else 255 - tx, round(PY + (f["tip"][1] - PY) * s)]
                frames.append(nf)
            rows[d][row] = {"frames": frames, "ms": r.get("ms")}
    floors = {}
    for mv in REACH_MOVES:
        tipped = [f for f in rows["right"][mv]["frames"] if "tip" in f]
        if not tipped:
            continue
        reach = max(f["tip"][0] - PX for f in tipped)
        if reach < reach_floor:
            dlt = reach_floor - reach; floors[mv] = dlt
            for f in tipped:
                f["tip"][0] += dlt
            for f in rows["left"][mv]["frames"]:
                if "tip" in f:
                    f["tip"][0] -= dlt
    img, pos = pack(tiles)
    out = {k: v for k, v in meta.items() if k != "directions"}
    out["directions"] = {"right": {}, "left": {}}
    for d in ("right", "left"):
        for row, r in rows[d].items():
            fr = []
            for f in r["frames"]:
                x, y = pos[f["key"]]
                a = {"x": x, "y": y, "w": f["w"], "h": f["h"], "ox": f["ox"], "oy": f["oy"]}
                if "tip" in f:
                    a["tip"] = list(f["tip"])
                fr.append(a)
            out["directions"][d][row] = {"frames": fr, "ms": r["ms"]}
    out["norm"] = {"scale": round(s, 4), "reach_floor": floors, "by": "polish/normalize_heights.py"}
    return out, img, floors


def report(rows, path_md, path_png):
    b_med = st.median(r["head0"] for r in rows); a_med = st.median(r["head1"] for r in rows)
    L = ["# Head size before / after height normalization", "",
         f"Head = top of hair to chin (median over run + attack rows, right-facing), px in the 256x208 cell. "
         f"Roster median head: before {b_med:.1f}, after {a_med:.1f}. Deviation is from that median.", "",
         "| fighter | group | tier % | height before | height after | scale | head before | dev before | head after | dev after | head/height after | reach floor |",
         "|---|---|---|---|---|---|---|---|---|---|---|---|"]
    for r in rows:
        L.append(f"| {r['id']}{' (guess)' if r['guess'] else ''} | {r['group']} | {r['pct']} | {r['h0']:.0f} | {r['h1']:.0f} | {r['s']:.3f} | "
                 f"{r['head0']:.1f} | {r['head0']/b_med-1:+.0%} | {r['head1']:.1f} | {r['head1']/a_med-1:+.0%} | {r['head1']/r['h1']:.2f} | "
                 f"{', '.join(f'{k}+{v}' for k, v in r['floors'].items()) or '-'} |")
    db = [r["head0"] / b_med - 1 for r in rows]; da = [r["head1"] / a_med - 1 for r in rows]
    L += ["", f"Spread before: {min(db):+.0%} to {max(db):+.0%}. After: {min(da):+.0%} to {max(da):+.0%}.",
          "Flagged (|dev after| > 20%): " + (", ".join(r["id"] for r in rows if abs(r["head1"] / a_med - 1) > 0.20) or "none")]
    path_md.write_text("\n".join(L) + "\n", encoding="utf-8")
    # chart: head height vs standing height, before (grey) and after (colour), with the median bands.
    from PIL import ImageDraw
    W, H, m = 1400, 900, 90
    im = Image.new("RGB", (W, H), "white"); d = ImageDraw.Draw(im)
    x_of = lambda v: m + (v - 110) / (210 - 110) * (W - 2 * m)
    y_of = lambda v: H - m - (v - 50) / (115 - 50) * (H - 2 * m)
    for band, col in ((0.30, (255, 236, 236)), (0.20, (255, 246, 220)), (0.15, (232, 246, 232))):
        d.rectangle((m, y_of(a_med * (1 + band)), W - m, y_of(a_med * (1 - band))), fill=col)
    d.line((m, y_of(a_med), W - m, y_of(a_med)), fill=(0, 120, 0), width=2)
    d.line((m, y_of(b_med), W - m, y_of(b_med)), fill=(150, 150, 150), width=1)
    for v in range(110, 211, 10):
        d.line((x_of(v), H - m, x_of(v), H - m + 6), fill="black"); d.text((x_of(v) - 10, H - m + 10), str(v), fill="black")
    for v in range(50, 116, 5):
        d.line((m - 6, y_of(v), m, y_of(v)), fill="black"); d.text((m - 36, y_of(v) - 6), str(v), fill="black")
    d.text((W // 2 - 120, H - 40), "standing height (cell px, idle)", fill="black")
    d.text((10, 20), "head height px (top of hair to chin). Grey = before, colour = after. Bands: green +-15%, yellow +-20%, red +-30% of the after median", fill="black")
    colors = {"kid": (30, 120, 200), "woman": (200, 60, 140), "man": (40, 150, 70)}
    for r in rows:
        x0, y0, x1, y1 = x_of(r["h0"]), y_of(r["head0"]), x_of(r["h1"]), y_of(r["head1"])
        d.line((x0, y0, x1, y1), fill=(200, 200, 200))
        d.ellipse((x0 - 3, y0 - 3, x0 + 3, y0 + 3), fill=(150, 150, 150))
        c = colors[r["group"]]
        d.ellipse((x1 - 5, y1 - 5, x1 + 5, y1 + 5), fill=c); d.text((x1 + 7, y1 - 6), r["id"], fill=c)
    im.save(path_png)
    return b_med, a_med, (min(db), max(db)), (min(da), max(da))


def main():
    global MARKS
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--src", default="git:58040b6", help="git:<rev> or a folder with unnormalized <id>.webp/.json")
    ap.add_argument("--out", type=Path, default=DUEL)
    ap.add_argument("--review", type=Path, default=ROOT / "polish/review/height")
    ap.add_argument("--measure", action="store_true", help="only measure and write the report")
    ap.add_argument("--only", nargs="*")
    a = ap.parse_args()
    cfg, T = tiers()
    MARKS = {}
    for m in marks():
        if m["facing"] == "right" and m["row"] in MEASURE_ROWS:
            MARKS.setdefault(m["fighter"], []).append(m)
    src = Source(a.src)
    ids = json.loads(src.read("index.json"))["chars"]
    missing = [i for i in ids if i not in T]
    if missing:
        sys.exit(f"no tier for {missing}; add them to polish/height/tiers.json")
    sheets = {}
    for fid in ids:
        meta, atlas, nbytes = load(src, fid)
        if "norm" in meta:
            sys.exit(f"{fid}: source sheet is already normalized; point --src at unnormalized sheets")
        for f in (f for r in meta["directions"]["right"].values() for f in r["frames"]):
            f.setdefault("_w0", f["w"]); f.setdefault("_h0", f["h"])
        sheets[fid] = (meta, atlas, nbytes)
    ref_h = standing_height(sheets[cfg["reference"]][0])
    rows = []
    for fid in ids:
        meta, atlas, nbytes = sheets[fid]
        pct, group, guess = T[fid]
        h0 = standing_height(meta); s = min(1.0, pct / 100 * ref_h / h0)
        head0, n = head_height(meta, fid)
        if head0 is None:
            sys.exit(f"{fid}: no usable head marks (re-mark run/attack rows in head_marks.tsv)")
        rows.append({"id": fid, "group": group, "pct": pct, "guess": guess, "h0": h0, "h1": h0 * s, "s": s,
                     "head0": head0, "head1": head0 * s, "floors": {}, "marks": n})
        if a.measure or (a.only and fid not in a.only):
            continue
        out, img, floors = normalize(fid, meta, atlas, s, cfg["reach_floor"])
        rows[-1]["floors"] = floors
        data, q = encode(img, nbytes)
        a.out.mkdir(parents=True, exist_ok=True)
        (a.out / f"{fid}.webp").write_bytes(data)
        (a.out / f"{fid}.json").write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8", newline="\n")
        print(f"{fid:11} tier {pct:3} s={s:.3f} h {h0:.0f}->{h0*s:.0f} head {head0:.0f}->{head0*s:.0f} q{q} {len(data)//1024}KB floors={floors}")
    rows.sort(key=lambda r: (r["pct"], r["id"]))
    a.review.mkdir(parents=True, exist_ok=True)
    b, af, sb, sa = report(rows, a.review / "headsize.md", a.review / "headsize.png")
    print(f"head median {b:.1f} -> {af:.1f}; spread {sb[0]:+.0%}..{sb[1]:+.0%} -> {sa[0]:+.0%}..{sa[1]:+.0%}")


if __name__ == "__main__":
    main()
