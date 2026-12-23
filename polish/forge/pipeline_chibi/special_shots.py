#!/usr/bin/env python3
"""In-game frames of a projectile special (ARCADE 1P on a local wrangler dev): the caster vs the first ladder rival, the rival held
still, the game loop paused and stepped by hand at 30 fps so every frame of the throw / flight / hit is captured; writes the frames,
three key stills (throw, flight, hit), a GIF and (if ffmpeg is on PATH) an MP4.
usage (from polish/forge): py pipeline_chibi/special_shots.py <base e.g. http://127.0.0.1:8799> <out_dir> [--id roman] [--w 1920 --h 1080] [--jump] [--n 60] [--tail 14]
--jump: the rival keeps jumping; --dodge: the rival jumps once, well timed, as the special comes (the jump rule: it passes under)"""
import json, shutil, subprocess, sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright
a = sys.argv; BASE = a[1].rstrip("/"); OUT = Path(a[2]); (OUT / "frames").mkdir(parents=True, exist_ok=True)
ID = a[a.index("--id") + 1] if "--id" in a else "roman"; W = int(a[a.index("--w") + 1]) if "--w" in a else 1920; H = int(a[a.index("--h") + 1]) if "--h" in a else 1080
errors = []; JUMP = "--jump" in a; DODGE = "--dodge" in a; N = int(a[a.index("--n") + 1]) if "--n" in a else 60
with sync_playwright() as p:
    b = p.chromium.launch(); ctx = b.new_context(viewport={"width": W, "height": H}, device_scale_factor=1); pg = ctx.new_page()
    pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE + "/solo?arcade", wait_until="domcontentloaded"); pg.wait_for_selector(".arc-select", timeout=20000); pg.wait_for_timeout(1500)
    t = pg.locator(f'.sel-tile[data-id="{ID}"]'); t.click(); pg.wait_for_timeout(300); t.click()
    pg.wait_for_function("__solo.state.screen==='fight'", timeout=30000); pg.wait_for_timeout(4500)
    rival = pg.evaluate("""(()=>{const g=__solo.game; const S=g.step.bind(g), A=g.attack.bind(g), I=g.setInput.bind(g), J=g.jump.bind(g);
      window.__S=S; window.__J=J; g.step=()=>{}; g.attack=(pid,...r)=>pid==='cpu'?undefined:A(pid,...r); g.setInput=(pid,...r)=>pid==='cpu'?undefined:I(pid,...r); g.jump=(pid)=>pid==='cpu'?undefined:J(pid);
      const a=g.get('human'), c=g.get('cpu'); a.x=520; c.x=1380; a.face=1; c.face=-1; a.vx=c.vx=0; a.inv=c.inv=0; c.input={}; a.input={};
      for (let i=0;i<600 && g.phase!=='fight';i++) S(1/60); for (let i=0;i<20;i++) S(1/60); a.x=520; c.x=1380; a.face=1; a.atk=null; a.stun=0; a.meter=100; c.hp=100; A('human','sp',1); if(!a.cast) throw new Error('special did not start: phase '+g.phase); return c.char;})()""")
    shots = []
    for k in range(N):
        st = pg.evaluate("""(()=>{const g=__solo.game,a=g.get('human'),c=g.get('cpu'); for (let i=0;i<2;i++) { if (%s && c.y>=985-1 && c.stun<=0 && c.hp===100) __J('cpu'); if (%s && !window.__dj && g.incomingSpecial(c)<230) { window.__dj=1; __J('cpu'); } __S(1/60); } g.render();""" % ("true" if JUMP else "false", "true" if DODGE else "false") + """
          const e=g.ents.find(e=>e.kind==='projectile'); return {cast:!!a.cast, rush:!!a.mode?.rule, cy:Math.round(c.y), pose:+(a.spPoseT||0).toFixed(2), proj:e?Math.round(e.x):null, hp:c.hp,
          burst:g.parts.some(p=>p.type==='pburst')};})()""")
        f = OUT / "frames" / f"f{k:03d}.png"; pg.screenshot(path=str(f)); shots.append({**st, "f": f.name})
    ctx.close(); b.close()
(OUT / "frames.json").write_text(json.dumps(shots, indent=1))
first_proj = next(i for i, s in enumerate(shots) if i > 0 and not s["cast"] and shots[i - 1]["cast"]); hit = next((i for i, s in enumerate(shots) if s["hp"] < 100), len(shots) - 3)   # --dodge: no hit
keys = {"1_startup": max(0, first_proj - 3), "2_release": first_proj, "3_mid": (first_proj + hit) // 2, "4_hit": min(len(shots) - 1, hit + 2)}   # +2: past the one-frame impact flash, burst and knockback visible
box = (200, int(H * 0.45), 1720, int(H * 0.98)) if W == 1920 else (0, 0, W, H)
for name, i in keys.items(): Image.open(OUT / "frames" / shots[i]["f"]).crop(box).save(OUT / f"{ID}_special_{name}.png")
last = max((i for i in range(1, len(shots)) if shots[i]["hp"] < shots[i - 1]["hp"]), default=hit); end = min(len(shots), max(hit, last) + (int(a[a.index("--tail") + 1]) if "--tail" in a else 14))   # the carry: through the last hit at the wall
gif = [Image.open(OUT / "frames" / s["f"]).crop(box).convert("RGB") for s in shots[:end]]
gif = [g.resize((g.width // 2, g.height // 2), Image.NEAREST).quantize(colors=128, method=Image.Quantize.MEDIANCUT) for g in gif]
gif[0].save(OUT / f"{ID}_special.gif", save_all=True, append_images=gif[1:], duration=33, loop=0, optimize=True)
mp4 = None
if shutil.which("ffmpeg"):
    mp4 = OUT / f"{ID}_special.mp4"
    lst = OUT / "_frames.txt"; lst.write_text("".join(f"file 'frames/{s['f']}'\nduration 0.0333\n" for s in shots[:end]))
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", lst.name, "-vf", f"crop={box[2]-box[0]}:{box[3]-box[1]}:{box[0]}:{box[1]},fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2:flags=neighbor", "-pix_fmt", "yuv420p", mp4.name], cwd=OUT)
print(json.dumps({"rival": rival, "keys": keys, "release_frame": first_proj, "rival_y_at_hit": shots[hit]["cy"], "hit_frame": hit, "gif": len(gif), "mp4": str(mp4) if mp4 else None, "errors": errors[:5]}))
