"""polish 2p UI audit: every screen at phone portrait / phone landscape / desktop / TV, plus a layout check.
usage: PLAYWRIGHT_CHANNEL=chrome python3 scripts/ui_shots.py BASE OUTDIR
writes OUTDIR/<size>_<screen>.png and OUTDIR/report.json (cut-off / overlapping controls, fonts in use per screen)"""
import json, os, sys, time
from playwright.sync_api import sync_playwright
BASE = sys.argv[1].rstrip("/"); OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True)
ONLY = set(sys.argv[3].split(",")) if len(sys.argv) > 3 else None
SIZES = [("phoneP", 390, 844, True), ("phoneL", 844, 390, True), ("desk", 1366, 768, False), ("tv", 1920, 1080, False)]
A, B, START = 0, 1, 9
FAKE = """(() => { const pads = [null, null, null, null];
  const mk = (i) => ({ index: i, id: 'Virtual Pad ' + i + ' (STANDARD GAMEPAD)', mapping: 'standard', connected: true, timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })) });
  window.__pad = { plug(i) { pads[i] = mk(i); }, set(i, b, on) { const x = pads[i].buttons[b]; x.pressed = on; x.value = on ? 1 : 0; }, axis(i, a, v) { pads[i].axes[a] = v; } };
  Object.defineProperty(Navigator.prototype, 'getGamepads', { configurable: true, value: () => pads.slice() }); })();"""
CHECK = r"""() => {
  const vis = (e) => { const s = getComputedStyle(e), r = e.getBoundingClientRect(); return s.display !== 'none' && s.visibility !== 'hidden' && +s.opacity > 0.05 && r.width > 2 && r.height > 2 && !e.closest('[hidden],[inert]'); };
  const scrollable = document.scrollingElement.scrollHeight > innerHeight + 4;
  const ctl = [...document.querySelectorAll('button, .arc-btn, a.btn, input, select, [data-control], [data-a], [data-k], [data-j]')].filter(vis);
  const txt = [...document.querySelectorAll('h1,h2,h3,p,li,label,small,b,.arc-msg')].filter(vis).filter((e) => e.textContent.trim());
  const name = (e) => (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '') + ' "' + e.textContent.trim().slice(0, 18) + '"';
  const cut = [];
  for (const e of [...ctl, ...txt]) { const r = e.getBoundingClientRect(); if (r.left < -1 || r.right > innerWidth + 1 || (!scrollable && (r.top < -1 || r.bottom > innerHeight + 1))) cut.push(name(e) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(',')); }
  const over = [];
  for (let i = 0; i < ctl.length; i++) for (let j = i + 1; j < ctl.length; j++) {
    const a = ctl[i], b = ctl[j]; if (a.contains(b) || b.contains(a)) continue;
    const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
    const w = Math.min(p.right, q.right) - Math.max(p.left, q.left), h = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
    if (w > 3 && h > 3) over.push(name(a) + ' x ' + name(b));
  }
  const small = ctl.filter((e) => { const r = e.getBoundingClientRect(); return matchMedia('(pointer: coarse)').matches && (r.width < 40 || r.height < 40); }).map(name);
  const fonts = {}; for (const e of [...ctl, ...txt]) { const f = getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '').trim(); fonts[f] = (fonts[f] || 0) + 1; }
  return { cut: cut.slice(0, 12), over: over.slice(0, 12), smallTouch: small.slice(0, 12), fonts, scrollable };
}"""
report = {}
def run():
    with sync_playwright() as p:
        br = p.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL"), args=["--autoplay-policy=no-user-gesture-required"])
        errors = []
        for tag, w, h, mob in SIZES:
            def page():
                c = br.new_context(viewport={"width": w, "height": h}, is_mobile=mob, has_touch=mob)
                pg = c.new_page(); pg.add_init_script(FAKE); pg.on("pageerror", lambda e: errors.append(tag + ": " + str(e))); return pg
            def snap(pg, name, wait=500):
                if ONLY and name not in ONLY: return
                pg.wait_for_timeout(wait); f = os.path.join(OUT, f"{tag}_{name}.png"); pg.screenshot(path=f)
                try: report[f"{tag}_{name}"] = pg.evaluate(CHECK)
                except Exception as e: report[f"{tag}_{name}"] = {"err": str(e)}
            pg = page()
            pg.goto(BASE + "/"); pg.evaluate("sessionStorage.clear()"); pg.reload(); pg.wait_for_selector(".ts-press"); snap(pg, "01_title", 1200)
            pg.goto(BASE + "/#menu"); snap(pg, "02_menu", 900)
            pg.goto(BASE + "/#howto"); snap(pg, "03_howto", 900)
            pg.goto(BASE + "/#join"); pg.wait_for_timeout(500); snap(pg, "04_join", 500)
            # 1P arcade
            pg.goto(BASE + "/solo"); pg.wait_for_function("window.__solo && __solo.state.screen==='title'"); snap(pg, "05_solo_title", 700)
            pg.goto(BASE + "/solo?arcade"); pg.wait_for_function("__solo.state.screen==='select'")
            if mob: pg.evaluate("document.querySelector('.arc').dataset.touch='1'")
            snap(pg, "06_select_1p", 1200)
            pg.keyboard.press("Enter"); pg.wait_for_function("__solo.state.screen==='vs'", timeout=8000); snap(pg, "07_vs", 700)
            pg.wait_for_function("__solo.game.phase==='fight'", timeout=20000)
            if mob: pg.evaluate("document.querySelector('.arc').dataset.touch='1'")
            pg.evaluate("__solo.game.get('human').meter=100"); snap(pg, "08_fight_1p", 700)
            pg.keyboard.press("Escape"); snap(pg, "09_pause", 600); pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
            pg.evaluate("(()=>{const g=__solo.game;g.get('human').hp=1;g.hurt(g.get('human'),5,300,300,.3,g.get('cpu'),true,{x:900,y:800},1)})()")
            pg.wait_for_function("__solo.game.phase!=='fight'", timeout=8000); pg.wait_for_function("__solo.game.phase==='fight'", timeout=20000); pg.evaluate("(()=>{const g=__solo.game;g.get('human').hp=1;g.hurt(g.get('human'),5,300,300,.3,g.get('cpu'),true,{x:900,y:800},1)})()")
            pg.wait_for_function("__solo.state.screen==='cont'", timeout=15000); snap(pg, "10_continue", 700)
            pg.locator("[data-act=no]").click(); pg.wait_for_function("__solo.state.screen==='results'", timeout=8000); snap(pg, "11_results", 1200)
            pg.context.close()
            # 2P versus on two controllers
            pg = page(); pg.goto(BASE + "/solo"); pg.wait_for_function("window.__solo && __solo.state.screen==='title'")
            def press(i, b): pg.evaluate(f"__pad.set({i},{b},true)"); pg.wait_for_timeout(90); pg.evaluate(f"__pad.set({i},{b},false)"); pg.wait_for_timeout(90)
            pg.evaluate("__pad.plug(0)"); press(0, A); pg.wait_for_function("__solo.state.screen==='select'", timeout=5000)
            pg.evaluate("__pad.plug(1)"); pg.wait_for_timeout(100); press(1, A); pg.wait_for_timeout(300)
            pg.evaluate("__pad.axis(1,0,1)"); pg.wait_for_timeout(120); pg.evaluate("__pad.axis(1,0,0)")
            snap(pg, "12_select_2pad", 800)
            press(0, A); press(1, A)
            pg.wait_for_function("__solo.state.screen==='vs'", timeout=8000); snap(pg, "13_vs_2pad", 600)
            pg.wait_for_function("__solo.game.phase==='fight'", timeout=20000); snap(pg, "14_fight_2pad", 900)
            press(0, START); snap(pg, "15_pause_2pad", 600)
            pg.context.close()
            # family TV + two phones (only for the TV sizes for the host, phone sizes for the controllers)
            if tag in ("desk", "tv"):
                tv = page(); tv.goto(BASE + "/#family"); tv.wait_for_selector("#host-stasyuk"); snap(tv, "16_family", 800)
                tv.click("#host-stasyuk"); tv.wait_for_url("**/host/*"); tv.wait_for_selector("#start"); snap(tv, "17_lobby_empty", 900)
                report.setdefault("_join", {})[tag] = tv.url.split("?")[0].replace("/host/", "/join/")
                ph = []
                for k, (ch, team) in enumerate((("mars", 0), ("aura", 1))):
                    c = br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True); q = c.new_page()
                    q.goto(report["_join"][tag]); q.wait_for_selector(".pick-grid"); q.locator(f'.pick[data-id="{ch}"]').tap(); q.wait_for_timeout(300); q.locator("#choose").tap(); q.wait_for_timeout(300)
                    q.locator(f'.tbtn[data-t="{team}"]').tap(); q.wait_for_timeout(500); ph.append(q)
                snap(tv, "18_lobby_ready", 900)
                tv.click("#start"); ph[1].locator("#controls").wait_for(state="visible", timeout=15000)
                tv.wait_for_function("window.__game && window.__game.phase==='fight'", timeout=15000); snap(tv, "19_tv_fight", 700)
                for q in ph: q.context.close()
                tv.context.close()
            if tag in ("phoneP", "phoneL"):
                tv = br.new_context(viewport={"width": 1366, "height": 768}).new_page(); tv.goto(BASE + "/#family"); tv.wait_for_selector("#host-stasyuk"); tv.click("#host-stasyuk"); tv.wait_for_url("**/host/*"); tv.wait_for_selector("#start")
                url = tv.url.split("?")[0].replace("/host/", "/join/")
                q = page(); q.goto(url); q.wait_for_selector(".pick-grid"); snap(q, "20_phone_pick", 900)
                q.locator('.pick[data-id="mars"]').tap(); q.wait_for_timeout(300); q.locator("#choose").tap(); snap(q, "21_phone_team", 600)
                q.locator('.tbtn[data-t="0"]').tap(); q.wait_for_timeout(500); snap(q, "22_phone_ready", 600)
                c2 = br.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True).new_page(); c2.goto(url); c2.wait_for_selector(".pick-grid")
                c2.locator('.pick[data-id="aura"]').tap(); c2.wait_for_timeout(300); c2.locator("#choose").tap(); c2.wait_for_timeout(300); c2.locator('.tbtn[data-t="1"]').tap(); c2.wait_for_timeout(500)
                tv.click("#start"); q.locator("#controls").wait_for(state="visible", timeout=15000); snap(q, "23_phone_pad", 900)
                q.context.close(); c2.context.close(); tv.context.close()
        br.close()
        report["_errors"] = errors
run()
json.dump(report, open(os.path.join(OUT, "report.json"), "w"), indent=1)
bad = {k: {kk: vv for kk, vv in v.items() if kk in ("cut", "over", "smallTouch") and vv} for k, v in report.items() if isinstance(v, dict) and not k.startswith("_")}
bad = {k: v for k, v in bad.items() if v}
print("screens", len([k for k in report if not k.startswith("_")]), "with issues", len(bad), "errors", report["_errors"][:5])
for k, v in bad.items(): print(k, json.dumps(v)[:400])
