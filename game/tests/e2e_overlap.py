"""Overlap + draw-order check on the TV renderer.
usage: python3 tests/e2e_overlap.py BASE OUT LABEL CHAR_A CHAR_B   (env ART=pixel|realistic, FAM=stasyuk)
Needs a local `wrangler dev` (never the live site). Both fighters walk into each other, then A attacks, then B attacks. Saves TV crops and
prints centre distance and which fighter draws on top at each stage. Fails on page errors, or if
grounded fighters ever end a stage closer than the body spacing (108 px) unless a jump is in progress."""
import json, os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
BASE, OUT, LABEL, A, B = sys.argv[1:6]
ART = os.environ.get("ART", ""); FAM = os.environ.get("FAM", "stasyuk")
Path(OUT).mkdir(parents=True, exist_ok=True)
errors, report = [], {}
with sync_playwright() as p:
    br = p.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL"), args=["--autoplay-policy=no-user-gesture-required"])
    tvc = br.new_context(viewport={"width": 1920, "height": 1080}); tv = tvc.new_page()
    tv.on("pageerror", lambda e: errors.append("tv: " + str(e)))
    tv.on("console", lambda m: m.type == "error" and errors.append("tv console: " + m.text))
    tv.goto(BASE + ("/?art=" + ART if ART else "/") + "#family"); tv.wait_for_selector("#host-" + FAM); tv.click("#host-" + FAM)
    tv.wait_for_url("**/host/*"); tv.wait_for_selector("#start"); tv.wait_for_timeout(800)
    url = tv.url.split("?")[0].replace("/host/", "/join/")
    def phone(char, team, name):
        c = br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        ph = c.new_page(); ph.on("pageerror", lambda e: errors.append(name + ": " + str(e)))
        ph.goto(url); ph.wait_for_selector(".pick-grid")
        ph.locator(f'.pick[data-id="{char}"]').tap(); ph.wait_for_timeout(400); ph.locator("#choose").tap(); ph.wait_for_timeout(300)
        ph.locator(f'.tbtn[data-t="{team}"]').tap(); ph.wait_for_timeout(600); return ph
    pa = phone(A, 0, A.title()); pb = phone(B, 1, B.title())
    tv.wait_for_timeout(500); tv.click("#start")
    pb.locator("#controls").wait_for(state="visible", timeout=15000)
    tv.wait_for_function("window.__game && window.__game.phase==='fight'", timeout=15000)
    ida = pa.evaluate("localStorage.getItem('jb.pid')"); idb = pb.evaluate("localStorage.getItem('jb.pid')")
    tv.evaluate(f"(()=>{{const g=window.__game,a=g.get('{ida}'),b=g.get('{idb}'); a.x=800; b.x=1120; a.hp=a.maxHp=900; b.hp=b.maxHp=900;}})()")
    tv.wait_for_timeout(400)
    def state(tag):
        s = tv.evaluate(f"""(()=>{{const g=window.__game,a=g.get('{ida}'),b=g.get('{idb}');
          const order=(g.drawOrder?g.drawOrder():g.fighters.slice()).map(f=>f.pid);
          return {{dist:Math.round(Math.abs(a.x-b.x)), ax:Math.round(a.x), bx:Math.round(b.x), top: order[order.length-1]==='{ida}'?'A':'B'}};}})()""")
        report[tag] = s
        # the camera tracks and zooms, so crop the lower middle of the TV rather than stage coordinates
        tv.screenshot(path=f"{OUT}/{LABEL}-{tag}.png", clip={"x": 320, "y": 480, "width": 1280, "height": 560})
    G = f"const g=window.__game,a=g.get('{ida}'),b=g.get('{idb}');"
    def ev(js): return tv.evaluate(f"(()=>{{{G}{js}}})()")
    # 1) both walk into each other (host API = no phone latency): 320 px apart, 300 ms
    ev("a.x=800;b.x=1120;a.vx=b.vx=0;g.setInput(a.pid,{r:true});g.setInput(b.pid,{l:true});")
    tv.wait_for_timeout(300); state("walk-into-each-other")
    ev("g.setInput(a.pid,{});g.setInput(b.pid,{});"); tv.wait_for_timeout(500); state("standing-after-walk")
    # 2) A walks in alone and punches; B walks in alone and kicks (the last actor should draw on top)
    ev("a.x=840;b.x=948;a.vx=b.vx=0;b.stun=a.stun=0;b.inv=0;g.attack(a.pid,'hp');"); tv.wait_for_timeout(180); state("A-punches")
    report["punch_from_108_connected"] = tv.evaluate(f"(()=>{{const g=window.__game; return g.get('{idb}').hp < g.get('{idb}').maxHp;}})()")
    tv.wait_for_timeout(900)
    ev("b.stun=a.stun=0;a.vx=b.vx=0;b.x=a.x+110;g.attack(b.pid,'lk');"); tv.wait_for_timeout(140); state("B-kicks")
    # 3) jump over: A jumps toward B and must be able to cross
    tv.wait_for_timeout(900)
    ev("a.stun=b.stun=0;a.x=900;b.x=1000;a.vx=b.vx=0;g.setInput(a.pid,{r:true});g.jump(a.pid);"); tv.wait_for_timeout(650)
    ev("g.setInput(a.pid,{});"); tv.wait_for_timeout(700); state("after-jump-over")
    hp = tv.evaluate(f"(()=>{{const g=window.__game; return [g.get('{ida}').hp, g.get('{idb}').hp];}})()")
    report["hp_after"] = hp
    # Checks: bodies never overlap at rest, the 108 px punch connects, and the jump crossed over.
    if report["walk-into-each-other"]["dist"] < 107: errors.append("overlap while walking into each other")
    if report["standing-after-walk"]["dist"] < 107: errors.append("overlap standing after the walk")
    if report["after-jump-over"]["dist"] < 107: errors.append("overlap after the jump over")
    if not report["punch_from_108_connected"]: errors.append("big punch from 108 px did not connect")
    if report["after-jump-over"]["ax"] <= report["after-jump-over"]["bx"]: errors.append("jump over did not cross")
    print(json.dumps({"label": LABEL, "pair": [A, B], **report, "errors": errors}))
    br.close()
    sys.exit(1 if errors else 0)
