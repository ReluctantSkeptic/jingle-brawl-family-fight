import sys, time, random
from playwright.sync_api import sync_playwright
BASE="http://127.0.0.1:8792"; OUT="clip2"
FAKE = open("/workspace/projects/jb-polish-2p-2026-12-15/game/tests/e2e_2p_inputs.py").read().split('FAKE = """', 1)[1].split('"""', 1)[0]
A, B, X, Y, RB = 0, 1, 2, 3, 5
with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome")
    ctx = br.new_context(viewport={"width": 1280, "height": 720}, record_video_dir=OUT, record_video_size={"width": 1280, "height": 720})
    T0=time.time()
    pg = ctx.new_page(); pg.add_init_script(FAKE)
    pg.goto(BASE + "/solo"); pg.wait_for_function("window.__solo && __solo.state.screen==='title'")
    def press(i, b, hold=0.09):
        pg.evaluate(f"__pad.set({i},{b},true)"); time.sleep(hold); pg.evaluate(f"__pad.set({i},{b},false)"); time.sleep(0.12)
    pg.evaluate("__pad.plug(0)"); press(0, A); pg.wait_for_function("__solo.state.screen==='select'", timeout=5000); time.sleep(0.6)
    pg.evaluate("__pad.plug(1)"); time.sleep(0.2); press(1, A); time.sleep(0.4)
    for _ in range(3): pg.evaluate("__pad.axis(1,0,1)"); time.sleep(0.15); pg.evaluate("__pad.axis(1,0,0)"); time.sleep(0.25)
    time.sleep(0.5); press(0, A); time.sleep(0.4); press(1, A)
    pg.wait_for_function("__solo.game", timeout=25000)
    pg.wait_for_function("__solo.game.phase==='fight'", timeout=25000)
    INJ = """()=>new Promise(res=>{const im=new Image();im.src='/img/stages/fireside-v2-still.webp';im.decode().then(()=>{const g=__solo.game;g.img.stage=im;g.stageId='fireside';g.stageClockStart=g.time;g.fireside.prepare();res(1)})})"""
    pg.evaluate(INJ)
    tin=time.time()-T0; print("inject/fight at", round(tin,1))
    t0=time.time(); rng=random.Random(int(sys.argv[1]) if len(sys.argv)>1 else 5); events=[]; lastj=0; ko=None; lowered=False
    while time.time()-t0 < 26:
        el=time.time()-t0
        if el>9 and not lowered:
            pg.evaluate("__solo.game.fighters[1].hp=Math.min(__solo.game.fighters[1].hp,1)"); lowered=True
        if pg.evaluate("__solo.game.stageId")!='fireside': print("reinject", round(el,1)); pg.evaluate(INJ)
        st=pg.evaluate("(()=>{const g=__solo.game;return [g.fireside.jig,g.fighters.some(f=>f.ko),g.cam?g.cam.x:0,g.cam?g.cam.z:1]})()")
        if st[0]>lastj+0.3: events.append(("jig",round(time.time()-T0,1),round(st[0],2)))
        lastj=st[0]
        if st[1] and ko is None: ko=time.time()-T0; print("KO at", round(ko,1))
        if ko is not None:
            pg.evaluate("(()=>{for(const i of [0,1]){for(const b of [0,1,2,3,5])__pad.set(i,b,false);__pad.axis(i,0,0);__pad.axis(i,1,0);}})()")
            if time.time()-T0 > ko+4.5: break
            time.sleep(0.2); continue
        for i in (0,1):
            r=rng.random()
            toward = 1 if i==0 else -1
            if r<0.3: pg.evaluate(f"__pad.axis({i},0,{rng.choice([-toward,toward,toward])})")
            elif r<0.38: pg.evaluate(f"__pad.axis({i},0,0)")
            elif r<0.46: pg.evaluate(f"(()=>{{__pad.axis({i},1,1);__pad.set({i},{rng.choice([X,A])},true)}})()")
            elif r<0.52: pg.evaluate(f"__pad.axis({i},1,-1)")
            elif r<0.58: pg.evaluate(f"__pad.set({i},{RB},true)")
            else: pg.evaluate(f"__pad.set({i},{rng.choice([X,Y,Y,A,B,B])},true)")
        time.sleep(0.1)
        pg.evaluate("(()=>{for(const i of [0,1]){for(const b of [0,1,2,3,5])__pad.set(i,b,false);__pad.axis(i,1,0);}})()")
        time.sleep(rng.uniform(0.12,0.3))
    print("events", events)
    print("end", round(time.time()-T0,1), "stage", pg.evaluate("__solo.game.stageId"))
    v=pg.video
    ctx.close(); br.close()
    print(v.path())
