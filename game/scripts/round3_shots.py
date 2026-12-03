"""Round 3 screenshot pass: title, menu, join, select, VS, fight HUD, KO, ending at 1920x1080 and 390x844.
usage: python scripts/round3_shots.py http://127.0.0.1:8787  -> ui_audit/round3/*.png + ui_audit/round3_sheet.jpg"""
import sys, os
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8787").rstrip("/")
OUT = os.path.join(os.path.dirname(__file__), "..", "ui_audit", "round3")
HURT = "([who,f])=>{const g=__solo.game;const v=g.get(who),a=g.get(who==='cpu'?'human':'cpu');g.hurt(v,v.maxHp*f,(v.x>a.x?1:-1)*300,300,.3,a,true,{x:v.x,y:v.y-120},v.x>a.x?1:-1)}"
shots = []
with sync_playwright() as p:
    b = p.chromium.launch()
    for tag, w, h, mob in [("1080", 1920, 1080, False), ("phone", 390, 844, True)]:
        pg = b.new_page(viewport={"width": w, "height": h}, is_mobile=mob, has_touch=mob)
        def snap(name):
            f = os.path.join(OUT, f"{tag}_{name}.png"); pg.screenshot(path=f); shots.append(f)
        pg.goto(BASE + "/"); pg.evaluate("sessionStorage.clear()"); pg.reload(); pg.wait_for_selector(".ts-press"); pg.wait_for_timeout(1200); snap("1_title")
        pg.goto(BASE + "/#menu"); pg.wait_for_timeout(900); snap("2_menu")
        pg.goto(BASE + "/#join"); pg.wait_for_timeout(700); pg.locator("#code").fill("ab"); pg.wait_for_timeout(400); snap("3_join")
        pg.goto(BASE + "/solo?arcade"); pg.wait_for_function("__solo.state.screen==='select'")
        if mob: pg.evaluate("document.querySelector('.arc').dataset.touch='1'")
        pg.wait_for_timeout(1200); snap("4_select")
        pg.keyboard.press("Enter"); pg.wait_for_function("__solo.state.screen==='vs'", timeout=8000); pg.wait_for_timeout(900); snap("5_vs")
        pg.wait_for_function("__solo.game.phase==='fight'", timeout=20000)
        if mob: pg.evaluate("document.querySelector('.arc').dataset.touch='1'")
        pg.wait_for_timeout(700)
        pg.evaluate(HURT, ["cpu", 0.35]); pg.evaluate(HURT, ["human", 0.8]); pg.evaluate("__solo.game.get('human').meter=100")
        pg.wait_for_timeout(250); snap("6_hud")
        pg.evaluate(HURT, ["human", 5]); pg.wait_for_timeout(380); snap("7_ko")
        pg.wait_for_function("__solo.game.phase==='fight'", timeout=20000); pg.evaluate(HURT, ["human", 5])
        pg.wait_for_function("__solo.state.screen==='cont'", timeout=15000); pg.wait_for_timeout(600); snap("8_continue")
        pg.locator("[data-act=no]").click(); pg.wait_for_function("__solo.state.screen==='results'", timeout=6000); pg.wait_for_timeout(1200); snap("9_ending")
        pg.close()
    b.close()
# contact sheet
th = []
for f in shots:
    im = Image.open(f).convert("RGB"); im.thumbnail((640, 360) if "1080" in f else (200, 432)); th.append((os.path.basename(f), im))
land = [t for t in th if t[0].startswith("1080")]; port = [t for t in th if t[0].startswith("phone")]
W = 3 * 650; rows_l = (len(land) + 2) // 3
H = rows_l * 385 + 460
sheet = Image.new("RGB", (W, H), (20, 16, 40)); d = ImageDraw.Draw(sheet)
for i, (n, im) in enumerate(land):
    x, y = (i % 3) * 650 + 5, (i // 3) * 385 + 5; sheet.paste(im, (x, y + 18)); d.text((x, y + 2), n, fill=(255, 220, 80))
for i, (n, im) in enumerate(port):
    x, y = i * 216 + 5, rows_l * 385 + 5; sheet.paste(im, (x, y + 18)); d.text((x, y + 2), n[6:], fill=(255, 220, 80))
sheet.save(os.path.join(OUT, "..", "round3_sheet.jpg"), quality=85)
print("ok", len(shots))
