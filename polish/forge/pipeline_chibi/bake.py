"""Baked heights (Dec 4, Yuriy: "build kids' height into the sprite so they stay chunky").
Each fighter's idle is rasterized at its ON-SCREEN relative height inside the unchanged 256x208 cell (pivot [128,203]),
so every sheet is drawn with ONE uniform draw scale (index.json heights.scale = DRAW for everyone) and every fighter's
2x2 pixel blocks land the same size on screen (kids keep Nov 30-chunky blocks instead of being shrunk at draw time).
Heights are the same ladder as before (polish/forge/tiers.json -> height_scales.py): standing px = ladder % x 189 (Roman = 100).
Tallest (Roman) = 170 px in the cell (the old guard contract, so nothing outgrows the cell); DRAW = 189 / 170."""
import json
from pathlib import Path
FORGE = Path(__file__).resolve().parent.parent
REFERENCE_PX, REF_CELL_PX = 189, 170
DRAW = round(REFERENCE_PX / REF_CELL_PX, 4)          # 1.1118: uniform draw scale on top of FIGHT_SCALE
TIERS = json.loads((FORGE / "tiers.json").read_text(encoding="utf-8"))
PCT = {i: t["pct"] for t in TIERS["tiers"] for i in t["ids"]}
def ladder(p): return 60 + (p - 66) * 30 / 24 if p <= 90 else p        # same as height_scales.py: kids 66..90 -> 60..90 % (Dec 5, Yuriy: smallest kid ~20% taller, tallest kid unchanged), adults unchanged
def target_px(i): return REF_CELL_PX * ladder(PCT[i]) / 100             # median idle height in the cell
