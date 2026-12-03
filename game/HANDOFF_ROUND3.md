# Round 3 handoff: 960x540 "HD pixel" UI (WORK IN PROGRESS)

Branch: `feat/arcade-board-round3-hd`. Base: main @ abfe267 (round 2, PR #6).
Live site was deployed from **main (round 2)**, not this branch. Do NOT deploy this branch until the items below are done.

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

## TODO (in order)
1. `src/arcadeHud.js` is still laid out for 640x360: move it to 960x540 and portrait 540x400, use the fractional-scale smoothing, give the lifebars, timer and meter finer art, and hook the new scale listener in `solo.js`.
2. Portrait: switch the touch pad to `pad_buttons_lg.png` (button size ~112); check the join-code slots and pad sizes on 390x844.
3. Screenshot every screen at 1920x1080, 1280x720, 390x844 and phone landscape; compare to the round 2 shots; fix positions; at least 2 polish passes.
4. Tests: `npm test` (30 unit tests). These e2e tests passed on main: `e2e_arcade_board`, `e2e_controller`, `e2e_solo_recovery`, and `e2e_full_match` (change its hard-coded port 8911 to 8787). These already failed on main before round 3: `e2e.py` and `e2e_fight_atlas` (`.family-tag`), `e2e_select` (`.choose`), `mobile_demo` (old heading), `e2e_attract` (needs msedge).
5. "Best combo shows a dash" on the results screen: couldn't reproduce on current code (a 3-hit combo shows "3 HITS"). Probably an old screenshot; recheck.
6. Merge, then deploy: `cd game && npm run deploy` (build + `wrangler deploy`; the build also generates `public/solo.css`). Verify https://xmas-family-brawl.ystasyuk.workers.dev (title, `/solo` round, `/demo`).

## Also still old-look (later rounds)
Family lobby, phone character picker and controller screens, and the multiplayer TV fight HUD still use the round 1 styling.
