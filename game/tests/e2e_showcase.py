import sys
import os
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
out=Path("showcase-captures");out.mkdir(exist_ok=True)
with sync_playwright() as pw:
 b=pw.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL") or "msedge")
 home=(sys.argv[1].rstrip("/") if len(sys.argv)>1 else "http://127.0.0.1:8911")+""
 errs=[]
 tvctx=b.new_context(viewport=dict(width=1366,height=768),record_video_dir=str(out),record_video_size=dict(width=1280,height=720))
 tv=tvctx.new_page();tv.on('pageerror',lambda e:errs.append(str(e)))
 tv.goto(home+"/#family");tv.locator("#host-stasyuk").click();tv.wait_for_url("**/host/*")
 url=tv.url.replace("/host/","/join/")
 tv.locator("#stagePick").click()
 tv.locator("#seriesMode").click()
 a=b.new_page(viewport=dict(width=390,height=844),has_touch=True,is_mobile=True)
 c=b.new_page(viewport=dict(width=320,height=568),has_touch=True,is_mobile=True)
 def select(p,id):
  p.goto(url);p.locator(f'.pick[data-id="{id}"]').tap();p.locator("#choose").tap()
 select(a,"ally_b");select(c,"nora")
 a.locator(".tbtn").nth(0).tap()
 ally=tv.locator('.feat[data-char=ally_b]')
 expect(ally).to_have_attribute("data-lock-cue","accepted",timeout=2500)
 expect(ally.locator(".ready-stamp")).to_be_visible()
 tv.screenshot(path=str(out/"ready.png"))
 expect(ally).not_to_have_attribute("data-lock-cue","accepted",timeout=1600)
 c.locator(".tbtn").nth(1).tap()
 expect(tv.locator('.feat[data-char=nora]')).to_have_attribute("data-lock-cue","accepted",timeout=2500)
 expect(tv.locator("#start")).to_be_enabled()
 # A restored ready state isn't a new lock.
 tv.reload();expect(ally.locator(".ready-stamp")).to_be_visible()
 expect(tv.locator(".feat[data-lock-cue=accepted]")).to_have_count(0)
 tv.screenshot(path=str(out/"select.png"))
 tv.locator("#start").click()
 tv.wait_for_function("() => __game.phase==='intro'")
 expect(a.locator("#controls")).to_be_hidden()
 tv.wait_for_timeout(285)
 tv.screenshot(path=str(out/"versus.png"))
 tv.wait_for_function("() => __game.phase==='intro' && __game.introT<.78")
 tv.screenshot(path=str(out/"round.png"))
 expect(a.locator("#controls")).to_be_visible(timeout=12000)
 ia=a.evaluate("localStorage.getItem('jb.pid')"); ic=c.evaluate("localStorage.getItem('jb.pid')")
 a.screenshot(path=str(out/"phone-fight.png"))
 tv.evaluate("""([a,b])=>{const p=__game.get(a),q=__game.get(b);
 p.x=800;q.x=920;p.vx=q.vx=0;p.face=1;q.face=-1;q.hp=1;}""",[ia,ic])
 a.locator(".a-lp").tap()
 tv.wait_for_function("() => __game.finishReason==='ko'")
 tv.screenshot(path=str(out/"ko.png"))
 expect(a.locator("#menuTitle")).to_have_text("K.O.")
 assert tv.evaluate("() => __game.score")==[1,0]
 tv.wait_for_function("() => __game.overT<4.9")
 tv.screenshot(path=str(out/"winner.png"))
 expect(a.locator("#keepTurn")).to_be_visible(timeout=9500)
 a.screenshot(path=str(out/"phone-handoff.png"))
 expect(tv.locator("#start")).to_be_disabled()
 a.locator("#keepTurn").tap();c.locator("#keepTurn").tap()
 expect(tv.locator("#start")).to_be_enabled()
 tv.locator("#start").click()
 expect(a.locator("#controls")).to_be_visible(timeout=12000)
 tv.evaluate("() => __game.timer=.02")
 expect(a.locator("#menuTitle")).to_have_text("Time up")
 assert tv.evaluate("() => [__game.finishReason,__game.score]")==["time",[1,0]]
 expect(a.locator("#controls")).to_be_hidden()
 assert not errs,errs
 video=tv.video.path()
 tvctx.close()
 target=out/"Jingle-Brawl-Match-Presentation.webm"
 Path(video).replace(target)
 print("PASS: muted TV, per-seat lock, refresh no cue replay, gated controls, actual KO, time out, score, and next-round handoff")
