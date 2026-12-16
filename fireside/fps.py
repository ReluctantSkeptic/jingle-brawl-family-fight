import sys, time, json
from playwright.sync_api import sync_playwright
BASE="http://127.0.0.1:8792"
FAKE = open("/workspace/projects/jb-polish-2p-2026-12-15/game/tests/e2e_2p_inputs.py").read().split('FAKE = """', 1)[1].split('"""', 1)[0]
A=0
def run(stage):
  with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome")
    ctx = br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
    pg = ctx.new_page(); pg.add_init_script(FAKE)
    cdp = ctx.new_cdp_session(pg); cdp.send("Emulation.setCPUThrottlingRate", {"rate": 4})
    pg.goto(BASE + "/solo"); pg.wait_for_function("window.__solo && __solo.state.screen==='title'", timeout=60000)
    def press(i, b, hold=0.09):
        pg.evaluate(f"__pad.set({i},{b},true)"); time.sleep(hold); pg.evaluate(f"__pad.set({i},{b},false)"); time.sleep(0.12)
    pg.evaluate("__pad.plug(0)"); press(0, A); pg.wait_for_function("__solo.state.screen==='select'", timeout=8000); time.sleep(0.6)
    pg.evaluate("__pad.plug(1)"); time.sleep(0.2); press(1, A); time.sleep(0.4)
    time.sleep(0.5); press(0, A); time.sleep(0.4); press(1, A)
    pg.wait_for_function("__solo.game && __solo.game.phase==='fight'", timeout=40000)
    if stage=='fireside':
        pg.evaluate("""()=>new Promise(res=>{const im=new Image();im.src='/img/stages/fireside-v2-still.webp';im.decode().then(()=>{const g=__solo.game;g.img.stage=im;g.stageId='fireside';g.stageClockStart=g.time;g.fireside.prepare();res(1)})})""")
        time.sleep(1)
        pg.evaluate("""(()=>{const fb=__solo.game.fireside;const d=fb.draw.bind(fb);window.__fd=[];fb.draw=(...a)=>{const t=performance.now();const r=d(...a);__fd.push(performance.now()-t);return r}})()""")
    time.sleep(1)
    r = pg.evaluate("""()=>new Promise(res=>{const ts=[];let t0=performance.now();function f(t){ts.push(t);if(t-t0<5000)requestAnimationFrame(f);else{const d=ts.slice(1).map((x,i)=>x-ts[i]).sort((a,b)=>a-b);res({fps:+(1000*(ts.length-1)/(ts[ts.length-1]-ts[0])).toFixed(1),p95:+d[Math.floor(d.length*.95)].toFixed(1),stage:__solo.game.stageId,fd:window.__fd?(()=>{const s=__fd.slice().sort((a,b)=>a-b);return {n:s.length,med:+s[s.length>>1].toFixed(2),p95:+s[Math.floor(s.length*.95)].toFixed(2)}})():null})}}requestAnimationFrame(f)})""")
    print(stage, json.dumps(r)); br.close()
for s in sys.argv[1:]: run(s)
