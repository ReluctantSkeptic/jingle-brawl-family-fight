import os, sys, time, random, base64, subprocess
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

BASE = "http://127.0.0.1:8792"
OUT = "/workspace/projects/jb-polish-2p-2026-12-15/fireside/v5/cap"
DOCS = "/workspace/projects/jb-polish-2p-2026-12-15/game/docs/stages"
PHOTO1 = "/home/box/agent-data/agents/fad35547-ec7b-4b6c-a25d-55fbd06a73f1/attachments/483858253535b660427bf5312858b9254f9f83512c460ceac48257cf27b8c9bc.png"
FAKE = open("/workspace/projects/jb-polish-2p-2026-12-15/game/tests/e2e_2p_inputs.py").read().split('FAKE = """', 1)[1].split('"""', 1)[0]
A, B, X, Y, RB = 0, 1, 2, 3, 5

os.makedirs(OUT, exist_ok=True)
os.makedirs(DOCS, exist_ok=True)

with sync_playwright() as p:
    br = p.chromium.launch(channel="chrome")
    ctx = br.new_context(viewport={"width": 1280, "height": 720})
    pg = ctx.new_page()
    pg.add_init_script(FAKE)
    errs = []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)

    pg.goto(BASE + "/solo")
    pg.wait_for_function("window.__solo && __solo.state.screen==='title'", timeout=15000)

    def press(i, b, hold=0.09):
        pg.evaluate(f"__pad.set({i},{b},true)"); time.sleep(hold)
        pg.evaluate(f"__pad.set({i},{b},false)"); time.sleep(0.12)

    pg.evaluate("__pad.plug(0)"); press(0, A)
    pg.wait_for_function("__solo.state.screen==='select'", timeout=5000); time.sleep(0.5)
    pg.evaluate("__pad.plug(1)"); time.sleep(0.2); press(1, A); time.sleep(0.4)
    for _ in range(3):
        pg.evaluate("__pad.axis(1,0,1)"); time.sleep(0.15)
        pg.evaluate("__pad.axis(1,0,0)"); time.sleep(0.2)
    time.sleep(0.4); press(0, A); time.sleep(0.4); press(1, A)
    pg.wait_for_function("__solo.game && __solo.game.phase==='fight'", timeout=25000)

    INJ = """()=>new Promise(res=>{
      const im=new Image();
      im.src='/img/stages/fireside-v2-still.webp?v5='+Date.now();
      im.decode().then(()=>{
        const g=__solo.game;
        g.img.stage=im;
        g.stageId='fireside';
        g.stageClockStart=g.time;
        g.fireside.load=null;
        const e=g.fireside.prepare('/img/stages/fireside-v2.webp?v5='+Date.now());
        e.ready.then(()=>res(1));
      });
    })"""
    pg.evaluate(INJ)
    time.sleep(0.4)

    # 1. Capture Left Pan, Center, Right Pan
    pg.evaluate("(()=>{const g=__solo.game; g.fighters[0].x=220; g.fighters[1].x=420; if(g.cam) g.cam.x=320; g.fireside.P=-26; g.fireside.V=-20;})()")
    time.sleep(0.15)
    pg.screenshot(path=f"{OUT}/pan_left.png")

    pg.evaluate("(()=>{const g=__solo.game; g.fighters[0].x=760; g.fighters[1].x=1160; if(g.cam) g.cam.x=960; g.fireside.P=0; g.fireside.V=0;})()")
    time.sleep(0.15)
    pg.screenshot(path=f"{OUT}/pan_center.png")

    pg.evaluate("(()=>{const g=__solo.game; g.fighters[0].x=1500; g.fighters[1].x=1700; if(g.cam) g.cam.x=1600; g.fireside.P=26; g.fireside.V=20;})()")
    time.sleep(0.15)
    pg.screenshot(path=f"{OUT}/pan_right.png")

    # Reset fighters cleanly to center and start 15s fight + sleigh + train + KO recording
    pg.evaluate("(()=>{const g=__solo.game; g.fighters[0].x=760; g.fighters[1].x=1160; g.stageClockStart=g.time; g.fireside.P=0; g.fireside.V=0;})()")
    time.sleep(0.1)

    FR = []
    cdp = ctx.new_cdp_session(pg)
    def onframe(e):
        FR.append((e["metadata"].get("timestamp"), base64.b64decode(e["data"])))
        cdp.send("Page.screencastFrameAck", {"sessionId": e["sessionId"]})
    cdp.on("Page.screencastFrame", onframe)
    cdp.send("Page.startScreencast", {"format": "jpeg", "quality": 92, "maxWidth": 1280, "maxHeight": 720, "everyNthFrame": 1})

    t0 = time.time()
    rng = random.Random(42)
    ko_t = None
    lowered = False
    mid_saved = False
    ko_saved = False

    while time.time() - t0 < 20:
        el = time.time() - t0
        if pg.evaluate("__solo.game.stageId") != "fireside":
            pg.evaluate(INJ)
        if el > 5.8 and not mid_saved:
            pg.screenshot(path=f"{OUT}/fight_mid.png")
            mid_saved = True
        if el > 10.5 and not lowered:
            pg.evaluate("__solo.game.fighters[1].hp = Math.min(__solo.game.fighters[1].hp, 1)")
            lowered = True
        st = pg.evaluate("(()=>{const g=__solo.game; return [g.fighters.some(f=>f.ko), g.fireside.wake, g.fireside.jig];})()")
        if st[0] and ko_t is None:
            ko_t = el
            print(f"KO at {ko_t:.1f}s, wake={st[1]:.2f}, jig={st[2]:.2f}")
        if ko_t is not None:
            pg.evaluate("(()=>{for(const i of [0,1]){for(const b of [0,1,2,3,5])__pad.set(i,b,false);__pad.axis(i,0,0);__pad.axis(i,1,0);}})()")
            if el > ko_t + 0.35 and not ko_saved:
                pg.screenshot(path=f"{OUT}/fight_ko.png")
                ko_saved = True
            if el > ko_t + 3.2:
                break
            time.sleep(0.15)
            continue
        for i in (0, 1):
            r = rng.random()
            toward = 1 if i == 0 else -1
            if r < 0.30: pg.evaluate(f"__pad.axis({i},0,{rng.choice([-toward, toward, toward])})")
            elif r < 0.38: pg.evaluate(f"__pad.axis({i},0,0)")
            elif r < 0.46: pg.evaluate(f"(()=>{{__pad.axis({i},1,1);__pad.set({i},{rng.choice([X,A])},true)}})()")
            elif r < 0.52: pg.evaluate(f"__pad.axis({i},1,-1)")
            elif r < 0.58: pg.evaluate(f"__pad.set({i},{RB},true)")
            else: pg.evaluate(f"__pad.set({i},{rng.choice([X,Y,Y,A,B,B])},true)")
        time.sleep(0.09)
        pg.evaluate("(()=>{for(const i of [0,1]){for(const b of [0,1,2,3,5])__pad.set(i,b,false);__pad.axis(i,1,0);}})()")
        time.sleep(rng.uniform(0.12, 0.24))

    cdp.send("Page.stopScreencast")
    print(f"Captured {len(FR)} frames, errors={errs}")
    ctx.close(); br.close()

# Write variable-framerate concat list for exact timing -> 15s crisp MP4
fdir = f"{OUT}/frames"
os.makedirs(fdir, exist_ok=True)
valid = [(ts, d) for ts, d in FR if ts is not None]
t_start = valid[0][0]
# Keep up to 15.0 seconds
valid = [(ts, d) for ts, d in valid if ts - t_start <= 15.2]
list_path = f"{OUT}/concat.txt"
with open(list_path, "w") as fh:
    for i, (ts, d) in enumerate(valid):
        p = f"{fdir}/f_{i:04d}.jpg"
        open(p, "wb").write(d)
        dur = (valid[i+1][0] - ts) if i + 1 < len(valid) else 0.04
        dur = max(0.015, min(0.25, dur))
        fh.write(f"file '{p}'\nduration {dur:.4f}\n")
    fh.write(f"file '{fdir}/f_{len(valid)-1:04d}.jpg'\n")

mp4_path = f"{DOCS}/fireside_v5_clip.mp4"
subprocess.run([
    "ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", list_path,
    "-vf", "fps=30,scale=1280:720:flags=neighbor",
    "-c:v", "libx264", "-preset", "medium", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
    mp4_path,
], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
print("Saved clip:", mp4_path)

# Build side-by-side preview sheet (Original Photo 1 vs Rebuilt Pixel Stage v5 + Left/Center/Right Pan + Fight/KO)
def fit(path, tw, th):
    im = Image.open(path).convert("RGB")
    return im.resize((tw, th), Image.Resampling.LANCZOS if path == PHOTO1 else Image.Resampling.NEAREST)

W_SHEET = 1440
PAD = 12
LBL = 26
# Row 1: 2 panels (702x395)
w2, h2 = 702, 395
# Row 2: 3 panels (464x261)
w3, h3 = 464, 261
# Row 3: 2 panels (702x395)
H_SHEET = PAD + (LBL + h2 + PAD) + (LBL + h3 + PAD) + (LBL + h2 + PAD)

sheet = Image.new("RGB", (W_SHEET, H_SHEET), (18, 22, 32))
draw = ImageDraw.Draw(sheet)

def put(img, x, y, title):
    draw.rectangle([x, y, x + img.width, y + LBL], fill=(30, 36, 52))
    draw.text((x + 8, y + 6), title, fill=(246, 242, 232))
    sheet.paste(img, (x, y + LBL))

y = PAD
put(fit(PHOTO1, w2, h2), PAD, y, "ORIGINAL ROOM PHOTO (1:1 Architectural Base)")
put(fit("/workspace/projects/jb-polish-2p-2026-12-15/fireside/v5/still_v5.png", w2, h2), PAD * 2 + w2, y, "FIRESIDE DEN v5 (62-Color 16-bit Pixel Art + Tall Right Window & Tree)")

y += LBL + h2 + PAD
put(fit(f"{OUT}/pan_left.png", w3, h3), PAD, y, "IN-GAME: LEFT PAN")
put(fit(f"{OUT}/pan_center.png", w3, h3), PAD * 2 + w3, y, "IN-GAME: CENTER")
put(fit(f"{OUT}/pan_right.png", w3, h3), PAD * 3 + w3 * 2, y, "IN-GAME: RIGHT PAN")

y += LBL + h3 + PAD
put(fit(f"{OUT}/fight_mid.png", w2, h2), PAD, y, "IN-GAME: MID-FIGHT (Fire, Twinkling Lights, Parallax, Sleigh/Train)")
put(fit(f"{OUT}/fight_ko.png" if os.path.exists(f"{OUT}/fight_ko.png") else f"{OUT}/pan_center.png", w2, h2), PAD * 2 + w2, y, "IN-GAME: KO (Cat Wakes '!' + Wreath & Stockings Jiggle)")

prev_path = f"{DOCS}/fireside_v5_preview.jpg"
sheet.save(prev_path, quality=92)
print("Saved preview:", prev_path)
