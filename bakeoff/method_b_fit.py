#!/usr/bin/env python3
"""Map agent-sprite-forge's packaged idle loop (png atlas) into Jingle Brawl's 256x208 cell.
Same deterministic placement as Method A: one shared scale (median figure height -> run-row height),
feet on y=203, centred on the run row's torso x. Writes the full loop and an evenly sampled 8-frame cut.
usage: py method_b_fit.py <sheet_prefix> <package_dir> <outdir>"""
import json, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import *

def main():
    prefix, pkg, out = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
    an = json.loads((pkg / "animation.json").read_text(encoding="utf-8"))
    cw, ch = an["fallback"]["cellSize"]; page = an["fallback"]["pages"][0]; cols = page["columns"]
    atlas = Image.open(pkg / page["file"]).convert("RGBA")
    figs = [atlas.crop(((i % cols) * cw, (i // cols) * ch, (i % cols + 1) * cw, (i // cols + 1) * ch)) for i in range(page["frameCount"])]
    m, at = sheet(prefix); th, cx = run_stats(m, at)
    hs = sorted(f.crop(f.getbbox()).height for f in figs); s = th / hs[len(hs) // 2]
    cells = [fit_cell(f, th, cx, scale=s)[0] for f in figs]
    refs = [cel(m, at, "run", 0), cel(m, at, "run", 3)]
    loop_ms = 1000 * an["durationSeconds"]
    review(cells, refs, "roman", out / "full_loop", ms=round(1000 / an["fps"]))
    n = 8; pick = [round(k * len(cells) / n) for k in range(n)]
    sub = [cells[i] for i in pick]
    for k, c in enumerate(sub): (out / "sampled8").mkdir(parents=True, exist_ok=True); c.save(out / "sampled8" / f"idle_{k}.png")
    review(sub, refs, "roman", out / "sampled8", ms=round(loop_ms / n))
    log = {"source_frames": len(cells), "fps": an["fps"], "loop_ms": round(loop_ms), "sampled": pick, "sampled_ms": round(loop_ms / n),
           "target_height": th, "scale": round(s, 4), "forge_cell": [cw, ch]}
    (out / "fit_log.json").write_text(json.dumps(log, indent=1)); print(json.dumps(log))

main()
