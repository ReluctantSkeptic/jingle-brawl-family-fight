#!/usr/bin/env python3
"""Re-render existing raw sheets at the current baked heights (bake.py ladder) without any new image call:
build.py (SpriteGrid on the native 2x grid, height loop) + qa.py for each id. Used for the Dec 5 kid-height change and the
Roman->Yuriy sheet reassignment (the run dir's <id>/ holds the raw sheets to use).
usage (from polish/forge): py pipeline_chibi/rebuild.py <run_dir> <id> [...]"""
import json, subprocess, sys
from pathlib import Path
P = Path(__file__).resolve().parent; FORGE = P.parent
OUT = Path(sys.argv[1]).resolve(); res = {}
for i in sys.argv[2:]:
    root = OUT / i; px = root / "pixel"; px.mkdir(exist_ok=True)
    b = subprocess.run([sys.executable, str(P / "build.py"), i, "--root", str(OUT), "--out", str(px / i), "--review", str(root)], cwd=FORGE, capture_output=True, text=True)
    if b.returncode: res[i] = {"build_fail": b.stderr[-600:]}; print(i, res[i], flush=True); continue
    subprocess.run([sys.executable, str(P / "qa.py"), str(root)], cwd=FORGE, capture_output=True, text=True)
    q = json.loads((root / "qa.json").read_text(encoding="utf-8")); res[i] = {"PASS": q["PASS"], "fail": q["fail"], "h": q.get("h"), "h_vs_target": q.get("h_vs_target")}
    print(i, json.dumps(res[i]), flush=True)
(OUT / "rebuild_report.json").write_text(json.dumps(res, indent=1), encoding="utf-8")