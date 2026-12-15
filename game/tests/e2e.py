import os
import sys, time, json, re
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8820"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/workspace/projects/xmas-family-brawl-shots"
errors = []

def names_on(page):
    return page.locator(".pick b").all_inner_texts()

with sync_playwright() as p:
    b = p.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL"), args=["--autoplay-policy=no-user-gesture-required"])
    tv = b.new_page(viewport={"width": 1920, "height": 1080})
    tv.on("pageerror", lambda e: errors.append("tv: " + str(e)))
    tv.goto(BASE + "/#family")
    tv.wait_for_selector("#host-stasyuk")
    tv.wait_for_timeout(800)
    tv.screenshot(path=f"{OUT}/20-landing.png")
    tv.screenshot(path=f"{OUT}/20-landing-full.png", full_page=True)
    assert tv.locator("#host-stasyuk").is_visible()
    assert tv.locator("#host-kibitskiy").is_visible()
    # Stasyuk first (order)
    st_box = tv.locator("#host-stasyuk").bounding_box()
    kb_box = tv.locator("#host-kibitskiy").bounding_box()
    assert st_box["y"] < kb_box["y"] or st_box["x"] < kb_box["x"] or (st_box["x"] <= kb_box["x"] and st_box["y"] <= kb_box["y"])

    # --- Stasyuk lobby + phone chooser ---
    tv.click("#host-stasyuk")
    tv.wait_for_url("**/host/*")
    tv.wait_for_selector(".family-tag")
    tv.wait_for_timeout(1000)
    family = tv.evaluate("window.__family")
    print("stasyuk family", family)
    assert family == "stasyuk"
    tv.screenshot(path=f"{OUT}/20-stasyuk-lobby.png")
    code_st = tv.url.rstrip("/").split("/")[-1]
    print("stasyuk room", code_st)

    ctx1 = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
    ph_st = ctx1.new_page()
    ph_st.on("pageerror", lambda e: errors.append("ph_st: " + str(e)))
    ph_st.goto(f"{BASE}/join/{code_st}")
    ph_st.wait_for_selector(".pick-grid")
    ph_st.wait_for_timeout(600)
    ph_st.screenshot(path=f"{OUT}/20-stasyuk-phone-pick.png")
    st_names = names_on(ph_st)
    print("stasyuk chooser", st_names)
    assert st_names[0] == "Yuriy"
    assert "Gracie" in st_names
    assert "Gracy" not in st_names
    assert "Ally B" in st_names
    assert "Slavic" in st_names
    assert "Alla S" in st_names
    assert "Inna" in st_names
    assert "Bella" not in st_names
    assert "Em" not in st_names
    assert "Phoebe" not in st_names
    assert "Faya" not in st_names
    assert st_names.count("Grandpa") == 1
    assert st_names.count("Grandma") == 1
    assert len(st_names) == 18
    ph_st_family = ph_st.evaluate("window.__family")
    assert ph_st_family == "stasyuk"

    # join two stasyuk players and start a fight
    ph_st.fill("#name", "Yuriy")
    ph_st.click('.pick[data-id="yuriy"]')
    ph_st.click("#choose")
    ph_st.click('.tbtn[data-t="0"]')
    ph_st.wait_for_timeout(500)

    ctx2 = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
    ph_st2 = ctx2.new_page()
    ph_st2.goto(f"{BASE}/join/{code_st}")
    ph_st2.wait_for_selector(".pick-grid")
    ph_st2.fill("#name", "Nora")
    ph_st2.click('.pick[data-id="nora"]')
    ph_st2.click("#choose")
    ph_st2.click('.tbtn[data-t="1"]')
    ph_st2.wait_for_timeout(600)
    tv.wait_for_timeout(500)
    n = tv.evaluate("window.__players.size")
    print("stasyuk players", n)
    assert n >= 2
    tv.click("#start")
    tv.wait_for_timeout(1500)
    phase = tv.evaluate("window.__game.phase")
    print("fight phase", phase)
    assert phase in ("intro", "fight")
    # move yuriy
    tv.wait_for_function("window.__game.phase === 'fight'")
    pid0 = ph_st.evaluate("localStorage.getItem('jb.pid')")
    x0 = tv.evaluate(f"window.__game.get('{pid0}').x")
    ph_st.locator(".k.right").dispatch_event("pointerdown")
    ph_st.wait_for_timeout(700)
    ph_st.locator(".k.right").dispatch_event("pointerup")
    x1 = tv.evaluate(f"window.__game.get('{pid0}').x")
    print("yuriy moved", x0, "->", x1)
    assert x1 > x0
    tv.screenshot(path=f"{OUT}/20-stasyuk-fight.png")

    # --- Kibitskiy in a second TV ---
    tv2 = b.new_page(viewport={"width": 1920, "height": 1080})
    tv2.on("pageerror", lambda e: errors.append("tv2: " + str(e)))
    tv2.goto(BASE + "/#family")
    tv2.wait_for_selector("#host-kibitskiy")
    tv2.click("#host-kibitskiy")
    tv2.wait_for_url("**/host/*")
    tv2.wait_for_selector(".family-tag")
    tv2.wait_for_timeout(1000)
    fam2 = tv2.evaluate("window.__family")
    print("kibitskiy family", fam2)
    assert fam2 == "kibitskiy"
    tv2.screenshot(path=f"{OUT}/20-kibitskiy-lobby.png")
    code_kb = tv2.url.rstrip("/").split("/")[-1]
    print("kibitskiy room", code_kb)
    assert code_kb != code_st

    ctx3 = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
    ph_kb = ctx3.new_page()
    ph_kb.on("pageerror", lambda e: errors.append("ph_kb: " + str(e)))
    ph_kb.goto(f"{BASE}/join/{code_kb}")
    ph_kb.wait_for_selector(".pick-grid")
    ph_kb.wait_for_timeout(600)
    ph_kb.screenshot(path=f"{OUT}/20-kibitskiy-phone-pick.png")
    kb_names = names_on(ph_kb)
    print("kibitskiy chooser", kb_names)
    assert kb_names[0] == "Yuriy"
    assert "Faya" in kb_names
    assert "Matt" in kb_names
    assert "Bella" in kb_names
    assert "Elizabeth" in kb_names
    assert "Paul" in kb_names
    assert "Liliya" in kb_names
    assert "Inna" in kb_names
    assert "Em" in kb_names
    assert "Abby" not in kb_names
    assert "Vasily" not in kb_names
    assert "Slavic" not in kb_names
    assert "Gracie" not in kb_names
    assert "Ally B" not in kb_names
    assert kb_names.count("Grandpa") == 1
    assert kb_names.count("Grandma") == 1
    assert len(kb_names) == 15
    assert ph_kb.evaluate("window.__family") == "kibitskiy"

    # QR should point at the matching join URL
    qr_text = tv2.locator(".url").inner_text()
    print("kibitskiy join url", qr_text)
    assert code_kb in qr_text

    print("errors", errors)
    assert errors == []
