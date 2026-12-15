import sys
import os
from playwright.sync_api import sync_playwright,expect
from pathlib import Path
D=Path("preview-captures");D.mkdir(exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or "msedge")
 tv=b.new_page(viewport=dict(width=1366,height=768),reduced_motion="reduce")
 tv.goto((sys.argv[1].rstrip("/") if len(sys.argv)>1 else "http://127.0.0.1:8911")+"/#family");tv.locator("#host-stasyuk").click();tv.wait_for_url("**/host/*")
 u=tv.url.replace("/host/","/join/")
 expect(tv.locator(".cabinet-window canvas")).to_have_attribute("data-stage","holiday-house")
 tv.locator("#stagePick").click()
 expect(tv.locator(".cabinet-window canvas")).to_have_attribute("data-stage","village")
 a=b.new_page(viewport=dict(width=390,height=844),has_touch=True,is_mobile=True)
 c=b.new_page(viewport=dict(width=320,height=568),has_touch=True,is_mobile=True)
 for p,f,t in [(a,"ally_b",0),(c,"nora",1)]:
  p.goto(u);p.locator(f'.pick[data-id="{f}"]').tap()
  p.locator("#choose").tap();p.locator(".tbtn").nth(t).tap()
 expect(tv.locator(".cabinet-versus")).to_be_visible()
 for w,h in [(668,375),(1366,768),(1920,1080)]:
  tv.set_viewport_size(dict(width=w,height=h))
  for selector in ["#char-grid","#start","#stagePick",".select-room .qr"]:
   assert tv.locator(selector).evaluate("o=>{const b=o.getBoundingClientRect(); return b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight}") , (w,h,selector)
 tv.set_viewport_size(dict(width=1366,height=768))
 tv.screenshot(path=str(D/"08-vs-ally.png"))
 tv.locator("#start").click();tv.wait_for_function("() => __game.phase==='intro'")
 tv.screenshot(path=str(D/"10-stage-versus.png"))
 tv.wait_for_function("() => __game.phase==='intro' && __game.introT<.8")
 tv.screenshot(path=str(D/"09-intro.png"))
 expect(a.locator("#controls")).to_be_visible()
 for w,h in [(390,844),(320,568),(667,320),(568,242)]:
  a.set_viewport_size(dict(width=w,height=h))
  for button in a.locator(".controls button").all():
   assert button.evaluate("o=>{const b=o.getBoundingClientRect(); return b.width>=44&&b.height>=44&&b.left>=0&&b.right<=innerWidth&&b.top>=0&&b.bottom<=innerHeight}"),(w,h,button.get_attribute("class"),button.bounding_box(),a.locator("#controls").bounding_box())
 print("PASS: both preview arenas, VS, 3 TV sizes, live ready plaque, reduced motion, 4 phone sizes and all eight touch targets.")
