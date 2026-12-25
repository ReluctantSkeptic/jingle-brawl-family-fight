# Shield TV Performance Profile & Anti-Lock-In Report (2026-12-24)

## 1. Real Shield Baseline (before this fix, build `ac636b9`)
`adb shell dumpsys gfxinfo com.stasyuk.jinglebrawl.tv`:
- Total frames rendered: 7751
- Janky frames: **1837 (23.70%)**
- Frame time percentiles: 50th = 10ms, 90th = 23ms, 95th = 30ms, 99th = 53ms
- GPU percentiles: 50th = 1ms, 90th = 9ms, 95th = 11ms, 99th = 12ms (CPU-bound in Android WebView)

## 2. What Was Turned Off / Optimized on Shield TV
- **Automatic Shield / Low-End Performance Profile** (`isPerfProfile()` in `lightingFx.js`, using `isShieldApp()` + low-core/low-RAM Android detection; respects `window.__jbLightingQuality` and `localStorage.jb_lighting` overrides; desktop web keeps full visuals):
  - Defaults `LightingEngine` quality to `"off"` and disables auto-upgrade out of `"off"`.
  - Turns OFF: silhouette rim-light masks, floor light bounce, selective bloom, tinted afterimages (and trail capture), dynamic camera zoom-in, foreground particle layers (Fireside embers, Holiday House & Winter Backyard foreground snow), Winter Backyard `lighter` sauna glow compositing, Holiday House tree wind-warp, heavy Holiday Menu FX (`holidayMenuFx.js` no-op stub), and the Main Menu live background demo fight (uses static stage still).
  - Keeps: pixel shadows, hitsparks, stages, and per-stage Christmas music.
- **Per-Frame CPU Waste Fixes**:
  - `pixelkit.js`: `PixelSnow` skips rAF loop in perf profile and skips drawing during active fights (`data-screen="fight"`) on all devices; `PixelRays` draws once statically in perf profile (no 12fps `setInterval` / `offsetParent` layout reflow).
  - `arcadeHud.js`: caps HUD canvas backing store to `1×` (960×540 instead of 1920×1080) in perf profile (4× fewer pixels cleared/filled per frame, pixel-identical with `image-rendering: pixelated`).
  - `stageMusic.js`: loop-back timer changed from 25ms `setInterval` (40/sec) to 250ms `setInterval` (4/sec) + one-shot `setTimeout` near `loopEnd`.

## 3. Headless Chromium Benchmark (1920×1080, 6× CPU throttle, sequential)
Simulated Shield TV (`window.ShieldBridge` + Android TV UA), comparing `4dc14be` (pre-lighting baseline) vs new build:

| Scene | `4dc14be` mean / FPS (p95) | New Shield profile mean / FPS (p95) | Speedup |
|---|---:|---:|---:|
| Main Menu | 121.66 ms / 8.2 fps (216.7 ms) | **16.55 ms / 60.4 fps (16.7 ms)** | **7.4×** |
| Character Select | 19.62 ms / 51.0 fps (16.8 ms) | **18.56 ms / 53.9 fps (16.8 ms)** | **1.06×** |
| Fight: Winter Backyard | 101.38 ms / 9.9 fps (116.7 ms) | **21.65 ms / 46.2 fps (16.8 ms)** | **4.7×** |
| Fight: Holiday House | 109.85 ms / 9.1 fps (133.3 ms) | **17.90 ms / 55.9 fps (16.8 ms)** | **6.1×** |
| Fight: Fireside Den | 39.25 ms / 25.5 fps (50.1 ms) | **16.79 ms / 59.6 fps (16.8 ms)** | **2.3×** |

Every scene is faster than `4dc14be` with 16.7–16.8 ms p95 frame times across the board.

## 4. Anti Lock-In Fix
- **Root cause**: `COMBO_GRACE = 0.1s` was shorter than the ~0.12s gap between repeated Big Kicks (`hk`), so every Big Kick reset the combo counter to 1 and never triggered `COMBO_CAP`; there was no corner pushback onto the attacker; no hitstun decay; no juggle/time cap; and no downed-state hit immunity. Result: corner `hk` mash locked a defender for **10.0s / 195 dmg** and `c_lk` mash for **10.0s / 77 dmg**.
- **Fix (`game/src/game.js`)**:
  - `COMBO_GRACE` 0.1s → **0.35s**; added `HITSTUN_SCALE = [1, 0.9, 0.78, 0.64, 0.5]`, `COMBO_TIME_CAP = 1.25s`, `JUGGLE_CAP = 3`, `WAKEUP_INV = 0.75s`.
  - Corner pushback transfers to the **attacker** (velocity + grounded step-back) when the defender is within 75px of a wall (arena edge or Winter Backyard planter wall).
  - Reaching the combo/juggle/time cap sets `target.downed = true` (cannot be re-hit while falling, skips wall-bounce back into attacker) and grants `0.75s` of free wake-up invulnerability upon landing.
- **Verification**: 282/282 tests pass (`npm test`), 0 build warnings (`npm run build`). Corner `hk` mash dropped from 10.0s infinite to 2.25s capped + attacker pushed out; `c_lk` dropped from 10.0s to 0.38s; `lp` dropped from 8.15s total unable to 0.50s.
