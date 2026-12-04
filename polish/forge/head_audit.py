#!/usr/bin/env python3
"""Head audit at DRAW scale. For each fighter (right run frames, median; standing height from idle): head height = top of hair to chin (skin rows in the
top 45% of the silhouette), head width = silhouette width over the head rows (hair included), standing height; then x the
fighter's index.json heights.scale x FIGHT_SCALE (1.25) = stage px. Prints a table + min/max ratios.
usage: py polish/forge/head_audit.py [--json OUT] [--scales FILE.json]   (--scales: alternative {id: scale} to evaluate)"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
D = Path("game/public/img/duel"); FS = 1.25
def cells(stem, row="idle"):
    m = json.loads((D / f"{stem}.json").read_text(encoding="utf-8")); at = Image.open(D / f"{stem}.webp").convert("RGBA"); out = []
    for f in m["directions"]["right"][row]["frames"]:
        c = Image.new("RGBA", (256, 208)); c.paste(at.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"])); out.append(np.asarray(c).astype(int))
    return out
def measure(a):
    """(head h, head w, standing h): face = the skin component holding the topmost skin pixel of the top 45%;
    chin = first row below the face's widest row where that component narrows under 55% of its widest (the neck)"""
    from scipy import ndimage
    al = a[..., 3] > 127; ys = np.nonzero(al.any(1))[0]; top, bot = ys[0], ys[-1]; H = bot - top + 1
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    skin = al & (r > 120) & (r > g) & (g > b) & (r - b > 35) & (r - b < 160)
    skin[int(top + 0.45 * H):] = False
    skin = ndimage.binary_closing(skin, np.ones((7, 7)))
    lab, n = ndimage.label(skin)
    if not n: return None
    cand = []
    for k in range(1, n + 1):
        m = lab == k; yy = np.nonzero(m.any(1))[0]
        if yy[0] <= top + 0.25 * H and m.sum() >= 60: cand.append((m.sum(), k))
    if not cand: return None
    face = lab == max(cand)[1]
    fw = face.sum(1); fy = np.nonzero(fw)[0]; ymax = fy[np.argmax(fw[fy])]; chin = fy[-1]
    for y in range(ymax, fy[-1] + 1):
        if fw[y] < 0.55 * fw[ymax]: chin = y; break
    hh = chin - top + 1
    widths = [np.ptp(np.nonzero(al[y])[0]) + 1 for y in range(top, chin + 1) if al[y].any()]
    return hh, float(np.percentile(widths, 90)), H
def measure_h(a):
    ys = np.nonzero((a[..., 3] > 127).any(1))[0]; return ys[-1] - ys[0] + 1
def main():
    idx = json.loads((D / "index.json").read_text(encoding="utf-8")); sc = idx["heights"]["scale"]
    if "--scales" in sys.argv: sc = json.loads(Path(sys.argv[sys.argv.index("--scales") + 1]).read_text())
    rows = {}
    for i in idx["chars"]:
        st = idx.get("aliases", {}).get(i, i); ms = [m for m in (measure(c) for c in cells(st, "run")) if m]; H0 = float(np.median([measure_h(c) for c in cells(st)]))
        hh, hw = (float(np.median([m[k] for m in ms])) for k in range(2)); H = H0; s = sc[i] * FS
        rows[i] = {"head_h": round(hh * s, 1), "head_w": round(hw * s, 1), "height": round(H * s, 1), "head_to_body": round(hh / H, 3), "sheet_head_h": hh, "sheet_h": H, "scale": sc[i]}
    for i in sorted(rows, key=lambda k: rows[k]["height"]):
        r = rows[i]; print(f"{i:11s} height {r['height']:6.1f}  head h {r['head_h']:5.1f} w {r['head_w']:5.1f}  head/body {r['head_to_body']:.3f}  (sheet head {r['sheet_head_h']:.0f}/{r['sheet_h']:.0f}, scale {r['scale']})")
    hh = [r["head_h"] for r in rows.values()]; hw = [r["head_w"] for r in rows.values()]; H = [r["height"] for r in rows.values()]
    print(f"head height min {min(hh)} max {max(hh)} ratio {max(hh)/min(hh):.2f} | head width min {min(hw)} max {max(hw)} ratio {max(hw)/min(hw):.2f} | shortest/tallest {min(H)/max(H):.2f}")
    if "--json" in sys.argv: Path(sys.argv[sys.argv.index("--json") + 1]).write_text(json.dumps(rows, indent=1))
main()
