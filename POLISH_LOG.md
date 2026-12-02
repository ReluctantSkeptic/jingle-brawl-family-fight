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

## Round 04 · 2026-12-01 22:53–23:01 PST

Measured all 29 fighters in both facings. The [metrics](polish/review/round_04_metrics.txt) include 638 directional rows per pass. The [combined contact sheet](polish/review/round_04.png) compares selected run cels against the floor guide. Scratch reviews in `polish/tmp/round_04/` include 638 game-speed baseline GIFs and 29 full contact sheets, plus 2× reviews for the 14 edited fighters and paired run GIFs at 1× and 2×.

Corrected 2 px of floor drift in nine original run cycles. Used a 1 px correction for Em, Remi and Shiloh, where the second pixel made a transition sharper. On five mirrored cycles, small horizontal shifts eased the wrap and reduced peak shoe travel. Nora also returns through the third pose after the lower fourth pose, easing the reset.

| Fighter | Run edit | Sole span and floor error, px | Seam pixel diff | Peak pixel diff |
| --- | --- | ---: | ---: | ---: |
| Abby | Shifted cels 2 and 4 back 1 px | 0 → 0 | 0.173 → 0.168 | 0.173 → 0.168 |
| Alla S | Shifted cels 2 and 4 back 1 px | 0 → 0 | 0.215 → 0.209 | 0.215 → 0.209 |
| Ares | Lowered right cel 2 and left cel 7 | 2 → 0 both | R 0.122 → 0.122 / L 0.124 → 0.124 | R 0.243 → 0.243 / L 0.251 → 0.251 |
| Em | Lowered right cels 4 and 7 and left cel 8 | 2 → 1 both | R 0.206 → 0.206 / L 0.164 → 0.175 | R 0.290 → 0.288 / L 0.264 → 0.264 |
| Esther | Lowered left cel 5 | 2 → 0 left | 0.154 → 0.154 | 0.178 → 0.178 |
| Harper | Lowered right cel 4 and left cels 3 and 7 | 2 → 0 both | R 0.203 → 0.203 / L 0.260 → 0.260 | R 0.228 → 0.228 / L 0.260 → 0.260 |
| Inna | Lowered right cels 3 and 4 and left cels 1–3 of each repeat | 2 → 0 both | R 0.203 → 0.215 / L 0.202 → 0.192 | R 0.203 → 0.215 / L 0.202 → 0.192 |
| Nora | Shifted cels 3 and 4 back 1 px and swapped their order | 0 → 0 | 0.214 → 0.138 | 0.214 → 0.212 |
| Paul | Shifted cels 3 and 4 back 1 px | 0 → 0 | 0.155 → 0.152 | 0.155 → 0.152 |
| Remi | Lowered right cels 3 and 8 | 2 → 1 right | 0.132 → 0.147 | 0.136 → 0.147 |
| Shiloh | Lowered right cels 4 and 7 | 2 → 1 right | 0.139 → 0.139 | 0.146 → 0.156 |
| Slavic | Lowered cel 1 of each repeat in both facings | 2 → 0 both | R 0.106 → 0.109 / L 0.107 → 0.110 | R 0.202 → 0.206 / L 0.200 → 0.204 |
| Vasily | Lowered right cels 1, 4 and 5 | 2 → 0 right | 0.212 → 0.212 | 0.220 → 0.220 |
| Yuriy | Shifted cels 2 and 3 forward 1 px and cel 4 back 1 px | 0 → 0 | 0.193 → 0.189 | 0.193 → 0.189 |

Mirrored rows show right-facing measurements. Cel numbers for repeated poses apply to both halves of the cycle. Peak diff includes the seam. Nora's peak vertical head step dropped from 8 px to 7 px, while her largest centroid step rose from 0.85 px to 1.33 px. Paul's largest centroid step dropped from 0.79 px to 0.36 px. The other three horizontal edits raised that measurement by less than 1 px and reduced the seam diff in both facings. The comparable roster score rose from **97.558 to 97.587**.

`polish/rebuild.py --round 4` regenerated left metadata from the right for the five mirrored runs. It kept the authored facing crops on the nine original sheets and applied the same floor rule to both directions. All duel WebPs are byte-identical to the inputs. Every run still has eight cels at 12 fps, and all non-run data matched the inputs. The five matching picker previews were rebuilt from the edited run rows. Preview alpha matched exactly, and mean absolute RGB drift in the reused rows peaked at 2.08/255 on opaque pixels after q90 encoding. Luna use was zero.

All 26 tests and the production build passed. Three Wrangler duels exercised Inna, Ares, Nora, Vasily, Paul and Remi and confirmed that their run cels drew at the expected canvas offsets across both facings. Each duel included a landed jab. Chromium drew 4,144 frame references across the roster. The duels produced zero console errors, page errors or failed HTTP responses. Stopped Wrangler and restored the generated app bundles.

### Remaining motion issues

- Roman, Yuriy and Grandpa ST still have the highest run seam ratios at 1.97×, 1.95× and 1.86×. The same leg leads in all four cels. Simple reordering offered no clear improvement on those three. A usable passing pose needs the shoe to travel through the stride while preserving the head height and likeness.
- Vasily's right run still snaps between a tuck and extension. Ares has the largest measured run-centroid jumps after grounding, at 11.02 px right and 12.45 px left. Check the head and torso path separately from the swinging arms and legs before moving those crops.
- The big-kick landings for Alla S, Liliya and Roman and the jump pose changes for Grandma ST and Grandpa ST still have large gaps. Review them at game speed before attempting another placement change.

## Round 05 · 2026-12-01 23:01–23:08 PST

Measured all 29 fighters and reviewed both facings. Scratch files in `polish/tmp/round_05/` include 638 game-speed baseline GIFs, 29 baseline contact sheets, 286 post-edit GIFs at 2× and 52 paired kick comparisons at 1× and 2×. The combined contact sheet follows the last active cel through the return to guard. [Roster metrics](polish/review/round_05_metrics.txt) · [Contact sheet](polish/review/round_05.png)

Moved up to three existing big-kick recovery cels per fighter to ease the sideways snap from the airborne strike through landing and retraction into the crouch. The shifts below apply to cels 7, 8 and 9 in the right-facing row. Positive values move forward. All four recovery soles still sit at y=203 in both facings.

| Fighter | Landing, retraction, crouch shifts, px | Peak recovery diff | Largest head step, px | Supporting shoe step, px | Crouch → guard diff |
| --- | ---: | ---: | ---: | ---: | ---: |
| Abby | +5, +5, −8 | 0.433 → 0.416 | 52.4 → 52.4 | 4.0 → 4.0 | 0.326 → 0.270 |
| Alla S | +12, +7, −12 | 0.484 → 0.445 | 42.0 → 23.0 | 12.1 → 7.1 | 0.337 → 0.289 |
| Ally B | +12, +5, −3 | 0.458 → 0.411 | 28.3 → 20.7 | 3.5 → 3.5 | 0.296 → 0.287 |
| Faya | +12, +12, −12 | 0.349 → 0.316 | 57.8 → 33.8 | 0.7 → 0.7 | 0.284 → 0.239 |
| Grandma KB | +12, +6, 0 | 0.329 → 0.305 | 22.1 → 16.1 | 3.4 → 2.6 | 0.247 → 0.247 |
| Grandma ST | +8, +4, −7 | 0.376 → 0.356 | 41.6 → 37.6 | 2.0 → 2.0 | 0.278 → 0.226 |
| Grandpa ST | +2, 0, −12 | 0.361 → 0.357 | 42.9 → 40.9 | 0.3 → 2.3 | 0.273 → 0.233 |
| Liliya | +12, +12, −12 | 0.437 → 0.428 | 68.6 → 44.6 | 1.1 → 1.1 | 0.314 → 0.287 |
| Matt | +10, +12, −12 | 0.394 → 0.365 | 71.3 → 47.3 | 2.6 → 0.6 | 0.260 → 0.209 |
| Nora | +12, +6, −3 | 0.437 → 0.423 | 48.2 → 39.2 | 11.2 → 5.2 | 0.272 → 0.269 |
| Paul | +9, +12, −12 | 0.389 → 0.340 | 60.8 → 36.8 | 3.2 → 0.2 | 0.252 → 0.234 |
| Roman | +12, +12, −12 | 0.418 → 0.383 | 57.1 → 33.1 | 2.0 → 2.0 | 0.323 → 0.292 |
| Yuriy | +4, 0, −5 | 0.370 → 0.364 | 52.0 → 48.0 | 1.3 → 2.7 | 0.216 → 0.207 |

The table shows right-facing values. Peak diff includes the transition from the airborne strike to the first recovery cel. Head step uses horizontal movement of the opaque silhouette in each cel's top 38 rows. The supporting shoe measure uses the bottom five rows of the landing and retraction cels. Peak recovery diff fell in both facings for every edited fighter. The mean right-facing peak fell from **0.403 to 0.378**. The comparable roster score stayed at **97.587**. Its diff penalty starts at a 2× spike ratio, which these rows already met.

`polish/rebuild.py --round 5` regenerated left placement and tips from the right cels using the existing mirror tiles. The packed WebPs matched byte for byte. The 768×1248 picker previews also matched byte for byte because the picker has no big-kick row. Frame order, durations, strike windows and active contact tips matched the inputs in both facings. Luna use was zero.

All 26 tests and the production build passed. Three local Wrangler duels verified that Alla S, Roman, Nora, Yuriy, Faya and Paul landed big kicks and drew all four recovery cels at the expected offsets. Chromium drew 4,144 frame references across all 29 fighters. The duels produced zero console errors, page errors or failed HTTP responses. Stopped Wrangler and restored the generated app bundles.

### Remaining motion issues

- Roman, Yuriy and Grandpa ST still have the highest measured run seams. The repeated lead leg needs a credible passing pose. Vasily's right run still snaps between the tucked and extended poses.
- Abby still has a 52 px head step from landing to retraction. Yuriy's and Matt's largest recovery head steps remain close to 48 px. Alla S and Liliya have the largest remaining peak recovery pixel diffs among the revised kicks.
- Faya and Paul shift far back on the first active big-kick cel. Their original active boot tips are near the pivot on that cel, and the second active cel reaches farther. Any placement change there needs a contact comparison at several distances to preserve when a hit lands.
- Grandma ST and Grandpa ST still have visible head-height pops between airborne jump poses.

## Round 06 · 2026-12-01 23:08–23:14 PST

Measured all 29 fighters in both facings before and after. Reviewed the roster contact sheets and compared the jump transitions. Scratch reviews in `polish/tmp/round_06/` include 638 baseline GIFs, 29 baseline contact sheets, 352 post-edit GIFs at 2× and 64 paired full-arc jump GIFs at 1× and 2×. The combined sheet samples the same simulation ticks from each edited right-facing jump. [Roster metrics](polish/review/round_06_metrics.txt) · [Contact sheet](polish/review/round_06.png)

Aligned the three airborne cels in the 16 original jump sheets. Their art offsets added an extra rise and fall on top of the game's jump arc. Lowering those cels eased the step at takeoff and on return to guard. Small horizontal shifts eased the sideways movement into and out of the tuck. Both takeoff and landing soles measure y=203.

| Fighter | Rise, tuck, unfold x shifts, px | Rise, tuck, unfold y shifts, px | Peak vertical screen step, px | Peak upper-silhouette x step, px | Peak adjacent cel diff |
| --- | ---: | ---: | ---: | ---: | ---: |
| Ares | +8, +2, +8 | +16, +16, +16 | 28 → 8 | 19.6 → 11.6 | 0.314 → 0.256 |
| Bella | +8, −8, +8 | +16, +16, +16 | 31 → 11 | 22.6 → 14.6 | 0.317 → 0.295 |
| Elizabeth | +8, −5, +8 | +16, +16, +16 | 38 → 18 | 18.7 → 10.7 | 0.352 → 0.282 |
| Em | +8, −2, +8 | +16, +16, +16 | 28 → 8 | 15.5 → 7.5 | 0.315 → 0.283 |
| Esther | +8, −8, +8 | +13, +8, +13 | 23 → 6 | 27.6 → 19.6 | 0.358 → 0.334 |
| Esty | +8, −7, +8 | +16, +16, +16 | 28 → 8 | 20.2 → 12.2 | 0.304 → 0.257 |
| Gracy | +8, −8, +8 | +12, +14, +12 | 21 → 6 | 30.2 → 22.2 | 0.422 → 0.396 |
| Grandpa | +8, −4, +8 | +16, +16, +16 | 33 → 13 | 27.3 → 19.3 | 0.349 → 0.300 |
| Harper | +8, −7, +8 | +12, +12, +12 | 21 → 6 | 19.0 → 11.0 | 0.351 → 0.309 |
| Inna | +8, −6, +8 | +16, +16, +16 | 28 → 8 | 20.7 → 12.7 | 0.269 → 0.233 |
| Mars | +8, 0, +8 | +16, +15, +16 | 30 → 10 | 14.7 → 6.7 | 0.279 → 0.241 |
| Phoebe | +8, −5, +8 | +15, +14, +15 | 25 → 6 | 17.2 → 9.2 | 0.276 → 0.252 |
| Remi | +8, −8, +8 | +13, +16, +13 | 23 → 6 | 21.0 → 13.0 | 0.315 → 0.295 |
| Shiloh | +8, 0, +8 | +13, +16, +13 | 23 → 6 | 11.4 → 3.4 | 0.321 → 0.290 |
| Slavic | +8, −4, +8 | +16, +16, +16 | 33 → 13 | 17.9 → 9.9 | 0.289 → 0.241 |
| Vasily | +8, −4, +8 | +13, +16, +13 | 23 → 6 | 17.3 → 9.3 | 0.254 → 0.229 |

The table shows the right facing. Positive x moves forward and positive y moves down. The vertical step measures the top of the opaque silhouette at the four internal jump transitions with 60 Hz physics at 1.25× scale. Its mean peak dropped from **27.3 to 8.7 px**. Both facings improved at 30, 60 and 120 Hz. The horizontal measure tracks the opaque pixels in the top 42 rows of each cel. The peak horizontal step and pixel diff fell in both facings for every edited fighter. The roster score held at **97.587**. Its jump penalty measures the grounded soles and excess diff ratios.

`polish/rebuild.py --round 6` applied the same y shifts and mirrored x shifts to the approved facing crops. These sheets have separately authored left and right poses, so the rebuild preserves both sets of art. The staged duel WebPs matched the source bytes. The validator confirmed geometry bounds, original frame crops and order, attack timing and strike tips. All picker previews retained their source bytes. Luna use was zero.

All 26 tests and the production build passed. Three local Playwright duels checked all five jump cels and their canvas offsets for Ares, Inna, Esther, Vasily, Elizabeth and Bella. A jab landed in each duel, and Chromium drew 4,144 frame references across the roster. The duels produced zero console errors, page errors or failed HTTP responses. Stopped Wrangler and restored the generated app bundles.

### Remaining motion issues

- Roman, Yuriy and Grandpa ST still have the harshest run seams. Their repeated lead leg needs a passing pose. Vasily's right run still snaps between tucked and extended poses.
- Elizabeth has the largest remaining vertical step of the 16 revised jumps at 18 px. Gracy and Esther still shift sideways between the rise and the apex. Those transitions now have the largest pixel differences in this group.
- Grandma ST and Grandpa ST still pop between jump cels. Their raised hands can affect the silhouette measurement at the apex. Track the head separately when revisiting those jumps.
- Abby's big-kick landing still snaps into retraction. Alla S and Liliya still have the highest peak recovery diffs in the revised kick group.

## Round 07 · 2026-12-01 23:15–23:24 PST

Measured all 29 fighters in both facings before and after. The baseline matches round 06. Reviewed the roster contact sheets and the revised run transitions at 1× and 2×. Scratch files in `polish/tmp/round_07/` include 638 game-speed baseline GIFs, 29 full contact sheets and 72 before-and-after run GIFs. [Roster metrics](polish/review/round_07_metrics.txt) · [Contact sheet](polish/review/round_07.png)

For 12 runs, replaced the near-duplicate second cel in each repeat with an in-between at the end of the stride. The in-between uses the same fighter's first or fourth cel. It translates the original head pixels together and eases the torso and legs toward the next pose while keeping the contacting shoe on y=203. The eight-cel row still plays at 12 fps. Across both facings, the mean peak adjacent diff fell from **0.173 to 0.146** and the mean wrap diff fell from **0.173 to 0.126**. Mean peak sole x travel fell from **7.65 to 6.04 px**.

| Fighter | In-between source | Peak adjacent diff | Wrap diff | Peak sole x step, px |
| --- | --- | ---: | ---: | ---: |
| Abby | First cel | 0.168 → 0.145 | 0.168 → 0.111 | 6.16 → 6.16 |
| Alla S | First cel, eased the shoe | 0.209 → 0.170 | 0.209 → 0.165 | 9.38 → 6.00 |
| Ally B | First cel | 0.216 → 0.188 | 0.216 → 0.123 | 8.77 → 5.51 |
| Faya | First cel, eased the shoe | 0.111 → 0.088 | 0.111 → 0.085 | 9.31 → 6.00 |
| Grandma KB | Fourth cel | 0.150 → 0.121 | 0.150 → 0.114 | 5.83 → 5.83 |
| Grandma ST | First cel, eased the shoe | 0.141 → 0.115 | 0.141 → 0.114 | 11.98 → 8.50 |
| Grandpa ST | Fourth cel | 0.186 → 0.167 | 0.186 → 0.167 | 6.34 → 6.34 |
| Liliya | First cel, eased the shoe | 0.195 → 0.166 | 0.195 → 0.133 | 7.60 → 6.00 |
| Matt | Fourth cel, eased the shoe | 0.183 → 0.145 | 0.183 → 0.140 | 5.28 → 3.00 |
| Paul | Fourth cel | 0.152 → 0.126 | 0.152 → 0.121 | 6.92 → 6.92 |
| Roman | Fourth cel | 0.173 → 0.133 | 0.173 → 0.131 | 4.37 → 4.37 |
| Yuriy | First cel, eased the shoe | 0.189 → 0.181 | 0.189 → 0.106 | 9.84 → 7.84 |

Values above show the right facing. Both facings improved on peak and wrap diff for all 12. The sole step measures the center of opaque pixels in the lowest five rows. The largest horizontal crown step rose by 0.08 px for Faya and 0.15 px for Liliya. Both had smaller shoe steps and lower peak diffs.

On six original runs, applied horizontal shifts to the existing cels. The x shifts below mirror across facings. Both sets of hand-approved crops and their vertical offsets were preserved. Crown step uses the upper silhouette to distinguish body drift from the legs and arms. Remi and Shiloh retain 1 px of floor variance in the right facing. All other revised run rows measure zero.

| Fighter | Right-facing x shifts, px | Peak crown step, px | Peak adjacent diff |
| --- | --- | --- | --- |
| Inna | −3, 0, +2, 0, repeat | R 2.88 → 0.77 / L 3.13 → 0.45 | R 0.215 → 0.213 / L 0.192 → 0.184 |
| Mars | 0, −2, 0, −2, 0, −1, −1, 0 | R 5.28 → 5.04 / L 9.97 → 7.97 | R 0.168 → 0.167 / L 0.221 → 0.210 |
| Remi | 0, +1, 0, 0, +2, 0, 0, 0 | R 2.92 → 1.92 / L 8.33 → 6.33 | R 0.147 → 0.147 / L 0.215 → 0.215 |
| Shiloh | −1, −2, 0, 0, −2, −2, 0, +1 | R 2.41 → 1.98 / L 4.97 → 3.97 | R 0.156 → 0.146 / L 0.189 → 0.182 |
| Slavic | 0, +5, −1, 0, repeat | R 10.69 → 5.69 / L 10.31 → 5.42 | R 0.206 → 0.180 / L 0.204 → 0.179 |
| Vasily | 0, +5, +1, −1, −3, +4, +4, 0 | R 10.90 → 10.90 / L 8.32 → 2.60 | R 0.220 → 0.212 / L 0.196 → 0.175 |

The comparable roster score rose from **97.587 to 97.626**. `polish/rebuild.py --round 7` regenerated mirrored frame placements for the 12 in-between runs and added the new tiles below the existing atlas so every old crop kept its coordinates. The validator confirmed exact original alpha and a worst mean opaque RGB drift of 1.64/255 after q90 encoding. Rebuilt the 12 matching picker run previews at 768×1248. The worst mean opaque RGB drift in a reused preview row was 1.96/255. The six original duel WebPs remained byte-identical. Frame counts, timing and strike tips matched the inputs. Luna use was zero.

All 26 tests and the production build passed. Three local Playwright duels checked run assembly in the normal game for Roman, Yuriy, Grandpa ST, Vasily, Faya and Remi. Each duel included a landed jab. Chromium drew 4,144 frame references across the roster. The duels produced zero console errors, page errors or failed HTTP responses. Stopped Wrangler and restored the generated app bundles.

### Remaining motion issues

- The 12 revised runs still repeat the same leading leg. They need a credible passing pose to fully resolve the foot slide. Grandpa ST's last-to-first change in head angle and Yuriy's extension into cel 3 are still visible.
- Vasily's right-facing tuck-to-extension change still snaps. Ares and Kibitskiy Grandpa also show abrupt head and foot shifts in the authored runs. Review the supporting foot separately from the swinging leg before any further alignment.
- Grandma ST and Grandpa ST still pop in the jump arc. Abby's big-kick recovery and the landings for Alla S and Liliya remain the sharpest attack transitions carried over from round 06.

## Round 08 · 2026-12-01 23:24–23:32 PST

Measured all 29 fighters and both facings before and after. Scratch review includes 638 baseline GIFs at 2×, 29 baseline contact sheets with floor guides, 286 revised GIFs at 2×, 13 revised contact sheets and 52 paired jump GIFs at 1× and 2×. The roster review used ordered frames from the 2× GIFs and Chromium playback at native GIF size. The combined sheet shows the same 60 Hz simulation ticks before and after each edit. [Roster metrics](polish/review/round_08_metrics.txt) · [Contact sheet](polish/review/round_08.png)

Eased 13 jumps from guard through takeoff, tuck, unfold and landing. Each fighter's existing crouch supplies both grounded poses. Its head and upper body translate together, with the lift tapering to zero above the shoes. Small placement shifts on the three airborne cels ease the step between poses. Both grounded soles remain at y=203.

| Fighter | Crouch x shift and lift, px | Rise, tuck, unfold x/y shifts, px | Peak vertical step, px | Peak horizontal head step, px | Peak adjacent diff |
| --- | ---: | --- | ---: | ---: | ---: |
| Abby | −2, 9 | (0, +4), (+3, +11), (−1, +3) | 28 → 12 | 2.68 → 1.05 | 0.288 → 0.269 |
| Alla S | −1, 12 | (+1, +4), (+1, +11), (−5, +2) | 34 → 14 | 5.62 → 2.31 | 0.385 → 0.344 |
| Ally B | −4, 14 | (+1, +4), (+1, +8), (−1, −2) | 43 → 21 | 3.70 → 1.00 | 0.367 → 0.329 |
| Faya | −3, 14 | (0, +4), (+1, +7), (−3, −1) | 42 → 19 | 3.90 → 1.87 | 0.255 → 0.206 |
| Grandma KB | −5, 13 | (0, +2), (0, +14), (−5, +4) | 31 → 12 | 5.02 → 3.28 | 0.282 → 0.252 |
| Grandma ST | −4, 14 | (0, +4), (+3, +9), (−3, 0) | 52 → 29 | 6.61 → 3.85 | 0.292 → 0.281 |
| Grandpa ST | −5, 14 | (0, +4), (+1, +8), (−2, 0) | 47 → 24 | 4.19 → 2.19 | 0.279 → 0.227 |
| Liliya | −3, 14 | (−1, +4), (+3, +7), (−1, −5) | 44 → 22 | 2.86 → 0.93 | 0.296 → 0.233 |
| Matt | 0, 14 | (+3, +3), (+3, +14), (−5, +3) | 31 → 11 | 7.14 → 2.27 | 0.300 → 0.283 |
| Nora | 0, 11 | (+1, +4), (−2, +8), (0, +1) | 37 → 18 | 1.33 → 1.20 | 0.338 → 0.324 |
| Paul | −1, 14 | (+3, +4), (+5, +11), (−2, +2) | 36 → 14 | 6.38 → 1.26 | 0.306 → 0.256 |
| Roman | 0, 14 | (0, +2), (0, +14), (−5, +3) | 37 → 16 | 8.51 → 5.09 | 0.346 → 0.322 |
| Yuriy | −4, 13 | (0, +4), (+2, +8), (+1, −1) | 36 → 16 | 2.32 → 0.35 | 0.281 → 0.245 |

The table shows right-facing measurements. Positive x moves forward and positive y moves down. The vertical step tracks the top of the head in the center of the cel through six pose changes, including the transitions into and out of guard. It includes 60 Hz jump physics and the game's 1.25× sprite scale. Mean peak vertical step fell from **38.3 to 17.5 px**. Every edited jump improved in both facings at 30, 60 and 120 Hz. Mean peak pixel diff fell from **0.309 to 0.275** on the right, with an improvement for every edited jump on the left as well. The roster score held at **97.626** since the jump score measures floor error and excess diff ratios.

`polish/rebuild.py --round 8` packed the new crouches and their mirrors into the existing atlases and rebuilt the 13 matching picker jump rows at 768×1248. The validator confirmed original crop coordinates and alpha, unchanged attack timing and strike tips, and exact mirrored placements and silhouettes. At q90, the highest mean opaque RGB drift was 1.63/255 across the reused duel pixels, 4.15/255 in the translated head and upper-body region, and 1.86/255 in a reused picker row. Atlas size rose by at most 1.7%. Luna use was zero.

All 26 tests and the production build passed. Three local Playwright duels verified the five jump cels and canvas offsets for Grandma ST, Grandpa ST, Roman, Yuriy, Matt and Liliya. A jab landed in each duel. Chromium drew 4,144 frame references across the 29 fighters. The duels recorded zero console errors, page errors or failed HTTP responses. Wrangler stopped and the tracked app bundles match their pre-round versions.

### Remaining motion issues

- Grandma ST and Grandpa ST still have the largest revised takeoff steps at 29 px and 24 px. Their rise shoes reach the logical cell edge, so another downward crop shift would clip them. Liliya is next at 22 px.
- Grandpa ST, Yuriy and Roman still repeat the same leading leg in their runs. Vasily's right run and Ares's authored runs still switch sharply between tuck and extension. Check the supporting shoe against the head at the transition before adjusting either crop.
- Abby's big-kick landing still snaps into retraction. Alla S and Liliya also swing quickly from the extended landing into retraction. Their recovery can be revised independently of the active cels.
- Several of the 13 mirrored fail rows jump straight from standing to a low crouch. Their hold is visible in the 2× GIFs. A same-fighter settling pose would make that fall read more clearly.

## Round 09 · 2026-12-02 03:30–03:36 PST

Measured all 29 fighters in both facings. The baseline matches round 08. Reviewed the ordered GIF frames across the roster and played all 638 final row GIFs in Chromium at 512×416. Scratch reviews under `polish/tmp/round_09/` include 29 baseline contact sheets, 638 baseline GIFs, 13 revised contact sheets, 286 revised GIFs and 52 paired defeat comparisons at 1× and 2×. The combined sheet shows the first four defeat cels at the same game times before and after. [Roster metrics](polish/review/round_09_metrics.txt) · [Contact sheet](polish/review/round_09.png)

Thirteen fighters now bend and settle into defeat. The two new cels come from each fighter's own standing and seated poses. The upper 78 px, including the face, translate as one piece and the warp tapers to each pose's original shoes. The eight-cel row still plays at 9 fps during a KO. The results screen enters at cel 3 and still shows the original seated pose.

| Fighter | Max sole error, px | Peak crown y step, px | Peak head x step, px | Peak adjacent pixel diff |
| --- | ---: | ---: | ---: | ---: |
| Abby | 1 → 0 | 41 → 14 | 0.65 → 0.65 | 0.315 → 0.236 |
| Alla S | 1 → 0 | 48 → 16 | 2.63 → 1.00 | 0.406 → 0.334 |
| Ally B | 0 → 0 | 30 → 10 | 3.94 → 1.94 | 0.331 → 0.286 |
| Faya | 1 → 0 | 37 → 12 | 5.27 → 2.00 | 0.257 → 0.204 |
| Grandma KB | 2 → 0 | 34 → 11 | 3.74 → 1.74 | 0.254 → 0.186 |
| Grandma ST | 3 → 0 | 42 → 14 | 5.48 → 2.00 | 0.285 → 0.211 |
| Grandpa ST | 1 → 0 | 37 → 12 | 1.03 → 1.03 | 0.274 → 0.196 |
| Liliya | 2 → 0 | 39 → 13 | 8.88 → 3.00 | 0.360 → 0.285 |
| Matt | 1 → 0 | 42 → 14 | 4.08 → 2.08 | 0.273 → 0.223 |
| Nora | 0 → 0 | 36 → 12 | 1.22 → 1.22 | 0.339 → 0.282 |
| Paul | 1 → 0 | 34 → 12 | 1.42 → 1.42 | 0.279 → 0.235 |
| Roman | 2 → 0 | 55 → 18 | 3.57 → 1.57 | 0.335 → 0.290 |
| Yuriy | 2 → 0 | 37 → 12 | 4.37 → 2.37 | 0.311 → 0.255 |

The table shows right-facing logical-cell measurements. The other facing also improved on peak crown step and pixel diff for every edited fighter. In the right-facing rows, mean peak crown step fell from **39.4 to 13.1 px** and mean peak pixel diff fell from **0.309 to 0.248**. The roster score held at **97.626**. Its formula exempts defeat soles and scores excess diff ratios, so it does not capture the absolute improvements here.

`polish/rebuild.py --round 9` appended the new cels and their exact mirrored silhouettes and rebuilt the two defeat rows in each of the 13 matching 768×1248 picker previews. Verification confirmed original crop coordinates and alpha, rigid head translation, unchanged shoe alpha within each warp, and identical metadata for all other rows, including attack timing and strike tips. At q90, the highest mean opaque RGB drift was 1.60/255 in reused atlas pixels, 4.38/255 in a translated upper-body block and 1.86/255 in a reused preview row. Each duel WebP grew by at most 3.9%. Luna use was zero.

All 26 `npm test` cases and `npm run build` passed. Three local Wrangler duels tested Grandpa ST against Grandma ST, Roman against Yuriy, and Matt against Liliya. A controller jab triggered each KO. Chromium drew all four distinct defeat poses at the expected placement in both facings and decoded and drew all 4,144 roster frame references. The duels produced zero console errors, page errors or failed HTTP responses. Wrangler stopped and the generated app bundles were restored.

### Remaining motion issues

- Alla S, Roman and Ally B still have the sharpest changes between the bend and the seated pose. The knees and hands change together in that step. Among the authored defeat rows, Bella, Esty and Gracy have the highest adjacent diff spikes.
- Grandpa ST, Yuriy and Roman still repeat the same leading leg in their runs. Vasily's right run still snaps from tuck to extension. Kibitskiy Grandpa and Ares have the largest horizontal silhouette jumps in the run pass. Check their supporting shoe and head separately on each authored facing.
- Grandma ST and Grandpa ST still have the sharpest jump takeoffs. Abby's big-kick recovery and the landings for Alla S and Liliya still change pose abruptly.

## Round 10 · 2026-12-02 03:37–03:43 PST

The loop prompt labeled this invocation 2 of 12. The checkout already contained rounds 01 through 09, so this pass uses the next repository round number. The baseline matches round 09. Measured all 29 fighters and both facings before and after. Reviewed the ordered GIF frames across the roster and played all 638 baseline and all 638 final row GIFs in Chromium at 512×416. Scratch reviews under `polish/tmp/round_10/` include 29 baseline contact sheets, 13 revised contact sheets and 52 paired heavy-kick GIFs at 1× and 2×. The combined sheet shows the last active pose through guard. [Roster metrics](polish/review/round_10_metrics.txt) · [Contact sheet](polish/review/round_10.png)

Eased the upper body across the landing, retraction and crouch of 13 heavy kicks using each fighter's existing cels. The head and shoulders translate as a unit. The shift tapers to zero above the ankles, so every recovery sole stays at y=203 and each shoe keeps its original silhouette and position within its cel. The four recovery cels still occupy 70 ms each. Both active cels keep their placements, tips and timing. The guard remains the last cel.

| Fighter | Landing, retraction, crouch x/y shifts, px | Peak crown x step, px | Peak crown y step, px | Peak adjacent diff |
| --- | --- | ---: | ---: | ---: |
| Abby | (+25, +4), (−17, +8), (−12, −8) | 51.46 → 9.46 | 22 → 12 | 0.416 → 0.342 |
| Alla S | (+25, 0), (+20, +4), (−2, −4) | 23.02 → 7.36 | 7 → 3 | 0.445 → 0.310 |
| Ally B | (+21, −4), (+5, −4), (−7, −4) | 17.97 → 5.27 | 5 → 1 | 0.411 → 0.345 |
| Faya | (+22, −4), (+19, +8), (−10, −8) | 33.67 → 4.67 | 22 → 8 | 0.317 → 0.251 |
| Grandma KB | (+12, 0), (−5, −2), (−7, −2) | 13.67 → 3.33 | 2 → 2 | 0.305 → 0.260 |
| Grandma ST | (+25, 0), (−6, −4), (−12, −4) | 35.66 → 10.69 | 8 → 4 | 0.356 → 0.266 |
| Grandpa ST | (+25, 0), (−7, 0), (−12, −4) | 38.41 → 9.65 | 5 → 3 | 0.358 → 0.270 |
| Liliya | (+25, +4), (+25, +8), (−12, −8) | 44.60 → 7.60 | 20 → 12 | 0.429 → 0.329 |
| Matt | (+25, +4), (+25, 0), (−12, −4) | 47.41 → 10.41 | 7 → 4 | 0.366 → 0.251 |
| Nora | (+17, 0), (+25, +4), (−12, −8) | 39.41 → 8.53 | 16 → 8 | 0.423 → 0.313 |
| Paul | (+21, −4), (+17, −4), (−11, −8) | 36.92 → 9.46 | 11 → 4 | 0.341 → 0.274 |
| Roman | (+25, 0), (+15, 0), (−11, −8) | 33.09 → 7.09 | 9 → 4 | 0.383 → 0.307 |
| Yuriy | (+25, 0), (−12, −8), (−9, −4) | 46.90 → 9.90 | 7 → 1 | 0.365 → 0.287 |

The table shows the right facing. Positive x moves forward and positive y moves down. Peak measurements include the last strike through guard. Crown x uses the center of the opaque upper silhouette and crown y uses its top. Mean peak x step fell from **35.6 to 8.0 px** and mean peak pixel diff from **0.378 to 0.293**. Every fighter improved on both in both facings. The comparable roster score held at **97.626**. It scores excess diff ratios and includes airborne strike cels in the floor penalty.

`polish/rebuild.py --round 10` packed the recovery cels and their mirrors. Verification checked the original crop coordinates and alpha, rigid head translation, the original shoe alpha, and exact mirrored placement and silhouettes. At q90, the highest mean opaque RGB drift was 1.67/255 in the reused atlas area and 4.62/255 in a translated upper-body crop. Duel sheets grew by 5.1–8.0%. The staged 768×1248 picker previews matched the original bytes because heavy kick is outside the picker row set. Luna use was zero.

All 26 `npm test` cases and `npm run build` passed. Three local Wrangler duels verified that Alla S, Abby, Grandpa ST, Yuriy, Matt and Liliya each landed a heavy kick and drew all four recovery cels in the expected positions. Both facings were exercised. Chromium drew 4,144 frame references across all 29 fighters. The duels recorded zero console errors, page errors or failed HTTP responses. Wrangler stopped and the generated app bundles were restored.

### Remaining motion issues

- Abby and Ally B still fold the kicking leg abruptly from the landing extension into the tuck. Liliya still has a visible step from her near-extended retraction to the planted crouch. Those transitions have the three highest recovery diffs in this pass at 0.342, 0.345 and 0.329. They need a lower-leg in-between to ease the swing further.
- Yuriy, Roman and Grandpa ST still repeat the same leading leg in their runs. Vasily's right run snaps from tuck to extension. Ares and Kibitskiy Grandpa still have sharp authored run transitions. The direction changes must preserve their approved left and right crops.
- Grandma ST and Grandpa ST still have the sharpest jump takeoffs among the mirrored sheets. The knee and hand changes in Alla S, Roman and Ally B's defeat transitions remain visible at 2×.

## Round 11 · 2026-12-02 03:43–03:50 PST

This was invocation 3 of 12. The checkout contained ten completed rounds, so this entry uses the next repository round number. The baseline matches the end of round 10. Measured and reviewed all 29 fighters in both facings. Played all 638 baseline and all 638 final row GIFs in Chromium at 2× and inspected the ordered frames. Scratch review in `polish/tmp/round_11/` contains 29 baseline contact sheets, 15 revised contact sheets, 330 revised row GIFs, and 60 paired GIFs at 1× and 2×. The paired jump GIFs sample the 60 Hz game arc. [Roster metrics](polish/review/round_11_metrics.txt) · [Combined contact sheet](polish/review/round_11.png)

### Run alignment

Moved the existing run cels horizontally by up to 3 px for ten fighters. The left facing applies the opposite x shift to its approved direction-specific crop. The eight-cel order and 12 fps playback remain intact. Every sole still reaches y=203. Across the 20 directional rows, mean peak crown travel fell from **5.36 to 4.75 px** and mean peak pixel diff including the wrap fell from **0.201 to 0.199**. Mean centroid jitter fell from **1.79× to 1.43×**.

| Fighter | Right-facing x shifts, px | Peak crown step, px, R / L | Peak pixel diff, R / L |
| --- | --- | --- | --- |
| Ares | 0, +1, +1, 0, repeat | 10.42 → 9.42 / 12.10 → 11.10 | 0.243 → 0.239 / 0.251 → 0.246 |
| Elizabeth | 0, 0, 0, +1, 0, 0, 0, 0 | 4.25 → 4.25 / 1.21 → 0.85 | 0.186 → 0.182 / 0.200 → 0.200 |
| Esther | 0, 0, −1, −1, 0, 0, −1, 0 | 2.42 → 1.88 / 1.62 → 1.62 | 0.176 → 0.176 / 0.178 → 0.177 |
| Esty | 0, 0, 0, +1, +1, −1, 0, 0 | 2.10 → 1.37 / 1.40 → 1.12 | 0.193 → 0.189 / 0.151 → 0.151 |
| Kibitskiy Grandpa | −1, +3, 0, 0, −1, +1, +1, −1 | 13.09 → 13.09 / 9.09 → 7.09 | 0.273 → 0.272 / 0.234 → 0.224 |
| Harper | +1, 0, 0, 0, 0, +1, 0, −1 | 3.70 → 3.10 / 4.04 → 2.38 | 0.228 → 0.228 / 0.260 → 0.260 |
| Mars | 0, 0, 0, 0, 0, −1, −1, 0 | 5.04 → 5.04 / 7.97 → 7.97 | 0.167 → 0.167 / 0.210 → 0.210 |
| Phoebe | −1, −1, 0, −1, 0, 0, 0, +1 | 2.24 → 1.43 / 1.82 → 1.28 | 0.160 → 0.157 / 0.168 → 0.162 |
| Slavic | 0, +2, +1, +1, −1, +1, 0, 0 | 5.69 → 4.79 / 5.42 → 5.42 | 0.180 → 0.180 / 0.179 → 0.179 |
| Vasily | 0, +2, 0, −1, −1, +1, +1, 0 | 10.90 → 10.90 / 2.60 → 0.87 | 0.212 → 0.212 / 0.175 → 0.174 |

Harper and Slavic have smoother left-facing centroid changes even though their peak full-body centroid steps rose by 0.57 and 0.30 px, respectively. Mars's left-facing centroid jitter fell from 1.73× to 1.00×. Phoebe's wrap diff dropped from 0.140 to 0.127 on the right and 0.140 to 0.135 on the left. All ten duel WebPs retained their original bytes.

### Jump takeoff and landing

Eased the changes between crouch, rise, apex, and unfold using each fighter's existing cels. The head and upper body translate together. The shift tapers to zero above the shoe block and the apex keeps its original crop. Both grounded soles remain on y=203. Mean peak head-height step at cel changes fell from **22.8 to 15.4 px at 60 Hz**. Each jump also improved at 30 and 120 Hz, where the means fell from 39.8 to 33.0 px and 14.8 to 8.0 px, respectively.

| Fighter | Crouch, rise, unfold x/y shifts, px | Peak screen head-height step at 60 Hz, px | Peak pixel diff |
| --- | --- | --- | --- |
| Ally B | (0, 0), (0, +5), (0, +2) | 21 → 16 | 0.329 → 0.327 |
| Faya | (0, 0), (+1, +3), (0, +1) | 19 → 16 | 0.206 → 0.205 |
| Grandma ST | (−1, −5), (0, +8), (0, 0) | 29 → 13 | 0.281 → 0.281 |
| Grandpa ST | (−1, −3), (0, +6), (0, 0) | 24 → 14 | 0.227 → 0.218 |
| Liliya | (0, 0), (0, +6), (0, 0) | 21 → 18 | 0.233 → 0.228 |

The jump table shows right-facing measurements. Left-facing height steps matched and peak diffs agreed within 0.001. The comparable roster score rose from **97.626 to 97.630**. Its jump penalty uses floor error and diff ratios, so the separate height measurement captures the takeoff change.

`polish/rebuild.py --round 11` rebuilt the five jump atlases and their 768×1248 picker previews. The validator checked original coordinates and alpha, pixel-exact head and shoe alpha, and mirrored alpha silhouettes and placements. The highest mean opaque RGB drift at q90 was 0.83/255 in the reused duel pixels, 4.82/255 in a translated head and upper-body block, and 1.40/255 in a picker preview. The five duel WebPs grew by 2.1–4.4%. Attack metadata, frame counts, and gameplay code match the pre-round state. Luna use was zero.

All 26 tests and the production build passed. Four local Wrangler duels checked the run placements of Ares, Vasily, Kibitskiy Grandpa, and Phoebe and all five jump cels for Grandma ST, Grandpa ST, Faya, and Liliya. A controller jab landed in each duel. Chromium drew all 4,144 frame references across the 29 fighters and both facings. The duels recorded zero console errors, page errors, or failed HTTP responses. Wrangler stopped and the generated app bundles were restored.

### Remaining motion issues

- Kibitskiy Grandpa's right run still changes head angle and arm position abruptly at the wrap. Ares still jumps into the tucked run pose, and Vasily's right run still snaps when the front leg extends. Their approved crops limit what placement shifts can fix.
- Yuriy, Roman, and Grandpa ST still repeat the same leading leg. The wrap now reads more smoothly, but the repeated support pattern still looks like sliding at 2×.
- Liliya has the largest remaining height step of the five revised jumps at 18 px. Ally B's knee and arm changes account for the highest jump pixel diff in this group. The heavier kick recoveries for Abby, Ally B, and Liliya still have abrupt lower-leg changes.


## Round 12 · 2026-12-02 03:50–03:56 PST

This was invocation 4 of 12. The checkout contained 11 completed rounds, so this entry uses the next repository round number. The baseline matches the end of round 11. Measured and reviewed all 29 fighters in both facings. Played all 638 baseline and 638 final row GIFs in Chromium at 2×, checked their ordered frames, and compared the revised big punches side by side in both facings. Scratch review in `polish/tmp/round_12/` contains 29 baseline contact sheets, 13 revised contact sheets, 286 revised row GIFs, and 52 paired GIFs at 1× and 2×. [Roster metrics](polish/review/round_12_metrics.txt) · [Combined contact sheet](polish/review/round_12.png)

Thirteen fighters now retract from the big punch into guard through a pose already present in their own sheet. The old middle recovery cel put the arms down and shifted the chest backward before jumping back into guard. Each new cel uses a jab recovery or the original big-punch wind-up, aligned horizontally to ease the weight shift. Each recovery still uses three 80 ms cels. The strike keeps its 170 ms startup and 100 ms active window, with the original active placements and contact tips. All three recovery soles stay at y=203.

| Fighter | Retraction source and right-facing x shift | Peak recovery diff | Peak crown x step, px | Peak sole x step, px |
| --- | --- | ---: | ---: | ---: |
| Abby | Punch wind-up, −5 px | 0.425 → 0.273 | 35.68 → 15.63 | 19.94 → 13.03 |
| Alla S | Jab recovery, +4 px | 0.435 → 0.283 | 36.35 → 16.21 | 32.42 → 14.26 |
| Ally B | Jab recovery, +5 px | 0.471 → 0.330 | 45.21 → 18.09 | 25.47 → 13.76 |
| Faya | Jab recovery, +6 px | 0.335 → 0.237 | 39.91 → 16.68 | 37.20 → 21.81 |
| Grandma KB | Jab recovery, 0 px | 0.375 → 0.218 | 42.02 → 14.17 | 34.14 → 15.54 |
| Grandma ST | Jab recovery, +1 px | 0.369 → 0.199 | 35.99 → 13.49 | 23.36 → 6.49 |
| Grandpa ST | Jab recovery, 0 px | 0.351 → 0.226 | 43.08 → 17.44 | 21.22 → 14.56 |
| Liliya | Jab recovery, +2 px | 0.386 → 0.230 | 44.20 → 16.81 | 23.97 → 9.79 |
| Matt | Jab recovery, 0 px | 0.384 → 0.250 | 52.59 → 19.81 | 22.85 → 8.46 |
| Nora | Jab recovery, +5 px | 0.444 → 0.260 | 39.29 → 22.24 | 16.82 → 15.01 |
| Paul | Jab recovery, +6 px | 0.361 → 0.239 | 40.10 → 21.03 | 10.84 → 5.73 |
| Roman | Jab recovery, +3 px | 0.421 → 0.257 | 51.15 → 25.02 | 9.66 → 7.79 |
| Yuriy | Punch wind-up, −5 px | 0.387 → 0.262 | 44.51 → 17.39 | 19.88 → 16.16 |

The table shows the right facing. Positive x moves forward. The sole step tracks the mean opaque x position in the bottom five rows, where touchdown and switching which shoe supports the pose can both change the measurement. Across both facings, mean peak recovery diff fell from **0.396 to 0.251**, mean peak crown x step from **42.31 to 18.00 px**, and mean peak sole x step from **22.91 to 12.49 px**. Abby's peak vertical crown step rose from 3 to 7 px as she returns through the lower lunge. The roster score held at **97.630**, where motion penalties only count excess diff ratios.

`polish/rebuild.py --round 12` regenerated the left frame references from the right and reused the existing packed tiles. The duel WebPs and 768×1248 picker previews matched byte for byte in staging. Big punch is outside the picker row set. Verification checked mirrored alpha and placement, the single edited frame reference per facing, and the original timing, active tips, guard, and other rows. Luna use was zero.

All 26 tests and the production build passed. Three local Wrangler duels checked Alla S, Abby, Roman, Yuriy, Matt, and Liliya. All six landed a big punch and drew each of its three recovery cels at the expected offsets. Both facings were exercised. Chromium drew all 4,144 frame references across the roster. The duels recorded zero console errors, page errors, or failed HTTP responses. Wrangler stopped and the generated app bundles were restored.

### Remaining motion issues

- Ally B has the sharpest revised big-punch recovery at 0.330. The hair, forearm, and front leg still change together from the extension to the retraction. Roman and Nora still have the largest horizontal head steps in their revised recoveries.
- Yuriy, Roman, and Grandpa ST still repeat the same leading leg in their runs. Kibitskiy Grandpa, Ares, and Vasily still have sharp run pose changes. A different support pose is needed to improve the repeated stride, and the authored crops limit what alignment can fix.
- Abby and Ally B still fold the kicking leg quickly from full extension on landing, and Liliya's big-kick retraction still snaps into the crouch. Alla S, Roman, and Ally B still have an abrupt bend into the seated defeat pose.

## Round 13 · 2026-12-02 03:56–04:02 PST

This was invocation 5 of 12. The branch already contained 12 completed rounds, so this entry uses the next repository round number. The baseline table matches the end of round 12. Reviewed all 29 fighters in both facings using ordered contact sheets and played all 638 rows before and after at 2× in Chromium. Scratch review under `polish/tmp/round_13/` includes 29 baseline and 13 revised contact sheets, 286 revised row GIFs, and 52 paired light-kick GIFs at 1× and 2×. [Roster metrics](polish/review/round_13_metrics.txt) · [Combined contact sheet](polish/review/round_13.png)

Thirteen fighters now land their light kick in a weight-shifted stance before returning to guard. The previous sequence went from the raised knee directly to two copies of guard. The new landing cel comes from each fighter's own guard. Small horizontal adjustments on the preceding tuck distribute the upper-body travel across the recovery. The head and shoulders translate together, and the shift tapers above the ankles. The supporting shoe on the tuck and both shoes on the landing retain their source placement and silhouettes. The three recovery cels stay on y=203 in both facings and still occupy about 46.7 ms each. Startup remains 49 ms and the active boot and tip stay in their original positions for the 100 ms strike.

| Fighter | Tuck x, landing x/y shifts, px | Peak recovery diff | Peak crown x step, px |
| --- | ---: | ---: | ---: |
| Abby | +9, −18/0 | 0.429 → 0.298 | 40.44 → 18.00 |
| Alla S | 0, −12/+3 | 0.419 → 0.347 | 25.26 → 13.26 |
| Ally B | +15, −12/+3 | 0.479 → 0.355 | 45.11 → 18.42 |
| Faya | +3, −18/0 | 0.341 → 0.267 | 38.32 → 18.37 |
| Grandma KB | +9, −18/0 | 0.416 → 0.276 | 45.43 → 18.43 |
| Grandma ST | +9, −21/0 | 0.421 → 0.281 | 47.05 → 21.00 |
| Grandpa ST | +3, −18/0 | 0.358 → 0.267 | 37.81 → 18.90 |
| Liliya | +6, −21/0 | 0.405 → 0.300 | 45.23 → 21.00 |
| Matt | +6, −21/+3 | 0.372 → 0.272 | 45.24 → 21.00 |
| Nora | +12, −18/+3 | 0.447 → 0.305 | 43.76 → 18.00 |
| Paul | +9, −24/0 | 0.418 → 0.313 | 56.31 → 24.00 |
| Roman | −4, −21/0 | 0.399 → 0.345 | 36.27 → 21.57 |
| Yuriy | −10, −24/0 | 0.371 → 0.314 | 36.57 → 24.00 |

The table shows right-facing measures from the active strike through guard. Positive x moves toward the opponent and positive y moves down. Across both facings, mean peak diff fell from **0.406 to 0.303** and mean peak crown x step fell from **41.75 to 19.69 px**. Both measures improved for every edited fighter. The slight dip into landing increases the peak vertical crown step by 2 px for Alla S, Ally B, Matt, and Nora. The comparable roster score rose from **97.630 to 97.631**.

`polish/rebuild.py --round 13` packed the revised cels and their mirrors on one shelf per fighter. Verification checked original crop coordinates and alpha, exact mirrored silhouettes and placement, rigid head translation, shoe alpha, frame counts, timing, and active tips. At q90 the maximum mean opaque RGB drift was 1.24/255 in reused atlas pixels and 4.73/255 in the translated upper-body samples. WebPs grew by 0.7–3.9%. All 13 staged picker previews matched their original bytes because light kick is outside the picker row set. Luna use was zero.

All 26 tests and the production build passed. Three Wrangler duels verified that Alla S, Ally B, Grandma ST, Yuriy, Matt, and Liliya each landed a light kick and drew all three recovery cels at the expected offsets. Chromium drew all 4,144 frame references across the roster in both facings. The duels recorded zero console errors, page errors, or failed HTTP responses. The server was stopped and the app bundles were restored.

### Remaining motion issues

- Ally B and Alla S still snap into the first knee lift in the light kick. That startup transition measures 0.435 for each and lasts only about one 60 Hz tick per cel. Ally B, Alla S, and Roman still have the largest recovery diffs in this group, mainly as the kicking shoe comes down.
- Ally B, Alla S, and Roman still jump from the extended special punch straight to guard. The right-facing release-to-guard diffs measure 0.443, 0.375, and 0.362, respectively. The release cels have longer screen holds than the regular punch.
- Yuriy, Roman, and Grandpa ST still repeat the same leading leg in their runs. Kibitskiy Grandpa, Ares, and Vasily still have abrupt changes in their authored run poses. Abby, Ally B, and Liliya still have quick leg folds in the heavy-kick recovery.

## Round 14 · 2026-12-02 04:03–04:10 PST

This was invocation 6 of 12. The branch already contained 13 completed rounds, so this entry uses the next repository round number. Measured and reviewed all 29 fighters in both facings. Inspected their ordered frames and played all 638 rows before and after at 2× in Chromium. Scratch review under `polish/tmp/round_14/` includes 29 baseline and 13 revised contact sheets, 286 revised row GIFs, and 52 paired special-punch GIFs at 1× and 2×. [Roster metrics](polish/review/round_14_metrics.txt) · [Combined contact sheet](polish/review/round_14.png)

Smoothed the first special-punch recovery cel for 13 fighters. Nine use existing atlas tiles with horizontal alignment. Four use their own wind-up or guard with a rigid upper-body translation that tapers above the ankles. Each revised sole reaches y=203. The two startup cels, both active cels and their contact tips, and final guard keep their original placement. The game still charges for 850 ms and then draws four 135 ms cels during release. The frame counts, `strike` windows, and stored `ms` arrays match the baseline.

| Fighter | Recovery source and right-facing shift | Peak pixel diff | Peak head x step, px | Peak sole x step, px |
| --- | --- | ---: | ---: | ---: |
| Abby | Heavy-punch retraction, 0 px | 0.361 → 0.273 | 24.40 → 15.63 | 16.23 → 10.81 |
| Alla S | Heavy-punch wind-up, upper body −10 px | 0.376 → 0.337 | 24.90 → 17.30 | 25.02 → 13.11 |
| Ally B | Heavy-punch retraction, +3 px | 0.443 → 0.376 | 30.33 → 18.37 | 17.51 → 11.60 |
| Faya | Heavy-punch retraction, +1 px | 0.263 → 0.230 | 26.79 → 14.26 | 35.91 → 15.09 |
| Grandma KB | Heavy-punch retraction, +4 px | 0.307 → 0.253 | 24.49 → 14.32 | 19.88 → 10.22 |
| Grandma ST | Late jab, 0 px | 0.270 → 0.264 | 21.39 → 18.28 | 12.63 → 12.45 |
| Grandpa ST | Heavy-punch retraction, −1 px | 0.314 → 0.220 | 33.62 → 15.19 | 14.87 → 13.56 |
| Liliya | Original follow-through, −3 px | 0.304 → 0.277 | 26.93 → 23.93 | 13.13 → 15.91 |
| Matt | Heavy-punch retraction, +4 px | 0.319 → 0.289 | 33.32 → 23.81 | 14.48 → 12.46 |
| Nora | Guard, upper body +20 px | 0.345 → 0.306 | 25.70 → 20.00 | 11.37 → 7.21 |
| Paul | Heavy-punch retraction, +1 px | 0.311 → 0.230 | 31.33 → 13.97 | 9.14 → 6.73 |
| Roman | Guard, upper body +18 px | 0.362 → 0.285 | 33.74 → 18.00 | 11.95 → 8.86 |
| Yuriy | Guard, upper body +20 px | 0.314 → 0.271 | 30.19 → 20.00 | 7.82 → 11.99 |

The table measures the right facing from the last active cel through guard. Positive x moves toward the opponent. Sole x measures the mean opaque x in the bottom five rows. Across both facings, mean peak pixel diff fell from **0.330 to 0.278**, mean peak head x step from **28.24 to 17.93 px**, and mean peak sole x step from **16.15 to 11.54 px**. Liliya and Yuriy have a larger peak sole step. Nora's largest vertical head step rose from 4 to 7 px. The roster score held at **97.631**. Its diff-spike penalty starts above a 2× ratio.

`polish/rebuild.py --round 14` regenerated the left references from the right. Verification checked mirrored silhouettes and placements, exact alpha and original atlas coordinates, and rigid head and shoe blocks for the four warped poses. Nine duel WebPs matched byte for byte. The other four grew by 0.66–1.98%. At q90, the highest mean opaque RGB drift was 1.11/255 across reused tiles and 2.53/255 in a new cel. The 13 staged 768×1248 picker previews matched the original bytes because the special is outside the picker row set. Luna use was zero.

All 26 unit tests and the production build passed. Three local Wrangler duels tested Alla S against Ally B, Roman against Yuriy, and Matt against Liliya. Each controller triggered its fighter's special effect. Chromium drew both startup cels and all four release cels in order at the expected offsets, and drew 4,144 frame references across the roster. The duels recorded zero console errors, page errors, or failed HTTP responses. Wrangler stopped and the generated app bundles were restored.

### Remaining motion issues

- Ally B and Alla S still have the sharpest special-punch recoveries at 0.376 and 0.337, mainly when the front arm folds. The first jump into Ally B's special strike still measures about 0.418. Liliya's and Matt's horizontal head changes remain the largest in the revised recoveries.
- Yuriy, Roman, and Grandpa ST still repeat the same leading leg in their runs. Kibitskiy Grandpa's right wrap changes his head and arm angle abruptly. Ares and Vasily still snap into and out of their authored tuck poses.
- Abby, Ally B, and Liliya still fold the kicking leg sharply in heavy-kick recovery. In the light kick, Ally B and Alla S still snap into the first knee lift. Alla S, Roman, and Ally B still bend abruptly into the seated defeat pose.

## Round 15 · 2026-12-02 04:10–04:18 PST

This was invocation 7 of 12. The branch had 14 completed rounds, so this entry uses the next repository round number. The baseline matches the end of round 14. Measured all 29 fighters and inspected the ordered frames in both facings. Played all 638 rows before and after at 2× in Chromium. Scratch review under `polish/tmp/round_15/` contains 29 baseline and 13 revised contact sheets, 286 revised row GIFs, and 52 paired heavy-kick GIFs played at 1× and 2×. [Roster metrics](polish/review/round_15_metrics.txt) · [Combined contact sheet](polish/review/round_15.png)

Smoothed the dip, knee lift, and takeoff of the heavy kick for 13 fighters. The old wind-up lunged forward in the dip, pulled sharply back as the knee came up, and lurched forward on takeoff. The revised cels translate the head and shoulders together and taper through the legs above the ankles. Nine fighters use their own light-kick knee lift. Grandma ST's replacement removes an early leg extension that interrupted the wind-up. The grounded dip and lift still reach y=203, and takeoff retains its previous height. The first guard, two active poses with their contact tips, recovery, and frame counts retain their metadata. The four startup cels still span 190 ms and the active window lasts 120 ms.

| Fighter | Knee-lift source | Peak pixel diff | Peak head x step, px | Peak head y step, px |
| --- | --- | ---: | ---: | ---: |
| Abby | Light kick | 0.478 → 0.305 | 63.11 → 13.35 | 23 → 10 |
| Alla S | Heavy kick | 0.444 → 0.301 | 28.12 → 4.18 | 23 → 10 |
| Ally B | Light kick | 0.522 → 0.315 | 62.70 → 13.55 | 28 → 14 |
| Faya | Light kick | 0.397 → 0.347 | 64.78 → 42.37 | 21 → 10 |
| Grandma KB | Heavy kick | 0.421 → 0.241 | 52.24 → 10.30 | 19 → 10 |
| Grandma ST | Light kick | 0.429 → 0.288 | 81.16 → 27.39 | 31 → 23 |
| Grandpa ST | Heavy kick | 0.414 → 0.283 | 58.56 → 16.56 | 29 → 21 |
| Liliya | Light kick | 0.455 → 0.289 | 64.15 → 15.73 | 25 → 12 |
| Matt | Light kick | 0.407 → 0.264 | 80.25 → 16.78 | 21 → 10 |
| Nora | Heavy kick | 0.460 → 0.337 | 54.40 → 13.69 | 22 → 14 |
| Paul | Light kick | 0.423 → 0.370 | 78.89 → 51.06 | 23 → 15 |
| Roman | Light kick | 0.423 → 0.302 | 61.51 → 10.43 | 18 → 11 |
| Yuriy | Light kick | 0.433 → 0.290 | 67.92 → 18.53 | 23 → 13 |

The table measures the right facing from guard through the first active cel. Across both facings, mean peak pixel diff fell from **0.439 to 0.302**, mean peak horizontal head step from **62.91 to 19.53 px**, and mean peak vertical head step from **23.54 to 13.31 px**. All three measures improved for every fighter in both facings. The roster score held at **97.631**. Its heavy-kick floor penalty includes the airborne strike, and its diff-spike penalty starts above a 2× ratio.

`polish/rebuild.py --round 15` packed the revised cels and generated left references from the right. Verification checked mirrored alpha and placement, original tile coordinates and alpha, rigid head translation before encoding, source shoe blocks, frame counts, timing, and active tips. The WebPs grew by 3.79–5.92%. The highest mean opaque RGB drift at q90 was 1.48/255 in reused atlas pixels and 2.67/255 in an edited cel. Heavy kick is outside the picker row set, and all 13 staged 768×1248 previews matched their original bytes. Luna use was zero.

All 26 tests and the production build passed. Local Wrangler duels checked Alla S against Ally B, Grandma ST against Yuriy, and Matt against Liliya. Each fighter landed a heavy kick and drew all four startup cels in order at the expected offsets. Chromium drew 4,144 frame references across the roster, with zero console errors, page errors, or failed HTTP responses in the duels. Wrangler stopped and the generated app bundles were restored.

### Remaining motion issues

- Paul and Faya still lean back sharply into the first active heavy-kick pose. Their largest horizontal head steps are 51 and 42 px. Grandma ST and Grandpa ST still have the largest vertical steps during the wind-up at 23 and 21 px. Abby, Ally B, and Liliya still fold the kicking leg sharply after landing.
- Yuriy, Roman, and Grandpa ST still repeat the same leading leg in their runs. Kibitskiy Grandpa's right wrap and the tucks in Ares's and Vasily's runs still have abrupt changes in their approved poses.
- Ally B and Alla S still have a sharp first knee lift in the light kick. Alla S, Roman, and Ally B still bend abruptly into the seated defeat pose. Elizabeth and Esty have a particularly sharp final drop in their authored defeat rows.

## Round 16 · 2026-12-02 04:18–04:28 PST

This was invocation 8 of 12. The checkout already had 15 completed rounds, so this entry uses the next repository round number. The baseline matches the end of round 15. Measured all 29 fighters, inspected their ordered frames, and played all 638 directional row GIFs at 2× in Chromium before and after the edits. The scratch folder `polish/tmp/round_16/` contains 29 baseline contact sheets, 13 revised contact sheets, and 40 before-and-after comparisons at each of 1× and 2×. The GIF exporter now uses a 20 ms minimum delay because Chromium plays a 10 ms GIF cel at 100 ms. It takes the extra time out of longer holds to keep the loop duration. The 49 ms light-kick wind-up consequently takes 60 ms in the review GIF. Game timing is unchanged. [Roster metrics](polish/review/round_16_metrics.txt) · [Combined contact sheet](polish/review/round_16.png)

### Light-kick lift and extension

Realigned the two existing wind-up cels for 13 fighters. The head and shoulders translate together as the weight shifts onto the supporting heel. The heel spans at most **0.77 px** horizontally from knee lift to contact. Each edited sole reaches y=203, and the original active pose and tip are retained. Across both facings, mean peak adjacent pixel diff fell from **0.379 to 0.305**, mean peak horizontal head step from **36.24 to 19.44 px**, and mean support-heel span from **4.53 to 0.42 px**. Heel measurements start with the single-support pose. The head and pixel measurements start from guard.

| Fighter | Peak pixel diff | Peak head x step, px | Support-heel span, px |
| --- | ---: | ---: | ---: |
| Abby | 0.377 → 0.324 | 26.35 → 16.35 | 7.24 → 0.24 |
| Alla S | 0.435 → 0.322 | 32.11 → 12.20 | 2.95 → 0.45 |
| Ally B | 0.436 → 0.344 | 31.88 → 16.46 | 3.85 → 0.35 |
| Faya | 0.323 → 0.288 | 40.55 → 24.55 | 1.94 → 0.45 |
| Grandma KB | 0.370 → 0.284 | 35.82 → 18.25 | 7.57 → 0.44 |
| Grandma ST | 0.374 → 0.285 | 42.78 → 19.83 | 5.88 → 0.34 |
| Grandpa ST | 0.324 → 0.253 | 32.88 → 21.74 | 2.63 → 0.37 |
| Liliya | 0.391 → 0.320 | 39.90 → 18.96 | 10.81 → 0.19 |
| Matt | 0.344 → 0.282 | 35.38 → 20.14 | 1.47 → 0.47 |
| Nora | 0.410 → 0.328 | 35.53 → 15.61 | 7.79 → 0.50 |
| Paul | 0.390 → 0.295 | 48.35 → 23.74 | 3.61 → 0.39 |
| Roman | 0.396 → 0.336 | 35.65 → 21.08 | 1.65 → 0.76 |
| Yuriy | 0.354 → 0.308 | 33.98 → 23.80 | 1.47 → 0.54 |

### Heavy-kick takeoff and recovery

Faya and Paul lean back before leaving the floor, so the tilt into the first strike pose takes place across more of the wind-up. The soles in those edited poses keep their source placements. Abby, Ally B, Grandpa ST, and Yuriy pass through their own lower extension before bringing the kicking leg to the floor. Liliya now passes through a tuck before planting both shoes. Abby, Grandpa ST, and Liliya also have small changes to their upper-body alignment in the landing crouch. The edited recovery soles remain at y=203.

| Fighter | Phase | Peak pixel diff | Peak head x step, px |
| --- | --- | ---: | ---: |
| Abby | Recovery | 0.342 → 0.327 | 9.46 → 5.48 |
| Ally B | Recovery | 0.345 → 0.338 | 2.41 → 2.41 |
| Faya | Wind-up | 0.347 → 0.290 | 42.37 → 22.23 |
| Grandpa ST | Recovery | 0.271 → 0.255 | 9.65 → 8.29 |
| Liliya | Recovery | 0.329 → 0.288 | 7.60 → 5.49 |
| Paul | Wind-up | 0.370 → 0.306 | 51.06 → 28.12 |
| Yuriy | Recovery | 0.287 → 0.261 | 9.90 → 9.04 |

The tables show right-facing measurements. Peak pixel diffs improved in both facings for all edited rows. The comparable roster score held at **97.631/100**. Most of these changes sit below its 2× diff-spike threshold.

`polish/rebuild.py --round 16` packed the revised cels and their mirrors. Verification checked mirrored alpha and placement, the original crop coordinates and alpha, pixel-exact head and shoe translations before encoding, and the original frame counts, guard cels, strike windows, active tips, and `ms` arrays. At q90, mean opaque RGB drift was at most 1.10/255 in reused atlas pixels and 2.61/255 in a revised cel. The duel WebPs grew by 3.17–8.37%. Both kicks are outside the picker row set, and the 13 staged picker previews matched the original bytes. Luna use was zero.

All 26 tests and the production build passed. Four local Wrangler duels checked Abby, Ally B, Alla S, Yuriy, Faya, Paul, Matt, and Liliya. Each fighter landed both kicks. The browser drew their active cels and every edited heavy-kick cel for the tested fighters at the expected offsets. The live capture missed one of the two roughly 16 ms light-kick cels on Alla S and on Matt. The separate canvas check drew all 4,144 roster frame references in both facings. The four duels recorded zero console errors, page errors, or failed HTTP responses. Wrangler stopped and the generated app bundles were restored.

### Remaining motion issues

- Ally B still has the highest revised light-kick wind-up diff at 0.344 and the sharpest heavy-kick recovery at 0.338. The arms fold inward during retraction and open again on touchdown. Abby shows a smaller version of that arm change. Faya, Paul, and Yuriy still have a head step of about 24 px as the light kick leans into contact.
- Yuriy, Roman, and Grandpa ST still repeat the same leading leg in their runs. Kibitskiy Grandpa's right-facing wrap changes his head and arm angle abruptly. Ares and Vasily still snap into and out of their authored tucks.
- Alla S, Roman, and Ally B still bend abruptly into the seated defeat pose. Elizabeth and Esty have a sharp last drop in their authored defeat rows. Grandma ST and Grandpa ST still have large vertical changes in the heavy-kick wind-up.

## Directional regeneration · Round 01 · 2026-12-02

Inspected **all 174 right-facing idle cels from 29 fighters** at 2× nearest-neighbor, with run 0 and jab 0 beside each loop. The duel atlases match the `58040b6` baseline. Measured all 11 animation rows in both facings. [Marked 2× idle and run sheet](polish/review/regen/before_sheet.png) · [Idle and run measurements](polish/review/regen/idle_before.csv) · [Head-size report](polish/review/headsize_before.md) · [Chart](polish/review/headsize_before.png) · [Checked head boxes](polish/review/headsize_before_boxes.png)

The biggest problems are visible at play scale. Remi loses the front hand, Inna has two strips of midriff, Elizabeth carries a ghost arm, and Harper's broken sash reads like an extra hand. Several otherwise readable idles still carry the run arm swing or a three-quarter head. All 29 are **B**. A uniform scale preserves those defects.

- All 174 idles reach y=203, with **156 cels** showing a **1–6 px** difference between the two sole heights. Esther and Vasily have the 6 px gaps. All 174 left counterparts match the flipped right geometry and alpha. These checks use the last row with at least three pixels at alpha ≥128 and compare the two substantial components in the bottom 26 rows for the shoe spread.
- All 29 have less dark outline coverage in idle than in run, by a median **4.1 percentage points**. Ally S drops from **79% to 60%**. Median soft alpha across fighters is **4.0%** in idle and **0%** in run. Esther has up to **24 detached pixels**, Inna **16**, and Elizabeth **6**. Components use alpha ≥128 with 8-neighbor connectivity. Outline coverage is the share of boundary pixels with luma below 70. Soft alpha counts alpha 1–254 among pixels with positive alpha.
- Idle palette distance is higher than run for all 29, by a median **0.056** on a 0–1 scale. The CSV measures Hellinger distance from the fighter's pooled run palette using 32-value RGB bins. It also records pixels changed by a one-pixel alpha close/open divided by the boundary length. Waist cuts can create straight edges that score smooth. The visible defect decides the verdict.

### Head size and height

The neutral roster median is **85 px head height and 189 px figure height**. Neutral heads span **71–107 px**. Remi's high bun counts in the silhouette. In the right-facing run rows, Remi's median reaches **118 px** and Mars's reaches **110 px**. Some defeat art enlarges the head. It stays in the measurements and outside the neutral benchmark.

Use **84 px** as the shared comparison target, 1 px from the roster median, with starting points of **82 px** for adults and grandparents, **84 px** for older kids and **86 px** for younger kids. Aim for **72–96 px**, expect **68–100 px** across difficult poses, and use **59–109 px** as the whole-pixel hard band. The 189 px figure median puts adults around **189–203 px** within the cell, with children around **132–170 px** in age order. A shorter figure with a similarly sized head keeps the youngest fighters visually distinct.

The updated local brief in `polish/SOL_REGEN_PROMPT.md` assigns height and head normalization to `polish/normalize_heights.py` on `art/height-normalize`. The bands above are audit benchmarks. For idle generation, use the current run scale and the fighter-specific ratios below. Review idle 0 beside jab 0 before accepting the pose. Run and guard already differ by **24 px for Mars**, **17 px for Esther**, and **16 px for Remi**. Inspect those handoffs with the measured boxes visible.

As a sizing projection, scaling Ares to 81% would put the neutral head and figure near **77 / 159 px**. Elizabeth at 86% would put them near **74 / 163 px**, while some heavy-kick and defeat cels would be near **56 and 116 px**. Grandma KB's pointing punch has a checked 55 px head in the source. Mars, Grandpa KB and Vasily also have visually confirmed oversized defeat cels. These poses need individual review during normalization because a single scale preserves their relative sizes. The scale projections were calculated from the original art and metadata.

Grandparent roles come from the roster. The other age labels are visual and approximate, informed by the tiers in the updated brief. Esther is grouped with adults. Ally B and Esty are provisional older kids. Vasily reads as an adult in the art and has a tentative shorter tier in the brief. HUD faces, win portraits, and picker portraits are separate assets. The animated picker uses its own action atlas. Duel ratios apply to the duel sheets. The rendered size differences can be checked separately if the preview atlas is rebuilt later.

### Ranked fixes

B calls for a new idle of this fighter in profile, with both arms drawn. Run values are right-facing medians in source pixels. Jab values give the checked head height of the first guard cel. Start with Remi, Inna, Elizabeth and Harper.

| Rank | Fighter | Plan | Run head / figure | Jab 0 head, px | Visible issue |
| ---: | --- | :---: | ---: | ---: | --- |
| 1 | Remi | B | 118 / 200 (59%) | 102 | Front hand disappears into a clipped sleeve. A straight cut truncates the rear hand and snaps through the blouse under both arms. |
| 2 | Inna | B | 80 / 180 (44%) | 81 | Two strips of exposed midriff are separated by a hard seam. A stray dark square and orange hand pixels sit at hip level. |
| 3 | Elizabeth | B | 97 / 200 (48%) | 85 | A horizontal ghost of the original rear arm survives under the ponytail. A dark isolated sliver hangs below the lead fist. |
| 4 | Harper | B | 95 / 200 (48%) | 87 | The sash breaks into two sideways strips beneath the hands. The forward waist strip reads like an extra hand. |
| 5 | Ares | B | 103.5 / 200 (52%) | 95 | Skin-colored fragments protrude from both sides of the shirt at the same height. The ear and both eyes carry a three-quarter turn. |
| 6 | Yuriy | B | 93 / 184 (51%) | 92 | A second skin-colored hand shape sticks out below the real rear arm. The shoulder has a square splice and the lead cuff has a red fringe. |
| 7 | Slavic | B | 86.5 / 179 (48%) | 86 | A box-shaped hole under the swinging rear arm leaves a shelf of old sweatshirt. The drawstring edge breaks into dark pixels. |
| 8 | Mars | B | 110 / 200 (55%) | 86 | A second orange hand protrudes under the near arm. Both eyes are visible and the old guard legs retain different sole heights. |
| 9 | Phoebe | B | 94 / 200 (47%) | 85 | An extra red sleeve bar sticks out below the lead fist. The hoodie has two hems and the far eye reads at three-quarter. |
| 10 | Gracie | B | 89.5 / 200 (45%) | 87 | The sweater has a doubled lower band with cutoff hair or hand-colored fragments on both sides. The rear shoe rides above the lead sole. |
| 11 | Grandpa ST | B | 91.5 / 187 (49%) | 80 | Rectangular bites under both jacket sleeves make the arms look cut at the splice. The rear fist swings well behind the jacket. |
| 12 | Grandma ST | B | 80.5 / 188 (43%) | 74 | The underside of the lead sleeve ends in a flat ledge and a dangling diagonal. The rear arm swings back with a second notch beneath it. |
| 13 | Paul | B | 85 / 186 (46%) | 81 | The lead forearm has a square cut and a dangling corner. A dark line protrudes below the backpack as the rear fist swings back. |
| 14 | Faya | B | 71 / 188 (38%) | 66 | A square bite cuts into the rear hand and wrist. Green and brown stair-steps show along the windblown hair ends. |
| 15 | Esther | B | 95 / 200 (48%) | 78 | Isolated dark pixels hang below the hair and rear cuff. Layered jacket and belt shapes break across the hips, and the rear shoe is high. |
| 16 | Bella | B | 100 / 200 (50%) | 88 | An orange sliver bridges the square chest and the forward fist. The two-eye smile and tucked rear arm still read like a run. |
| 17 | Ally B | B | 81 / 186.5 (43%) | 66 | The lead sleeve has a flat, squared underside where it meets the waist. Both eyes and the rear running arm remain visible. |
| 18 | Ally S | B | 73.5 / 185.5 (40%) | 70 | The rear hand breaks into squared fingers. The waistband steps at the front and both eyes remain visible. |
| 19 | Esty | B | 96 / 200 (48%) | 80 | Coat folds and belt hardware repeat across a horizontal seam. Both hands read, with two eyes and a square coat front. |
| 20 | Shiloh | B | 104 / 200 (52%) | 95 | The lead cuff has a clipped flat edge and the skirt edge steps near the hip. The far eye is still a thin visible sliver. |
| 21 | Abby | B | 80 / 185 (43%) | 78 | A dark strip interrupts the shirt at the lead hip. The back fist trails and the face remains clearly three-quarter. |
| 22 | Nora | B | 84 / 188.5 (45%) | 87 | A duplicate light shirt wedge sticks out under the lead elbow. Fine fringe follows the hair and the lifted lead sole is visible. |
| 23 | Grandma KB | B | 74 / 188.5 (39%) | 61 | A golden cuff or sweater tab protrudes at the forward hem. A flat section of sleeve and the trailing fist retain the running pose. |
| 24 | Grandpa KB | B | 103 / 200 (52%) | 88 | A doubled dark-blue fold wraps across the waist. Both hands read, with the rear fist held back and the far eye visible. |
| 25 | Roman | B | 79 / 186.5 (42%) | 72 | The back sleeve starts with a straight shoulder ledge and the lower front hem ends in a square step. The rear fist remains in a running swing. |
| 26 | Em | B | 86 / 200 (43%) | 83 | Both hands survive, but the rear fist trails into a jagged hair and shirt join. The face and upper chest still show a three-quarter turn. |
| 27 | Matt | B | 83 / 186.5 (45%) | 74 | Both hands read. The black wedge under the lead arm and the flat shoulder transition stand out against the plaid at 2×. |
| 28 | Liliya | B | 74.5 / 185.5 (40%) | 70 | Small jagged tips remain where the loose hair and rear sleeve meet. The rear fist hangs low and the far eye stays visible. |
| 29 | Vasily | B | 95 / 200 (48%) | 83 | The near sleeve ends in a flat step and carries a small dark-orange lip below the fist. The rear shoe sits higher and the torso stays square. |

Luna calls were **zero**. The audit added measurements and review images. All **33** tests passed, including 108 px spacing coverage. The production build passed in a scratch copy using the same source and dependencies. The next round starts with the first generation batch.

## Directional regeneration · Round 02 · 2026-12-02

Regenerated the four highest-ranked idles with Luna using each fighter’s own run 0, run 3 and jab 0 at 4× on cyan. Remi’s two hands now read through the loop. Inna has one continuous midriff and grounded shoes. Elizabeth’s ponytail and arms are distinct, and Harper’s sash stays intact under both fists. I checked all **48 new frame references** at 2× across both facings, compared each stance with its run at 1× and 2×, and reviewed the idle-to-jab strips. [Round 02 review images and GIFs](polish/review/regen/round_02/) · [Luna prompts](polish/review/regen/round_02/luna_prompts.md) · [Selected raw PNGs](polish/review/regen/raw/)

| Fighter | Idle head h × w, px | Idle head / figure | Source run head / figure | Jab 0 head, px | WebP size |
| --- | ---: | ---: | ---: | ---: | ---: |
| Remi | 106.5 × 97.5 | 106.5 / 199.5 (53.4%) | 118 / 200 (59.0%) | 102 | 1.188× |
| Inna | 79.5 × 84.5 | 79.5 / 197.5 (40.3%) | 80 / 180 (44.4%) | 81 | 1.148× |
| Elizabeth | 83.5 × 91.5 | 83.5 / 189.5 (44.1%) | 97 / 200 (48.5%) | 85 | 1.190× |
| Harper | 89.5 × 91 | 89.5 / 199.5 (44.9%) | 95 / 200 (47.5%) | 87 | 1.207× |

The table uses right-facing idle and pre-encode run medians. Jab 0 uses the checked source landmark. Inna’s standing head matches the run in absolute pixels and the running posture sits 18 px lower than idle 0. Remi and Elizabeth retain the largest run-to-idle head differences, at 11.5 and 13.5 px. Their idle heads are within 5 px of jab 0. All four idle start poses match their jab’s figure height and baseline in both facings, with foot-span centers within 0.5 px. The existing guard turns toward the camera and opens the stance. The handoff strips show that turn. The neutral roster median is still **85 px**. The report covers 4,144 frame references. I manually rechecked Inna’s left run 3 and 7 and heavy kick 5 after their landmark fits fell below the confidence threshold. [After measurements](polish/review/headsize_after.md) · [Chart](polish/review/headsize_after.png) · [Head boxes](polish/review/headsize_after_boxes.png)

The first Elizabeth candidate lost the dark print on the shirt. The selected second candidate retains it on the sleeve and bodice. Luna reported a failed export on Harper’s first image and generated the saved replacement within the same CLI session. Five CLI sessions yielded five candidate PNGs. The four selected originals are 1254 × 1254 px.

The builder keys the cyan border and enclosed gaps, maps opaque colors to the fighter’s run-and-guard palette, and anchors the whole pose at its original idle 0 height. The six-cel loop alternates two samples of that whole pose one pixel apart at the crown. All new frames have binary alpha, zero detached pixels, and both soles at y=203. Right-facing median edge roughness dropped from 0.248 to 0.173 for Remi, 0.228 to 0.147 for Inna, 0.183 to 0.152 for Elizabeth and 0.177 to 0.147 for Harper. The run-palette histogram distances rose by 0.09–0.13 as the new silhouettes changed the proportions of outline, skin, hair and clothing. [Per-frame idle measurements](polish/review/regen/round_02/idle_metrics.csv)

`py polish/regen/build.py remi inna elizabeth harper` reproduced all eight atlas files byte for byte from `58040b6` and the selected PNGs. All other row metadata, including original crop locations, strike windows, tips and `ms`, matched the source. The non-idle alpha matched exactly. Idle pixels were flipped exactly before WebP encoding, and mirror placement and alpha match exactly in the files. Lossy encoding introduced mean opaque RGB errors of up to 3.03/255 in a retained tile and 3.72/255 between mirrored idle tiles. The duel WebPs together grew from 14,590,016 to 14,937,966 bytes, or 2.4%.

All 33 Node tests passed, including every normal reaching from 108 px. The production build passed in a scratch copy with the same source and dependencies. Three localhost Playwright duels exercised Remi against Inna, Harper against Inna, and Elizabeth against Remi. Both fighters in each duel landed a jab from 108 px with zero console or page errors. The isolated local server returned the installed asset bytes before and after the duels. [Remi and Inna](polish/review/regen/round_02/duel_remi_inna.png) · [Harper and Inna](polish/review/regen/round_02/duel_harper_inna.png) · [Elizabeth and Remi](polish/review/regen/round_02/duel_elizabeth_remi.png)

Twenty-five idles remain. The next four in the audit are Ares, Yuriy, Slavic and Mars. Roster-wide height and head normalization remains a separate pass.

## Directional regeneration · Round 03 · 2026-12-02

Rechecked all 174 right-facing idles at 2× and all 48 Round 02 idles across both facings. Remi, Inna, Elizabeth and Harper each retain two complete arms and readable hands. Replaced 14 idle rows with Luna art, including Ares, Mars and Phoebe. I reviewed 168 new cel references at 2× across both facings and compared each new stance with its run at 1× and 2× and with the original jab handoff. [Round 03 strips, GIFs and duel screenshots](polish/review/regen/round_03/)

Seven Luna calls used each fighter’s own run 0, run 3 and jab 0 at 4× on cyan. The first kids’ batch used a sleeveless top for Mars and showed Phoebe’s far eye. The first Esther, Ally B, Esty and Ally S batch showed two eyes on each fighter. Grandpa K’s first pose also showed the far eye. The selected retries read in profile and keep the clothing details and both fists. The selected raw quadrants retain their source pixels, and Grandpa’s single-pose PNG is byte-identical to the Luna output. [Prompts and decisions](polish/review/regen/round_03/luna_prompts.md) · [Selected raw PNGs](polish/review/regen/raw/)

The builder keys cyan and enclosed gaps, maps the pose to its own run and guard palette, and uses a fractional whole-pose tilt where needed to level the shoes before downsampling. All new start cels preserve the original figure height. An alternate whole-pose sample sits 1 px lower at the crown. Each new cel has two soles on y=203, binary alpha and one connected silhouette. The idle-to-jab foot-span center moves at most 0.5 px in either facing. The handoff still includes the guard’s turn toward camera and shows a head-size step for the adults with smaller idle heads. Nine of the 14 right/left median edge-roughness measurements improved. [Before and after idle metrics](polish/review/regen/round_03/idle_metrics.csv)

| Fighter | Prior idle head H × W / figure | New idle head H × W / figure | Source run head H × W / figure |
| --- | ---: | ---: | ---: |
| alla_s | 71 × 67 / 189 (37.6%) | 71.5 × 70.5 / 189.5 (37.7%) | 73.5 × 67.5 / 185.5 (39.6%) |
| ally_b | 79 × 77 / 189 (41.8%) | 74 × 77 / 189.5 (39.1%) | 81 × 77.5 / 186.5 (43.4%) |
| ares | 92 × 88 / 195 (47.2%) | 95.5 × 97.5 / 195.5 (48.8%) | 103.5 × 102 / 200 (51.7%) |
| bella | 92 × 87 / 193 (47.7%) | 86.5 × 85.5 / 193.5 (44.7%) | 100 × 97.5 / 200 (50.0%) |
| esther | 82 × 88 / 196 (41.8%) | 78.5 × 80.5 / 196.5 (39.9%) | 95 × 103.5 / 200 (47.5%) |
| esty | 81 × 87 / 194 (41.8%) | 76.5 × 84.5 / 194.5 (39.3%) | 96 × 106.5 / 200 (48.0%) |
| grandpa | 87 × 80 / 186 (46.8%) | 80 × 75.5 / 186.5 (42.9%) | 103 × 93.5 / 200 (51.5%) |
| liliya | 73 × 83 / 189 (38.6%) | 74.5 × 83 / 189.5 (39.3%) | 74.5 × 83 / 185.5 (40.2%) |
| mars | 95 × 86 / 186 (51.1%) | 91.5 × 90.5 / 186.5 (49.1%) | 110 × 100 / 200 (55.0%) |
| paul | 87 × 75 / 189 (46.0%) | 80.5 × 75 / 189.5 (42.5%) | 85 × 74 / 186 (45.7%) |
| phoebe | 83 × 82 / 197 (42.1%) | 87.5 × 92.5 / 197.5 (44.3%) | 94 × 93.5 / 200 (47.0%) |
| slavic | 85 × 103 / 189 (45.0%) | 74.5 × 94.5 / 189.5 (39.3%) | 86.5 × 106.5 / 179 (48.3%) |
| vasily | 86 × 68 / 199 (43.2%) | 87.5 × 76.5 / 199.5 (43.9%) | 95 × 75 / 200 (47.5%) |
| yuriy | 91 × 90 / 189 (48.1%) | 78.5 × 78.5 / 189.5 (41.4%) | 93 × 90.5 / 184 (50.5%) |

Values use right-facing medians in source pixels. Grandpa K moved from 46.8% to 42.9%, Yuriy from 48.1% to 41.4%, and Slavic from 45.0% to 39.3% against a requested idle target of about 40%. Mars, Esther, Esty, Bella and Ally B still exceed the 8% head review threshold against their run medians. Mars is 91.5 px in the new idle beside 110 px in the source run and 86 px in jab 0. I kept the arm repairs at the existing standing height after the profile retries. Exact run-size matching remains open. [After head measurements](polish/review/headsize_after.md) · [Chart](polish/review/headsize_after.png) · [Landmark boxes](polish/review/headsize_after_boxes.png)

### Limb check

Scanned 348 idle references against the corresponding run facings. The alpha test flagged 99 before and 21 after. Ares and Phoebe were visually confirmed priorities even though the alpha thresholds missed their splices. The remaining flags are Grandpa K and Remi with tucked arms against wider left run swings, and Inna’s straight contour. The 2× strips show both arms and hands intact on all three. Each visible defect flagged before the round received a Luna replacement. [Before flags at 2×](polish/review/regen/round_03/limb_check_before.png) · [Current flags at 2×](polish/review/regen/limb_check.png) · [Method and data](polish/review/regen/limb_check.md)

| Fighter | Lowest area vs run | Lowest lobes / run median | Lowest reach vs run | H edge / V edge / islands, px | Flagged R / both | Reasons |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| abby | 113% | 2 / 3 | 97% | 7 / 9 / 0 | 0 / 0 | — |
| alla_s | 84% | 3 / 2.5 | 99% | 11 / 10 / 0 | 0 / 0 | — |
| ally_b | 84% | 3 / 2 | 88% | 8 / 14 / 0 | 0 / 0 | — |
| ares | 74% | 2 / 2 | 96% | 9 / 13 / 0 | 0 / 0 | — |
| bella | 84% | 3 / 2 | 89% | 8 / 8 / 0 | 0 / 0 | — |
| elizabeth | 59% | 4 / 2.5 | 63% | 17 / 8 / 0 | 0 / 0 | — |
| em | 85% | 2 / 2.5 | 74% | 6 / 10 / 0 | 0 / 0 | — |
| esther | 62% | 2 / 2 | 78% | 10 / 13 / 0 | 0 / 0 | — |
| esty | 56% | 2 / 2 | 81% | 12 / 10 / 0 | 0 / 0 | — |
| faya | 103% | 4 / 3 | 107% | 6 / 12 / 0 | 0 / 0 | — |
| gracy | 61% | 3 / 2.5 | 88% | 10 / 12 / 0 | 0 / 0 | — |
| grandma_kb | 99% | 3 / 4 | 100% | 14 / 15 / 0 | 0 / 0 | — |
| grandma_st | 101% | 2 / 3 | 92% | 11 / 12 / 0 | 0 / 0 | — |
| grandpa | 28% | 2 / 2 | 80% | 6 / 12 / 0 | 0 / 6 | small area |
| grandpa_st | 96% | 2 / 3.5 | 82% | 10 / 8 / 0 | 0 / 0 | — |
| harper | 75% | 2 / 2 | 85% | 11 / 9 / 0 | 0 / 0 | — |
| inna | 103% | 2 / 4 | 92% | 6 / 18 / 0 | 6 / 9 | straight edge |
| liliya | 110% | 2 / 4 | 88% | 9 / 9 / 0 | 0 / 0 | — |
| mars | 71% | 2 / 2.5 | 95% | 10 / 12 / 0 | 0 / 0 | — |
| matt | 110% | 2 / 3.5 | 101% | 8 / 13 / 0 | 0 / 0 | — |
| nora | 104% | 3 / 3.5 | 97% | 11 / 12 / 0 | 0 / 0 | — |
| paul | 85% | 2 / 3 | 83% | 11 / 11 / 0 | 0 / 0 | — |
| phoebe | 73% | 2 / 2 | 85% | 12 / 14 / 0 | 0 / 0 | — |
| remi | 45% | 3 / 2 | 77% | 9 / 10 / 0 | 0 / 6 | small area |
| roman | 107% | 2 / 4 | 96% | 7 / 11 / 0 | 0 / 0 | — |
| shiloh | 77% | 2 / 2 | 93% | 12 / 8 / 0 | 0 / 0 | — |
| slavic | 107% | 2 / 3 | 100% | 11 / 11 / 0 | 0 / 0 | — |
| vasily | 80% | 2 / 2 | 112% | 10 / 13 / 0 | 0 / 0 | — |
| yuriy | 97% | 2 / 4 | 89% | 8 / 10 / 0 | 0 / 0 | — |

### Proportion check

Measured all 4,144 cel references in 11 rows and both facings. Manually checked six hit or defeat landmarks after the first sizing pass. The consistency check measures head and body bounds and estimates upper torso thickness from the primary alpha shape. Arm overlap, hair, crouching and foreshortening affect the torso estimate, so a flagged diameter needs a visual check against limb lengths. The 8% screen flagged 3,359 references, including overlapping head and torso flags. These are review leads. The head measurements cover every cel and the report retains signed per-frame deviations. [Consistency report](polish/review/regen/consistency.md) · [Frame data](polish/review/regen/consistency_frames.csv)

| Fighter | Run head H × W | Run body H × W | Run torso | Cels | Head >8% | Torso >8% | Landmark review | Flagged rows (cels) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| abby | 80 × 73 | 104.5 × 121 | 33.1 | 144 | 92 | 121 | 0 | idle 12, jump 10, wave 8, fail 16, lp 12, hp 16, lk 14, hk 20, sp 12, hit 8 |
| alla_s | 74.5 × 68 | 112 × 118.5 | 35.7 | 144 | 48 | 110 | 0 | idle 12, jump 9, wave 8, fail 16, lp 12, hp 16, lk 10, hk 20, sp 12, hit 8, run 2 |
| ally_b | 81 × 77.5 | 105.5 × 122 | 34.3 | 144 | 92 | 88 | 0 | idle 12, jump 10, wave 8, fail 16, lp 12, hp 16, lk 12, hk 17, sp 12, hit 8 |
| ares | 102 × 101.5 | 97.5 × 128 | 43.1 | 142 | 56 | 49 | 0 | jump 10, wave 6, fail 16, lp 5, hp 9, lk 10, hk 10, sp 5, hit 6 |
| bella | 99 × 96 | 100.5 × 114 | 54.2 | 142 | 106 | 121 | 0 | idle 12, run 4, jump 10, wave 7, fail 14, lp 12, hp 16, lk 14, hk 18, sp 12, hit 8 |
| elizabeth | 98 × 99 | 102 × 122 | 44.0 | 142 | 112 | 102 | 0 | idle 12, jump 10, wave 8, fail 16, lp 11, hp 16, lk 14, hk 18, sp 12, hit 8, run 4 |
| em | 87.5 × 84 | 112 × 127 | 48.7 | 142 | 86 | 79 | 0 | idle 4, run 10, jump 10, wave 8, fail 16, lp 10, hp 12, lk 11, hk 16, sp 9, hit 7 |
| esther | 94.5 × 96 | 105.5 × 133 | 68.0 | 142 | 130 | 122 | 0 | idle 12, run 11, jump 10, wave 7, fail 16, lp 12, hp 16, lk 14, hk 18, sp 12, hit 8 |
| esty | 94 × 101.5 | 106 × 130 | 64.2 | 142 | 105 | 128 | 0 | idle 12, run 9, jump 10, wave 4, fail 16, lp 12, hp 16, lk 14, hk 18, sp 12, hit 8 |
| faya | 71 × 74 | 117 × 125 | 32.1 | 144 | 67 | 52 | 0 | idle 12, jump 5, wave 4, fail 16, lp 6, hp 14, lk 13, hk 13, sp 10, hit 8 |
| gracy | 90 × 81 | 110 × 122 | 58.9 | 142 | 103 | 131 | 0 | idle 12, run 7, jump 10, wave 8, fail 16, lp 12, hp 16, lk 14, hk 18, sp 12, hit 8 |
| grandma_kb | 75.5 × 86 | 112.5 × 122.5 | 40.2 | 144 | 73 | 78 | 0 | idle 12, jump 6, wave 8, fail 16, lp 12, hp 16, lk 14, hk 17, sp 12, hit 6 |
| grandma_st | 80.5 × 92 | 107.5 × 116 | 35.8 | 144 | 69 | 78 | 0 | idle 8, jump 9, wave 8, fail 16, lp 8, hp 14, lk 14, hk 14, sp 10, hit 3 |
| grandpa | 101.5 × 91 | 98.5 × 126 | 66.9 | 142 | 120 | 122 | 0 | idle 12, run 6, jump 10, wave 7, fail 16, lp 12, hp 16, lk 14, hk 18, sp 12, hit 8 |
| grandpa_st | 88 × 81.5 | 97.5 × 140 | 45.6 | 144 | 60 | 75 | 0 | jump 4, wave 8, fail 16, lp 12, hp 12, lk 14, hk 10, sp 8, hit 3 |
| harper | 94.5 × 84.5 | 105 × 128 | 55.5 | 142 | 95 | 40 | 0 | run 7, jump 8, wave 8, fail 16, lp 10, hp 14, lk 11, hk 15, sp 8, hit 6 |
| inna | 79.5 × 79.5 | 100.5 × 113 | 26.2 | 142 | 76 | 119 | 0 | idle 12, run 2, jump 10, wave 6, fail 14, lp 12, hp 16, lk 13, hk 18, sp 12, hit 8 |
| liliya | 74 × 83 | 111.5 × 119.5 | 29.4 | 144 | 56 | 66 | 0 | idle 6, jump 10, wave 8, fail 15, lp 8, hp 11, lk 8, hk 16, sp 7, hit 2 |
| mars | 108 × 97 | 92 × 117 | 40.4 | 142 | 118 | 66 | 0 | idle 12, run 4, jump 10, wave 8, fail 16, lp 12, hp 16, lk 14, hk 18, sp 12, hit 8 |
| matt | 84 × 82.5 | 101.5 × 131 | 42.1 | 144 | 78 | 73 | 0 | jump 4, wave 8, fail 15, lp 12, hp 14, lk 14, hk 18, sp 12, hit 4 |
| nora | 84.5 × 78 | 104 × 119 | 36.9 | 144 | 32 | 88 | 0 | jump 4, wave 8, fail 16, lp 12, hp 15, lk 13, hk 13, sp 12, hit 5 |
| paul | 84 × 76 | 100.5 × 141.5 | 47.5 | 144 | 72 | 82 | 0 | jump 10, wave 8, fail 14, lp 11, hp 14, lk 12, hk 18, sp 12, hit 2 |
| phoebe | 91 × 89.5 | 107.5 × 128 | 51.7 | 142 | 103 | 66 | 0 | idle 6, run 9, jump 10, wave 8, fail 16, lp 10, hp 15, lk 14, hk 17, sp 12, hit 6 |
| remi | 116 × 97 | 83 × 93 | 49.3 | 142 | 95 | 109 | 0 | idle 12, jump 10, fail 11, lp 12, hp 16, lk 14, hk 18, sp 12, hit 8, run 7, wave 2 |
| roman | 79 × 74 | 107 × 125 | 33.8 | 144 | 65 | 88 | 0 | jump 5, wave 8, fail 16, lp 12, hp 16, lk 14, hk 18, sp 12, hit 6 |
| shiloh | 106.5 × 103 | 93.5 × 112 | 48.5 | 142 | 114 | 61 | 0 | idle 12, run 2, jump 10, wave 8, fail 16, lp 12, hp 16, lk 14, hk 14, sp 12, hit 8 |
| slavic | 85.5 × 105 | 92.5 × 124 | 39.2 | 142 | 72 | 124 | 0 | idle 12, run 4, jump 10, wave 8, fail 16, lp 12, hp 16, lk 13, hk 17, sp 12, hit 8 |
| vasily | 89.5 × 72.5 | 109 × 108 | 59.3 | 142 | 58 | 100 | 0 | idle 12, run 7, jump 10, wave 4, fail 16, lp 10, hp 14, lk 14, hk 18, sp 8, hit 7 |
| yuriy | 93 × 90.5 | 90.5 × 125.5 | 34.2 | 144 | 80 | 108 | 0 | idle 12, jump 10, wave 8, fail 16, lp 12, hp 16, lk 14, hk 16, sp 12, hit 8 |

### Verification and remaining work

Rebuilt all 28 changed JSON and WebP files byte for byte from the selected raw PNGs and the `58040b6` source. The verifier checked the original crops, alpha, placement, timing and strike tips for all non-idle rows. Mirrored idle alpha and placement match exactly. The lossy WebP encode introduces small color differences, with maximum mean opaque RGB error of 3.08/255 in retained tiles and 3.81/255 between mirrored idles. Individual atlas sizes are 0.989–1.249× the originals. The full duel WebP folder grew from 14,937,966 to 15,752,270 bytes.

All 33 Node tests passed, including normal strike reach at 108 px, and the production build passed in a scratch copy of the game. Nine localhost Playwright duels covered all 14 edited fighters. Each fighter landed a jab from 108 px. The browser recorded zero console or page errors, and the served assets matched the working files. [Ares and Mars](polish/review/regen/round_03/duel_ares_mars.png) · [Grandpa and Liliya](polish/review/regen/round_03/duel_grandpa_liliya.png) · [Yuriy and Slavic](polish/review/regen/round_03/duel_yuriy_slavic.png)

Eleven fighters still use the original directional idle. Grandma ST, Grandpa ST and Faya have visible edge cuts missed by the limb thresholds. The run and guard proportions remain visibly larger than the new adult idles in several cels. Full-pose outlier correction and roster height normalization remain open.
