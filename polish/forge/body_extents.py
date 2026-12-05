#!/usr/bin/env python3
"""Visible body extents per duel sheet, for drawing contact only (never for hit detection, which stays size-blind).
index.json body[id] = [guard, chest, height] in sheet px from the feet pivot, right-facing idle frame 0:
guard = frontmost opaque pixel (guard fists), chest = front edge of the body at 45% of the figure height, height = pivot y - top.
The game multiplies them by the fighter's draw scale to place impact bursts on the visible limb / body edge and to let bodies
touch when they are pushed together. usage: py polish/forge/body_extents.py [--check]"""
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image
D = Path("game/public/img/duel")
def extents(stem):
    m = json.loads((D / f"{stem}.json").read_text(encoding="utf-8")); px, py = m["pivot"]
    A = np.asarray(Image.open(D / f"{stem}.webp").convert("RGBA"))[..., 3] > 128
    f = m["directions"]["right"]["idle"]["frames"][0]; c = A[f["y"]:f["y"] + f["h"], f["x"]:f["x"] + f["w"]]
    xs = np.nonzero(c.any(0))[0]; ys = np.nonzero(c.any(1))[0]; yy = int(ys[0] + 0.45 * (ys[-1] - ys[0])); row = np.nonzero(c[yy])[0]
    return [int(f["ox"] + xs[-1] + 1 - px), int(f["ox"] + row[-1] + 1 - px), int(py - (f["oy"] + ys[0]))]
idx = json.loads((D / "index.json").read_text(encoding="utf-8"))
body = {i: extents(idx.get("aliases", {}).get(i, i)) for i in idx["chars"]}
if "--check" in sys.argv:
    bad = {i: (idx.get("body", {}).get(i), v) for i, v in body.items() if idx.get("body", {}).get(i) != v}
    print("body up to date" if not bad else f"body stale: {bad}"); sys.exit(1 if bad else 0)
idx["body"] = body; (D / "index.json").write_text(json.dumps(idx, indent=1, ensure_ascii=False) + "\n", encoding="utf-8")
for i, v in sorted(body.items(), key=lambda kv: kv[1][2]): print(i, v)
