"""Overlap + draw-order check on the TV renderer.
usage: python3 tests/e2e_overlap.py BASE OUT LABEL CHAR_A CHAR_B
Both fighters walk into each other, then A attacks, then B attacks. Saves TV crops and
prints centre distance and which fighter draws on top at each stage. Fails on page errors."""
import json, os, sys
from pathlib import Path
from playwright.sync_api import sync_playwright
BASE, OUT, LABEL, A, B = sys.argv[1:6]
Path(OUT).mkdir(parents=True, exist_ok=True)
errors, report = [], {}
with sync_playwright() as p:
    br = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    tvc = br.new_context(viewport={"width": 1920, "height": 1080}); tv = tvc.new_page()
    tv.on("pageerror", lambda e: errors.append("tv: " + str(e)))
    tv.on("console", lambda m: m.type == "error" and errors.append("tv console: " + m.text))
    tv.goto(BASE + "/"); tv.locator("#host-stasyuk").click(); tv.wait_for_url("**/host/*")
    url = tv.url.replace("/host/", "/join/")
    def phone(char, team, name):
        c = br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
        ph = c.new_page(); ph.on("pageerror", lambda e: errors.append(name + ": " + str(e)))
        ph.goto(url); ph.locator(f'.pick[data-id="{char}"]').tap(); ph.locator("#choose").tap()
        ph.locator(f'.tbtn[data-t="{team}"]').tap(); return ph
    pa = phone(A, 0, "A"); pb = phone(B, 1, "B")
    pa.wait_for_timeout(500); pa.locator("#startBtn").tap()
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
        x = min(s['ax'], s['bx']) - 260
        tv.screenshot(path=f"{OUT}/{LABEL}-{tag}.png", clip={"x": max(0, x), "y": 640, "width": 600 + abs(s['ax'] - s['bx']), "height": 380})
    G = f"const g=window.__game,a=g.get('{ida}'),b=g.get('{idb}');"
    def ev(js): return tv.evaluate(f"(()=>{{{G}{js}}})()")
    # 1) both walk into each other (host API = no phone latency): 320 px apart, 300 ms
    ev("a.x=800;b.x=1120;a.vx=b.vx=0;g.setInput(a.pid,{r:true});g.setInput(b.pid,{l:true});")
    tv.wait_for_timeout(300); state("walk-into-each-other")
    ev("g.setInput(a.pid,{});g.setInput(b.pid,{});"); tv.wait_for_timeout(500); state("standing-after-walk")
    # 2) A walks in alone and punches; B walks in alone and kicks (the last actor should draw on top)
    ev("a.x=840;b.x=1000;a.vx=b.vx=0;b.stun=a.stun=0;g.attack(a.pid,'hp');"); tv.wait_for_timeout(180); state("A-punches")
    tv.wait_for_timeout(900)
    ev("b.stun=a.stun=0;a.vx=b.vx=0;b.x=a.x+110;g.attack(b.pid,'lk');"); tv.wait_for_timeout(140); state("B-kicks")
    # 3) jump over: A jumps toward B and must be able to cross
    tv.wait_for_timeout(900)
    ev("a.stun=b.stun=0;a.x=900;b.x=1000;a.vx=b.vx=0;g.setInput(a.pid,{r:true});g.jump(a.pid);"); tv.wait_for_timeout(650)
    ev("g.setInput(a.pid,{});"); tv.wait_for_timeout(700); state("after-jump-over")
    hp = tv.evaluate(f"(()=>{{const g=window.__game; return [g.get('{ida}').hp, g.get('{idb}').hp];}})()")
    report["hp_after"] = hp
    print(json.dumps({"label": LABEL, "pair": [A, B], **report, "errors": errors}))
    br.close()
    sys.exit(1 if errors else 0)
