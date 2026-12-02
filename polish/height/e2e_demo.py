"""Demo-mode smoke: open /demo on a local dev server, watch for console/page errors, save screenshots.
usage: py polish/height/e2e_demo.py http://127.0.0.1:8787 OUTDIR [seconds]"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
BASE, OUT = sys.argv[1:3]; SECS = int(sys.argv[3]) if len(sys.argv) > 3 else 40
Path(OUT).mkdir(parents=True, exist_ok=True)
errors = []
with sync_playwright() as p:
    br = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
    pg = br.new_context(viewport={"width": 1920, "height": 1080}).new_page()
    pg.on("pageerror", lambda e: errors.append("page: " + str(e)))
    pg.on("console", lambda m: m.type == "error" and errors.append("console: " + m.text))
    pg.on("requestfailed", lambda r: errors.append("request: " + r.url))
    pg.goto(BASE + "/demo")
    for k in range(SECS // 5):
        pg.wait_for_timeout(5000)
        pg.screenshot(path=f"{OUT}/demo_{k:02d}.png")
    br.close()
print("errors:", len(errors))
for e in errors: print(" ", e)
sys.exit(1 if errors else 0)
