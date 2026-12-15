"""polish 2p: input paths for real two-player play (needs local wrangler dev).
python3 tests/e2e_2p_inputs.py BASE
1) two controllers (fake Gamepad API): down + punch on ONE frame is the uppercut; both pads pressing on one frame both swing;
   a held stick is released when the pad unplugs (no stuck walking); the button map matches FIGHT_BUTTONS.
2) two phones through the room relay: every tap reaches the TV, in order, nothing stuck after release; relay latency printed."""
import os, sys, time, statistics
from playwright.sync_api import sync_playwright, expect
BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8787").rstrip("/")
A, B, X, Y, RB, LB, START = 0, 1, 2, 3, 5, 4, 9
FAKE = """(() => { const pads = [null, null, null, null];
  const mk = (i) => ({ index: i, id: 'Virtual Pad ' + i + ' (STANDARD GAMEPAD)', mapping: 'standard', connected: true, timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })) });
  window.__pad = { plug(i) { pads[i] = mk(i); }, unplug(i) { pads[i] = null; }, set(i, b, on) { const x = pads[i].buttons[b]; x.pressed = on; x.value = on ? 1 : 0; }, axis(i, a, v) { pads[i].axes[a] = v; },
    // several changes applied between two animation frames = one poll
    batch(fn) { fn(this); } };
  Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => pads.slice() }); })();"""
errors = []
with sync_playwright() as p:
    br = p.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL"))
    pg = br.new_page(viewport={"width": 1280, "height": 720}); pg.add_init_script(FAKE); pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(BASE + "/solo"); pg.wait_for_function("window.__solo && __solo.state.screen==='title'")
    def press(i, b, hold=0.09): pg.evaluate(f"__pad.set({i},{b},true)"); time.sleep(hold); pg.evaluate(f"__pad.set({i},{b},false)"); time.sleep(0.09)
    pg.evaluate("__pad.plug(0)"); press(0, A); pg.wait_for_function("__solo.state.screen==='select'", timeout=5000)
    pg.evaluate("__pad.plug(1)"); time.sleep(0.1); press(1, A); time.sleep(0.2)
    pg.evaluate("__pad.axis(1,0,1)"); time.sleep(0.12); pg.evaluate("__pad.axis(1,0,0)"); time.sleep(0.1)
    press(0, A); press(1, A)
    pg.wait_for_function("__solo.game.phase==='fight'", timeout=25000)
    pids = pg.evaluate("__solo.state.lineup.map(l=>l.pid)"); assert len(pids) == 2, pids
    P1, P2 = pids
    def reset(): pg.evaluate(f"(()=>{{const g=__solo.game;for(const f of g.fighters){{f.atk=null;f.stun=0;f.vx=0;f.hitStopUntil=0;f.meter=0;}};g.get('{P1}').x=700;g.get('{P2}').x=1220;}})()"); time.sleep(0.3)
    # 1) down + punch on one frame -> uppercut (both changes land before the next poll)
    reset()
    pg.evaluate("(()=>{__pad.axis(0,1,1);__pad.set(0,2,true)})()"); time.sleep(0.05)
    mv = pg.evaluate(f"__solo.game.get('{P1}').atk?.move || null")
    pg.evaluate("(()=>{__pad.axis(0,1,0);__pad.set(0,2,false)})()"); time.sleep(0.6)
    assert mv == "cup", f"down+X on one frame should be the uppercut, got {mv}"
    # 2) both pads press on one frame -> both swing on the same tick
    reset()
    pg.evaluate("(()=>{__pad.set(0,2,true);__pad.set(1,2,true)})()"); time.sleep(0.05)
    both = pg.evaluate(f"[__solo.game.get('{P1}').atk?.move||null,__solo.game.get('{P2}').atk?.move||null,__solo.game.get('{P1}').atk?.t,__solo.game.get('{P2}').atk?.t]")
    pg.evaluate("(()=>{__pad.set(0,2,false);__pad.set(1,2,false)})()"); time.sleep(0.5)
    assert both[0] == "lp" and both[1] == "lp" and abs(both[2] - both[3]) < 1e-9, both
    # 3) button map: every fight button does its move on the 2P pad
    for btn, move in ((X, "lp"), (Y, "hp"), (A, "lk"), (B, "hk")):
        reset(); pg.evaluate(f"__pad.set(1,{btn},true)"); time.sleep(0.05)
        got = pg.evaluate(f"__solo.game.get('{P2}').atk?.move || null"); pg.evaluate(f"__pad.set(1,{btn},false)"); time.sleep(0.6)
        assert got == move, (btn, move, got)
    # 4) a held stick is dropped when the pad unplugs (no stuck walking for the rest of the round)
    reset(); pg.evaluate("__pad.axis(1,0,-1)"); time.sleep(0.25)
    walking = pg.evaluate(f"__solo.game.get('{P2}').input.l")
    pg.evaluate("__pad.unplug(1)"); time.sleep(0.3)
    stuck = pg.evaluate(f"!!__solo.game.get('{P2}').input.l")
    assert walking and not stuck, ("unplug must release the stick", walking, stuck)
    pg.close()
    # 5) two phones through the room relay
    tv = br.new_page(viewport={"width": 1366, "height": 768}); tv.on("pageerror", lambda e: errors.append("tv " + str(e)))
    tv.goto(BASE + "/#family"); tv.locator("#host-stasyuk").click(); tv.wait_for_url("**/host/*"); tv.wait_for_selector("#start")
    url = tv.url.split("?")[0].replace("/host/", "/join/")
    phones = []
    for ch, team in (("mars", 0), ("aura", 1)):
        q = br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True).new_page(); q.on("pageerror", lambda e: errors.append("phone " + str(e)))
        q.goto(url); q.wait_for_selector(".pick-grid"); q.locator(f'.pick[data-id="{ch}"]').tap(); q.wait_for_timeout(300); q.locator("#choose").tap(); q.wait_for_timeout(300); q.locator(f'.tbtn[data-t="{team}"]').tap(); q.wait_for_timeout(500)
        phones.append(q)
    tv.click("#start")
    for q in phones: expect(q.locator("#controls")).to_be_visible(timeout=15000)
    tv.wait_for_function("window.__game && __game.phase==='fight'", timeout=15000)
    pidsP = [q.evaluate("localStorage.getItem('jb.pid')") for q in phones]
    tv.evaluate("""(pids) => { window.__inLog = []; const g = __game; for (const k of ['attack', 'jump', 'setInput']) { const o = g[k].bind(g); g[k] = (pid, ...a) => { __inLog.push([performance.timeOrigin + performance.now(), k, pid, a[0] && a[0].a || a[0]]); return o(pid, ...a); }; } }""", pidsP)
    lat = []
    for n in range(12):
        q = phones[n % 2]
        t0 = q.evaluate("performance.timeOrigin + performance.now()")
        q.locator(".a-lp").dispatch_event("pointerdown", {"pointerId": 1, "button": 0}); q.locator(".a-lp").dispatch_event("pointerup", {"pointerId": 1, "button": 0})
        tv.wait_for_function(f"__inLog.filter(e=>e[1]==='attack').length >= {n + 1}", timeout=5000)
        t1 = tv.evaluate(f"__inLog.filter(e=>e[1]==='attack')[{n}][0]")
        lat.append(t1 - t0); time.sleep(0.35)
    order = tv.evaluate("__inLog.filter(e=>e[1]==='attack').map(e=>e[2])")
    assert order == [pidsP[n % 2] for n in range(12)], ("every tap arrives once, in order", order)
    # hold left then release: no stuck walking on the TV
    q = phones[1]; q.locator(".k.left").dispatch_event("pointerdown", {"pointerId": 3, "button": 0}); time.sleep(0.3)
    held = tv.evaluate(f"__game.get('{pidsP[1]}').input.l"); q.locator(".k.left").dispatch_event("pointerup", {"pointerId": 3, "button": 0}); time.sleep(0.3)
    after = tv.evaluate(f"__game.get('{pidsP[1]}').input.l")
    assert held and not after, ("phone hold/release", held, after)
    print("phone->TV relay latency ms (local): median %.1f max %.1f" % (statistics.median(lat), max(lat)))
    br.close()
assert not errors, errors
print("PASS: 2 pads (same-frame down+punch = uppercut, same-frame presses both swing, button map, unplug releases), 2 phones (12 taps in order, hold/release).")
