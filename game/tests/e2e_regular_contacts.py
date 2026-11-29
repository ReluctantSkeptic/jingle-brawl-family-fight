"""Run a phone-controlled hit and miss on both sides for each atlas fighter."""
import json
import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8787"
ART = Path(__file__).resolve().parents[1] / "public/img/fight"
MOBILE = dict(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
DAMAGE = {"lp": 4, "hp": 9, "lk": 5, "hk": 11}


def join(browser, url, fighter, team):
    phone = browser.new_page(**MOBILE)
    phone.goto(url)
    phone.tap(f'.pick[data-id="{fighter}"]')
    phone.tap("#choose")
    phone.tap(f'.tbtn[data-t="{team}"]')
    return phone


def check_fighter(browser, fighter):
    family = "kibitskiy" if fighter in ("em", "phoebe", "remi", "grandpa", "bella", "elizabeth") else "stasyuk"
    tv = browser.new_page(viewport={"width": 1280, "height": 720})
    errors = []
    tv.on("pageerror", lambda error: errors.append(str(error)))
    tv.goto(BASE)
    tv.click(f"#host-{family}")
    tv.wait_for_url("**/host/*")
    url = tv.url.replace("/host/", "/join/")
    pad = join(browser, url, fighter, 0)
    peer = join(browser, url, "mars" if fighter == "ares" else "ares", 1)
    tv.wait_for_function("[...__players.values()].filter(p => p.ready).length === 2")
    tv.click("#start")
    tv.wait_for_function("window.__game.phase === 'fight'")
    tv.evaluate("""() => {
        const g = window.__game, step = g.step.bind(g);
        const [attacker, defender] = g.fighters;
        window.setup = ([side, distance]) => {
            Object.assign(attacker, {x: 920, y: 985, vx: 0, vy: 0, face: side});
            Object.assign(defender, {x: 920 + side * distance, y: 985, vx: 0, vy: 0, hp: 100, stun: 0});
            window.trial = {started: false, done: false, sparks: []};
        };
        g.step = dt => {
            step(dt);
            const t = window.trial;
            if (!t || t.done) return;
            if (attacker.atk) t.started = true;
            for (const p of g.parts) if (p.type === 'spark' && p.t === 0) {
                t.sparks.push({x: p.x, y: p.y, face: p.direction, hold: attacker.hitStopUntil - g.time,
                    targetHold: defender.hitStopUntil - g.time});
            }
            if (t.started && !attacker.atk) { t.done = true; t.hp = defender.hp; }
        };
    }""")
    meta = json.loads((ART / f"{fighter}.json").read_text())
    px, py = meta["pivot"]
    for move, damage in DAMAGE.items():
        start, end = meta["strike"][move]
        frames = meta["rows"][move]["frames"][start:end + 1]
        tips = [((f["tip"][0] - px) * 1.25, (f["tip"][1] - py) * 1.25) for f in frames]
        furthest = max(x for x, y in tips if -238 <= y <= 8)
        for side in (1, -1):
            for hit in (True, False):
                distance = furthest + 48 + (6 if hit else 10)
                tv.evaluate("args => setup(args)", [side, distance])
                pad.locator(f".a-{move}").tap()
                tv.wait_for_function("window.trial.done", timeout=5000)
                t = tv.evaluate("window.trial")
                assert t["hp"] == 100 - damage * hit and len(t["sparks"]) == int(hit), (fighter, move, side, t)
                if hit:
                    spark = t["sparks"][0]
                    heavy = move in ("hp", "hk")
                    assert spark["face"] == side and abs(spark["hold"] - (0.065 if heavy else 0.032)) < 1e-6
                    assert spark["targetHold"] == spark["hold"]
                    assert abs(spark["x"] - (920 + side * (distance - 48))) < 1e-6
                    assert any(x + 56 >= distance and abs(spark["y"] - (985 + max(-230, min(0, y)))) < 1e-6 for x, y in tips)
    assert not errors, errors
    for page in (peer, pad, tv):
        page.close()
    print(f"{fighter}: 8 contacts and 8 misses passed", flush=True)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(channel=os.getenv("PLAYWRIGHT_CHANNEL"))
    for character in json.loads((ART / "index.json").read_text())["chars"]:
        check_fighter(browser, character)
    browser.close()
