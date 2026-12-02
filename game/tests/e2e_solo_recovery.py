"""ARCADE 1P recovers from a missing stylesheet or arena image. Pass the /solo URL."""
import os, sys
from playwright.sync_api import sync_playwright, expect
base=sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:8787/solo"
with sync_playwright() as pw:
 b=pw.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL"))
 for mode in ['css404','stage404','stage503']:
  page=b.new_page(viewport={'width':390,'height':844},has_touch=True)
  errors=[]; page.on('pageerror',lambda err:errors.append(str(err)))
  calls=[]
  def style(route):
   if mode=='css404' and '?' not in route.request.url:
    route.fulfill(status=404,body='Missing CSS',headers={'Cache-Control':'max-age=3600'})
   else: route.continue_()
  def stage(route):
   calls.append(route.request.url)
   if '?' not in route.request.url and mode.startswith('stage'):
    route.fulfill(status=int(mode[-3:]),body='Missing image',headers={'Cache-Control':'max-age=3600'})
   else: route.continue_()
  page.route('**/solo.css*',style); page.route('**/img/stage.webp*',stage)
  page.goto(base+'?arcade',wait_until='domcontentloaded')
  if mode=='css404':
   expect(page.get_by_role('button',name='Retry')).to_be_visible(timeout=12000)
   assert not page.locator('.arc').count()
   page.get_by_role('button',name='Retry').click()
  expect(page.locator('.arc-select')).to_be_visible()
  page.locator('.sel-tile[data-id="ares"]').click()
  page.locator('.sel-tile[data-id="ares"]').click()
  page.wait_for_function("__solo.state.screen==='fight'",timeout=20000)
  if mode.startswith('stage'):
   assert sum('?retry=1' in x for x in calls)==1,calls
  assert page.evaluate("__solo.game.img.stage.naturalWidth>0")
  assert not errors,errors
  print('PASS',mode)
  page.close()
