"""Arcade-board front end (title/menu + ARCADE 1P). Pass the site root.

Covers: every home hash opens its view, the board scales inside the viewport on
TV / laptop / phone / phone-landscape, title -> menu plates, the 15 s attract
demo (CPU vs CPU) and its exit on a key press, the 1P select countdown, VS, the
canvas HUD text mirror, CONTINUE countdown, the ending card rank, and no page
errors.  usage: python tests/e2e_arcade_board.py http://127.0.0.1:8787
"""
import os
import sys, time
from playwright.sync_api import sync_playwright

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8787").rstrip("/")
KO = "(who)=>{const g=__solo.game;const v=g.get(who),a=g.get(who==='cpu'?'human':'cpu');g.hurt(v,999,(v.x>a.x?1:-1)*500,600,.5,a,true,{x:v.x,y:v.y-120},v.x>a.x?1:-1)}"

with sync_playwright() as p:
    b = p.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL"))
    errors = []
    for w, h, mob in [(1920, 1080, False), (1280, 720, False), (390, 844, True), (844, 390, True)]:
        pg = b.new_page(viewport={"width": w, "height": h}, is_mobile=mob, has_touch=mob)
        pg.on("pageerror", lambda e: errors.append(str(e)))
        for view in ["menu", "family", "join", "howto"]:
            pg.goto(f"{BASE}/#{view}")
            pg.wait_for_function(f"document.querySelector('.ts').dataset.view==='{view}'")
            r = pg.locator(".ts").bounding_box()
            assert r["x"] >= -1 and r["y"] >= -1 and r["x"] + r["width"] <= w + 1 and r["y"] + r["height"] <= h + 1, (w, h, r)
        assert pg.locator("#host-stasyuk").count() == 1 and pg.locator("#host-kibitskiy").count() == 1
        pg.goto(f"{BASE}/#join"); pg.wait_for_timeout(500)
        pg.locator("#code").fill("abcd"); pg.wait_for_timeout(100)
        assert pg.locator(".ts-slot.is-full").count() == 4
        assert pg.locator(".ts-go.is-ready").count() == 1
        pg.close()

    # Title -> attract demo after 15 s -> any key back to the menu.
    tv = b.new_page(viewport={"width": 1280, "height": 720})
    tv.on("pageerror", lambda e: errors.append(str(e)))
    tv.goto(BASE + "/"); tv.evaluate("sessionStorage.clear()"); tv.reload()
    tv.wait_for_selector(".ts-press")
    assert tv.evaluate("document.querySelector('.ts').dataset.view") == "title"
    tv.wait_for_selector(".ts-stage.is-attract .attract canvas", timeout=22000)
    tv.keyboard.press("Enter")
    tv.wait_for_function("document.querySelector('.ts').dataset.view==='menu' && !document.querySelector('.attract')", timeout=4000)
    assert tv.locator(".ts-item.is-hot").count() == 1

    # ARCADE 1P: select countdown, VS, HUD, continue, ending card.
    tv.goto(BASE + "/solo?arcade")
    tv.wait_for_function("__solo.state.screen==='select'")
    t0 = int(tv.locator(".sel-timer b").text_content())
    tv.wait_for_timeout(2200)
    assert int(tv.locator(".sel-timer b").text_content()) < t0, "select timer does not count down"
    tv.keyboard.press("Enter")
    tv.wait_for_function("__solo.state.screen==='vs'", timeout=8000)
    assert tv.locator(".vs-ladder li").count() == 5
    tv.wait_for_function("__solo.game.phase==='fight'", timeout=20000)
    assert tv.locator(".hud-time").text_content() in ("99", "98")
    for _ in range(2):
        tv.wait_for_function("__solo.game.phase==='fight'", timeout=20000); tv.evaluate(KO, "human")
        tv.wait_for_function("__solo.game.phase!=='fight'")
    tv.wait_for_function("__solo.state.screen==='cont'", timeout=15000)
    tv.wait_for_timeout(1300)
    assert int(tv.locator(".cont-n").text_content()) < 9
    tv.locator("[data-act=no]").click()
    tv.wait_for_function("__solo.state.screen==='results'", timeout=6000)
    assert tv.locator(".res-rank").get_attribute("data-rank") in "SABC"
    assert not errors, errors
    b.close()
print("PASS: arcade board views and scaling on 4 screens, join slots, attract demo + exit, 1P countdown, VS, HUD, continue, ending rank.")
