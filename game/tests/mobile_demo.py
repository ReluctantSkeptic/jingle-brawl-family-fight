"""Test the solo flow using the real local or production Worker. Pass its /solo URL."""
import os
from urllib.parse import urlsplit
import sys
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
                page.get_by_role('link',name='1P Demo',exact=True).tap()
                page.wait_for_url('**/solo')
                # The landing page may initialize unrelated passive media.
                errors.clear(); sockets.clear(); writes.clear()
            else:
                page.goto(url.rstrip('/')+'/' if viewport['width']==844 else url.rstrip('/'))
            page.get_by_role('heading',name='Jingle Brawl 1P Demo',exact=True).wait_for()
            assert page.evaluate('document.documentElement.scrollWidth === innerWidth')
            page.get_by_role('heading',name='Select fighter').wait_for()
            assert page.get_by_role('radio',name='Esther').is_checked()
            assert page.locator('[data-side=player] b').text_content()=='Esther'
            assert page.locator('[data-side=cpu] b').text_content()=='Slavic'
            assert page.locator('.solo-matchup').is_visible()
            page.wait_for_function("document.querySelector('.solo-contender i').getAnimations().length === 1")
            assert page.evaluate("""() => {
                const parts = [...document.querySelectorAll('.solo-contender')].map(e=>e.getBoundingClientRect());
                const stage = document.querySelector('.solo-stage').getBoundingClientRect();
                return parts.every(e=>e.top>=stage.top && e.bottom<=stage.bottom)
                    && parts[0].right<=parts[1].left;
            }"""), 'matchup artwork overflow'
            assert page.locator('.solo-pad').is_hidden(), 'game controls on picker'
            for el in page.locator('.solo-portrait').all():
                rect=el.bounding_box()
                assert rect['width']>=44 and rect['height']>=44, rect
            assert page.evaluate("[...document.querySelectorAll('.solo-portrait img')].every(i=>i.complete&&i.naturalWidth)")
            if viewport['width']==390:
                page.locator('.solo-roster label').filter(has_text='Slavic').tap()
                assert page.locator('[data-side=player] b').text_content()=='Slavic'
                assert page.locator('[data-side=cpu] b').text_content()=='Esther'
                page.emulate_media(reduced_motion='reduce')
                page.wait_for_function("document.querySelector('.solo-contender i').getAnimations().length === 0")
                page.emulate_media(reduced_motion='no-preference')
                page.wait_for_function("document.querySelector('.solo-contender i').getAnimations().length === 1")
                page.locator('.solo-roster label').filter(has_text='Ares').tap()
                assert page.get_by_role('radio',name='Ares').is_checked()
                assert page.locator('[data-side=player] b').text_content()=='Ares'
                assert page.locator('[data-side=cpu] b').text_content()=='Slavic'
                assert page.locator('[data-side=player] i').evaluate("e=>getComputedStyle(e).backgroundImage").endswith('/ares-idle.webp")')
                page.wait_for_function("performance.getEntriesByType('resource').filter(r=>r.name.includes('-idle.webp')).length >= 3")
            page.get_by_role('button',name='Start round').tap()
            page.locator('.solo-card').wait_for(state='hidden')
            assert page.locator('.solo-matchup').is_hidden()
            assert page.get_by_role('group',name='Round status').is_visible()
            assert page.get_by_role('meter',name='Your health').evaluate('e=>e.value')==100
            assert page.get_by_role('meter',name='CPU health').evaluate('e=>e.value')==100
            assert page.locator('.solo-clock').text_content()=='99'
            for el in page.locator('.solo-pad button').all():
                rect=el.bounding_box()
                assert rect['height']>=44 and rect['width']>=44 and rect['y']+rect['height']<=viewport['height'], rect
            assert page.locator('[data-control=sp]').is_disabled()
            if viewport['width']==390:
                session=page.context.new_cdp_session(page)
                def point(name, touch_id):
                    rect=page.locator(f'[data-control={name}]').bounding_box()
                    return {'x':round(rect['x']+rect['width']/2),'y':round(rect['y']+rect['height']/2),'id':touch_id}
                right, jump=point('r',0), point('jump',1)
                page.wait_for_function("Number(document.querySelector('.solo-clock').textContent)<99")
                session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[right]})
                assert page.locator('[data-control=r]').evaluate("e=>e.classList.contains('pressed')")
                page.wait_for_timeout(130)
                session.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[right,jump]})
                assert page.locator('[data-control=jump]').evaluate("e=>e.classList.contains('pressed')")
                assert page.locator('[data-control=r]').evaluate("e=>e.classList.contains('pressed')")
                session.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
                page.wait_for_function("!document.querySelector('.solo-pad .pressed')")
                # The airborne momentum carries the player across the approaching CPU.
                # Ask for the turn; the fighter no longer auto-faces after crossing.
                page.wait_for_timeout(720)
                page.get_by_role('button',name='Move left').tap()
                opponent=page.get_by_role('meter',name='CPU health')
                for _ in range(18):
                    # The CPU can stop 156 px away; a heavy punch only reaches 155 px.
                    page.get_by_role('button',name='Heavy kick').tap()
                    page.wait_for_timeout(280)
                    if opponent.evaluate('e=>e.value')<100: break
                assert opponent.evaluate('e=>e.value')<100, 'CPU was not damaged by real touch input'
            assert not errors and not sockets and not writes,(errors,sockets,writes)
            page.close()
        browser.close()

if __name__=='__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Usage: python tests/mobile_demo.py http://127.0.0.1:8787/solo')
    test(sys.argv[1])
    print('PASS: home entry, /solo and /solo/, three phone layouts, real touch controls, live CPU damage, and no room/WebSocket/write requests.')
