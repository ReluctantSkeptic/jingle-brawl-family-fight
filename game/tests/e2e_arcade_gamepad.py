"""Arcade with 1-4 gamepads, driven through a fake Gamepad API.

python tests/e2e_arcade_gamepad.py [BASE_URL] [SHOTS_DIR]
"""
import os, sys, time
from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8787").rstrip("/")
SHOTS = sys.argv[2] if len(sys.argv) > 2 else None
A, B, X, Y, LB, RB, LT, START, UP, DOWN, LEFT, RIGHT = 0, 1, 2, 3, 4, 5, 6, 9, 12, 13, 14, 15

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

def guide(page):
    """Visible rects of the top controller/keyboard maps, plus whether the on-screen touch pad is showing."""
    return page.evaluate("""() => {
      const box = (s) => {
        const e = document.querySelector(s);
        if (!e) return null;
        const st = getComputedStyle(e), r = e.getBoundingClientRect();
        if (st.display === 'none' || st.visibility === 'hidden' || +st.opacity === 0 || r.width < 2 || r.height < 2) return null;
        return { top: Math.round(r.top), bottom: Math.round(r.bottom) };
      };
      const pad = document.querySelector('.arc-pad');
      return { xbox: box('.arc-xbox'), legend: box('.arc-legend'), touch: !!(pad && getComputedStyle(pad).display !== 'none') };
    }""")

def assert_guide(page, kind):
    g = guide(page)
    if kind == "pad":
        assert g["xbox"] and not g["legend"] and not g["touch"], ("expected only the controller guide on top", g)
        assert g["xbox"]["top"] < 200, ("controller guide must sit at the top", g)
    elif kind == "keyboard":
        assert g["legend"] and not g["xbox"] and not g["touch"], ("expected only the keyboard guide on top", g)
        assert g["legend"]["top"] < 200, ("keyboard guide must sit at the top", g)
    elif kind == "none":
        assert not g["xbox"] and not g["legend"], ("expected no controls guide", g)
    else:
        raise ValueError(kind)


def state(page):
    return page.evaluate("__solo.state")

def lobby(br, errors, pads=1):
    """Fresh /solo with `pads` virtual pads joined on the select screen."""
    page = br.new_page(viewport={"width": 1280, "height": 720})
    page.add_init_script(FAKE)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/solo")
    page.wait_for_function("window.__solo && __solo.state.screen==='title'")
    page.evaluate("__pad.plug(0)"); press(page, 0, A)
    page.wait_for_function("__solo.state.screen==='select'", timeout=5000)
    for i in range(1, pads):
        page.evaluate(f"__pad.plug({i})"); time.sleep(0.1); press(page, i, A)
    return page

def strip(page):
    return page.evaluate("[...document.querySelectorAll('.sel-seat')].map(li=>[li.querySelector('i').textContent,li.dataset.team,li.querySelector('b').textContent])")

def teams_and_cpus(br, errors):
    # 1P alone, no CPU: still the CPU ladder.
    page = lobby(br, errors, 1)
    press(page, 0, A)
    page.wait_for_function("__solo.state.screen==='vs'", timeout=8000)
    assert state(page)["mode"] == "ladder"
    page.close()

    # 1P + CPU: Y adds a CPU on the other team, it becomes a versus match with the chosen teams.
    page = lobby(br, errors, 1)
    press(page, 0, Y)
    s = state(page)
    assert len(s["cpus"]) == 1 and s["teams"] == [0, 1], s["teams"]
    assert strip(page)[1][0] == "CPU" and strip(page)[1][1] == "1"
    press(page, 0, RB)                      # 1P switches to Evergreen -> both on one team
    press(page, 0, A)
    time.sleep(0.3)
    assert state(page)["screen"] == "select", "cannot start with everyone on one team"
    assert "EACH TEAM" in page.inner_text(".arc-msg"), page.inner_text(".arc-msg")
    assert state(page)["cursors"][0]["locked"] is False
    shot(page, "team_toast_one_team.png")
    press(page, 0, LT)                      # newest CPU switches to Candy Cane
    assert state(page)["teams"] == [1, 0]
    press(page, 0, X)                       # remove the CPU
    assert len(state(page)["cpus"]) == 0
    press(page, 0, LB); press(page, 0, Y)   # 1P to Candy Cane, CPU back (goes Evergreen)
    assert state(page)["teams"] == [0, 1]
    press(page, 0, A)
    page.wait_for_function("__solo.state.screen==='vs'", timeout=8000)
    page.wait_for_function("__solo.game.phase==='fight'", timeout=25000)
    s = state(page)
    assert s["mode"] == "versus" and sorted((l["pid"], l["team"]) for l in s["lineup"]) == [("cpu", 1), ("human", 0)], s["lineup"]
    x0 = page.evaluate("__solo.game.get('cpu').x"); time.sleep(3)
    assert page.evaluate("Math.abs(__solo.game.get('cpu').x-%s)>20 || __solo.game.get('cpu').atk" % x0), "the CPU plays"
    page.close()

    # 2 pads + 2 CPUs, mixed: 1P+cpu2 Candy Cane vs 2P+cpu Evergreen.
    page = lobby(br, errors, 2)
    press(page, 0, Y)      # 2 humans (C,E) + CPU -> goes Evergreen (tie, opposite of 1P)
    press(page, 1, Y)      # next CPU goes to the smaller team: Candy Cane
    s = state(page)
    assert s["teams"] == [0, 1, 1, 0] and len(s["cpus"]) == 2, s["teams"]
    row = strip(page)
    assert [r[0] for r in row] == ["1P", "2P", "CPU", "CPU"] and [r[1] for r in row] == ["0", "1", "1", "0"], row
    page.evaluate("__pad.plug(2)"); time.sleep(0.1); press(page, 2, A)
    assert len(state(page)["players"]) == 3 and len(state(page)["cpus"]) == 1, "a person takes the newest CPU's slot"
    page.evaluate("__pad.plug(3)"); time.sleep(0.1); press(page, 3, A)
    assert len(state(page)["players"]) == 4 and len(state(page)["cpus"]) == 0
    page.evaluate("__pad.plug(4)"); time.sleep(0.1); press(page, 4, A)
    assert len(state(page)["players"]) == 4, "5th still refused"
    assert "MAX" in page.inner_text(".arc-msg")
    # Two pads drop out: their seats stay (greyed) with their numbers; a new pad takes the first one back.
    page.evaluate("__pad.unplug(2)"); page.evaluate("__pad.unplug(3)"); time.sleep(0.2)
    s = state(page)
    assert [(x["port"], x["connected"]) for x in s["players"]] == [(1, True), (2, True), (3, False), (4, False)], s["players"]
    page.evaluate("__pad.plug(6)"); time.sleep(0.1); press(page, 6, A)
    s = state(page)
    assert [(x["source"], x["port"], x["connected"]) for x in s["players"]][2] == ("pad:6", 3, True), s["players"]
    page.locator(".sel-seat").nth(3).click()          # clicking a greyed row frees that seat
    assert [x["port"] for x in state(page)["players"]] == [1, 2, 3], state(page)["players"]
    page.evaluate("__pad.unplug(6)"); time.sleep(0.2)
    page.locator(".sel-seat").nth(2).click()
    assert [x["port"] for x in state(page)["players"]] == [1, 2]
    press(page, 1, Y); press(page, 0, Y)
    assert len(state(page)["players"]) == 2 and len(state(page)["cpus"]) == 2
    press(page, 0, Y)
    assert "MAX" in page.inner_text(".arc-msg"), "no 5th fighter via CPU either"
    press(page, 0, LB); press(page, 1, RB)
    press(page, 1, DOWN); press(page, 0, RIGHT)
    time.sleep(0.5)
    shot(page, "team_select_mixed.png")
    t = state(page)["teams"]
    assert 0 in t and 1 in t
    press(page, 0, A); press(page, 1, A)
    page.wait_for_function("__solo.state.screen==='vs'", timeout=8000)
    time.sleep(0.8)
    assert_guide(page, "pad")
    shot(page, "xbox_popup_vs.png"); shot(page, "team_vs.png")
    page.wait_for_function("__solo.state.screen==='fight'", timeout=25000)
    assert_guide(page, "pad")
    time.sleep(0.7); shot(page, "xbox_popup_intro.png"); shot(page, "guide_pad.png")
    page.wait_for_function("__solo.game.phase==='fight'", timeout=25000)
    time.sleep(0.3)
    assert_guide(page, "none")
    fs = page.evaluate("__solo.game.fighters.map(f=>[f.pid,f.team])")
    assert len(fs) == 4 and sorted(f[1] for f in fs) == sorted(t), (fs, t)
    # A special must not freeze anyone else: 2P casts while 1P keeps walking and the clock runs.
    page.evaluate("__solo.game.get('p2').meter=100")
    # a clear lane: the flake was the human walking into a teammate standing in front (a wall, not a freeze)
    page.evaluate("(()=>{const g=__solo.game,h=g.get('human');h.x=800;for(const f of g.fighters)if(f!==h&&f.team===h.team)f.x=300;})()")
    time.sleep(0.05)
    page.evaluate("window.__s0=[__solo.game.get('human').x,__solo.game.timer]")
    page.evaluate("__pad.axis(0,0,1)")
    page.evaluate("__pad.set(1,5,true)"); time.sleep(0.12); page.evaluate("__pad.set(1,5,false)"); time.sleep(0.12)
    shot(page, "special_no_freeze.png")
    cast, moved, clock = page.evaluate("[__solo.game.casts.length, __solo.game.get('human').x-__s0[0], __s0[1]-__solo.game.timer]")
    dbg = page.evaluate("(()=>{const h=__solo.game.get('human');return {x:h.x,stun:h.stun,atk:h.atk&&h.atk.move,inR:h.input.r,mode:h.mode||null,ko:h.ko,others:__solo.game.fighters.filter(f=>f!==h).map(f=>[f.pid,Math.round(f.x),f.team])}})()")
    assert cast == 1 and moved > 40 and clock > 0.12, (cast, moved, clock, dbg)
    time.sleep(0.9)
    page.evaluate("__pad.axis(0,0,0)")
    assert page.evaluate("__solo.game.casts.length") == 0
    time.sleep(0.3)
    shot(page, "team_fight_2v2.png")
    gap = page.evaluate("(()=>{const xs=__solo.game.fighters.filter(f=>f.y>=Math.max(...__solo.game.fighters.map(g=>g.y))-1).map(f=>f.x).sort((a,b)=>a-b);let m=1e9;for(let k=1;k<xs.length;k++)m=Math.min(m,xs[k]-xs[k-1]);return m})()")
    assert gap >= 58, f"2v2 spacing {gap}"   # same rule as the 4P gap: bodies rest at pairGap (60..108 by size)
    page.close()

    # A replacement pad takes over a fight seat mid-match (new index, same player).
    page = lobby(br, errors, 2)
    press(page, 0, Y)                                  # a CPU for 2P's opponent side
    press(page, 0, A); press(page, 1, A)
    page.wait_for_function("__solo.game.phase==='fight'", timeout=30000)
    ids = page.evaluate("__solo.game.fighters.map(f=>f.pid)")
    page.evaluate("__pad.unplug(1)"); time.sleep(0.2)
    assert state(page)["screen"] == "pause"
    assert page.evaluate("__solo.game.fighters.map(f=>f.pid)") == ids, "nobody vanished"
    s = state(page)
    assert [(x["port"], x["connected"]) for x in s["players"]] == [(1, True), (2, False)]
    page.evaluate("__pad.plug(5)"); time.sleep(0.1); press(page, 5, A)
    s = state(page)
    assert [(x["source"], x["port"], x["connected"]) for x in s["players"]] == [("pad:0", 1, True), ("pad:5", 2, True)], s["players"]
    press(page, 5, START)
    page.wait_for_function("__solo.state.screen==='fight'", timeout=3000)
    page.evaluate("__solo.game.get('p2').x=900; __solo.game.get('p2').atk=null")
    press(page, 5, X, 0.05); time.sleep(0.1)
    assert page.evaluate("!!__solo.game.get('p2').atk"), "the replacement pad drives 2P's fighter"
    assert page.evaluate("__solo.game.fighters.map(f=>f.pid)") == ids
    page.close()

    # 1 pad + 3 CPUs: 1 v 3 with the team HUD, played out by the CPUs and the player.
    page = lobby(br, errors, 1)
    for _ in range(3): press(page, 0, Y)
    s = state(page)
    assert len(s["cpus"]) == 3 and 0 in s["teams"] and 1 in s["teams"], s["teams"]
    press(page, 0, A)
    page.wait_for_function("__solo.game.phase==='fight'", timeout=30000)
    assert page.evaluate("__solo.game.fighters.length") == 4 and page.evaluate("!!__solo.game.party")
    page.close()

def touch_guides(br, errors):
    """On-screen virtual buttons: no controller or keyboard guide at all."""
    page = br.new_page(viewport={"width": 1280, "height": 720}, has_touch=True)
    page.add_init_script("""
      const orig = window.matchMedia.bind(window);
      window.matchMedia = (q) => (/pointer:\\s*coarse/i.test(String(q)))
        ? { matches: true, media: q, onchange: null, addListener(){}, removeListener(){},
            addEventListener(){}, removeEventListener(){}, dispatchEvent(){ return false; } }
        : orig(q);
    """)
    page.add_init_script(FAKE)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(BASE + "/solo")
    page.wait_for_function("window.__solo && __solo.state.screen==='title'")
    assert page.evaluate("document.querySelector('.arc').dataset.touch") == "1"
    page.locator("[data-act=start]").click()
    page.wait_for_function("__solo.state.screen==='select'", timeout=5000)
    page.locator("[data-act=confirm]").click()
    page.wait_for_function("__solo.state.screen==='vs'", timeout=8000)
    assert_guide(page, "none")
    page.wait_for_function("__solo.state.screen==='fight'", timeout=25000)
    time.sleep(0.7)
    assert_guide(page, "none")
    assert page.locator(".pad-lp").is_visible(), "virtual buttons should be on screen"
    shot(page, "guide_mobile.png")
    page.close()


def main():
    errors = []
    with sync_playwright() as p:
        br = p.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL"))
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

        # Hotplug on select: 4P's pad drops out. Nobody is renumbered and the seat stays (greyed);
        # a replacement pad pressing A takes that same seat back instead of becoming a 5th player.
        page.evaluate("__pad.unplug(3)"); time.sleep(0.2)
        s = state(page)
        assert [(x["port"], x["connected"]) for x in s["players"]] == [(1, True), (2, True), (3, True), (4, False)], s["players"]
        page.evaluate("__pad.plug(4)"); time.sleep(0.1); press(page, 4, A)
        s = state(page)
        assert [(x["source"], x["port"], x["connected"]) for x in s["players"]] == [("pad:0", 1, True), ("pad:1", 2, True), ("pad:2", 3, True), ("pad:4", 4, True)], s["players"]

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
        assert gap >= 58, f"min gap {gap}"   # bodies rest at pairGap (MIN_PAIR 60 .. 108 by size since Dec 4), never overlapping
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

        # Fighters are keyed by port: pid human,p2,p3,p4 never shuffle.
        assert sorted(page.evaluate("__solo.game.fighters.map(f=>f.pid)")) == ["human", "p2", "p3", "p4"]
        # Unplug mid-fight pauses; nobody else is touched; plug back + START resumes.
        page.evaluate("__pad.unplug(4)"); time.sleep(0.2)
        assert state(page)["screen"] == "pause"
        assert page.evaluate("__solo.game.fighters.length") == 4, "the fighter stays in the match"
        assert_guide(page, "pad")
        shot(page, "xbox_popup_pause.png")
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
        assert_guide(page, "keyboard")
        page.wait_for_function("__solo.state.screen==='fight'", timeout=25000)
        assert_guide(page, "keyboard")
        time.sleep(0.7); shot(page, "guide_keyboard.png")
        page.wait_for_function("__solo.game.phase==='fight'", timeout=25000)
        assert_guide(page, "none")
        assert page.evaluate("!!__solo.game.get('cpu') && __solo.game.fighters.length===2")
        x0 = page.evaluate("__solo.game.get('human').x")
        page.keyboard.down("ArrowRight"); time.sleep(0.4); page.keyboard.up("ArrowRight")
        assert page.evaluate("__solo.game.get('human').x") > x0 + 40, "keyboard walks"
        # A stray pad press never aborts the fight in progress...
        page.evaluate("__pad.plug(0)"); time.sleep(0.1); press(page, 0, START)
        time.sleep(0.3)
        assert state(page)["screen"] == "fight" and page.evaluate("__solo.game.phase") == "fight", "stray pad must not end the fight"
        # ...but from the pause screen, a pad that has no seat is a new challenger.
        page.keyboard.press("Escape"); page.wait_for_function("__solo.state.screen==='pause'")
        page.evaluate("__pad.plug(1)"); time.sleep(0.1); press(page, 1, A)
        page.wait_for_function("__solo.state.screen==='select'", timeout=6000)
        s = state(page)
        assert [x["source"] for x in s["players"]] == ["kb", "pad:0", "pad:1"], s["players"]
        time.sleep(0.4)
        shot(page, "08_new_challenger_select.png")
        page.keyboard.press("Enter"); press(page, 0, A); press(page, 1, A)
        page.wait_for_function("__solo.game.phase==='fight'", timeout=25000)
        assert state(page)["mode"] == "versus"
        assert sorted(page.evaluate("__solo.game.fighters.map(f=>f.pid)")) == ["human", "p2", "p3"]
        x0 = page.evaluate("__solo.game.get('p2').x")
        page.evaluate("__pad.axis(0,0,-1)"); time.sleep(0.4); page.evaluate("__pad.axis(0,0,0)")
        assert page.evaluate("__solo.game.get('p2').x") < x0 - 40, "2P pad walks"
        time.sleep(0.3)
        shot(page, "09_fight_2p_kb_vs_pad.png")
        page.close()
        touch_guides(br, errors)
        teams_and_cpus(br, errors)
        br.close()
    assert not errors, errors
    print("OK arcade gamepads + teams/CPU: 4P join/select/fight/push/attack/hotplug/results, 5th refused, keyboard 1P ladder, new challenger, team pick, add/remove CPU, both-teams-required, 1-4 mixes")

if __name__ == "__main__":
    main()
