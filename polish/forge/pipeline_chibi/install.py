#!/usr/bin/env python3
"""Install a pipeline_chibi run into the game (drop-in): copies <run>/<id>/pixel/<id>.webp|json over game/public/img/duel/<id>,
keeps every fighter's tuned gameplay reach (index.json reach[id]._old: the existing value, or the current sheet's tip reach for a
fighter that had no reach entry, i.e. factor 1) and re-derives reach[id][move] = _old / new tip reach (as reach_keep.py), then runs
height_scales.py --bake <ids> (adds them to heights.baked: the uniform draw scale, nearest-neighbour drawing, frozen rank) and
body_extents.py. Incremental: fighters not listed keep their current sheet and draw scale. Refuses a fighter whose qa.json is not PASS unless it is listed in --accept.
usage (from the repo root): py polish/forge/pipeline_chibi/install.py <run_dir> [ids...] [--accept a,b]"""
import json, shutil, subprocess, sys
from pathlib import Path
D = Path("game/public/img/duel"); FORGE = Path("polish/forge"); MOVES = ("lp", "hp", "lk", "hk", "sp")
a = sys.argv; run = Path(a[1]); acc = set(a[a.index("--accept") + 1].split(",")) if "--accept" in a else set()
idx = json.loads((D / "index.json").read_text(encoding="utf-8")); skip = {a[a.index("--accept") + 1]} if "--accept" in a else set()
ids = [x for x in a[2:] if not x.startswith("--") and x not in skip]
ids = ids or list(idx["chars"])
def reach(m):
    o = {}
    for mv in MOVES:
        r = m["directions"]["right"][mv]; s0, s1 = r.get("strike", [0, len(r["frames"]) - 1]); o[mv] = max(f["tip"][0] - m["pivot"][0] for f in r["frames"][s0:s1 + 1])
    return o
for i in ids:
    q = json.loads((run / i / "qa.json").read_text(encoding="utf-8"))
    assert q["PASS"] or i in acc, f"{i} qa FAIL {q['fail']} (pass --accept {i} after a visual check)"
    ko = json.loads((run / i / f"{i}_build.json").read_text(encoding="utf-8")).get("kept_old") or []
    assert not ko, f"{i} is incomplete: rows {ko} are still the old art (generate them first)"
rv = idx.setdefault("reach", {}); rep = {}
for i in ids:
    cur = json.loads((D / f"{i}.json").read_text(encoding="utf-8"))
    old = rv.get(i, {}).get("_old") or {mv: round(reach(cur)[mv] * rv.get(i, {}).get(mv, 1)) for mv in MOVES}
    for ext in ("webp", "json"): shutil.copy(run / i / "pixel" / f"{i}.{ext}", D / f"{i}.{ext}")
    new = reach(json.loads((D / f"{i}.json").read_text(encoding="utf-8")))
    assert min(new.values()) > 0, (i, new)
    rv[i] = {mv: round(old[mv] / new[mv], 3) for mv in MOVES}; rv[i]["_old"] = old; rep[i] = {"new_tip": new, "kept": old}
(D / "index.json").write_text(json.dumps(idx, indent=1) + "\n", encoding="utf-8")
for cmd in (["height_scales.py", "--bake", *ids], ["body_extents.py"]):
    r = subprocess.run([sys.executable, str(FORGE / cmd[0]), *cmd[1:]], capture_output=True, text=True); print(r.stdout[-3000:], r.stderr[-2000:]); assert r.returncode == 0, cmd
print(json.dumps(rep))
