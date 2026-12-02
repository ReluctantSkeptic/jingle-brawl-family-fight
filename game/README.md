# Jingle Brawl — Family Christmas Showdown

Christmas fork of Super Ares Smash. Live: https://xmas-family-brawl.ystasyuk.workers.dev

- **Home**: an arcade title screen (PRESS START / TAP TO START) and a main menu: **Family Battle** (pick Stasyuk or Kibitskiy to host), **Arcade 1P** (`/solo`), **Demo** (`/demo`), **Join with Code** (phones) and **How to Play**. Keyboard: ↑ ↓ Enter Esc. Deep links: `/#menu`, `/#family`, `/#join`, `/#howto`.
- **Arcade 1P**: open `/solo` (title card) or **Arcade 1P** in the menu (`/solo?arcade`, straight to select). All 29 fighters, a 5-rival CPU ladder (gentle CPU that gets a little smarter, Grandpa is the boss), best of 3 rounds, VS splash, continue countdown and final results. Runs on one device with no room code. Laptop keys: ← → move, ↑/Space jump, A Jab, Z Kick, S Big Punch, X Big Kick, C Special, Esc pause. Phones get a touch pad (portrait and landscape).
- **TV / laptop**: open the site → Family Battle → pick Stasyuk or Kibitskiy Family → Street Fighter-style select screen with a QR code + 4-letter room code. Featured panels cycle each joined fighter's hatch-pet actions (idle, running, jumping, waving, waiting, review, failed).
- **Phones**: scan the QR (or type the code on the home page) → optional name → tap a fighter (tiles animate, preview cycles their actions, the TV highlights live) → Choose → pick team → controller.
- Press **Start the Brawl!** on the TV or any phone. Last team standing (or most team HP at 0:00) wins the round; after 6 s everyone returns to the lobby (new people can join / swap fighters) and anyone presses Start again.
- Controls: ◀ ▶ move, ▲ jump, Jab / Big Punch / Kick / Big Kick, SPECIAL when the meter is full (fills over time, when hitting and when getting hit).
- Easy combos (shared engine, so party and 1P feel the same): tap normals in a row and a hit links into the next one, e.g. Jab → Kick → Big Kick (light → heavy; Jab and Kick can repeat). Early taps are held for 0.4 s and only used if the hit lands. Hits show a "3 HITS" counter, with hit-stop and screen shake on big hits and a red damage chunk on the life bars. To keep mashing fair: from the 3rd normal in a combo damage scales down (80/65/55%), a string ends after 5 normal hits (the target gets a short escape window) and a chain is at most 4 attacks. Specials keep their exact damage.
- To hand a phone to someone else, tap **Switch player**, pick a fighter, and confirm a team. An active fighter keeps their health and meter. A team change takes effect next round.
- An empty team gets a Training Snowman so you can play solo.

## Architecture
- `src/worker.js` — Worker: `/api/new` room code, `/ws/:code` → `Room` Durable Object (SQLite class, free plan) that relays phone inputs to the host and host snapshots to phones. Everything else = static assets (SPA fallback).
- `src/app.js` — router, host (lobby + canvas fight), phone controller. `src/home.js` + `src/home.css` title screen/menu. `src/solo.js` + `public/solo.css` Arcade 1P. `src/spritePreview.js` animated pixel previews for menus. `src/game.js` simulation/renderer (host-authoritative, 60 Hz), `src/fx.js` hand-drawn canvas attack graphics, `src/roster.js` roster + specials, `src/audio.js` synth SFX.
- Art: `public/img/sprites|faces|win` for the fight (Anev, Noble, Veve excluded). Character select uses compact hatch-pet atlases in `public/img/atlas/` (rebuild with `python3 scripts/build_select_atlases.py`). Inna and Slavic have no sheet in the hatch pack yet, so the chooser uses their portraits. Placeholders stay Santa-hat silhouettes. `public/img/stage.webp` is the current fight background.

## Build / run
```
npm install
npm run build        # esbuild -> public/app.js, public/app.css
npx wrangler dev     # local, http://127.0.0.1:8787
npm test             # room and round logic
python tests/mobile_demo.py http://127.0.0.1:8787/solo  # Arcade 1P on phones
python tests/e2e_solo_recovery.py http://127.0.0.1:8787/solo  # 1P asset recovery
python tests/e2e_controller.py http://127.0.0.1:8787  # shared phone, reconnect, rematch
python3 tests/e2e.py [BASE_URL] [SHOTS_DIR]          # Playwright: families + fight
python3 tests/e2e_select.py [BASE_URL] [SHOTS_DIR]   # Playwright: SF select + 2 phones
```

## Deploy
`npx wrangler deploy` works if wrangler is logged in. On the Grok box wrangler is not authenticated, so the first deploy went through the Cloudflare MCP API: assets-upload-session (manifest) → upload buckets with the session JWT → PUT /workers/scripts/xmas-family-brawl (metadata: DO binding ROOMS→Room, migration v1 new_sqlite_classes, assets binding + SPA config) → enable workers.dev subdomain.

## Automatic TV demo

Choose **Demo** on the home screen or in a TV lobby. Watch a local loop of two distinct randomly selected fighters, with an arena change and a winner in every roughly 17-second scene. It uses the normal fight renderer, character specials and results. **Exit Demo** returns to the same lobby without dropping phone controllers, or to the home screen if opened directly. Use **Arcade 1P** to play against the CPU instead.

Release checks: npm test, Python Playwright tests/e2e_attract.py (optional base URL), tests/e2e_full_match.py, tests/e2e_controller.py, and tests/mobile_demo.py.

Fonts: Luckiest Guy, Nunito and Anton (`public/fonts/anton.woff2`, SIL Open Font License, see `public/fonts/ANTON-OFL.txt`), all self-hosted.
