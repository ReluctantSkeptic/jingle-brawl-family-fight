import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import time,sys
HOME=sys.argv[1].rstrip("/") if len(sys.argv)>1 else "http://127.0.0.1:8911"
with sync_playwright() as p:
 b=p.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or "msedge")
 tv=b.new_page(viewport=dict(width=1280,height=720))
 errs=[];rs=[];ws=[]
 tv.on("pageerror",lambda e:errs.append(str(e)))
 tv.on("request",lambda r:rs.append(r.url))
 tv.on("websocket",lambda w:ws.append(w.url))
 tv.goto(HOME+'/#menu');tv.get_by_role('link',name='Demo',exact=True).click()
 demo=tv.locator(".attract")
 expect(demo).to_have_count(1)
 assert tv.get_by_role('button').count()==1
 exit=tv.get_by_role("button",name="Exit Demo")
 expect(exit).to_be_visible()
 q=exit.bounding_box();assert q["x"]<25 and q["y"]<25 and q["height"]>=44
 last=None;stages=[]
 for i in range(3):
  tv.wait_for_function("old=>{const d=document.querySelector('.attract');return d.dataset.phase==='intro' && d.dataset.pair!==old}",arg=last,timeout=26000)
  now=time.monotonic();pair=demo.get_attribute('data-pair')
  assert len(set(pair.split("-")))==2,pair
  if last is not None:assert 15<=now-prev<=21,now-prev
  stages.append(demo.get_attribute('data-stage'))
  prev=now;last=pair
  expect(demo).to_have_attribute("data-phase","over",timeout=20000)
  assert demo.get_attribute("data-winner") in pair.split("-")
  if i==1 and len(sys.argv)>2:tv.screenshot(path=sys.argv[2])
 assert len(set(stages))==2,stages
 assert not ws and not any('/api/' in x or '/ws/' in x for x in rs),(rs,ws)
 assert not errs,errs
 exit.click();tv.wait_for_url(HOME+"/")
 tv.locator('.ts-item[data-key="family"]').click()
 tv.locator('#host-stasyuk').click();tv.wait_for_url('**/host/*')
 phone=b.new_page(viewport=dict(width=390,height=844),has_touch=True,is_mobile=True)
 url=tv.url
 phone.goto(url.replace('/host/','/join/'))
 phone.locator('.pick[data-id=esther]').tap();phone.locator('#choose').tap();phone.locator('.tbtn').first.tap()
 tv.locator('#demoStart').click()
 expect(tv.locator(".attract")).to_be_visible()
 expect(phone.locator("#controls")).to_be_hidden()
 phone.locator("#startBtn").tap()
 expect(tv.locator(".attract")).to_be_visible()
 assert tv.evaluate("() => __game.round") == 0
 tv.get_by_role("button",name="Exit Demo").click()
 expect(tv.locator(".attract")).to_have_count(0)
 expect(tv.locator(".feat[data-char=esther] .ready-stamp")).to_be_visible()
 assert tv.url==url
 phone.locator("#startBtn").tap()
 expect(phone.locator("#controls")).to_be_visible(timeout=15000)
 print('PASS: three 15–20 second cycles, both arenas, 3 winners, one control, direct mode without network rooms, same live room after Exit.')
