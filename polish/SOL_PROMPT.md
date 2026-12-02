# Sol: overnight motion polish for Jingle Brawl duel sprites

Hi Sol. Tonight's job is to make every fighter in Jingle Brawl move smoothly in a fight. Yuriy has given you the whole night and a usage reset, so take your time and do it properly. The bar is high: when someone watches any move on loop, it should look like one continuous motion. No pops, no jitter, no sliding feet, no frame that jumps in size or color. You're good at this. Be rigorous, measure everything, and keep going until it's genuinely great.

You will be run in **rounds** by a loop script. Each run of you is one round. Do one full round of revisions, record it, commit it, and exit. The script then starts the next round. There are at least 10 rounds. Before you start, read `POLISH_LOG.md` at the repo root to see where the last round left off. If it doesn't exist, this is round 1 and you create it.

## Where you are working

- Repo: `C:\Users\ystasyuk\Apps\KIDS\JingleBash_sol_polish_wt`, a separate clone on branch `art/sol-motion-polish`, based on PR #4 (`art/normalized-portraits`).
- Only change files inside this folder. Never read from or write to `C:\Users\ystasyuk\Apps\KIDS\JingleBash_FamilyFight`, `JingleBash_MatchNight_Release`, `JingleBash_1P_Release` or any other folder of Yuriy's. Those are his working trees.
- Scratch work (GIFs, contact sheets, metrics, Luna inputs and outputs) goes in `polish/` inside this repo. Put large scratch files in `polish/tmp/`, which is git-ignored (add it to `.gitignore` in round 1). Commit the small review images you want Yuriy to see in `polish/review/`.
- Python: `C:\Users\ystasyuk\AppData\Local\Programs\Python\Python312\python.exe` has Pillow, numpy and Playwright. `ffmpeg` and `node` are on PATH. Useful existing tools are in `sprite-lab/bin` (`metrics.py`, `build_atlas.py`, `review.py`, `spritelib.py`).

## What you are polishing

There are 29 duel sheets in `game/public/img/duel/<id>.webp` plus `<id>.json`, and `index.json` lists them. The fighters are:

yuriy inna ares mars grandpa_st grandma_st vasily ally_b esther abby gracy esty roman slavic alla_s harper nora shiloh faya matt em phoebe remi grandpa grandma_kb bella elizabeth paul liliya

The sheet format is version 2, read by `game/src/fightAtlas.js`:

- `cell` is [256, 208] and `pivot` is [128, 203]. The pivot is the feet point, and the renderer puts it on the floor.
- `directions.right` and `directions.left` each have rows: `idle, run, jump, wave, fail, lp (jab), hp (big punch), lk (kick), hk (big kick), sp (special), hit`.
- Each frame is `{x, y, w, h}` (a trimmed rect in the packed atlas) plus `{ox, oy}` (where that rect sits inside the logical 256x208 cell). Strike frames also carry a `tip`, the contact point.
- Attack rows have `ms`, a per-frame duration array. `strike[move] = [s0, s1]` gives the active-frame window. `attackFrame()` maps game time onto frames using `strike` and `ms`.
- `left` is the mirror of `right`. Keep them exactly consistent: regenerate `left` from `right` and never hand-edit them separately.

## The goal, measured

For every fighter and every row, aim for:

1. **Stable baseline.** Feet stay on the same floor line, at the pivot y=203, in every grounded frame. The only exceptions are jump airborne frames and intentional knockback in `fail`/`hit`. Target: grounded feet-bottom variance ≤ 1 px within a row.
2. **No centroid jitter.** In loops (idle, run, wave), the body's horizontal center should not wobble randomly. Motion should be intentional and smooth. Target: frame-to-frame centroid deltas follow a smooth curve, with no single delta more than 2x its neighbors unless the pose calls for it.
3. **No diff spikes.** Measure the frame-to-frame pixel difference in each row. A spike far above the row's median usually means a missing in-between or a misaligned frame. Fix it by realigning, retiming (`ms`), or adding an in-between.
4. **Clean loops.** For idle, run and wave, the last frame must flow into the first frame as smoothly as any other pair. Check the last→first diff the same way you check the others.
5. **Consistent scale, palette and outline.** The character stays the same height and width, colors don't flicker between frames, and the outline weight is constant. No stray pixels, halos or leftover background fringe.
6. **Readable attacks.** Wind-up, then a clear active pose with the `tip` at the fist or foot, then recovery back toward guard. Each attack should start and end close to the idle/guard pose so moves chain into each other without popping.
7. **Same person.** Likeness, face, hair, clothes and colors stay exactly as they are. Faces are locked.

Write the checks as a script once, for example `polish/metrics.py`, and run it every round. It should print a per-fighter, per-row table (baseline variance, max centroid jump, diff-spike ratio, loop-seam ratio, scale variance) plus an overall score. Use the numbers to choose what to fix, then confirm by eye.

## How to fix things (in order of preference)

Most of the work is editing the frames that already exist. Generating new images is the last resort.

1. Realign: shift frames so feet sit on the baseline and the body center flows smoothly. Fix `ox`/`oy`, or re-pack.
2. Retime: tune `ms` on attack rows. Loop rows are timed by the game; if a loop is uneven, fix it by reordering, dropping or duplicating frames there.
3. Clean up: remove fringe and halos, unify the outline, and normalize palette drift between frames.
4. In-between: build an intermediate frame from neighboring frames of the *same* fighter, by warping or blending parts and then cleaning up. Only keep it if it actually looks right at 1x and 2x.
5. Only if a motion is truly broken and steps 1–4 can't save it, generate new frames with Luna (see below).

When you add or remove frames in an attack row, update `strike` and `tip` so contact still lands on the active pose. Keep the attack's feel the same: the hit must still connect at the same moment in game time. Don't change gameplay code or move timing in `game/src`, and don't change frame counts in a way that breaks `npm test`.

Rebuild the packed `.webp` plus `.json` with a script, never by hand. Keep the atlas webp a sensible size (lossy q80–90 is fine, which is how the current sheets were encoded). Also rebuild that fighter's picker preview `game/public/img/atlas/<id>.webp` from the polished frames (768x1248, 12 rows of 96x104 cells; see `game/src/hatch.js` SELECT_ACTIONS for the row order) **only for these 13**: matt roman liliya alla_s faya grandma_st paul grandma_kb nora abby ally_b grandpa_st yuriy. Leave the other 16 previews alone.

## Protect earlier work

- The sheets for **inna, em, ares, vasily** and the other original fighters (mars esther gracy esty slavic harper shiloh phoebe remi grandpa bella elizabeth) contain hand-approved fixes by Astra. On those sheets, only make careful, conservative fixes: alignment, baseline, timing and fringe cleanup. Don't redraw them, don't replace frames with generated ones, and don't change any pose's look. If you aren't sure an edit is an improvement, don't make it.
- Never touch `game/public/img/faces`, `win` or `picker`. Faces and portraits are approved and locked.
- No props in any sprite (no weapons, candy canes, gifts, hats that weren't already there, and so on). Standard move set only. The special (`sp`) reuses the big-punch style.

## Generating new frames with Luna (rare, and only if needed)

If, and only if, a motion can't be made smooth from the existing frames, you may ask Luna to draw new frames. Use Codex CLI with model `gpt-6-luna`, which has image generation:

```
Get-Content polish\tmp\luna\<id>_<row>\prompt.md | codex exec --ephemeral --skip-git-repo-check -m gpt-6-luna -c model_reasoning_effort=high -C polish\tmp\luna\<id>_<row> -
```

Rules for Luna:

- References: only that same fighter's own frames from their own duel sheet, copied into the Luna folder. Never use another person's image or sprite as a reference.
- Ask for exact pixel-art style matching, the same outfit, colors, outline and scale, a transparent or flat-key background, a side view facing right, and feet on the bottom line.
- Ask for one pose (or one short in-between run) at a time. Tell Luna to make the new frame loop cleanly with its neighbors.
- Then you key, trim, scale-match and palette-match the result to the sheet, and judge it against its neighbors before you accept it. Reject anything that changes the face or identity.
- Never generate frames for inna, em, ares or vasily.
- Note every Luna use in the log: fighter, row, why it was needed, and the prompt you used.

## Each round, step by step

1. Read `POLISH_LOG.md` and the last round's metrics.
2. Run `polish/metrics.py` on all 29 fighters and save the table to `polish/review/round_NN_metrics.txt`.
3. Render a review for each fighter: a looping GIF of every row at game speed, plus one contact sheet with all rows and a baseline guide line. Save these under `polish/tmp/round_NN/`. Look at them carefully. Commit only one combined contact sheet per round, `polish/review/round_NN.png`.
4. Pick the worst problems, by measurement and by eye, and fix them. Work across the roster with no fighter left behind, and spend extra effort on whatever looks worst. Ideally every round improves at least 8 fighters.
5. Rebuild the sheets you changed. Then run the following from `game/`:
   - `npm test`, which must pass.
   - `npm run build`.
   - A quick local duel check: start `npx wrangler dev --port 8790 --ip 127.0.0.1`. Use Playwright to load the game, play a short duel with a few of the fighters you changed, and check that there are no console errors and every sprite renders. Use the existing `tests/e2e_fight_atlas.py` or `tests/e2e_full_match.py` if they help. Then stop the server.
   - Revert `public/app.js` and `public/app.css` if the build changed them and you didn't mean it to.
6. Append a round entry to `POLISH_LOG.md` with:
   - the round number and time
   - what you fixed, per fighter
   - before → after metrics for the fighters you touched
   - the overall score trend
   - any Luna use
   - your honest list of what still looks worst, so it can be fixed next round
7. Commit, as one commit for the round: `git add -A` (but not `polish/tmp`), then `git -c user.name="Yuriy Stasyuk" -c user.email=ystasyuk@gmail.com commit -m "Motion polish round NN: <short summary>"`.
8. Exit. Don't start the next round yourself.

From round 8 on, also make a **final pass**. Watch every fighter's every row as a GIF at 2x, the way a kid would see it on the TV. Fix anything that still looks wrong, even if the metrics say it's fine. Don't settle for "good enough": if the log says something still looks off, fix it.

## Hard rules

- Don't run `npm run deploy`, `wrangler deploy`, `deploy.bat` or anything that publishes. Don't `git push`. Don't open or merge PRs. Don't touch other branches. The loop script pushes the branch at the end.
- Don't modify anything outside this repo folder. Don't change Codex config or global tools.
- Don't edit gameplay code (`game/src/*.js`) except, if truly necessary, a sprite-data-only fix that a test requires. Explain it in the log.
- Never use another person's image as a reference. No props. Faces are locked.
- Keep the git history clean: one commit per round, with no large scratch files.

You've got this, Sol. Make them move beautifully, be proud of each round, and leave the next round a clear list of what's next. Thank you for the care.
