from playwright.sync_api import sync_playwright, expect
from e2e_direction_input import PROBE, fresh, rows
import sys
base=sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:8908/solo"
with sync_playwright() as pw:
 b=pw.chromium.launch(channel='msedge')
 for mode in ['stall','css404','stage404','stage503']:
  page=b.new_page(viewport={'width':390,'height':844},has_touch=True)
  errors=[]; page.on('pageerror',lambda err:errors.append(str(err)))
  calls=[]
  def style(route):
   is_first='?' not in route.request.url
   if mode=='stall' and is_first:
    assert page.locator('.solo-shell').count()==0
   if mode=='css404' and is_first:
    route.fulfill(status=404,body='Missing CSS',headers={'Cache-Control':'max-age=3600'})
   else: route.continue_()
  def stage(route):
   calls.append(route.request.url)
   if '?' not in route.request.url and mode.startswith('stage'):
    route.fulfill(status=int(mode[-3:]),body='Missing image',headers={'Cache-Control':'max-age=3600'})
   else: route.continue_()
  page.route('**/solo.css*',style); page.route('**/img/stage.webp*',stage)
  page.goto(base,wait_until='domcontentloaded')
  if mode=='css404':
   expect(page.get_by_role('button',name='Retry')).to_be_visible()
   assert not page.locator('.solo-shell').count()
   page.get_by_role('button',name='Retry').click()
  expect(page.locator('.solo-matchup')).to_be_visible()
  page.get_by_text('Ares',exact=True).last.click()
  page.locator('[data-start]').click()
  if mode.startswith('stage'):
   expect(page.locator('.solo-msg')).to_have_text('Could not load the arena. Tap to retry.')
   page.locator('[data-start]').click()
   expect(page.locator('.solo-pad')).to_be_visible(timeout=10000)
   assert sum('?retry=1' in x for x in calls)==1,calls
  expect(page.locator('.solo-pad')).to_be_visible(timeout=10000)
  assert not errors,errors
  if mode=='stall':
   page.evaluate(PROBE,['ares'])
   page.wait_for_timeout(2300)
   page.locator('body').focus()
   fresh(page); page.keyboard.down('ArrowLeft'); page.wait_for_timeout(210)
   assert any(cell['row']=='runL' for cell in rows(page)),rows(page)[-14:]
   page.locator('[data-control=jump]').focus(); page.keyboard.up('ArrowLeft')
   page.wait_for_timeout(450)
   fresh(page); page.wait_for_timeout(180)
   assert not any(cell['row']=='runL' for cell in rows(page)),rows(page)[-14:]
  print('PASS',mode)
  page.close()
