#!/usr/bin/env python3
"""QA one chibi proof output: <run>/<id>/pixel/<id>.json|webp (built sheet) + the raw sheets' guard cells.
usage: py qa.py <run>/<id> [...] -> <run>/<id>/qa.json, prints PASS/FAIL"""
import json, sys
from pathlib import Path
from PIL import Image
P = Path(__file__).resolve().parent; sys.path.insert(0, str(P)); from qa_metrics import measure; from bake import target_px
T = json.loads((P / "thresholds.json").read_text(encoding="utf-8"))
def frame(prefix, row="idle", k=0, d="right"):
    j = json.loads(Path(str(prefix) + ".json").read_text(encoding="utf-8")); sh = Image.open(str(prefix) + ".webp").convert("RGBA"); f = j["directions"][d][row]["frames"][k]
    c = Image.new("RGBA", tuple(j["cell"])); c.paste(sh.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"])); return c
def wh(p):
    im = Image.open(p).convert("RGBA"); b = im.getbbox(); return (b[2] - b[0]) / (b[3] - b[1])
for root in map(Path, sys.argv[1:]):
    m = measure(frame(root / "pixel" / root.name)); bad = []; tgt = target_px(root.name); m["h_vs_target"] = round(m["h"] / tgt - 1, 3)
    for k, t in T.items():
        if k.startswith("_") or k not in m: continue
        if "min" in t and m[k] < t["min"]: bad.append(f"{k} {m[k]} < {t['min']}")
        if "max" in t and m[k] > t["max"]: bad.append(f"{k} {m[k]} > {t['max']}")
        if "max_abs" in t and abs(m[k]) > t["max_abs"]: bad.append(f"{k} {m[k]:+} beyond +-{t['max_abs']}")
    rows = {}; ih = root / "ih/processed/player_actions-1.png"
    if ih.exists():
        r0 = wh(ih)
        for sh in sorted(p.name for p in root.iterdir() if p.is_dir() and p.name not in ("ih", "pixel", "run")):
            f = root / sh / "processed/player_actions-1.png"
            if f.exists():
                dev = wh(f) / r0 - 1; rows[sh] = round(dev, 3)
                if abs(dev) > T["row_guard_w_h_vs_ih"]["max_dev"]: bad.append(f"{sh} guard w/h {dev:+.0%} vs ih")
    res = {**{k: (float(v) if not isinstance(v, int) else v) for k, v in m.items()}, "row_guard_dev": rows, "fail": bad, "PASS": not bad}
    (root / "qa.json").write_text(json.dumps(res, indent=1), encoding="utf-8"); print(root, "PASS" if not bad else "FAIL", bad)
