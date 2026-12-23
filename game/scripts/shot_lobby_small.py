import os, sys
from playwright.sync_api import sync_playwright
BASE = sys.argv[1].rstrip("/"); OUT = sys.argv[2]
with sync_playwright() as p:
    br = p.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL"))
    tv = br.new_context(viewport={"width": 668, "height": 375}).new_page()
    tv.goto(BASE + "/#family"); tv.wait_for_selector("#host-stasyuk"); tv.click("#host-stasyuk"); tv.wait_for_url("**/host/*"); tv.wait_for_selector("#start"); tv.wait_for_timeout(1200)
    tv.screenshot(path=OUT)
    print(tv.evaluate("(()=>{const g=document.querySelector('#char-grid');const r=g.getBoundingClientRect();return [r.top,r.bottom,innerHeight,g.scrollHeight,g.clientHeight,getComputedStyle(g).overflowY]})()"))
    br.close()
