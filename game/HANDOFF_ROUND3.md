# Round 3 handoff: 960x540 "HD pixel" UI

Branch: `feat/arcade-board-round3-hd`. Base: main @ abfe267 (round 2, PR #6).
Live site was deployed from **main (round 2)**. Round 3 is finished for the 1P/title/menu/join screens and ready to deploy with `deploy.bat` (deploying from the sandbox fails; Yuriy deploys).

## Goal (from Yuriy)
Round 2's arcade board (640x360, Press Start 2P 8px grid) reads as 16x16-era pixel art. He wants it to look closer to 32x32: finer, more detailed 16-bit / SF Alpha / SF3-quality UI.
Decision: board 960x540 (portrait 540x960) = exact 2x on 1080p, 4x on 4K. Redraw the UI art at that density; don't upscale it.

## Hard constraints (unchanged)
- Do NOT change character sprites, atlases, portraits, fight/stage art, `roster.js`, `fx.js`, `audio.js`. No sound. No new specials.
- Character sprites keep their current on-screen size and stay crisp.
- Keep every path working: family host ids, `/demo`, `/solo`, `#joinForm`/`#code`, `/#menu /#family /#join /#howto`, phone controller protocol, multiplayer, Training Snowman, TV demo loop.
- Don't touch `wrangler.jsonc`, the Durable Object, or worker routing.

## Done in this branch
- **Fonts** (OFL, self-hosted, `public/fonts/`): NeoDunggeunmo 16px (`neodgm.woff2`, shipped unmodified because its licence reserves the name), Jersey 15/20/25 (Latin subset, each used only at its own pixel-grid size). Press Start 2P kept for tiny tags only. Licence files added.
- **UI art**: `scripts/build_ui_sprites.py` rewritten. Output in `public/img/ui/px/` is redrawn at 960x540 density: 8-10 colour ramps, dithering, bevels, glints, two-tone outlines; new logo (snow caps, icicles, holly ribbon); callout words, VS, rank letters, digits; 27x27 riveted 9-slice frames; 24x24 cursor; pad buttons plus new `pad_buttons_lg.png` for portrait.
- **Scaling** (`src/pixelkit.js`): board 960x540 / 540x960; integer snap when cheap; smooth resampling at fractional scales (a 720p laptop is 1.333x) so pixels stay even. Sprite canvases keep their old on-screen size. Three-depth snow, finer string lights.
- **CSS** (`src/pixel.css`, `src/home.css`, `src/solo.css`): layout scaled 1.5x mechanically, 1-2px strokes kept, fonts moved to the new faces. **Not yet checked on screen.**
- **JS**: `src/home.js` and `src/solo.js` use the shared sprite sizing helper, with new cursor offsets.

## Finished in the round 3 close-out
1. **HUD** (`src/arcadeHud.js`): 960x540 landscape / 540x400 portrait (96px band over a 540x304 view). Renders at `boardScale.k` x board px with nearest-neighbour and lets the browser downsample at fractional scales; `solo.js` hooks `onBoardScale` to resize it. Finer art: slanted SF-Alpha inner ends, 3-step keyline + gold bevel frame, 9-band fill with a gloss line and 16px ticks, white-then-red damage drain, bevelled KO badge (Neo 16), Jersey 25 timer (82 / 41), 1.5x stars, 5-band super meter with a moving glint, Neo 16 SP/MAX and combo praise, Jersey 25/20 combo numbers and fallback callouts.
2. **Portrait pad**: `pad_buttons_lg.png` at its native 112px cell for every button (SP too, with its ring), labels in Jersey 20 34px. Portrait join slots 108x132 with Jersey 25 82px letters. Checked at 390x844.
3. **Screenshot pass** (`scripts/round3_shots.py BASE`): title, menu, join, select, VS, fight HUD, KO, continue, ending at 1920x1080 and 390x844 -> `ui_audit/round3/`, contact sheet `ui_audit/round3_sheet.jpg`. One polish pass: the first-fight key legend moved up so it no longer covers the super meters; portrait pad labels enlarged.
4. **Tests**: `npm test` 30/30; `e2e_arcade_board`, `e2e_controller`, `e2e_solo_recovery` (pass the `/solo` URL), `e2e_full_match` (now takes the base URL, default 8787) all pass on wrangler dev :8787.

## Still left (later)
- Not re-shot this round: 1280x720 and phone landscape (e2e_arcade_board still checks the board fits on both).
- "Best combo shows a dash": still only seen when no combo landed (the shot run lands none). Recheck with a real combo.
- Pre-existing failures untouched: `e2e.py`, `e2e_fight_atlas` (`.family-tag`), `e2e_select` (`.choose`), `mobile_demo` (old heading), `e2e_attract` (needs msedge).
- Deploy: `deploy.bat` (or `cd game && npm run deploy`), then check https://xmas-family-brawl.ystasyuk.workers.dev (title, `/solo` round, `/demo`).

## Also still old-look (later rounds)
Family lobby, phone character picker and controller screens, and the multiplayer TV fight HUD still use the round 1 styling.
