#!/usr/bin/env python3
"""One Codex CLI image (model gpt-6-luna) through agent-sprite-forge's locked-down codex exec recipe
(cli_media.codex_argv / codex_input: read-only sandbox, ephemeral, no shell/browser/plugins). No video, no API key.
usage: py luna_still.py <out_dir> <prompt.txt> <ref1.png> [<ref2.png> ...]
writes out_dir/sheet_raw.png, out_dir/usage.json (tokens as reported by codex; no USD is reported)"""
import sys, subprocess, json, shutil, re
from pathlib import Path
sys.path.insert(0, r"C:\Users\ystasyuk\Apps\KIDS\agent-sprite-forge-src\skills\generate2dmedia\scripts")
import cli_media as cm
out = Path(sys.argv[1]).resolve(); prompt = Path(sys.argv[2]).read_text(encoding="utf-8"); refs_in = sys.argv[3:]
run = out / "codex_run"; run.mkdir(parents=True, exist_ok=True); refs = []
for k, s in enumerate(refs_in):
    d = run / f"ref{k + 1}_{Path(s).name}"; shutil.copy(s, d); refs.append(d)
exe = shutil.which("codex.cmd") or shutil.which("codex")
argv = cm.codex_argv([exe], run, refs); i = argv.index("exec"); argv = argv[:i + 1] + ["-m", "gpt-6-luna"] + argv[i + 1:]
r = subprocess.run(argv, input=cm.codex_input(prompt, len(refs)), capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=900)
(run / "events.jsonl").write_text(r.stdout, encoding="utf-8"); (run / "stderr.txt").write_text(r.stderr, encoding="utf-8")
usage, msg, thread = None, "", None
for line in r.stdout.splitlines():
    try: e = json.loads(line)
    except Exception: continue
    if e.get("type") == "thread.started": thread = e.get("thread_id")
    if e.get("type") == "turn.completed": usage = e.get("usage")
    if e.get("type") == "item.completed" and e.get("item", {}).get("type") == "agent_message": msg = e["item"].get("text", "")
res = {"exit": r.returncode, "thread": thread, "usage": usage, "message": msg[:300], "model_flag": "gpt-6-luna"}
gen = sorted((Path.home() / ".codex/generated_images" / str(thread)).glob("*.png")) if thread else []   # the model sometimes answers IMAGE_UNAVAILABLE after the tool wrote the image
if gen:
    shutil.copy(gen[-1], out / "sheet_raw.png"); res["image"] = str(out / "sheet_raw.png"); res["source"] = str(gen[-1])
(out / "usage.json").write_text(json.dumps(res, indent=1), encoding="utf-8"); print(json.dumps(res))

