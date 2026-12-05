#!/usr/bin/env python3
"""Full-roster driver for pipeline_chibi: at most --workers (default 5, keep <= 5: Luna answers 429 above that) image calls at once.
Per fighter: ih -> (anchor_guard) -> the 7 row sheets (jw hp fail lp lk hk run) -> build.py (baked height, SpriteGrid) -> qa.py.
A failed Luna call is retried after a pause (max --tries); a sheet whose processed frame count is wrong is re-run; a row sheet that
fails qa.py's guard-width check is re-run (max --qa-reruns each); everything else that fails qa is reported, not hidden.
Reuse: --reuse DIR copies DIR/<id>/{ih,jw,hp,...} (e.g. the approved proof run) for the listed ids before starting (--reuse-sheets ih,jw,hp).
usage (from polish/forge): py pipeline_chibi/batch.py <id> [...] --out DIR [--sheets jw,hp,fail,lp,lk,hk,run] [--workers 5] [--reuse DIR --reuse-ids a,b]"""
import json, shutil, subprocess, sys, threading, time, queue
from pathlib import Path
P = Path(__file__).resolve().parent; FORGE = P.parent; sys.path.insert(0, str(P))
import run as R
a = sys.argv; arg = lambda k, d=None: a[a.index(k) + 1] if k in a else d
ids = [x for x in a[1:] if not x.startswith("--") and x not in [arg(k) for k in ("--out", "--sheets", "--workers", "--reuse", "--reuse-ids", "--reuse-sheets", "--tries", "--qa-reruns")]]
OUT = Path(arg("--out")).resolve(); ROWS = arg("--sheets", "jw,hp,fail,lp,lk,hk,run").split(","); W = int(arg("--workers", "5")); assert W <= 5
TRIES = int(arg("--tries", "4")); QARE = int(arg("--qa-reruns", "2")); LOG = OUT / "batch_log.jsonl"; lock = threading.Lock()
def log(**k):
    k["t"] = time.strftime("%H:%M:%S")
    with lock, open(LOG, "a", encoding="utf-8") as f: f.write(json.dumps(k) + "\n")
    print(json.dumps(k), flush=True)
def n_frames(d): p = d / "processed"; return len(list(p.glob("*-[0-9]*.png"))) if p.exists() else 0
def sheet_ok(i, sh): _, r, c, _ = R.SHEETS[sh]; d = OUT / i / sh; return (d / "sheet_raw.png").exists() and n_frames(d) >= r * c
OUT.mkdir(parents=True, exist_ok=True)
if arg("--reuse"):
    for i in arg("--reuse-ids").split(","):
        for sh in arg("--reuse-sheets", "ih,jw,hp").split(","):
            s = Path(arg("--reuse")) / i / sh
            if s.exists() and not (OUT / i / sh).exists(): shutil.copytree(s, OUT / i / sh); log(ev="reuse", id=i, sheet=sh, src=str(s))
        if (Path(arg("--reuse")) / i / "anchor_guard.png").exists(): shutil.copy(Path(arg("--reuse")) / i / "anchor_guard.png", OUT / i / "anchor_guard.png")
        shutil.copy(P / "kit/style_kit.png", OUT / i / "style_kit.png")
Q = queue.PriorityQueue(); tries = {}; qa_re = {}; pending = {}; done = threading.Event(); seq = [0]
def put(pri, i, sh):
    seq[0] += 1; Q.put((pri, seq[0], i, sh))
def finish(i):
    """all sheets of i are in: build + qa; re-queue row sheets that fail the guard-width gate"""
    root = OUT / i; px = root / "pixel"; px.mkdir(exist_ok=True)
    b = subprocess.run([sys.executable, str(P / "build.py"), i, "--root", str(OUT), "--out", str(px / i), "--review", str(root)], cwd=FORGE, capture_output=True, text=True)
    if b.returncode: log(ev="build_fail", id=i, err=b.stderr[-800:]); return
    q = subprocess.run([sys.executable, str(P / "qa.py"), str(root)], cwd=FORGE, capture_output=True, text=True); res = json.loads((root / "qa.json").read_text(encoding="utf-8"))
    rep = json.loads((root / f"{i}_build.json").read_text(encoding="utf-8"))
    redo = [sh for sh in ROWS if any(f.startswith(f"{sh} guard w/h") for f in res["fail"]) and qa_re.get((i, sh), 0) < QARE]
    if rep.get("run_unique", 8) < 8 and "run" in ROWS and qa_re.get((i, "run"), 0) < QARE: redo.append("run")
    log(ev="qa", id=i, PASS=res["PASS"], fail=res["fail"], kept_old=rep.get("kept_old"), run_unique=rep.get("run_unique"), redo=redo)
    if redo:
        with lock: pending[i] = set(redo)
        for sh in redo: qa_re[(i, sh)] = qa_re.get((i, sh), 0) + 1; tries[(i, sh)] = 0; put(0, i, sh)
def worker():
    while True:
        pri, _, i, sh = Q.get()
        if i is None: return
        k = (i, sh); tries[k] = tries.get(k, 0) + 1
        try:
            res = R.step_ih(i, OUT / i) if sh == "ih" else R.step_row(i, OUT / i, sh)
        except Exception as e:
            res = {"ok": False, "err": repr(e)[-300:]}
        ok = sheet_ok(i, sh); log(ev="sheet", id=i, sheet=sh, ok=ok, try_=tries[k], sec=res.get("sec"))
        if not ok:
            if tries[k] < TRIES: time.sleep(45 * tries[k]); put(pri, i, sh)
            else: log(ev="give_up", id=i, sheet=sh)
            if tries[k] < TRIES: Q.task_done(); continue
        if sh == "ih" and ok:
            with lock: pending[i] = {s for s in ROWS if not sheet_ok(i, s)}
            for s in sorted(pending[i]): put(1, i, s)
            if not pending[i]: finish(i)
        elif sh != "ih":
            with lock: pending.get(i, set()).discard(sh); last = not pending.get(i)
            if last: finish(i)
        Q.task_done()
for i in ids:
    if sheet_ok(i, "ih") and (OUT / i / "anchor_guard.png").exists():
        pending[i] = {s for s in ROWS if not sheet_ok(i, s)}; [put(1, i, s) for s in sorted(pending[i])]
        if not pending[i]: finish(i)
    else: put(2, i, "ih")
ths = [threading.Thread(target=worker, daemon=True) for _ in range(W)]; [t.start() for t in ths]
Q.join(); log(ev="all_done", ids=ids)
