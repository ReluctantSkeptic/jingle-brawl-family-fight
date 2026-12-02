"""Multi-browser fight test for the extended hatch atlas renderer.
usage: python3 tests/e2e_fight_atlas.py BASE OUT PREFIX CHAR_A [CHAR_B] [--video]
TV (1920x1080) + 2 phone contexts; CHAR_A (team 0) does jab / punch / kick / big kick / special on CHAR_B (team 1); screenshots of the TV
canvas at each strike + hit reaction; optional webm clip of the TV."""
import argparse, os, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
parser = argparse.ArgumentParser(description=__doc__)
for name, default in [('base', 'http://127.0.0.1:8787'), ('out', None), ('prefix', 'fight'), ('fighter', 'ares'), ('opponent', 'nora')]:
    parser.add_argument(name, nargs='?', default=default)
parser.add_argument('--video', action='store_true')
args = parser.parse_args()
BASE, OUT, PFX, A, B, VIDEO = args.base, args.out or tempfile.mkdtemp(prefix='jingle-fight-'), args.prefix, args.fighter, args.opponent, args.video
Path(OUT).mkdir(exist_ok=True, parents=True)
print('Fight captures:', OUT)
FAM = os.environ.get('FAM','stasyuk')
errors = []
with sync_playwright() as p:
    b = p.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL"), args=["--autoplay-policy=no-user-gesture-required"])
    kw = dict(viewport={"width": 1920, "height": 1080})
    if VIDEO: kw.update(record_video_dir=f"{OUT}/_vid", record_video_size={"width": 1280, "height": 720})
    tvc = b.new_context(**kw); tv = tvc.new_page()
    tv.on("pageerror", lambda e: errors.append("tv: " + str(e)))
    tv.goto(BASE + "/#family"); tv.wait_for_selector("#host-stasyuk"); tv.click(f"#host-{FAM}")
    tv.wait_for_url("**/host/*"); tv.wait_for_selector(".family-tag"); tv.wait_for_timeout(800)
    code = tv.url.rstrip("/").split("/")[-1]
    def phone(char, team, name):
        c = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
        ph = c.new_page(); ph.on("pageerror", lambda e: errors.append(name + ": " + str(e)))
        ph.goto(f"{BASE}/join/{code}"); ph.wait_for_selector(".pick-grid"); ph.fill("#name", name)
        ph.click(f'.pick[data-id="{char}"]'); ph.wait_for_timeout(400); ph.click('#choose'); ph.wait_for_timeout(300); ph.click(f'.tbtn[data-t="{team}"]'); ph.wait_for_timeout(600)
        return ph
    pa = phone(A, 0, A.title()); pb = phone(B, 1, B.title())
    tv.wait_for_timeout(500)
    # preload check
    tv.wait_for_function("window.__game && true")
    tv.click("#start"); tv.wait_for_function("window.__game.phase==='fight'", timeout=15000)
    pidA = pa.evaluate("localStorage.getItem('jb.pid')"); pidB = pb.evaluate("localStorage.getItem('jb.pid')")
    have_atlas = tv.evaluate("fetch('/img/fight/index.json').then(r=>r.json()).then(j=>j.chars)")
    print("atlas chars", have_atlas)
    tv.evaluate(f"(()=>{{const a=window.__game.get('{pidA}'),b=window.__game.get('{pidB}'); a.x=800; b.x=960; a.hp=a.maxHp=300; b.hp=b.maxHp=600; }})()")
    cv = tv.locator("#cv")
    def shot(name, clip_char=True):
        # crop to the fighters region
        tv.screenshot(path=f"{OUT}/{PFX}-{name}.png", clip={"x": 600, "y": 620, "width": 700, "height": 400})
    def press(btn, wait_ms, shot_name=None):
        pa.locator(btn).dispatch_event("pointerdown"); pa.locator(btn).dispatch_event("pointerup")
        tv.wait_for_timeout(wait_ms)
        if shot_name: shot(shot_name)
    tv.screenshot(path=f"{OUT}/{PFX}-fight-start.png")
    shot("idle")
    # moves: wait a bit inside the active window
    for key, name, w in (("lp", "jab", 110), ("hp", "punch", 220), ("lk", "kick", 130), ("hk", "bigkick", 250)):
        tv.wait_for_timeout(700)
        tv.evaluate(f"(()=>{{const a=window.__game.get('{pidA}'),b=window.__game.get('{pidB}'); a.x=800; b.x=960; b.stun=0;b.vx=0; b.hp=Math.max(b.hp,400)}})()")
        press(f'.a-{key}', w, name)
        tv.wait_for_timeout(120); shot(name + "-hit")
    tv.wait_for_timeout(600)
    tv.evaluate(f"(()=>{{const a=window.__game.get('{pidA}'); a.meter=100;}})()")
    pa.wait_for_timeout(200)
    press('#sp', 450, "special")
    tv.wait_for_timeout(1500); shot("after-special")
    # hit reaction on A: B attacks via game API
    tv.evaluate(f"(()=>{{const a=window.__game.get('{pidA}'),b=window.__game.get('{pidB}'); a.x=800; b.x=960;}})()")
    pb.locator('.a-hp').dispatch_event("pointerdown"); pb.locator('.a-hp').dispatch_event("pointerup")
    tv.wait_for_timeout(300); shot("hit-reaction")
    # run
    pa.locator(".k.right").dispatch_event("pointerdown"); tv.wait_for_timeout(400); shot("run"); pa.locator(".k.right").dispatch_event("pointerup")
    pa.locator(".up").dispatch_event("pointerdown"); pa.locator(".up").dispatch_event("pointerup"); tv.wait_for_timeout(250); shot("jump")
    # KO + win
    tv.evaluate(f"(()=>{{const b=window.__game.get('{pidB}'); b.hp=1;}})()")
    tv.wait_for_timeout(900)
    tv.evaluate(f"(()=>{{const a=window.__game.get('{pidA}'),b=window.__game.get('{pidB}'); a.x=800; b.x=960; a.stun=0;}})()")
    press('.a-lp', 200)
    tv.wait_for_timeout(500); shot("ko")
    tv.wait_for_timeout(2500); shot("win")
    print("errors", errors)
    tvc.close(); b.close()
    assert errors == []
