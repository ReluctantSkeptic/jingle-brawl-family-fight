#!/usr/bin/env python3
"""Keep each rebuilt fighter's gameplay reach. A rebuilt (Luna stills) sheet draws shorter limbs than the old art, so its strike
tips sit closer to the body; the game multiplies a tip's forward offset by index.json reach[id][move] = old max reach / new max
reach (reach = tip x - pivot x over the move's strike frames, right side), so normals, chains and spacing stay exactly as tuned.
Old reach comes from the sheets at --rev (default f9622e8, the last commit before the Dec 3 rebuild).
usage: py polish/forge/reach_keep.py <id> [...] [--rev REV] | --check"""
import json, subprocess, sys
from pathlib import Path
D = Path("game/public/img/duel"); MOVES = ("lp", "hp", "lk", "hk", "sp")
def reach(m):
    out = {}
    for mv in MOVES:
        r = m["directions"]["right"][mv]; a, b = r.get("strike", [0, len(r["frames"]) - 1])
        out[mv] = max(f["tip"][0] - m["pivot"][0] for f in r["frames"][a:b + 1])
    return out
idx = json.loads((D / "index.json").read_text(encoding="utf-8")); rv = idx.setdefault("reach", {})
if "--check" in sys.argv:
    bad = []
    for i, ks in rv.items():
        m = json.loads((D / f"{i}.json").read_text(encoding="utf-8")); now = reach(m)
        bad += [f"{i}.{mv}" for mv in MOVES if abs(now[mv] * ks[mv] - ks["_old"][mv]) > 1.5]
    print("reach up to date" if not bad else "reach STALE " + " ".join(bad)); sys.exit(1 if bad else 0)
rev = sys.argv[sys.argv.index("--rev") + 1] if "--rev" in sys.argv else "f9622e8"
for i in [a for a in sys.argv[1:] if not a.startswith("--") and a != rev]:
    old = reach(json.loads(subprocess.check_output(["git", "show", f"{rev}:game/public/img/duel/{i}.json"])))
    new = reach(json.loads((D / f"{i}.json").read_text(encoding="utf-8")))
    rv[i] = {mv: round(old[mv] / new[mv], 3) for mv in MOVES}; rv[i]["_old"] = old
    print(i, {mv: f"{new[mv]}->{old[mv]}" for mv in MOVES})
(D / "index.json").write_text(json.dumps(idx, indent=1) + "\n", encoding="utf-8")
