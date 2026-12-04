"""Arcade with 1-4 gamepads, driven through a fake Gamepad API.

python tests/e2e_arcade_gamepad.py [BASE_URL] [SHOTS_DIR]
"""
import os, sys, time
from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8787").rstrip("/")
SHOTS = sys.argv[2] if len(sys.argv) > 2 else None
A, B, X, Y, LB, RB, START, UP, DOWN, LEFT, RIGHT = 0, 1, 2, 3, 4, 5, 9, 12, 13, 14, 15

FAKE = """
(() => {
  const pads = [null, null, null, null, null];
  const mk = (i) => ({ index: i, id: 'Virtual Pad ' + i + ' (STANDARD GAMEPAD Vendor: 045e Product: 02fd)', mapping: 'standard', connected: true, timestamp: 0,
    axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })) });
  window.__pad = {
    plug(i) { pads[i] = mk(i); }, unplug(i) { pads[i] = null; },
    set(i, b, on) { const x = pads[i].buttons[b]; x.pressed = on; x.value = on ? 1 : 0; },
    axis(i, a, v) { pads[i].axes[a] = v; },
  };
  Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => pads.slice() });
})();
"""

def shot(page, name):
    if SHOTS:
        os.makedirs(SHOTS, exist_ok=True)
        page.screenshot(path=os.path.join(SHOTS, name))

def press(page, i, b, hold=0.09):
    page.evaluate(f"__pad.set({i},{b},true)"); time.sleep(hold)
    page.evaluate(f"__pad.set({i},{b},false)"); time.sleep(0.09)

def state(page):
    return page.evaluate("__solo.state")

def main():
    errors = []
    with sync_playwright() as p:
        br = p.chromium.launch()
        page = br.new_page(viewport={"width": 1280, "height": 720})
        page.add_init_script(FAKE)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(BASE + "/solo")
        page.wait_for_function("window.__solo && __solo.state.screen==='title'")
        time.sleep(0.6)
        shot(page, "01_title.png")

        # 1P joins from the title with A.
        page.evaluate("__pad.plug(0)")
        press(page, 0, A)
        page.wait_for_function("__solo.state.screen==='select'", timeout=5000)
        s = state(page)
        assert [x["source"] for x in s["players"]] == ["pad:0"], s["players"]

        # 2P-4P plug in and press A / START; a 5th pad is refused.
        for i, b in ((1, A), (2, START), (3, A)):
            page.evaluate(f"__pad.plug({i})"); time.sleep(0.1); press(page, i, b)
        page.evaluate("__pad.plug(4)"); time.sleep(0.1); press(page, 4, A)
        s = state(page)
        assert [x["source"] for x in s["players"]] == ["pad:0", "pad:1", "pad:2", "pad:3"], s["players"]
        assert "4 PLAYERS MAX" in page.inner_text(".arc-msg"), page.inner_text(".arc-msg")
        page.evaluate("__pad.unplug(4)")

        # Hotplug on select: 4P unplugs (seat frees), a new pad takes the seat.
        page.evaluate("__pad.unplug(3)"); time.sleep(0.15)
        assert len(state(page)["players"]) == 3
        page.evaluate("__pad.plug(4)"); time.sleep(0.1); press(page, 4, A)
        assert [x["source"] for x in state(page)["players"]] == ["pad:0", "pad:1", "pad:2", "pad:4"]

        # Each moves its own cursor.
        press(page, 1, RIGHT); press(page, 1, RIGHT)
        press(page, 2, DOWN)
        page.evaluate("__pad.axis(4,0,1)"); time.sleep(0.12); page.evaluate("__pad.axis(4,0,0)"); time.sleep(0.1)
        press(page, 4, DOWN)
        c = [x["cursor"] for x in state(page)["cursors"]]
        assert len(set(c)) == 4, f"cursors {c}"
        assert page.locator(".sel-mk").count() >= 3
        time.sleep(0.4)
        shot(page, "02_select_4p.png")

        for i in (0, 1, 2, 4):
            press(page, i, A)
        page.wait_for_function("__solo.state.screen==='vs'", timeout=8000)
        time.sleep(0.8)
        shot(page, "03_vs_4p.png")
        page.wait_for_function("__solo.game.phase==='fight'", timeout=25000)
        s = state(page)
        assert s["mode"] == "versus", s["mode"]
        fs = page.evaluate("__solo.game.fighters.map(f=>[f.pid,f.team])")
        assert sorted(fs) == [["human", 0], ["p2", 1], ["p3", 0], ["p4", 1]], fs

        # Everyone walks into the middle for 2.5 s; sample spacing every frame.
        page.evaluate("""(() => { const g = __solo.game, ground = Math.max(...g.fighters.map(f => f.y));
          window.__minGap = Infinity; window.__gapT = setInterval(() => {
            const xs = g.fighters.filter(f => !f.ko && !f.mode && f.y >= ground - 1).map(f => f.x).sort((a, b) => a - b);
            for (let k = 1; k < xs.length; k++) __minGap = Math.min(__minGap, xs[k] - xs[k - 1]); }, 8); })()""")
        start = page.evaluate("__solo.game.fighters.map(f=>[f.pid,Math.round(f.x)])")
        for i, v in ((0, 1), (2, 1), (1, -1), (4, -1)):
            page.evaluate(f"__pad.axis({i},0,{v})")
        time.sleep(2.5)
        shot(page, "04_fight_4p_push.png")
        mid = page.evaluate("__solo.game.fighters.map(f=>[f.pid,Math.round(f.x)])")
        order = page.evaluate("__solo.game.fighters.slice().sort((a,b)=>a.x-b.x).map(f=>f.pid)")
        gap = page.evaluate("__minGap")
        for i in (0, 1, 2, 4):
            page.evaluate(f"__pad.axis({i},0,0)")
        moved = {a: abs(dict(mid)[a] - x) for a, x in start}
        assert all(v > 60 for v in moved.values()), f"all four walked: {moved}"
        assert gap >= 107, f"min gap {gap}"
        assert order[0] in ("human", "p3") and order[1] in ("human", "p3") and order[2] in ("p2", "p4") and order[3] in ("p2", "p4"), order

        # Jump via d-pad up.
        time.sleep(0.3)
        press(page, 0, UP, 0.05)
        time.sleep(0.12)
        assert page.evaluate("__solo.game.get('human').y < Math.max(...__solo.game.fighters.map(f=>f.y)) - 5"), "d-pad up jumps"
        time.sleep(0.9)
        # Attacks from every pad.
        hp0 = page.evaluate("__solo.game.fighters.map(f=>f.hp).reduce((a,b)=>a+b)")
        for _ in range(4):
            for i, b in ((0, X), (1, Y), (2, A), (4, B)):
                press(page, i, b, 0.05)
            time.sleep(0.35)
        hp1 = page.evaluate("__solo.game.fighters.map(f=>f.hp).reduce((a,b)=>a+b)")
        assert hp1 < hp0, f"attacks landed {hp0}->{hp1}"
        time.sleep(0.3)
        shot(page, "05_fight_4p_hits.png")

        # Unplug mid-fight pauses; plug back + START resumes.
        page.evaluate("__pad.unplug(4)"); time.sleep(0.2)
        assert state(page)["screen"] == "pause"
        shot(page, "06_unplug_pause.png")
        page.evaluate("__pad.plug(4)"); time.sleep(0.15); press(page, 4, START)
        page.wait_for_function("__solo.state.screen==='fight'", timeout=3000)
        assert state(page)["players"][3]["connected"] is True

        # Finish the match quickly and check the versus results + rematch.
        ko = "(t)=>{const g=__solo.game;for(const f of g.fighters) if(f.team===t){f.hp=0;f.ko=true;}}"
        for _ in range(2):
            page.wait_for_function("__solo.game.phase==='fight'", timeout=20000)
            page.evaluate(f"({ko})(1)")
            page.wait_for_function("__solo.game.phase!=='fight'")
        page.wait_for_function("__solo.state.screen==='results'", timeout=20000)
        time.sleep(1.2)
        assert "CANDY CANE WINS" in page.inner_text(".res-vs").upper(), page.inner_text(".res-vs")
        shot(page, "07_results_team.png")
        press(page, 0, A)  # PLAY AGAIN (focused) = rematch with the same four
        page.wait_for_function("__solo.state.screen==='vs'", timeout=6000)
        page.close()

        # Keyboard-only 1P ladder still works, and a pad joining mid-run is a new challenger.
        page = br.new_page(viewport={"width": 1280, "height": 720})
        page.add_init_script(FAKE)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(BASE + "/solo")
        page.wait_for_function("window.__solo && __solo.state.screen==='title'")
        page.keyboard.press("Enter")
        page.wait_for_function("__solo.state.screen==='select'")
        page.keyboard.press("ArrowRight"); page.keyboard.press("Enter")
        page.wait_for_function("__solo.state.screen==='vs'", timeout=8000)
        assert state(page)["mode"] == "ladder"
        page.wait_for_function("__solo.game.phase==='fight'", timeout=25000)
        assert page.evaluate("!!__solo.game.get('cpu') && __solo.game.fighters.length===2")
        x0 = page.evaluate("__solo.game.get('human').x")
        page.keyboard.down("ArrowRight"); time.sleep(0.4); page.keyboard.up("ArrowRight")
        assert page.evaluate("__solo.game.get('human').x") > x0 + 40, "keyboard walks"
        page.evaluate("__pad.plug(0)"); time.sleep(0.1); press(page, 0, START)
        page.wait_for_function("__solo.state.screen==='select'", timeout=6000)
        s = state(page)
        assert [x["source"] for x in s["players"]] == ["kb", "pad:0"], s["players"]
        time.sleep(0.4)
        shot(page, "08_new_challenger_select.png")
        page.keyboard.press("Enter"); press(page, 0, A)
        page.wait_for_function("__solo.game.phase==='fight'", timeout=25000)
        assert state(page)["mode"] == "versus"
        assert sorted(page.evaluate("__solo.game.fighters.map(f=>f.pid)")) == ["human", "p2"]
        x0 = page.evaluate("__solo.game.get('p2').x")
        page.evaluate("__pad.axis(0,0,-1)"); time.sleep(0.4); page.evaluate("__pad.axis(0,0,0)")
        assert page.evaluate("__solo.game.get('p2').x") < x0 - 40, "2P pad walks"
        time.sleep(0.3)
        shot(page, "09_fight_2p_kb_vs_pad.png")
        br.close()
    assert not errors, errors
    print("OK arcade gamepads: 4P join/select/fight/push/attack/hotplug/results, 5th refused, keyboard 1P ladder, new challenger")

if __name__ == "__main__":
    main()
