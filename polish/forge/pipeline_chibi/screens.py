#!/usr/bin/env python3
"""In-game screenshots of the chibi sheets (ARCADE 1P on a local wrangler dev): the 1P select (picker) and a kid vs adult fight,
at common device sizes, plus 3x crops of the fighters to check the 2x pixel grid (smooth false vs the old smoothing, via a routed index.json).
usage: py screens.py <base e.g. http://127.0.0.1:8799> <out_dir> [--kid remi]"""
import json, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright
BASE = sys.argv[1].rstrip("/"); OUT = Path(sys.argv[2]); OUT.mkdir(parents=True, exist_ok=True)
KID = sys.argv[sys.argv.index("--kid") + 1] if "--kid" in sys.argv else "remi"
ADULTS = set(sys.argv[sys.argv.index("--vs") + 1].split(",")) if "--vs" in sys.argv else {"roman", "grandpa", "slavic", "yuriy", "paul", "vasily", "matt", "grandpa_st"}
SEED = "(s=>{let a=s>>>0;Math.random=()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};})(%d)"
errors = []
def fight(b, w, h, mob, smooth=None, tag=""):
    for attempt in range(90):
        ctx = b.new_context(viewport={"width": w, "height": h}, is_mobile=mob, has_touch=mob, device_scale_factor=1)
        ctx.add_init_script(SEED % (attempt + 1))   # deterministic ladder shuffle: walk seeds until the first rival is the wanted adult
        pg = ctx.new_page(); pg.on("pageerror", lambda e: errors.append(str(e)))
        if smooth is not None:
            def idx(route):
                r = route.fetch(); j = r.json(); j["heights"]["baked"] = [] if smooth else j["heights"]["baked"];   # smooth = old HD smoothing on the same sheets route.fulfill(response=r, body=json.dumps(j), headers={**r.headers, "content-type": "application/json"})
            pg.route("**/img/duel/index.json", idx)
        pg.goto(BASE + "/solo?arcade", wait_until="domcontentloaded"); pg.wait_for_selector(".arc-select", timeout=20000); pg.wait_for_timeout(1500 if attempt == 0 else 300)
        if attempt == 0 and not tag: pg.screenshot(path=str(OUT / f"picker_{w}x{h}.png"))
        t = pg.locator(f'.sel-tile[data-id="{KID}"]'); t.click(); pg.wait_for_timeout(300)
        if attempt == 0 and not tag: pg.screenshot(path=str(OUT / f"picker_{w}x{h}_{KID}.png"))
        t.click(); pg.wait_for_timeout(400)
        lad = pg.evaluate("__solo.state.ladder")
        if not lad or lad[0] not in ADULTS: ctx.close(); continue
        pg.wait_for_function("__solo.state.screen==='fight'", timeout=30000); pg.wait_for_timeout(4200)
        g = "__solo.game"
        pg.evaluate(f"(()=>{{const g={g};const a=g.get('human'),c=g.get('cpu');a.x=860;c.x=1060;a.face=1;c.face=-1;}})()")
        pg.wait_for_timeout(120); pg.screenshot(path=str(OUT / f"fight_{w}x{h}{tag}_{KID}_vs_{lad[0]}_idle.png"))
        pg.evaluate(f"{g}.attack('human','hp')"); pg.wait_for_timeout(230); pg.screenshot(path=str(OUT / f"fight_{w}x{h}{tag}_{KID}_vs_{lad[0]}_hp.png"))
        pg.wait_for_timeout(900); pg.evaluate(f"{g}.attack('cpu','hk')"); pg.wait_for_timeout(330); pg.screenshot(path=str(OUT / f"fight_{w}x{h}{tag}_{KID}_vs_{lad[0]}_cpu_hk.png"))
        ctx.close(); return lad[0]
with sync_playwright() as p:
    b = p.chromium.launch()
    res = {}
    if "--smooth-only" not in sys.argv:
        for w, h, mob in [(1920, 1080, False), (1280, 720, False), (844, 390, True), (390, 844, True)]:
            res[f"{w}x{h}"] = fight(b, w, h, mob)
    for w, h in [(1920, 1080), (1280, 720)]: res[f"{w}x{h}_smooth"] = fight(b, w, h, False, smooth=True, tag="_SMOOTH")
    b.close()
print(json.dumps({"opponents": res, "errors": errors[:5]}))
