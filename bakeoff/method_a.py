#!/usr/bin/env python3
"""Method A: trimmed battle-row skill (hatch-pet row-strip method, only what Jingle Brawl uses).
One Luna call (codex exec -m gpt-6-luna) draws the whole row as a strip, grounded on the fighter's
own sheet frames; deterministic code only keys, splits, scales to the fighter's run-row size and
places feet on the pivot. usage: py method_a.py <id> <sheet_prefix> <outdir> [--frames 6]"""
import argparse, json, subprocess, sys, time, shutil
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import *

PROMPT = """Create one horizontal sprite strip: exactly {n} animation frames of the SAME character, evenly spaced left to right, on a perfectly flat pure cyan #00FFFF background.

Character: {who}. Copy the exact face, hair, skin tone, outfit, colours, outline and proportions from the attached reference sprite frames of this same character (they are 4x nearest-neighbour upscales of the game sprite). Same pixel-art-adjacent chibi game-sprite style: thick dark 1-2 px outline, visible stepped pixel edges, limited palette, flat cel shading, big readable eyes.

Pose (row "idle" of a side-view fighting game): a true side profile facing RIGHT (only the near eye visible, nose pointing right), relaxed fighting guard: both fists up in front of the chest, both arms fully drawn with complete hands, knees slightly bent, feet apart, both soles on one flat baseline. The {n} frames are a calm breathing loop: frame 1 neutral, the chest and shoulders rise by a tiny amount through the middle frames and settle back so the last frame flows into the first. Head size, body size and proportions identical in every frame, identical to the reference run frames; the head is the same size as in the references.

No props, no text, no shadow, no ground line, no borders, nothing cropped, every frame fully separated with clear cyan space between frames. Do not use cyan or colours close to cyan in the character."""


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("id"); ap.add_argument("sheet"); ap.add_argument("out"); ap.add_argument("--frames", type=int, default=6)
    ap.add_argument("--who", default="Roman, an adult man drawn with the compact chibi game-sprite proportions of the references (big head, short body), thick curly dark-brown hair, short dark beard, warm skin, black t-shirt, grey-blue jeans, black sneakers with white soles")
    ap.add_argument("--raw", help="reuse an already generated strip instead of calling Luna")
    a = ap.parse_args(); out = Path(a.out); out.mkdir(parents=True, exist_ok=True)
    m, at = sheet(a.sheet)
    refs = [cel(m, at, "run", 0), cel(m, at, "run", 3), cel(m, at, "lp", 0)]
    ref_board(refs, out / "ref_own_frames_x4.png")
    prompt = PROMPT.format(n=a.frames, who=a.who); (out / "prompt.txt").write_text(prompt, encoding="utf-8")
    log = {"method": "A trimmed battle-row skill (hatch-pet row strip)", "model": "gpt-6-luna", "frames": a.frames}
    t0 = time.time()
    if a.raw:
        shutil.copy(a.raw, out / "raw_strip.png")
    else:
        job = (f"{prompt}\n\nUse your image generation tool exactly once (aspect ratio wide, about 3:1). "
               f"Then copy the saved image FILE (from your generated_images folder, with a short Copy-Item; never write base64 inline) to {(out / 'raw_strip.png').resolve()} and print its pixel size. Do nothing else.")
        r = subprocess.run(["codex", "exec", "--ephemeral", "--skip-git-repo-check", "-m", "gpt-6-luna", "-s", "danger-full-access",
                            "-C", str(out.resolve()), "-i", str((out / "ref_own_frames_x4.png").resolve()), "-"],
                           input=job, capture_output=True, text=True, encoding="utf-8", errors="replace", shell=False)
        (out / "luna_log.txt").write_text(r.stdout + "\n--- stderr ---\n" + r.stderr, encoding="utf-8")
        if not (out / "raw_strip.png").exists():  # Codex can't pass a ~2 MB base64 write on Windows: take its saved image
            import re, os
            sid = re.search(r"session id: (\S+)", r.stderr)
            gdir = Path(os.path.expanduser("~")) / ".codex" / "generated_images" / (sid.group(1) if sid else "?")
            pngs = sorted(gdir.glob("*.png"), key=lambda q: q.stat().st_mtime) if gdir.exists() else []
            if pngs: shutil.copy(pngs[-1], out / "raw_strip.png"); log["saved_from"] = str(pngs[-1])
        tok = [l for l in (r.stdout + r.stderr).splitlines() if l.strip().replace(",", "").isdigit()]
        log["tokens_reported"] = tok[-1] if tok else None
    log["gen_seconds"] = round(time.time() - t0, 1)
    raw = Image.open(out / "raw_strip.png"); log["raw_size"] = raw.size
    figs = components(key_cyan(raw))
    log["figures_found"] = len(figs)
    th, cx = run_stats(m, at)
    # one shared scale for the whole row, from the median figure height, matched to the run row
    hs = sorted(f.crop(f.getbbox()).height for f in figs); s = th / hs[len(hs) // 2]
    cells = [fit_cell(f, th, cx, scale=s)[0] for f in figs]
    for k, c in enumerate(cells): c.save(out / f"idle_{k}.png")
    review(cells, [cel(m, at, "run", 0), cel(m, at, "run", 3)], a.id, out)
    log.update(target_height=th, scale=round(s, 4), total_seconds=round(time.time() - t0, 1))
    (out / "log.json").write_text(json.dumps(log, indent=1)); print(json.dumps(log))


if __name__ == "__main__":
    main()
