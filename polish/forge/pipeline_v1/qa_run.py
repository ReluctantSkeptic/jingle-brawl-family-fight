#!/usr/bin/env python3
"""QA one pipeline_v1 output (<out>/<id>): metrics for the ih guard and every row's guard cell vs thresholds.json,
plus face_strip.png (all guard heads side by side at 3x) for the head/eye check by eye.
usage: py qa_run.py <out>/<id> [...]   -> writes <out>/<id>/qa.json, face_strip.png; prints PASS/FAIL lines"""
import json, sys
from pathlib import Path
from PIL import Image
sys.path.insert(0, str(Path(__file__).parent)); from qa import measure
T = json.loads((Path(__file__).parent / "thresholds.json").read_text(encoding="utf-8"))
def check(m, ref_w=None):
    bad = []
    for k in ("ring", "thick", "flat", "colors", "spill"):
        t = T[k]
        if "min" in t and m[k] < t["min"]: bad.append(f"{k} {m[k]} < {t['min']}")
        if "max" in t and m[k] > t["max"]: bad.append(f"{k} {m[k]} > {t['max']}")
    if ref_w and abs(m["w_rel"] / ref_w - 1) > T["w_rel_vs_ih_guard"]["max_dev"]: bad.append(f"guard width {m['w_rel']} vs ih {ref_w}")
    return bad
for root in map(Path, sys.argv[1:]):
    res = {}; heads = []
    for sh in ["ih"] + sorted(p.name for p in root.iterdir() if p.is_dir() and p.name != "ih"):
        f = root / sh / "processed/player_actions-1.png"
        if not f.exists(): continue
        im = Image.open(f); m = measure(im); bad = check(m, res.get("ih", {}).get("w_rel") if sh != "ih" else None)
        res[sh] = {**m, "fail": bad}
        c = im.convert("RGBA"); c = c.crop(c.getbbox()); c = c.crop((0, 0, c.width, int(c.height * 0.45))); s = 240 / c.height; heads.append(c.resize((round(c.width * s), 240), Image.LANCZOS))
    res["PASS"] = all(not v["fail"] for k, v in res.items() if isinstance(v, dict))
    (root / "qa.json").write_text(json.dumps(res, indent=1), encoding="utf-8")
    if heads:
        W = sum(h.width for h in heads) + 10 * len(heads); S = Image.new("RGB", (W, 250), "white"); x = 0
        for h in heads: S.paste(h, (x, 5), h); x += h.width + 10
        S.save(root / "face_strip.png")
    print(root, "PASS" if res["PASS"] else "FAIL", {k: v["fail"] for k, v in res.items() if isinstance(v, dict) and v["fail"]})
