"""Exercise shared-phone handoffs through the real TV, room relay and mobile UI."""
import os
import sys

from playwright.sync_api import expect, sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8787"
MOBILE = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)


def choose(phone, char, team):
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
    tv.goto(BASE + "/#family")
    tv.locator("#host-stasyuk").click()
    tv.wait_for_url("**/host/*")
    join_url = tv.url.replace("/host/", "/join/")

    phone = page(**MOBILE)
    peer = page(**MOBILE)
    phone.goto(join_url)
    peer.goto(join_url)
    choose(phone, "ares", 0)
    choose(peer, "nora", 1)
    pid = phone.evaluate("localStorage.getItem('jb.pid')")
    other = peer.evaluate("localStorage.getItem('jb.pid')")
    expect(peer.locator("#status")).to_contain_text("2 brawlers ready")
    # Both phones leave and reconnect in reverse order. Their color/seat
    # labels identify physical controllers, not the order of the new sockets.
    seat_a = phone.locator(".seat-label").inner_text()
    seat_b = peer.locator(".seat-label").inner_text()
    assert {seat_a, seat_b} == {"P1", "P2"}
    context_a, context_b = phone.context, peer.context
    phone.close(); peer.close()
    tv.wait_for_function("() => __players.size === 0")
    peer = context_b.new_page(); peer.goto(join_url)
    expect(peer.locator(".seat-label")).to_have_text(seat_b)
    phone = context_a.new_page(); phone.goto(join_url)
    expect(phone.locator(".seat-label")).to_have_text(seat_a)
    expect(tv.locator("#start")).to_be_enabled()
    for width, height in [(320, 568), (667, 320)]:
        phone.set_viewport_size({"width": width, "height": height})
        assert phone.locator("#change").evaluate("b => b.getBoundingClientRect().right <= innerWidth")
        expect(phone.locator("#controls")).to_be_hidden()
        expect(phone.locator("#modeLabel")).to_have_text("MENU · LOBBY")
    phone.set_viewport_size(MOBILE["viewport"])

    phone.locator("#change").tap()
    expect(phone.locator(".retro-picker input")).to_have_count(0)
    expect(phone.locator(".pick.sel")).to_have_count(0)
    expect(peer.locator("#status")).to_contain_text("1 brawler ready")
    tv.wait_for_function("id => { const p = __players.get(id); return !p.ready && !p.name && !p.char && p.team === null; }", arg=pid)
    phone.locator('.pick[data-id="mars"]').tap()
    phone.reload()
    expect(phone.locator("#choose")).to_have_text("Choose Mars")
    phone.locator("#choose").tap()
    tv.reload()
    expect(tv.locator(".feat.is-ready")).to_have_count(1)
    expect(phone.locator(".seat-label")).to_have_text(seat_a)
    expect(peer.locator(".seat-label")).to_have_text(seat_b)
    expect(tv.locator(f'.feat[data-pid="{pid}"]')).to_have_attribute("data-char", "mars")
    expect(phone.locator('.tbtn[data-t="1"] small')).to_have_text("1 player")
    phone.locator('.tbtn[data-t="0"]').tap()
    phone.locator("#startBtn").tap()
    expect(phone.locator("#status")).to_have_text("FIGHT!", timeout=12000)
    expect(peer.locator("#status")).to_have_text("FIGHT!")
    expect(phone.locator("#modeLabel")).to_have_text("IN GAME · ROUND 1")
    for width, height in [(320, 568), (667, 320)]:
        phone.set_viewport_size({"width": width, "height": height})
        for key in [".k.left", ".k.up", ".k.right", ".a-lp", ".a-hk", "#sp"]:
            btn = phone.locator(key)
            expect(btn).to_be_visible()
            assert btn.evaluate("b => {const r = b.getBoundingClientRect(); return r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;}")
    phone.set_viewport_size(MOBILE["viewport"])

    def face_off():
        tv.evaluate("""([id, other]) => {
            const a = __game.get(id), b = __game.get(other);
            a.x = 800; b.x = 920; a.vx = b.vx = 0;
            a.face = 1; b.face = -1;
        }""", [pid, other])

    face_off()
    peer.locator(".a-lp").tap()
    phone.wait_for_function("document.querySelector('#hp').style.width === '97%'")
    phone.locator(".k.right").dispatch_event("pointerdown")
    tv.wait_for_function("id => __game.get(id).input.r", arg=pid)
    phone.evaluate("window.dispatchEvent(new Event('blur'))")
    tv.wait_for_function("id => !__game.get(id).input.r", arg=pid)

    phone.locator("#change").tap()
    phone.locator("#stayInFight").tap()
    expect(phone.locator("#controls")).to_be_visible()
    phone.locator("#change").tap()
    phone.locator("#switchNow").tap()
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
    expect(phone.locator(".who b")).to_have_text("Inna")
    expect(phone.locator(".who span")).to_have_text("Team Candy Cane · Evergreen next round")
    expect(phone.locator("#hp")).to_have_attribute("style", "width: 97%;")
    tv.wait_for_function("""id => {
        const f = __game.get(id);
        return f.name === 'Inna' && f.char === 'inna' && f.team === 0 && f.hp === 97
            && __players.get(id).team === 1 && __game.fighters.length === 2;
    }""", arg=pid)

    # A second tab can take over this physical phone. The old one can reclaim it.
    duplicate = phone.context.new_page()
    duplicate.goto(join_url)
    expect(phone.locator("dialog")).to_contain_text("another tab")
    expect(duplicate.locator(".who b")).to_have_text("Inna")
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
    expect(phone.locator("#controls")).to_be_hidden()
    expect(phone.locator("#passTurn")).to_be_visible(timeout=12000)
    expect(phone.locator(".who span")).to_have_text("Team Evergreen")
    expect(tv.locator("#start")).to_be_disabled()
    # A reconnect carrying the just-finished player's cached selection isn't consent.
    phone.reload()
    expect(phone.locator("#keepTurn")).to_be_visible()
    peer.locator("#keepTurn").tap()
    expect(peer.locator("#startBtn")).to_be_disabled()
    phone.close()
    expect(tv.locator("#start")).to_be_enabled()  # disconnected P1 cannot block others
    phone = context_a.new_page(); phone.goto(join_url)
    expect(phone.locator("#passTurn")).to_be_visible()
    expect(tv.locator("#start")).to_be_disabled()
    # Refreshing the TV must not silently consent on behalf of the other phone.
    tv.reload()
    expect(tv.locator("#start")).to_have_text("Start round 2")
    expect(phone.locator(".seat-label")).to_have_text(seat_a)
    expect(peer.locator(".seat-label")).to_have_text(seat_b)
    expect(tv.locator("#start")).to_be_disabled()
    expect(phone.locator("#passTurn")).to_be_visible()
    expect(peer.locator("#startBtn")).to_be_disabled()
    phone.locator("#passTurn").tap()
    expect(phone.locator(".retro-picker input")).to_have_count(0)
    expect(phone.locator(".pick.sel")).to_have_count(0)
    expect(tv.locator("#start")).to_be_disabled()
    choose(phone, "inna", 1)
    expect(tv.locator("#start")).to_be_enabled()
    phone.locator("#startBtn").tap()
    tv.wait_for_function("id => __game.round === 2 && __game.get(id).team === 1", arg=pid)
    expect(spectator.locator("#status")).to_have_text("FIGHT!", timeout=12000)

    # Finish picking during results: the next-round gate must still offer a
    # choice even though this phone saw the new turn ticket before lobby entry.
    peer.locator("#change").tap()
    peer.locator("#switchNow").tap()
    peer.locator('.pick[data-id="nora"]').tap()
    peer.locator("#choose").tap()
    tv.evaluate("() => { __game.endRound(1); }")
    expect(phone.locator("#modeLabel")).to_have_text("ROUND OVER")
    peer.locator('.tbtn[data-t="0"]').tap()
    # A returning phone can opt out without blocking the others, then rejoin.
    expect(peer.locator("#sitTurn")).to_be_visible(timeout=12000)
    peer.locator("#sitTurn").tap()
    expect(peer.locator("#rejoin")).to_be_visible()
    peer.reload()
    expect(peer.locator("#rejoin")).to_be_visible()
    phone.locator("#keepTurn").tap()
    spectator.locator("#keepTurn").tap()
    expect(tv.locator("#start")).to_be_enabled()
    tv.locator("#start").click()
    expect(phone.locator("#status")).to_have_text("FIGHT!", timeout=12000)
    assert not tv.evaluate("id => Boolean(__game.get(id))", other)
    peer.locator("#rejoin").tap()
    choose(peer, "nora", 0)
    expect(peer.locator("#status")).to_contain_text("next round")
    expect(peer.locator("#controls")).to_be_hidden()

    # The same phone can visit another family and return to its saved player.
    tv2 = page()
    tv2.goto(BASE + "/#family")
    tv2.locator("#host-kibitskiy").click()
    tv2.wait_for_url("**/host/*")
    phone.goto(tv2.url.replace("/host/", "/join/"))
    expect(phone.locator(".retro-picker input")).to_have_count(0)
    phone.reload()
    expect(phone.locator("#choose")).to_be_disabled()
    phone.goto(join_url)
    expect(phone.locator(".who b")).to_have_text("Inna")
    expect(phone.locator("#status")).to_have_text("FIGHT!")
    assert not errors, errors
    print("Passed controller handoffs, live stats, reconnects, rematch and room isolation.")
