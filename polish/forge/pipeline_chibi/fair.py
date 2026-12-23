#!/usr/bin/env python3
"""Fairness check of chibi proof sheets WITHOUT touching game/: copies game/src, tests, package.json and public/img into
<run>/game_scratch/game, drops the new <id> sheets in, re-runs polish/forge/body_extents.py there, re-derives index.json reach[id]
(= the tuned old reach _old / the new sheet's reach, exactly as reach_keep.py), then runs node --test tests/hit-fairness.test.js (+ round.test.js).
usage (from polish/forge): py pipeline_chibi/fair.py <run_dir> <id> [...]   -> <run_dir>/fair.json"""
import json, shutil, subprocess, sys
from pathlib import Path
P = Path(__file__).resolve().parent; FORGE = P.parent; GAME = FORGE.parent.parent / "game"
run = Path(sys.argv[1]).resolve(); ids = sys.argv[2:]; S = run / "game_scratch"; G = S / "game"
if S.exists(): shutil.rmtree(S)
for sub in ("src", "tests"): shutil.copytree(GAME / sub, G / sub)
shutil.copy(GAME / "package.json", G / "package.json"); shutil.copytree(GAME / "public/img", G / "public/img")
D = G / "public/img/duel"; before = json.loads((D / "index.json").read_text(encoding="utf-8"))
for i in ids:
    for ext in ("webp", "json"): shutil.copy(run / i / "pixel" / f"{i}.{ext}", D / f"{i}.{ext}")
r = subprocess.run([sys.executable, str(FORGE / "body_extents.py")], cwd=S, capture_output=True, text=True); assert r.returncode == 0, r.stderr
idx = json.loads((D / "index.json").read_text(encoding="utf-8")); MOVES = ("lp", "hp", "lk", "hk", "sp")
def reach(m):
    o = {}
    for mv in MOVES:
        rr = m["directions"]["right"][mv]; a, b = rr.get("strike", [0, len(rr["frames"]) - 1]); o[mv] = max(f["tip"][0] - m["pivot"][0] for f in rr["frames"][a:b + 1])
    return o
rep = {"ids": ids, "fighters": {}}
for i in ids:
    m = json.loads((D / f"{i}.json").read_text(encoding="utf-8")); new = reach(m); old = idx["reach"][i]["_old"]
    idx["reach"][i] = {mv: round(old[mv] / new[mv], 3) for mv in MOVES}; idx["reach"][i]["_old"] = old
    rep["fighters"][i] = {"body_before": before["body"][i], "body_after": idx["body"][i], "draw_reach_px_new": new, "reach_factor_before": {k: before["reach"][i][k] for k in MOVES},
                          "reach_factor_after": {k: idx["reach"][i][k] for k in MOVES}, "gameplay_reach_kept": old}
(D / "index.json").write_text(json.dumps(idx, indent=1) + "\n", encoding="utf-8")
t = subprocess.run("node --test tests/hit-fairness.test.js tests/round.test.js", cwd=G, capture_output=True, text=True, shell=True)
rep["node_exit"] = t.returncode; rep["node_tail"] = (t.stdout + t.stderr)[-2500:]
(run / "fair.json").write_text(json.dumps(rep, indent=1), encoding="utf-8"); print(json.dumps({k: rep[k] for k in ("ids", "node_exit")})); print(rep["node_tail"][-1200:])
