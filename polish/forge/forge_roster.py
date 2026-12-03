#!/usr/bin/env python3
"""Drive agent-sprite-forge for each approved still: approve -> sprite_set plan -> patch_plan -> run -> build_sheet.
Resumable (each stage skips if its output exists; sprite_set run never regenerates a kept clip).
Stops the whole roster on a credit/quota error from the media route.
usage: py forge_roster.py <repo_root> <id> [<id> ...]"""
import json, os, re, subprocess, sys, time
from pathlib import Path

FORGE = Path(r"C:\Users\ystasyuk\Apps\KIDS\agent-sprite-forge-src\skills")
CREDIT = re.compile(r"out of credits|usage limit|quota|insufficient|billing", re.I)


def sh(args, cwd, log):
    env = dict(os.environ, PYTHONUTF8="1")
    r = subprocess.run([sys.executable, *map(str, args)], cwd=cwd, capture_output=True, text=True, env=env, encoding="utf-8", errors="replace")
    with open(log, "a", encoding="utf-8") as f: f.write(f"\n$ {' '.join(map(str, args))}\n[exit {r.returncode}]\n{r.stdout[-3000:]}\n{r.stderr[-3000:]}\n")
    return r


def main():
    root = Path(sys.argv[1]).resolve(); tools = root / "polish/forge"
    for id in sys.argv[2:]:
        w = tools / id; log = w / "forge_run.log"; t0 = time.time()
        if not (w / "master/master.json").exists():
            sh([FORGE / "generate2dsprite/scripts/master_still.py", "approve", "--run", "master_gen", "--take", "1", "--output-dir", "master"], w, log)
        if not (w / "set/set_plan.json").exists():
            sh([FORGE / "video2dsprite/scripts/sprite_set.py", "plan", "--master", "master/master.json", "--actions", "idle,run,jump,attack,hurt,victory,defeat",
                "--max-takes", "2", "--output-dir", "set"], w, log)
            sh([tools / "patch_plan.py", "set/set_plan.json"], w, log)
        for attempt in range(4):  # RATE_LIMIT (2 req/s on grok-acp) is transient: resume the set, nothing kept is regenerated
            r = sh([FORGE / "video2dsprite/scripts/sprite_set.py", "run", "--plan", "set/set_plan.json", "--jobs", "2", "--progress-file", "progress.jsonl"], w, log)
            if r.returncode == 0: break
            if CREDIT.search(r.stdout + r.stderr) or CREDIT.search(open(w / "set/takes.jsonl", encoding="utf-8").read()[-4000:]):
                print(id, "STOP: media route credit/quota error", flush=True); return
            time.sleep(90)
        r2 = sh([tools / "build_sheet.py", "set", id, tools / "template_roman_pr4.json", tools / "tiers.json", root / f"game/public/img/duel/{id}",
                 "--review", tools / "_review"], w, log)
        print(id, "run", r.returncode, "build", r2.returncode, f"{(time.time() - t0) / 60:.1f} min", (r2.stdout.strip().splitlines() or [""])[-1][:400], flush=True)

main()
