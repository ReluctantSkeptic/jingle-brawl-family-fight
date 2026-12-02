# Duel sprite motion polish

## Round 01 · 2026-12-01 22:27–22:37 PST

Measured all 29 fighters and both facings before and after. The [full metrics](polish/review/round_01_metrics.txt) cover 638 directional rows per pass. The [combined contact sheet](polish/review/round_01.png) shows the four unique run cels for each edited fighter before and after. Baseline GIFs and full contact sheets are in `polish/tmp/round_01/before/`, with corresponding reviews for the 13 edited fighters in `after/`. The existing ignore rule covers the scratch directory.

Aligned the run soles to y=203 and corrected smaller floor offsets in the rows below. Attack corrections apply to startup and recovery cels. Nora's middle idle cels also moved 1 px left to reduce the step into the idle cycle. The 16 original sheets retain their authored facings. In the baseline, some have different left and right poses, so replacing their left art with a flip would overwrite approved sprite work.

| Fighter | Rows corrected besides run | Run sole span, px | Max run floor error, px | Right run seam |
| --- | --- | ---: | ---: | ---: |
| Abby | hp, lk, sp | 2 → 0 | 2 → 0 | 1.27× → 1.45× |
| Alla S | wave, hp, sp | 3 → 0 | 2 → 0 | 1.35× → 1.37× |
| Ally B | jump ends, lp, hp, hk, sp | 3 → 0 | 2 → 0 | 1.59× → 1.39× |
| Faya | hp, sp | 4 → 0 | 3 → 0 | 1.52× → 1.50× |
| Grandma KB | wave, lp, hp, lk, sp | 4 → 0 | 3 → 0 | 1.59× → 1.31× |
| Grandma ST | wave, hp, sp | 5 → 0 | 4 → 0 | 1.65× → 1.58× |
| Grandpa ST | hp, lk, hk, sp | 5 → 0 | 4 → 0 | 1.68× → 1.86× |
| Liliya | wave, hp, lk, sp | 6 → 0 | 6 → 0 | 1.44× → 1.31× |
| Matt | jump ends, hp, lk | 6 → 0 | 5 → 0 | 1.62× → 1.67× |
| Nora | idle, hp, lk, hk, sp | 4 → 0 | 4 → 0 | 1.38× → 1.41× |
| Paul | jump ends, wave, hp, lk, hk, sp | 4 → 0 | 4 → 0 | 1.47× → 1.62× |
| Roman | wave, hp, lk, sp | 6 → 0 | 6 → 0 | 1.98× → 1.97× |
| Yuriy | wave, lp, hp, hk, sp | 7 → 0 | 8 → 0 | 1.37× → 1.99× |

Nora's idle floor span went from 1 px to 0 px and its largest horizontal centroid step went from 3.31 px to 2.31 px. Roman's wave sole went from 3 px below the pivot to the pivot. The roster score rose from **97.329 to 97.552**. The floor alignment accounts for most of the gain. Some run seams became more visible after alignment, most notably Yuriy's, where the absolute pixel diff rose from 0.153 to 0.193.

`polish/rebuild.py` repacked the 13 mirrors from their right cels and rebuilt the 768×1248 previews from the duel rows, carrying forward the picker-only waiting and review cels. The offline checks verified decoded alpha for every repacked cel, mirrored geometry, preview row mapping, frame counts, every `ms` array, and every active strike window, placement and tip. The q90 WebPs preserve the source poses and silhouettes. Lossy encoding produces small RGB differences, including between mirrored crops. Edited duel WebPs total 4.58 MB before and 5.95 MB after, with individual outputs at 356–558 KiB. Luna use was zero.

All 26 `npm test` cases and `npm run build` passed. Two local Playwright duels verified Roman's right jab and Nora's left hit reaction, and Liliya's right jab and Matt's left hit reaction, with zero console errors. Chromium also drew 4,118 frame references across all 29 fighters and both facings. The local server was stopped and the generated app bundles were restored.

### Remaining motion issues

- Yuriy, Roman and Grandpa ST have the three largest post-edit run seams at 1.99×, 1.97× and 1.86×. The four-cel cycles also repeat the same leading leg. Review the foot path and head height together before choosing adjacent cels or an in-between.
- Ally B, Alla S, Roman, Abby and Liliya have the largest heavy-kick recovery gaps to guard. Several have a deliberate airborne extension followed immediately by a planted recovery. Work on the landing and guard transition while preserving the active pose and contact timing.
- Grandpa, Remi, Mars, Vasily and Esther have large silhouette-centroid changes in wave. The waving arm can move the measured centroid while the torso stays still. Compare torso and planted-foot motion on each authored facing before adjusting offsets. Several original run rows still have 2 px floor drift.

## Round 02 · 2026-12-01 22:38–22:46 PST

Measured all 29 fighters before and after and rendered 638 baseline GIFs with 29 full contact sheets in `polish/tmp/round_02/before/`. The 13 edited fighters also have 2× GIFs in `after/`. The [metrics](polish/review/round_02_metrics.txt) cover both facings. The [combined contact sheet](polish/review/round_02.png) shows the three old recovery cels followed by the next guard on the left, and the four new recovery cels on the right.

Each edited big kick now reaches the original guard pose during recovery. Five fighters reuse their own wind-up tuck on the way down so the kicking leg folds before the crouch. Eight fighters needed a planted-foot offset correction. The attack keeps its 190 ms startup, 120 ms active window and 280 ms recovery. The renderer divides recovery into four 70 ms cels. It previously used three cels at about 93 ms each. All 80,600 sampled startup and active frame indices matched. Both active cels kept their original placement and contact tips in both facings.

| Fighter | Recovery edit in addition to guard | Planted floor error, px | Peak recovery diff | Last cel → guard diff |
| --- | --- | ---: | ---: | ---: |
| Abby | Grounded the wind-up and stopped the tuck from lifting off the floor after landing | 12 → 0 | 0.438 → 0.416 | 0.326 → 0.000 |
| Alla S | Grounded the two wind-up cels and the retraction | 2 → 0 | 0.475 → 0.476 | 0.337 → 0.000 |
| Ally B | Reused the knee tuck and retained the shallower crouch | 0 → 0 | 0.494 → 0.428 | 0.348 → 0.000 |
| Faya | Guard return | 0 → 0 | 0.349 → 0.349 | 0.284 → 0.000 |
| Grandma KB | Reused the knee tuck and retained the shallower crouch | 0 → 0 | 0.374 → 0.329 | 0.292 → 0.000 |
| Grandma ST | Reused the knee tuck and retained the shallower crouch | 0 → 0 | 0.409 → 0.368 | 0.304 → 0.000 |
| Grandpa ST | Reused the knee tuck, kept the shallower crouch and raised the landing sole 2 px | 2 → 0 | 0.388 → 0.361 | 0.298 → 0.000 |
| Liliya | Lowered the retraction sole 1 px | 1 → 0 | 0.437 → 0.437 | 0.314 → 0.000 |
| Matt | Guard return | 0 → 0 | 0.394 → 0.394 | 0.260 → 0.000 |
| Nora | Lowered the wind-up sole 1 px | 1 → 0 | 0.437 → 0.437 | 0.272 → 0.000 |
| Paul | Lowered the retraction sole 1 px | 1 → 0 | 0.390 → 0.389 | 0.252 → 0.000 |
| Roman | Grounded two wind-up cels | 1 → 0 | 0.418 → 0.418 | 0.323 → 0.000 |
| Yuriy | Reused the knee tuck, kept the shallower crouch and corrected wind-up and landing soles | 1 → 0 | 0.378 → 0.370 | 0.276 → 0.000 |

The table uses right-facing images. Planted floor error covers guard, wind-up before takeoff and recovery after landing. Peak recovery diff includes the transition back to guard. The comparable roster score moved from **97.552 to 97.558**. Its ground penalty still counts airborne heavy-kick poses and its scoring formula gives the guard transition no weight.

`polish/rebuild.py --round 2` regenerated left metadata from the revised right sequence and reused the already packed mirror tiles. All selected cels came from their own fighter's sheet. The generated duel WebPs and picker previews matched the existing files byte for byte. That preserved the source colors and outline and avoided another lossy encode. The picker draws its preview from the same five duel rows as round 01. Luna use was zero.

All 26 `npm test` cases and `npm run build` passed. Three Wrangler duels verified that Ally B, Abby, Grandma ST, Yuriy, Liliya and Grandma KB each landed a big kick and drew all four recovery cels. Both facings were exercised with zero browser console errors, page errors or failed HTTP responses. Chromium decoded and drew all 4,144 frame references across 29 fighters. The dev server was stopped and the generated app bundles were restored.

### Remaining motion issues

- Yuriy, Roman and Grandpa ST still have the strongest run seams. Their four repeated run cels hold the same leading leg. Fixing the stride will need a convincing same-fighter passing pose.
- Alla S still has the largest post-landing pixel jump among the edited kicks, at 0.476 from the lowered extension to the crouch. Nora and Liliya have similar jumps at 0.437. The transition from the airborne active pose to the first landing cel also remains abrupt, especially for Liliya and Roman.
- Vasily's run still snaps between tucked and extended poses. The independently authored left and right artwork calls for particular care. In the original wave rows, much of the silhouette-centroid shift comes from the arm. Use the torso and planted shoe to distinguish real body drift from the wave.

## Round 03 · 2026-12-01 22:46–22:53 PST

Measured 29 fighters and reviewed contact sheets for both facings. The [roster metrics](polish/review/round_03_metrics.txt) include both passes. The [combined contact sheet](polish/review/round_03.png) samples the same ticks from each edited fighter’s jump before and after. Scratch reviews include 638 baseline GIFs, 29 baseline contact sheets, 2× post-edit rows for the 13 edited fighters, and 1× and 2× full-arc comparisons in both facings under `polish/tmp/round_03/`.

Realigned the rise, tuck and unfold cels so their head heights ease from the crouch toward standing height and back. The existing jump physics supplies the rest of the lift. Rise and unfold target the midpoint between standing and the corresponding grounded crouch. Atlas bounds and the pivot cap the downward shifts. The original cels remain intact, and the takeoff and landing soles stay at y=203 in both facings.

| Fighter | Rise, tuck, unfold shifts, px | Peak on-screen head step, px | Peak adjacent cel diff |
| --- | ---: | ---: | ---: |
| Abby | +22, +14, +9 | 56 → 28 | 0.387 → 0.288 |
| Alla S | +19, +14, −14 | 58 → 34 | 0.438 → 0.385 |
| Ally B | +11, +6, +4 | 57 → 43 | 0.404 → 0.367 |
| Faya | +13, +13, +2 | 58 → 42 | 0.297 → 0.255 |
| Grandma KB | +24, +14, −6 | 61 → 31 | 0.322 → 0.279 |
| Grandma ST | +13, +13, −3 | 68 → 52 | 0.339 → 0.292 |
| Grandpa ST | +13, +13, +2 | 63 → 47 | 0.311 → 0.279 |
| Liliya | +9, +9, −2 | 56 → 44 | 0.336 → 0.296 |
| Matt | +24, +14, +3 | 63 → 33 | 0.326 → 0.300 |
| Nora | +15, +14, +6 | 56 → 37 | 0.409 → 0.338 |
| Paul | +19, +14, −4 | 59 → 36 | 0.330 → 0.306 |
| Roman | +23, +14, −2 | 66 → 37 | 0.366 → 0.346 |
| Yuriy | +17, +14, +4 | 58 → 37 | 0.319 → 0.281 |

Positive shifts move a cel down. The table shows the right-facing results and both measures improved in both facings. Head step uses the top of the opaque hair silhouette over consecutive 60 Hz simulation ticks at each of the four jump-row pose changes, at the game’s 1.25× sprite scale. It excludes the transition back to idle. The comparable roster score held at **97.558**. Its penalties do not capture the change in vertical travel between airborne cels.

`polish/rebuild.py --round 3` regenerated mirrored placements, reused the byte-identical packed duel WebPs, and rebuilt the two jump rows in the 13 matching picker previews. Verification confirmed exact preview alpha and a worst per-preview mean absolute RGB difference of 2.07/255 on opaque pixels in other rows after q90 encoding. Total preview bytes decreased from 2,078,960 to 2,027,774. Duel frame counts, timing and strike data matched the source. Luna use was zero.

All 26 tests and the production build passed. Three local duels covered Roman, Nora, Grandma ST, Yuriy, Liliya and Matt. Playwright verified all five jump cels at their expected canvas offsets in the exercised facings and a landed jab in each duel. Chromium drew 4,144 frame references across the roster. No console errors, page errors or failed HTTP responses appeared during the duels. Stopped Wrangler and restored the generated app bundles.

### Remaining motion issues

- Yuriy, Roman and Grandpa ST still have the strongest run seams. Look for a same-fighter passing pose that gives the planted shoe somewhere to go between the repeated lead-leg cels.
- Grandma ST, Grandpa ST and Liliya still have 44–52 px jumps at a pose change. Their rise cels extend far down in the logical cell and cap placement. The crouch-to-guard transition after landing can also snap.
- Revisit the original run cels with 2 px floor drift and the biggest big-kick landing gaps from round 02. Keep the authored left and right poses on the 16 original sheets when evaluating alignments.
