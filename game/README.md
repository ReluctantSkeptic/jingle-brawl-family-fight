# Jingle Brawl — Family Christmas Showdown

Christmas fork of Super Ares Smash. Live: https://xmas-family-brawl.ystasyuk.workers.dev

- **1P Demo**: open `/solo` or choose **1P Demo** on the home page. Pick a fighter and play the CPU on one phone, without a room code.
- **TV / laptop**: open the site → pick Stasyuk or Kibitskiy Family → Street Fighter-style select screen with a QR code + 4-letter room code. Featured panels cycle each joined fighter's hatch-pet actions (idle, running, jumping, waving, waiting, review, failed).
- **Phones**: scan the QR (or type the code on the home page) → optional name → tap a fighter (tiles animate, preview cycles their actions, the TV highlights live) → Choose → pick team → controller.
- Press **Start the Brawl!** on the TV or any phone. Last team standing (or most team HP at 0:00) wins the round; after 6 s everyone returns to the lobby (new people can join / swap fighters) and anyone presses Start again.
- Controls: ◀ ▶ move, ▲ jump, Jab / Big Punch / Kick / Big Kick, SPECIAL when the meter is full (fills over time, when hitting and when getting hit).
- To hand a phone to someone else, tap **Switch player**, pick a fighter, and confirm a team. An active fighter keeps their health and meter. A team change takes effect next round.
- An empty team gets a Training Snowman so you can play solo.

## Architecture
- `src/worker.js` — Worker: `/api/new` room code, `/ws/:code` → `Room` Durable Object (SQLite class, free plan) that relays phone inputs to the host and host snapshots to phones. Everything else = static assets (SPA fallback).
- `src/app.js` — landing, host (lobby + canvas fight), phone controller. `src/game.js` simulation/renderer (host-authoritative, 60 Hz), `src/fx.js` hand-drawn canvas attack graphics, `src/roster.js` roster + specials, `src/audio.js` synth SFX.
- Art: `public/img/sprites|faces|win` for the fight (Anev, Noble, Veve excluded). Character select uses compact hatch-pet atlases in `public/img/atlas/` (rebuild with `python3 scripts/build_select_atlases.py`). Inna and Slavic have no sheet in the hatch pack yet, so the chooser uses their portraits. Placeholders stay Santa-hat silhouettes. `public/img/stage.webp` is the current fight background.

## Build / run
```
npm install
npm run build        # esbuild -> public/app.js, public/app.css
npx wrangler dev     # local, http://127.0.0.1:8787
npm test             # room and round logic
python tests/mobile_demo.py http://127.0.0.1:8787/solo  # single-phone demo
python tests/e2e_controller.py http://127.0.0.1:8787  # shared phone, reconnect, rematch
python3 tests/e2e.py [BASE_URL] [SHOTS_DIR]          # Playwright: families + fight
python3 tests/e2e_select.py [BASE_URL] [SHOTS_DIR]   # Playwright: SF select + 2 phones
```

## Deploy
`npx wrangler deploy` works if wrangler is logged in. On the Grok box wrangler is not authenticated, so the first deploy went through the Cloudflare MCP API: assets-upload-session (manifest) → upload buckets with the session JWT → PUT /workers/scripts/xmas-family-brawl (metadata: DO binding ROOMS→Room, migration v1 new_sqlite_classes, assets binding + SPA config) → enable workers.dev subdomain.

## Automatic TV demo

Choose **Demo** on the home screen or in a TV lobby. Watch a local loop of two distinct randomly selected fighters, with an arena change and a winner in every roughly 17-second scene. It uses the normal fight renderer, character specials and results. **Exit Demo** returns to the same lobby without dropping phone controllers, or to the home screen if opened directly. Use **1P Demo** to play the existing single-phone mode instead.

Release checks: npm test, Python Playwright tests/e2e_attract.py (optional base URL), tests/e2e_full_match.py, tests/e2e_controller.py, and tests/mobile_demo.py.
