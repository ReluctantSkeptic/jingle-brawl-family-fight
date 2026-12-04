#!/usr/bin/env python3
"""Height ranking as DRAW scale (port of origin/art/height-normalize c490c56/8c606d7 without re-rasterizing any sheet).
Each fighter's standing height on the stage = tier % (polish/forge/tiers.json, Roman = 100) x REFERENCE_PX, the same
189 px Roman height the height-normalize branch produced. scale = target / current standing height (median right idle
frame height, feet on y=203). Written to game/public/img/duel/index.json as heights.scale; the game multiplies its
1.25 draw scale and the strike tips' height (y) by it; forward reach (x) stays as authored so kids keep their reach (fightAtlas.js). Sheets (incl. Ares/Vasily pixel art,
Astra fixes, Pixel copies) are untouched; Pixel copies keep the same idle height so one scale serves both art modes.
usage: py polish/forge/height_scales.py [--check]"""
import json, sys
from pathlib import Path
import numpy as np
D = Path("game/public/img/duel"); REFERENCE_PX = 189
T = json.loads(Path("polish/forge/tiers.json").read_text(encoding="utf-8")); pct = {i: t["pct"] for t in T["tiers"] for i in t["ids"]}
idx = json.loads((D / "index.json").read_text(encoding="utf-8"))
assert sorted(pct) == sorted(idx["chars"]), set(pct) ^ set(idx["chars"])
cur = {}
for i in idx["chars"]:
    m = json.loads((D / f"{idx.get('aliases', {}).get(i, i)}.json").read_text(encoding="utf-8"))
    cur[i] = float(np.median([m["pivot"][1] + 1 - f["oy"] for f in m["directions"]["right"]["idle"]["frames"]]))
sc = {i: round(pct[i] / 100 * REFERENCE_PX / cur[i], 4) for i in idx["chars"]}
h = {"_doc": __doc__.split("\n")[0] + " See polish/forge/height_scales.py.", "reference": T["reference"], "reference_px": REFERENCE_PX,
     "pct": {i: pct[i] for i in idx["chars"]}, "standing_px": {i: round(cur[i] * sc[i], 1) for i in idx["chars"]}, "scale": sc}
if "--check" in sys.argv:
    ok = idx.get("heights", {}).get("scale") == sc; print("heights up to date" if ok else "heights STALE"); sys.exit(0 if ok else 1)
idx["heights"] = h; (D / "index.json").write_text(json.dumps(idx, indent=1) + "\n", encoding="utf-8")
for i in sorted(sc, key=lambda k: (pct[k], k)): print(f"{i:11s} {pct[i]:3d}%  idle {cur[i]:6.1f} -> {cur[i]*sc[i]:6.1f} px  scale {sc[i]:.4f}")
