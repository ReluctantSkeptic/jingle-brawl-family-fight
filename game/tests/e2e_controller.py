"""Exercise shared-phone handoffs through the real TV, room relay and mobile UI."""
import os
import sys

from playwright.sync_api import expect, sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8787"
MOBILE = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)


def choose(phone, char, team, name=""):
    phone.locator("#name").fill(name)
    phone.locator(f'.pick[data-id="{char}"]').tap()
    phone.locator("#choose").tap()
    phone.locator(f'.tbtn[data-t="{team}"]').tap()
    expect(phone.locator(".pad")).to_be_visible()


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL"))
    errors = []

    def page(**options):
        context = browser.new_context(**options)
        context.on("weberror", lambda event: errors.append(str(event.error)))
        return context.new_page()

    tv = page(viewport={"width": 1366, "height": 768})
    tv.route("**/img/stage.webp", lambda route: route.abort())
    tv.goto(BASE)
    tv.locator("#host-stasyuk").click()
    tv.wait_for_url("**/host/*")
    join_url = tv.url.replace("/host/", "/join/")

    phone = page(**MOBILE)
    peer = page(**MOBILE)
    phone.goto(join_url)
    peer.goto(join_url)
    choose(phone, "ares", 0, "W" * 14)
    choose(peer, "nora", 1, "Sam")
    pid = phone.evaluate("localStorage.getItem('jb.pid')")
    other = peer.evaluate("localStorage.getItem('jb.pid')")
    expect(peer.locator("#status")).to_contain_text("2 brawlers ready")
    for width, height in [(320, 568), (667, 320)]:
        phone.set_viewport_size({"width": width, "height": height})
        assert phone.locator("#change").evaluate("b => b.getBoundingClientRect().right <= innerWidth")
        assert phone.locator(".a-hk").evaluate("b => b.getBoundingClientRect().bottom <= innerHeight")
    phone.set_viewport_size(MOBILE["viewport"])

    phone.locator("#change").tap()
    expect(phone.locator("#name")).to_have_value("")
    expect(phone.locator(".pick.sel")).to_have_count(0)
    expect(peer.locator("#status")).to_contain_text("1 brawler ready")
    tv.wait_for_function("id => { const p = __players.get(id); return !p.ready && !p.name && !p.char && p.team === null; }", arg=pid)
    phone.locator('.pick[data-id="mars"]').tap()
    phone.reload()
    expect(phone.locator("#choose")).to_have_text("Choose Mars")
    phone.locator("#choose").tap()
    tv.reload()
    expect(tv.locator(".feat.is-ready")).to_have_count(1)
    expect(tv.locator(f'.feat[data-pid="{pid}"]')).to_have_attribute("data-char", "mars")
    expect(phone.locator('.tbtn[data-t="1"] small')).to_have_text("1 player")
    phone.locator('.tbtn[data-t="0"]').tap()
    phone.locator("#startBtn").tap()
    expect(phone.locator("#status")).to_have_text("FIGHT!", timeout=12000)
    expect(peer.locator("#status")).to_have_text("FIGHT!")

    def face_off():
        tv.evaluate("""([id, other]) => {
            const a = __game.get(id), b = __game.get(other);
            a.x = 800; b.x = 920; a.vx = b.vx = 0;
            a.face = 1; b.face = -1;
        }""", [pid, other])

    face_off()
    peer.locator(".a-lp").tap()
    phone.wait_for_function("document.querySelector('#hp').style.width === '96%'")
    phone.locator(".k.right").dispatch_event("pointerdown")
    tv.wait_for_function("id => __game.get(id).input.r", arg=pid)
    phone.evaluate("window.dispatchEvent(new Event('blur'))")
    tv.wait_for_function("id => !__game.get(id).input.r", arg=pid)

    phone.locator("#change").tap()
    phone.locator("#name").fill("Taylor")
    phone.locator('.pick[data-id="inna"]').tap()
    phone.locator("#choose").tap()
    expect(phone.locator("#team-note")).to_contain_text("Candy Cane")
    button = phone.locator('.tbtn[data-t="1"]')
    handle = button.element_handle()
    # A team button must survive other players joining while a finger is on it.
    button.scroll_into_view_if_needed()
    bounds = button.bounding_box()
    touch = phone.context.new_cdp_session(phone)
    touch.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [
        {"x": bounds["x"] + bounds["width"] / 2, "y": bounds["y"] + bounds["height"] / 2}]})
    spectator = page(**MOBILE)
    spectator.goto(join_url)
    choose(spectator, "abby", 1)
    expect(spectator.locator("#status")).to_contain_text("next round")
    expect(button.locator("small")).to_have_text("2 players")
    assert handle.evaluate("e => e.isConnected")
    touch.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
    expect(phone.locator(".who b")).to_have_text("Taylor as Inna")
    expect(phone.locator(".who span")).to_have_text("Team Candy Cane · Evergreen next round")
    expect(phone.locator("#hp")).to_have_attribute("style", "width: 96%;")
    tv.wait_for_function("""id => {
        const f = __game.get(id);
        return f.name === 'Taylor' && f.char === 'inna' && f.team === 0 && f.hp === 96
            && __players.get(id).team === 1 && __game.fighters.length === 2;
    }""", arg=pid)

    # A second tab can take over this physical phone. The old one can reclaim it.
    duplicate = phone.context.new_page()
    duplicate.goto(join_url)
    expect(phone.locator("dialog")).to_contain_text("another tab")
    expect(duplicate.locator(".who b")).to_have_text("Taylor as Inna")
    phone.get_by_role("button", name="Use this tab").tap()
    expect(duplicate.locator("dialog")).to_be_visible()
    expect(phone.locator("#status")).to_have_text("FIGHT!")
    duplicate.close()
    face_off()
    tv.evaluate("id => { __game.get(id).hp = 1; }", other)
    phone.locator(".a-lp").tap()
    expect(phone.locator("#status")).to_contain_text("YOUR TEAM WINS")
    expect(peer.locator("#status")).to_contain_text("So close")
    assert tv.evaluate("id => __game.get(id).dmgDealt", pid) == 1
    expect(phone.locator("#startBtn")).to_be_visible(timeout=12000)
    expect(phone.locator(".who span")).to_have_text("Team Evergreen")
    phone.locator("#startBtn").tap()
    tv.wait_for_function("id => __game.round === 2 && __game.get(id).team === 1", arg=pid)
    expect(spectator.locator("#status")).to_have_text("FIGHT!", timeout=12000)

    # The same phone can visit another family and return to its saved player.
    tv2 = page()
    tv2.goto(BASE)
    tv2.locator("#host-kibitskiy").click()
    tv2.wait_for_url("**/host/*")
    phone.goto(tv2.url.replace("/host/", "/join/"))
    expect(phone.locator("#name")).to_have_value("")
    phone.reload()
    expect(phone.locator("#choose")).to_be_disabled()
    phone.goto(join_url)
    expect(phone.locator(".who b")).to_have_text("Taylor as Inna")
    expect(phone.locator("#status")).to_have_text("FIGHT!")
    assert not errors, errors
    print("Passed controller handoffs, live stats, reconnects, rematch and room isolation.")
