#!/usr/bin/env python3
"""Labelled before/after lineups of all fighters, sorted by Yuriy's height ranking (polish/height/tiers.json).

usage: py polish/height/lineup.py --before git:58040b6 --after game/public/img/duel --out polish/review/height
Writes lineup_all.png (in-game scale x1.25, all 29) and lineup_1.png..lineup_3.png (2x of in-game scale)."""
import argparse, io, json, subprocess, sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]


def reader(spec):
    if spec.startswith("git:"):
        rev = spec[4:]
        return lambda n: subprocess.run(["git", "-C", str(ROOT), "show", f"{rev}:game/public/img/duel/{n}"], check=True, capture_output=True).stdout
    d = Path(spec)
    return lambda n: (d / n).read_bytes()


def cel(rd, fid, row="idle", i=0):
    m = json.loads(rd(f"{fid}.json")); a = Image.open(io.BytesIO(rd(f"{fid}.webp"))).convert("RGBA")
    f = m["directions"]["right"][row]["frames"][i]
    c = Image.new("RGBA", (256, 208)); c.paste(a.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"]))
    return c


def font(n):
    for p in ("C:/Windows/Fonts/segoeuib.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"):
        try:
            return ImageFont.truetype(p, n)
        except OSError:
            pass
    return ImageFont.load_default()


def strip(ids, cels, labels, zoom, slot, title, sub):
    rowh = int(208 * zoom) + 40
    W = int(slot * zoom) * len(ids) + 40
    im = Image.new("RGB", (W, 70 + rowh * len(cels)), (52, 56, 68)); d = ImageDraw.Draw(im)
    d.text((20, 12), title, fill="white", font=font(max(18, int(13 * zoom))))
    for r, (name, cs) in enumerate(cels):
        y0 = 70 + r * rowh
        d.text((20, y0), name, fill=(255, 220, 120), font=font(max(14, int(10 * zoom))))
        base = y0 + 28 + int(203 * zoom)
        for k, fid in enumerate(ids):
            x0 = 20 + int(k * slot * zoom)
            c = cs[fid].crop((128 - slot // 2 - 20, 0, 128 + slot // 2 + 20, 208))
            c = c.resize((int(c.width * zoom), int(c.height * zoom)), Image.NEAREST)
            im.paste(c, (x0 - int(20 * zoom), y0 + 28), c)
            d.text((x0 + 4, base + 6), labels[fid][r], fill="white", font=font(max(12, int(8 * zoom))))
        d.line((10, base, W - 10, base), fill=(255, 90, 90), width=2)
        top = base - int(sub[r] * zoom)
        d.line((10, top, W - 10, top), fill=(120, 200, 255), width=1)
    return im


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--before", default="git:58040b6"); ap.add_argument("--after", default=str(ROOT / "game/public/img/duel"))
    ap.add_argument("--out", type=Path, default=ROOT / "polish/review/height"); a = ap.parse_args()
    cfg = json.loads((ROOT / "polish/height/tiers.json").read_text())
    ids = [i for t in cfg["tiers"] for i in t["ids"]]
    guess = {i for t in cfg["tiers"] for i in t.get("guess", [])}
    rb, ra = reader(a.before), reader(a.after)
    B = {i: cel(rb, i) for i in ids}; A = {i: cel(ra, i) for i in ids}
    hgt = lambda c: (lambda bb: 204 - bb[1])(c.getbbox())
    lab = {i: (f"{i}{'?' if i in guess else ''} {hgt(B[i])}", f"{i}{'?' if i in guess else ''} {hgt(A[i])}") for i in ids}
    ref = (hgt(B[cfg['reference']]), hgt(A[cfg['reference']]))
    a.out.mkdir(parents=True, exist_ok=True)
    rows = [("BEFORE (58040b6)", B), ("AFTER (height tiers)", A)]
    strip(ids, rows, lab, 1.25, 104, "All 29, idle frame 0, in-game scale (x1.25), shortest to tallest per Yuriy's ranking. Red = floor, blue = Roman's height. '?' = tier is a guess", ref).save(a.out / "lineup_all.png")
    n = 3; per = -(-len(ids) // n)
    for k in range(n):
        part = ids[k * per:(k + 1) * per]
        strip(part, rows, lab, 2.5, 120, f"Part {k + 1}/{n}: idle frame 0 at 2x in-game scale (cell px x2.5). Number = standing height in cell px", ref).save(a.out / f"lineup_{k + 1}.png")
    print("wrote", a.out)


if __name__ == "__main__":
    main()
