import os, sys, time, shutil, subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8821"
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "/workspace/projects/xmas-family-brawl-shots")
OUT.mkdir(parents=True, exist_ok=True)
errors = []

def names_on(page):
    return page.locator(".pick-grid .pick b, .pick-grid .char-tile b").all_inner_texts()

with sync_playwright() as p:
    b = p.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL"), args=["--autoplay-policy=no-user-gesture-required"])
    tv = b.new_page(viewport={"width": 1920, "height": 1080})
    tv.on("pageerror", lambda e: errors.append("tv: " + str(e)))
    tv.goto(BASE + "/#family")
    tv.wait_for_selector("#host-stasyuk")
    tv.click("#host-stasyuk")
    tv.wait_for_url("**/host/*")
    tv.wait_for_selector(".select-screen")
    tv.wait_for_selector("#char-grid .char-tile")
    tv.wait_for_timeout(1200)
    assert tv.evaluate("window.__family") == "stasyuk"
    assert tv.locator(".choose").inner_text().upper().find("CHOOSE") >= 0
    tiles = tv.locator("#char-grid .char-tile").count()
    print("tv tiles", tiles)
    assert tiles == 18
    code = tv.url.rstrip("/").split("/")[-1]
    print("room", code)

    def phone(name):
        ctx = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
        ph = ctx.new_page()
        ph.on("pageerror", lambda e: errors.append(f"{name}: " + str(e)))
        ph.goto(f"{BASE}/join/{code}")
        ph.wait_for_selector(".pick-grid")
        return ctx, ph

    ctx1, ph1 = phone("ph1")
    ph1.fill("#name", "Yuriy")
    ph1.wait_for_timeout(200)
    names = names_on(ph1)
    print("phone names", names)
    assert names[0] == "Yuriy"
    assert "Gracie" in names and "Gracy" not in names
    assert "Slavic" in names and "Inna" in names
    assert len(names) == 18

    ph1.click('.pick[data-id="yuriy"]')
    ph1.wait_for_timeout(400)
    assert ph1.locator("#phone-feat").is_visible()
    assert ph1.locator("#choose").is_enabled()

    ctx2, ph2 = phone("ph2")
    ph2.fill("#name", "Ares")
    ph2.click('.pick[data-id="ares"]')
    ph2.wait_for_timeout(800)

    # TV should now show two live cursors + featured panels
    tv.wait_for_function("() => document.querySelectorAll('.cursor').length >= 2")
    tv.wait_for_function("() => [...document.querySelectorAll('.feat b')].map(e=>e.textContent).filter(Boolean).length >= 2")
    tv.wait_for_timeout(1500)

    feats = tv.locator(".feat:not(.empty) .feat-who b, .feat:not(.empty) > header b").all_inner_texts()
    # name may be Yuriy / Ares
    print("featured", feats)
    text = " ".join(tv.locator(".feat").all_inner_texts())
    assert "Yuriy" in text and "Ares" in text
    assert tv.locator(".cursor").count() >= 2
    assert tv.locator("#start").is_disabled()  # not ready until team is picked

    tv.screenshot(path=str(OUT / "30-tv-select.png"))
    ph1.screenshot(path=str(OUT / "30-phone-pick.png"))
    ph2.screenshot(path=str(OUT / "30-phone-pick-p2.png"))

    # capture animation frames for a short clip
    frames = OUT / "_tvselect_frames"
    if frames.exists():
        shutil.rmtree(frames)
    frames.mkdir()
    for i in range(24):
        tv.screenshot(path=str(frames / f"{i:02d}.png"))
        tv.wait_for_timeout(180)

    # confirm teams so a fight still works
    ph1.click("#choose")
    ph1.wait_for_selector(".tbtn")
    ph1.click('.tbtn[data-t="0"]')
    ph2.click("#choose")
    ph2.wait_for_selector(".tbtn")
    ph2.click('.tbtn[data-t="1"]')
    tv.wait_for_function("() => document.querySelectorAll('.feat.is-ready').length >= 2")
    tv.wait_for_timeout(600)
    tv.screenshot(path=str(OUT / "30-tv-select-ready.png"))
    assert tv.locator("#start").is_enabled()
    tv.click("#start")
    tv.wait_for_timeout(1200)
    phase = tv.evaluate("window.__game && window.__game.phase")
    print("fight phase", phase)
    assert phase in ("intro", "fight")
    tv.screenshot(path=str(OUT / "30-stasyuk-fight.png"))

    print("errors", errors)
    assert errors == []

# encode gif + mp4
gif = OUT / "30-tv-select.gif"
mp4 = OUT / "30-tv-select.mp4"
cmd_mp4 = [
    "ffmpeg", "-y", "-framerate", "6", "-i", str(frames / "%02d.png"),
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "22", str(mp4),
]
cmd_gif = [
    "ffmpeg", "-y", "-framerate", "6", "-i", str(frames / "%02d.png"),
    "-vf", "scale=1280:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse",
    str(gif),
]
for cmd in (cmd_mp4, cmd_gif):
    try:
        subprocess.run(cmd, check=True, capture_output=True)
        print("wrote", cmd[-1])
    except FileNotFoundError:
        print("ffmpeg missing, skip", cmd[-1])
    except subprocess.CalledProcessError as e:
        print("ffmpeg fail", e, e.stderr[-400:] if e.stderr else "")

print("done")
