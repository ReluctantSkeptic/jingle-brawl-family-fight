#!/usr/bin/env python3
"""Draw-scale head table (before = f9622e8, after = working tree): stage px = index.json scale x FIGHT_SCALE (1.25) x sprite px.
head h = hand-read top-of-hair-to-chin (polish/forge/head_marks_dec3.json); head w = 90th-pct silhouette width over those rows; height = idle 0.
usage: py polish/forge/head_table.py <out.md> [--rev f9622e8]"""
import io, json, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
D = "game/public/img/duel"; rev = sys.argv[sys.argv.index("--rev") + 1] if "--rev" in sys.argv else "f9622e8"
marks = json.load(open("polish/forge/head_marks_dec3.json"))
def load(i, r):
    if r: m = json.loads(subprocess.check_output(["git", "show", f"{r}:{D}/{i}.json"])); at = Image.open(io.BytesIO(subprocess.check_output(["git", "show", f"{r}:{D}/{i}.webp"]))).convert("RGBA")
    else: m = json.load(open(f"{D}/{i}.json")); at = Image.open(f"{D}/{i}.webp").convert("RGBA")
    f = m["directions"]["right"]["idle"]["frames"][0]; c = Image.new("RGBA", (256, 208)); c.paste(at.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"]))
    a = np.asarray(c)[..., 3] > 127; ys = np.nonzero(a.any(1))[0]; return a, ys[0], ys[-1] - ys[0] + 1
def width(a, top, n): return float(np.percentile([np.ptp(np.nonzero(a[y])[0]) + 1 for y in range(top, top + n) if a[y].any()], 90))
ib = json.loads(subprocess.check_output(["git", "show", f"{rev}:{D}/index.json"])); ia = json.load(open(f"{D}/index.json"))
rows = []
for i in ia["chars"]:
    sb, sa = ib["heights"]["scale"][i] * 1.25, ia["heights"]["scale"][i] * 1.25
    a, t, H = load(i, rev); hb = marks["before_sheet_px"][i]; wb = width(a, t, hb)
    B = dict(h=H * sb, head=hb * sb, w=wb * sb)
    a2, t2, H2 = load(i, None)
    if i in marks["after_stage_px"]: ha = marks["after_stage_px"][i] / sa
    else: ha = hb
    A = dict(h=H2 * sa, head=ha * sa, w=width(a2, t2, round(ha)) * sa)
    rows.append((i, B, A, H, H2))
rows.sort(key=lambda r: r[2]["h"])
L = ["| fighter | height before | height after | head h before | head h after | head w before | head w after | head/body before | head/body after |", "|---|---|---|---|---|---|---|---|---|"]
for i, B, A, H, H2 in rows:
    L.append(f"| {i} | {B['h']:.0f} | {A['h']:.0f} | {B['head']:.0f} | {A['head']:.0f} | {B['w']:.0f} | {A['w']:.0f} | {B['head']/B['h']:.2f} | {A['head']/A['h']:.2f} |")
def band(k, key, ex=()):
    v = [r[k][key] for r in rows if r[0] not in ex]; return min(v), max(v), max(v) / min(v)
for lab, ex in (("all 29", ()), ("without Ares/Vasily (locked old sheets)", ("ares", "vasily"))):
    for key in ("head", "w"):
        b, a = band(1, key, ex), band(2, key, ex); L.append(f"\n{lab} head {'height' if key == 'head' else 'width'}: before {b[0]:.0f}-{b[1]:.0f} px (max/min {b[2]:.2f}), after {a[0]:.0f}-{a[1]:.0f} px (max/min {a[2]:.2f})")
hb = {r[0]: r[1]["h"] for r in rows}; ha = {r[0]: r[2]["h"] for r in rows}
L.append(f"\nshortest/Roman: before {min(hb.values())/hb['roman']:.2f} ({min(hb, key=hb.get)}), after {min(ha.values())/ha['roman']:.2f} ({min(ha, key=ha.get)}); Roman {ha['roman']:.0f} stage px = {ha['roman']/1.25:.0f} ladder px")
Path(sys.argv[1]).write_text("\n".join(L) + "\n", encoding="utf-8"); print("\n".join(L))
