"""ARCADE 1P on phones, using the real local or production Worker. Pass its /solo URL.

Covers: home menu entry, /solo and /solo/, three phone layouts, the full-roster
select grid, VS splash, HUD, real multi-touch controls, live CPU damage, and that
1P never opens a room, a WebSocket or a write request."""
import os, sys
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

def test(url):
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv('CHROME'), args=['--no-sandbox'])
        for viewport in [{'width':390,'height':844},{'width':320,'height':568},{'width':844,'height':390}]:
            page=browser.new_page(viewport=viewport,has_touch=True,is_mobile=True,device_scale_factor=1)
            errors=[]; sockets=[]; writes=[]
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.on('websocket', lambda ws: sockets.append(ws.url))
            page.on('request',lambda req: writes.append(req.url) if req.method not in ('GET','HEAD') else None)
            if viewport['width']==390:
                host=urlsplit(url)
                page.goto(f'{host.scheme}://{host.netloc}/')
                page.locator('.ts-press').tap()
                page.get_by_role('link',name='Arcade 1P').tap()
                page.wait_for_url('**/solo?arcade')
                errors.clear(); sockets.clear(); writes.clear()
            else:
                page.goto(url.rstrip('/')+'/' if viewport['width']==844 else url.rstrip('/'))
                page.get_by_role('heading',name='Jingle Brawl Arcade Mode').wait_for()
                page.locator('.arc-press').tap()
            page.get_by_role('heading',name='Select your fighter').wait_for()
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            tiles=page.locator('.sel-tile:not(.sel-random)')
            assert tiles.count()==30, tiles.count()   # Aura (t197u) made it 30
            for el in page.locator('.sel-tile').all():
                r=el.bounding_box(); assert r['width']>=30 and r['height']>=30 and r['x']>=0 and r['x']+r['width']<=viewport['width']+1, r
            page.wait_for_function("[...document.querySelectorAll('.sel-tile img')].filter(i=>i.loading==='eager').every(i=>i.complete&&i.naturalWidth)")
            assert page.locator('.arc-pad').is_hidden(), 'game controls on picker'
            page.locator('.sel-tile[data-id="ares"]').tap()
            assert page.locator('.sel-p1 .sel-name').text_content()=='Ares'
            page.wait_for_function("document.querySelector('.sel-p1 .sel-big').dataset.ready==='1'")
            page.get_by_role('button',name='Fight!').tap()
            page.wait_for_function("__solo.state.screen==='vs'")
            assert page.locator('.vs-l .vs-name b').text_content()=='Ares'
            assert page.locator('.vs-ladder li').count()==5
            page.wait_for_function("__solo.state.screen==='fight'",timeout=15000)
            assert page.locator('.hud-time').text_content()=='99'
            assert page.locator('.hud-side[data-side=p1] .hud-name').text_content()=='Ares'
            for el in page.locator('.arc-pad button').all():
                rect=el.bounding_box()
                assert rect['height']>=44 and rect['width']>=44 and rect['y']+rect['height']<=viewport['height']+1 and rect['x']>=0 and rect['x']+rect['width']<=viewport['width']+1, rect
            assert page.locator('[data-control=sp]').is_disabled()
            if viewport['width']==390:
                session=page.context.new_cdp_session(page)
                def point(name, touch_id):
                    rect=page.locator(f'[data-control={name}]').bounding_box()
                    return {'x':round(rect['x']+rect['width']/2),'y':round(rect['y']+rect['height']/2),'id':touch_id}
                right, jump=point('r',0), point('jump',1)
                page.wait_for_function("__solo.game.phase==='fight'")
                session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[right]})
                assert page.locator('[data-control=r]').evaluate("e=>e.classList.contains('pressed')")
                page.wait_for_timeout(130)
                session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[right,jump]})
                assert page.locator('[data-control=jump]').evaluate("e=>e.classList.contains('pressed')")
                assert page.locator('[data-control=r]').evaluate("e=>e.classList.contains('pressed')")
                session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
                page.wait_for_function("!document.querySelector('.arc-pad .pressed')")
                cpu_hp="(()=>{const c=__solo.game.get('cpu');return c.hp})()"
                for _ in range(40):
                    if page.evaluate(cpu_hp)<100: break
                    dx=page.evaluate("(()=>{const g=__solo.game;return g.get('cpu').x-g.get('human').x})()")
                    if abs(dx)>150:
                        page.get_by_role('button',name='Move right' if dx>0 else 'Move left').tap()
                    page.get_by_role('button',name='Big kick').tap()
                    page.wait_for_timeout(250)
                assert page.evaluate(cpu_hp)<100, 'CPU was not damaged by real touch input'
            assert not errors and not sockets and not writes,(errors,sockets,writes)
            page.close()
        browser.close()

if __name__=='__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Usage: python tests/mobile_demo.py http://127.0.0.1:8787/solo')
    test(sys.argv[1])
    print('PASS: home menu entry, /solo and /solo/, three phone layouts, 29-fighter select, VS, HUD, real touch controls, live CPU damage, and no room/WebSocket/write requests.')
