"""sp = hp: rebuild a duel sheet's sp row from its hp frames (default map 0,2,3,4,6,7), left = mirror, tips recomputed.
usage: py sp_from_hp.py <prefix> [--map 0,2,3,4,6,7]"""
import argparse, json
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps
ns = {}; exec(compile(Path(__file__).with_name("splice_run.py").read_text(encoding="utf-8").replace("\nmain()\n", "\n"), "splice_run.py", "exec"), ns)
ap = argparse.ArgumentParser(); ap.add_argument("prefix"); ap.add_argument("--map", default="0,2,3,4,6,7"); a = ap.parse_args()
m = json.loads(Path(a.prefix + ".json").read_text(encoding="utf-8")); at = Image.open(a.prefix + ".webp").convert("RGBA"); cells = ns["sheet_cells"](m, at)
mp = [int(k) for k in a.map.split(",")]; assert len(mp) == len(cells[("right", "sp")])
cells[("right", "sp")] = [cells[("right", "hp")][j].copy() for j in mp]; cells[("left", "sp")] = [ImageOps.mirror(c) for c in cells[("right", "sp")]]
atlas, pl = ns["pack"](cells); meta = {k: m[k] for k in m if k != "directions"}; meta["directions"] = {"right": {}, "left": {}}
for d in ("right", "left"):
    for row in ns["ROWS"]:
        fl = []
        for i, c in enumerate(cells[(d, row)]):
            x, y, im, bb = pl[(d, row, i)]; e = {"ox": bb[0], "oy": bb[1], "w": im.width, "h": im.height}; of = m["directions"][d][row]["frames"][i]
            if "tip" in of: e["tip"] = (m["directions"][d]["hp"]["frames"][mp[i]]["tip"] if row == "sp" else of["tip"])
            e.update(x=x, y=y); fl.append(e)
        meta["directions"][d][row] = {**{k: v for k, v in m["directions"][d][row].items() if k != "frames"}, "frames": fl}
atlas.save(a.prefix + ".webp", "WEBP", quality=90, method=6); Path(a.prefix + ".json").write_text(json.dumps(meta, separators=(",", ":")), encoding="utf-8"); print("sp<-hp", mp)
