import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = (__import__("sys").argv[1] if len(__import__("sys").argv) > 1 else "http://127.0.0.1:8787").rstrip("/")
OUT = Path("preview-captures"); OUT.mkdir(exist_ok=True)

def choose(p, char, team):
    p.locator('.pick[data-id="' + char + '"]').tap()
    p.locator("#choose").tap()
    p.locator('.tbtn[data-t="' + str(team) + '"]').tap()

def shot(p, name):
    p.screenshot(path=str(OUT / (name + ".png")), animations="disabled")

with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL"))
    errors = []
    def page(width, height, touch=False):
        p = browser.new_context(viewport=dict(width=width,height=height), is_mobile=touch, has_touch=touch).new_page()
        p.on("pageerror", lambda e: errors.append(str(e)))
        return p

    tv = page(1366,768)
    p1 = page(390,844,True)
    p2 = page(320,568,True)
    tv.goto(BASE + "/#family"); tv.locator("#host-stasyuk").click(); tv.wait_for_url("**/host/*")
    url=tv.url.replace("/host/","/join/")
    tv.locator("#stagePick").click()
    tv.locator("#seriesMode").click()
    expect(tv.locator("#seriesMode")).to_have_attribute("aria-pressed","true")
    p1.goto(url); choose(p1,"ares",0)
    expect(tv.locator("#start")).to_be_disabled()
    expect(p1.locator("#startBtn")).to_be_disabled()
    p2.goto(url); choose(p2,"nora",1)
    expect(p1.locator("#startBtn")).to_be_enabled()
    expect(tv.locator(".cabinet-window canvas")).to_have_attribute("data-stage","holiday-house")
    expect(tv.locator(".cabinet-versus")).to_be_visible()
    shot(tv,"01-tv-select")
    p1.locator("#startBtn").tap()
    expect(p2.locator("#controls")).to_be_visible(timeout=14000)
    expect(tv.locator("#arena")).to_have_attribute("data-stage","holiday-house")
    for phone in (p1,p2):
        shot(phone,"02-fight-" + str(phone.viewport_size["width"]))
    a,b=[p.evaluate("localStorage.getItem('jb.pid')") for p in (p1,p2)]
    def ko():
        tv.evaluate("""([a,b]) => {const p=__game.get(a),q=__game.get(b);
          p.x=800;q.x=920;p.vx=q.vx=0;p.face=1;q.face=-1;q.hp=1;}""",[a,b])
        p1.locator(".a-lp").tap()
        expect(p1.locator("#controls")).to_be_hidden()
        assert tv.evaluate("id => __game.get(id).dmgDealt",a)==1
    ko()
    expect(p1.locator("#status")).to_contain_text("YOUR TEAM WINS")
    expect(p1.locator("#keepTurn")).to_be_visible(timeout=12000)
    expect(p2.locator("#padSeries")).to_have_text("Candy Cane 1 : 0 Evergreen")
    shot(p1,"03-hand-off")
    p1.locator("#keepTurn").tap()
    expect(p1.locator("#startBtn")).to_be_disabled()
    p2.locator("#passTurn").tap()
    expect(p2.locator(".pick.sel")).to_have_count(0)
    choose(p2,"inna",1)
    p1.locator("#startBtn").tap()
    expect(p1.locator("#controls")).to_be_visible(timeout=14000)
    tv.reload()
    expect(tv.locator("#start")).to_have_text("Restart round 2")
    expect(p1.locator("#status")).to_contain_text("Restart round 2")
    expect(p2.locator("#padSeries")).to_have_text("Candy Cane 1 : 0 Evergreen")
    expect(tv.locator("#start")).to_be_disabled()
    p1.locator("#keepTurn").tap(); p2.locator("#keepTurn").tap()
    tv.locator("#start").click()
    expect(p1.locator("#controls")).to_be_visible(timeout=14000)
    tv.evaluate("() => __game.timer = .01")
    expect(p1.locator("#status")).to_have_text("Draw!")
    assert tv.evaluate("() => __game.score")==[1,0]
    expect(p1.locator("#keepTurn")).to_be_visible(timeout=12000)
    p1.locator("#keepTurn").tap(); p2.locator("#keepTurn").tap()
    p2.locator("#startBtn").tap()
    expect(p1.locator("#controls")).to_be_visible(timeout=14000)
    ko()
    expect(p2.locator("#modeLabel")).to_have_text("MATCH OVER")
    expect(p2.locator("#status")).to_contain_text("wins the match!")
    shot(tv,"04-tv-finals"); shot(p2,"05-phone-finals")
    assert tv.evaluate("() => {__game.endRound(0);return __game.score}")==[2,0]
    expect(p2.locator("#keepTurn")).to_be_visible(timeout=12000)
    expect(tv.locator("#start")).to_have_text("New match")
    shot(tv,"06-next-match")
    p2.set_viewport_size(dict(width=667,height=320))
    shot(p2,"07-landscape-handoff")
    for selector in ("#keepTurn","#passTurn","#sitTurn"):
        assert p2.locator(selector).evaluate("b=>{const r=b.getBoundingClientRect();return r.x>=0 && r.right<=innerWidth && r.bottom<=innerHeight}"), selector
    p2.set_viewport_size(dict(width=568,height=242))
    for selector in ("#keepTurn","#passTurn","#sitTurn"):
        assert p2.locator(selector).evaluate("b=>{const r=b.getBoundingClientRect();return r.height>=44 && r.right<=innerWidth && r.bottom<=innerHeight}"), selector
    tv.reload()
    expect(p2.locator("#padSeries")).to_have_text("Candy Cane 2 : 0 Evergreen")
    p1.locator("#keepTurn").tap()
    p2.locator("#sitTurn").tap()
    expect(tv.locator("#start")).to_be_disabled()
    p2.locator("#rejoin").tap()
    choose(p2,"nora",1)
    tv.locator("#start").click()
    expect(p1.locator("#controls")).to_be_visible(timeout=14000)
    assert tv.evaluate("() => [__game.round,__game.score]")==[1,[0,0]]
    assert not errors, errors
    print("PASS: full local room relay, TV, two phones, touch KOs, timeout draw, pass/keep/sit/rejoin, active and final TV reload, match reset, compact handoff.")
