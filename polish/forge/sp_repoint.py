#!/usr/bin/env python3
"""sp reuses hp: rewrite a duel sheet so every sp frame (right and left) points at the hp frame's atlas rect (map 0,2,3,4,6,7 of hp),
tip included; the atlas is repacked without separate sp pixels. Row ms/strike of sp are kept. No special-attack art.
usage: py sp_repoint.py <prefix> [...] [--map 0,2,3,4,6,7]"""
import json, sys
from pathlib import Path
from PIL import Image
ns = {}; exec(compile(Path(__file__).with_name("splice_run.py").read_text(encoding="utf-8").replace("\nmain()\n", "\n"), "splice_run.py", "exec"), ns)
ROWS, sheet_cells, pack = ns["ROWS"], ns["sheet_cells"], ns["pack"]
mp = [int(k) for k in sys.argv[sys.argv.index("--map") + 1].split(",")] if "--map" in sys.argv else [0, 2, 3, 4, 6, 7]
for p in [a for a in sys.argv[1:] if not a.startswith("--") and "," not in a]:
    m = json.loads(Path(p + ".json").read_text(encoding="utf-8")); at = Image.open(p + ".webp").convert("RGBA"); cells = sheet_cells(m, at)
    assert len(m["directions"]["right"]["sp"]["frames"]) == len(mp)
    keep = {k: v for k, v in cells.items() if k[1] != "sp"}; atlas, pl = pack(keep)
    meta = {k: v for k, v in m.items() if k != "directions"}; meta["directions"] = {"right": {}, "left": {}}
    for d in ("right", "left"):
        for row in ROWS:
            if row == "sp": continue
            fl = []
            for i, of in enumerate(m["directions"][d][row]["frames"]):
                x, y, im, bb = pl[(d, row, i)]; e = {"ox": bb[0], "oy": bb[1], "w": im.width, "h": im.height}
                if "tip" in of: e["tip"] = of["tip"]
                e.update(x=x, y=y); fl.append(e)
            meta["directions"][d][row] = {**{k: v for k, v in m["directions"][d][row].items() if k != "frames"}, "frames": fl}
        meta["directions"][d]["sp"] = {**{k: v for k, v in m["directions"][d]["sp"].items() if k != "frames"}, "frames": [dict(meta["directions"][d]["hp"]["frames"][j]) for j in mp]}
        meta["directions"][d] = {r: meta["directions"][d][r] for r in ROWS}
    atlas.save(p + ".webp", "WEBP", quality=90, method=6) if not p.replace("\\", "/").split("/")[-2:-1] == ["pixel"] else atlas.save(p + ".webp", "WEBP", lossless=True)
    Path(p + ".json").write_text(json.dumps(meta, separators=(",", ":")), encoding="utf-8"); print(p, "sp -> hp", mp)
