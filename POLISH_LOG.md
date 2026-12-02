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
