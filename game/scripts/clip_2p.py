"""polish 2p: record a ~75 s two-pad match of the local build. python3 scripts/clip_2p.py BASE OUTDIR"""
import os, sys, time, random
from playwright.sync_api import sync_playwright
BASE = sys.argv[1].rstrip("/"); OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True)
FAKE = open(os.path.join(os.path.dirname(__file__), "..", "tests", "e2e_2p_inputs.py")).read().split('FAKE = """', 1)[1].split('"""', 1)[0]
A, B, X, Y, RB = 0, 1, 2, 3, 5
with sync_playwright() as p:
    br = p.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL"))
    ctx = br.new_context(viewport={"width": 1280, "height": 720}, record_video_dir=OUT, record_video_size={"width": 1280, "height": 720})
    pg = ctx.new_page(); pg.add_init_script(FAKE)
    pg.goto(BASE + "/solo"); pg.wait_for_function("window.__solo && __solo.state.screen==='title'")
    def press(i, b, hold=0.09): pg.evaluate(f"__pad.set({i},{b},true)"); time.sleep(hold); pg.evaluate(f"__pad.set({i},{b},false)"); time.sleep(0.12)
    pg.evaluate("__pad.plug(0)"); press(0, A); pg.wait_for_function("__solo.state.screen==='select'", timeout=5000); time.sleep(0.6)
    pg.evaluate("__pad.plug(1)"); time.sleep(0.2); press(1, A); time.sleep(0.4)
    for _ in range(3): pg.evaluate("__pad.axis(1,0,1)"); time.sleep(0.15); pg.evaluate("__pad.axis(1,0,0)"); time.sleep(0.25)
    time.sleep(0.5); press(0, A); time.sleep(0.4); press(1, A)
    pg.wait_for_function("__solo.game && __solo.game.phase==='fight'", timeout=25000)
    rng = random.Random(7); t0 = time.time()
    # two humans-ish: walk in, mix punches, kicks, crouch moves, jumps and specials
    while time.time() - t0 < 80:
        for i in (0, 1):
            r = rng.random()
            if r < 0.25: pg.evaluate(f"__pad.axis({i},0,{rng.choice([-1, 1, 1])})")
            elif r < 0.35: pg.evaluate(f"__pad.axis({i},0,0)")
            elif r < 0.45: pg.evaluate(f"(()=>{{__pad.axis({i},1,1);__pad.set({i},{rng.choice([X, A])},true)}})()")
            elif r < 0.5: pg.evaluate(f"__pad.axis({i},1,-1)")
            elif r < 0.56: pg.evaluate(f"__pad.set({i},{RB},true)")
            else: pg.evaluate(f"__pad.set({i},{rng.choice([X, Y, A, B])},true)")
        time.sleep(0.1)
        pg.evaluate("(()=>{for(const i of [0,1]){for(const b of [0,1,2,3,5])__pad.set(i,b,false);__pad.axis(i,1,0);}})()")
        time.sleep(rng.uniform(0.12, 0.3))
        if pg.evaluate("__solo.state.screen") not in ("fight", "vs"):
            scr = pg.evaluate("__solo.state.screen")
            if scr in ("results", "cont"): break
    time.sleep(2)
    print("screen", pg.evaluate("__solo.state.screen"), "elapsed", round(time.time() - t0, 1))
    ctx.close(); br.close()
