#!/usr/bin/env python3
"""Run luna_still.py over many sheet dirs (each with prompt.txt, ref_idle.png, guide.png), 6 at a time.
Skips dirs that already have sheet_raw.png. No image -> one retry with a slightly reworded prompt (prompt_retry.txt), then skip.
Appends one json line per call to <log>. usage: py luna_batch.py <log.jsonl> <dir> [...]"""
import json, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
PY = sys.executable; log = Path(sys.argv[1]); dirs = [Path(d) for d in sys.argv[2:]]
def call(d, prompt):
    t = time.time(); r = subprocess.run([PY, "luna_still.py", str(d), str(prompt), str(d / "ref_idle.png"), str(d / "guide.png")] + ([str(d / "ref_portrait.png")] if (d / "ref_portrait.png").exists() else []), capture_output=True, text=True, encoding="utf-8", errors="replace")
    last = (r.stdout.strip().splitlines() or [""])[-1]
    try: info = json.loads(last)
    except Exception: info = {"raw": last[-300:], "stderr": r.stderr[-300:]}
    return {"dir": str(d), "prompt": prompt.name, "ok": (d / "sheet_raw.png").exists(), "sec": round(time.time() - t), "usage": info.get("usage"), "message": info.get("message")}
def job(d):
    if (d / "sheet_raw.png").exists(): return [{"dir": str(d), "skipped": True}]
    out = [call(d, d / "prompt.txt")]
    if not out[-1]["ok"]:
        p2 = d / "prompt_retry.txt"; p2.write_text((d / "prompt.txt").read_text(encoding="utf-8").replace("Art direction for one game sprite sheet", "Please draw one game sprite sheet image, following this art direction for a sprite sheet", 1), encoding="utf-8")
        out.append(call(d, p2))
    return out
import os
with ThreadPoolExecutor(int(os.environ.get('LUNA_JOBS', '6'))) as ex:
    for res in ex.map(job, dirs):
        with log.open("a", encoding="utf-8") as f:
            for r in res: f.write(json.dumps(r) + "\n")
with log.open("a", encoding="utf-8") as f: f.write(json.dumps({"done": True}) + "\n")

