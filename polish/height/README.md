# Height tiers and head-size normalization

`polish/normalize_heights.py` gives every fighter a standing height from Yuriy's ranking and keeps
head sizes close across the roster. It is deterministic and re-runnable.

## What it does
1. Measures each fighter on the right-facing sheet: standing height (median idle frame height, feet on
   y=203) and head height (top of hair to chin, median of the hand-checked boxes in `head_marks.tsv`
   over the run and attack rows; a mark is only used when its tile size still matches the sheet).
2. Target height = tier % (`tiers.json`) x Roman's standing height. Roman = 100 and keeps his size,
   everyone else is scaled down (never up), so no art is upsampled.
3. Scales every frame of every row uniformly about the feet pivot (128,203): premultiplied Lanczos,
   then binary alpha at 50%, a light unsharp mask and a darkened 1 px edge, so the outline stays crisp
   with no halo or grey fringe. ox/oy and every strike `tip` scale about the pivot. Each facing is
   scaled from its own art (16 sheets have separately drawn left frames; the other 13 are mirrors and
   stay exact mirrors: `ox_l = 256 - ox - w`, `tip_l = 255 - tip_x`). `strike` and `ms` are unchanged.
4. Reach floor (data only): if a normal's farthest tip ends up closer than `reach_floor` (44 cell px)
   in front of the pivot, that move's tips are pushed forward to 44, so every normal still connects at
   the 108 px body spacing (`tests/spacing.test.js`). Recorded in the json as `norm.reach_floor`.
5. Repacks the atlas (shelf packer, 2048 wide) and re-encodes WEBP within about 1.25x of the source
   size. Writes `norm: {scale, reach_floor}` into the json. The script refuses a source that already
   has `norm`, so it can't be applied twice.
6. Writes `polish/review/height/headsize.md/.png` (head before/after, deviation from the median).
Picker previews, HUD faces and win art are not touched. No game code changed.

## Run
    py polish/normalize_heights.py                       # from the 58040b6 sheets (default)
    py polish/normalize_heights.py --src git:<rev>       # unnormalized sheets at another commit
    py polish/normalize_heights.py --src <folder>        # a folder of <id>.webp/.json + index.json
    py polish/normalize_heights.py --measure             # report only
    py polish/height/lineup.py --before git:58040b6      # before/after lineups -> polish/review/height
    py polish/height/consistency.py --src git:58040b6      # head/body consistency per row vs run
    py polish/height/e2e_demo.py http://127.0.0.1:8787 polish/review/height/e2e   # demo mode, 0 errors

### On Sol's regenerated sheets (branch art/sol-directional-regen)
Sol regenerates idle rows at each fighter's existing (unnormalized) scale. Afterwards:
    git checkout art/height-normalize && git merge --no-ff art/sol-directional-regen   # or cherry-pick the polish files onto Sol's branch
    py polish/normalize_heights.py --src git:<sol branch tip>
Head marks on run/attack rows stay valid because Sol only replaces idle rows. If Sol also changes
other rows, re-mark those tiles in `head_marks.tsv` (tile coordinates), or the script stops and says which fighter lacks marks.

## Tiers (percent of Roman)
See `tiers.json`. Guesses still to confirm with Yuriy: Matt (Paul tier), Ally B (Abby tier),
Esty (Em/Gracy tier), Inna (adult women). Vasily is in the Yuriy/Paul tier (t60u).
