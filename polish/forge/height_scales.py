#!/usr/bin/env python3
"""Height ranking (port of origin/art/height-normalize c490c56/8c606d7) -> game/public/img/duel/index.json heights.
Each fighter's standing height on the stage = ladder % x REFERENCE_PX (Roman 189 px, as the height-normalize branch produced).
Ladder (Dec 3, Yuriy: smallest kid about half the biggest adult; Dec 5 t131u: smallest kid ~20% taller, tallest kid unchanged):
kid tiers 66..90 % (polish/forge/tiers.json) map linearly onto 60..90 %, adult tiers (92..100) are unchanged, so the order and the relative steps stay.
- draw-scaled sheet (HD / legacy): scale = target / current standing height (median right idle frame height, feet on y=203).
- BAKED chibi sheet (heights.baked, Dec 4 redo, Yuriy: "build kids' height into the sprite so they stay chunky"): the sheet
  already stands at its ladder height in the cell (pipeline_chibi/bake.py: Roman 170 px .. Remi/Shiloh 102 px), so its scale is
  the ONE uniform DRAW = 189/170 and its 2x2 pixel blocks land the same size on stage as every other baked fighter's.
heights.rank = each fighter's relative height factor, frozen at the pre-bake draw scales (floor shadow, name tag, flop hat),
re-scaled by new/old ladder % whenever the ladder moves (heights.rank_ladder = the ladder % the rank was last scaled to).
usage: py polish/forge/height_scales.py [--check] [--bake id ...]"""
import json, sys
from pathlib import Path
import numpy as np
D = Path("game/public/img/duel"); REFERENCE_PX = 189; REF_CELL_PX = 170; DRAW = round(REFERENCE_PX / REF_CELL_PX, 4); TOL = 2.5
T = json.loads(Path("polish/forge/tiers.json").read_text(encoding="utf-8")); pct = {i: t["pct"] for t in T["tiers"] for i in t["ids"]}
idx = json.loads((D / "index.json").read_text(encoding="utf-8")); old = idx.get("heights", {})
assert sorted(pct) == sorted(idx["chars"]), set(pct) ^ set(idx["chars"])
cur = {}
for i in idx["chars"]:
    m = json.loads((D / f"{idx.get('aliases', {}).get(i, i)}.json").read_text(encoding="utf-8"))
    cur[i] = float(np.median([m["pivot"][1] + 1 - f["oy"] for f in m["directions"]["right"]["idle"]["frames"]]))
def ladder(p): return 60 + (p - 66) * 30 / 24 if p <= 90 else p
target = {i: ladder(pct[i]) / 100 * REFERENCE_PX for i in idx["chars"]}
new_bake = sys.argv[sys.argv.index("--bake") + 1:] if "--bake" in sys.argv else []
baked = sorted(set(old.get("baked") or []) | set(new_bake)); assert set(baked) <= set(idx["chars"]), set(baked) - set(idx["chars"])
rank = old.get("rank") or old.get("scale")            # frozen once: the pre-bake draw scales
basis = old.get("rank_ladder") or old.get("ladder_pct") or {i: ladder(pct[i]) for i in idx["chars"]}
rank = {i: round(rank[i] * ladder(pct[i]) / basis[i], 4) if abs(ladder(pct[i]) - basis[i]) > 1e-6 else rank[i] for i in idx["chars"]}
sc = {i: DRAW if i in baked else round(target[i] / cur[i], 4) for i in idx["chars"]}
off = {i: round(cur[i] * DRAW - target[i], 1) for i in baked if abs(cur[i] * DRAW - target[i]) > TOL}
assert not off, f"baked sheets off the ladder (stage px): {off}"
h = {"_doc": "Height ranking: draw scale per fighter; baked (chibi) sheets carry their height in the sheet and share one draw scale; rank = frozen relative height. See polish/forge/height_scales.py.",
     "reference": T["reference"], "reference_px": REFERENCE_PX, "pct": {i: pct[i] for i in idx["chars"]}, "ladder_pct": {i: round(ladder(pct[i]), 2) for i in idx["chars"]},
     "standing_px": {i: round(cur[i] * sc[i], 1) for i in idx["chars"]}, "scale": sc, "draw": DRAW, "baked": baked, "rank": {i: rank[i] for i in idx["chars"]}, "rank_ladder": {i: round(ladder(pct[i]), 2) for i in idx["chars"]}}
if "--check" in sys.argv:
    ok = all(old.get(k) == h[k] for k in ("scale", "baked", "rank", "ladder_pct")); print("heights up to date" if ok else "heights STALE"); sys.exit(0 if ok else 1)
idx["heights"] = h; (D / "index.json").write_text(json.dumps(idx, indent=1) + "\n", encoding="utf-8")
for i in sorted(sc, key=lambda k: (pct[k], k)): print(f"{i:11s} {pct[i]:3d}% -> {ladder(pct[i]):5.1f}%  idle {cur[i]:6.1f} -> {cur[i]*sc[i]:6.1f} px (target {target[i]:6.1f})  scale {sc[i]:.4f}{'  BAKED' if i in baked else ''}")
