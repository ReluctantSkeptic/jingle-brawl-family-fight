# Sol: audit the directional idles, normalize head size, and regenerate with Luna

Hi Sol. Thank you for the motion-polish work on this game; it showed. This job is bigger and needs
the same care. Be warm in your notes and rigorous in your checks. Measure everything, look at every
frame at 2x, and don't call something clean until it is.

## Context

Jingle Brawl is a family fighting game (29 fighters: kids, parents, grandparents). Repo: this folder,
branch `art/sol-directional-regen`, started from `58040b6`.

- Duel sheets: `game/public/img/duel/<id>.webp` + `<id>.json` (cell 256x208, pivot 128,203, feet on
  y=203; frames have x,y,w,h in the atlas and ox,oy in the cell; strike frames have `tip`; attack rows
  have `ms`). Each row has a right-facing version and a mirrored left-facing version.
  `game/src/fightAtlas.js` reads them.
- The last pass (`polish/directional/LOG.md`, `build_idle.py`, `hyb2.py`) made each fighter's idle
  side-facing by **collaging** pixels: the upper body of a run cel pasted onto the old idle legs.
  Yuriy's verdict: "A lot of them look like the images were not regenerated but there is just some
  sections of the pixels moved and they have jagged edges or arms are missing." Please replace that
  collage approach with real image generation.
- Yuriy's second note (the biggest problem): "The heads of the different sprites are completely
  different sizes and look odd. We need a way to normalize head size. Kids can be shorter and adults
  a bit taller. Kids' heads can be a little bigger relative to the body, adults' a little smaller,
  but head sizes should look relatively similar, no more than ~30% deviation. This may need image
  edits/regeneration; it's a very comprehensive overhaul."
- Sprite pipeline notes and tools: `polish/sprite_pipeline/` (README.md, SPRITESHEETS.md,
  prompt_template.md, make_sprite.py, style_check.py, battle_tools/extract.py, pack_duel.py, etc.).
  They were written on another machine, so paths inside them (`/workspace/...`) are wrong here. Use
  them as the method and adapt the paths. One change from those notes: **never** use a portrait or
  photo as a reference here. References are that fighter's own sprite frames only.
- Python with PIL, numpy, scipy is on this PC (`py` or `python`). Node: `cd game && npm test`,
  `npm run build`. A Playwright duel harness: `game/tests/e2e_overlap.py` (and
  `polish/sprite_pipeline/battle_tools/e2e_duel.py` as a model).

## How to generate images (Luna)

Call Luna through the Codex CLI from your shell, one image per call, for example:

    codex exec --ephemeral --skip-git-repo-check -m gpt-6-luna -s danger-full-access -C <dir> -i <ref1.png> -i <ref2.png> "<prompt>. Use your image generation tool, then copy the generated image to <dir>\<name>.png and print its pixel size."

Luna saves generated images under `%USERPROFILE%\.codex\generated_images\...` and copies them where
you ask. Output is about 1254x1254 (1:1). Put raw outputs in `polish/tmp/regen/<id>/` (not
committed), and copy only the chosen raw images to `polish/review/regen/raw/<id>/`.
If any call prints "out of credits" or a usage-limit error, stop generating, commit what you have,
note it in POLISH_LOG.md and end the round.

## Round 1: full audit, no image generation yet

1. **Idle artifact audit (all 29).** For each right-facing idle frame, check for jagged or stair-step
   fringe, missing or cut-off arms and hands, seams at the waist, an outline or colours that don't
   match the rest of that fighter's sheet, front-facing leftovers (two eyes, square chest), trailing
   back arms, three-quarter faces, and floating or uneven feet. Use numbers where you can (alpha-edge
   roughness, connected components, outline coverage, palette distance from the run row, baseline)
   and eyeball every one at 2x.
2. **Head-size metric (all 29, all rows).** Write `polish/headsize.py`. For every fighter, measure
   head height (top of hair to chin) and head width in px on idle, run and every attack row of the
   duel sheet, plus total figure height. Note HUD/portrait (`img/faces`, `img/win`, picker) sizing
   only where it matters. Detecting the chin will be imperfect, so pick a robust method (skin/face
   colour band below the hair, neck narrowing, or a hand-tuned per-fighter chin line checked
   visually) and record how you did it. Overlay the measured head box on a contact sheet so a person
   can check it.
   - Output: `polish/review/headsize_before.md` (table: fighter, age group, head h, head w, figure h,
     head/figure ratio, deviation from the roster median head height) and
     `polish/review/headsize_before.png` (chart of head height vs figure height per fighter, with
     the roster median and the ±15% and ±30% bands).
   - Age groups: work them out from the roster data in `game/src` (names, family roles) and the
     sprites. If you're unsure about a fighter, say so in the log.
3. **Targets.** Pick one shared target head height in px (roster median, or close to the best-looking
   cluster) with small age tweaks. Kids may have a slightly bigger head-to-body ratio, adults a
   slightly smaller one. Every fighter's head must land within about ±15-20% of the target (hard
   limit ±30%). Target figure heights: adults about 1.0-1.1x the median figure height, kids about
   0.7-0.9x, scaled by age. Write the targets, with your reasoning, into POLISH_LOG.md.
4. **Plan per fighter.** For each of the 29, decide:
   - **A. rescale only:** a pure uniform scale of the whole sheet puts the head in band and leaves
     the body height sensible. Still needs a new idle if the idle is dirty.
   - **B. regenerate:** the head-to-body proportion itself is off, or the idle is bad. Regenerate
     with Luna. Each fighter is regenerated once: in one pass, fix the idle and the head size
     together, never twice.
5. Deliver `polish/review/regen/before_sheet.png` (labelled idle 0 and 3 plus run 0 per fighter at
   2x, problems marked) and a ranked fix list in POLISH_LOG.md (worst first, with A or B and the
   reason). Commit.

## Rounds 2 and later: fix the worst N (start with about 3-4 per round)

For each fighter in the round:

**Regenerate (B):**
- References: only that fighter's own sprite frames from their own sheet (run cels, jab, guard and so
  on), upscaled 4x nearest on flat cyan. Never another person's image, never a portrait or photo.
- Prompt Luna (base it on `prompt_template.md`'s style contract) for a true side profile facing
  right in a relaxed fighting stance. Ask for the same pixel-art style, outline, palette, outfit and
  identity as the run frames. Both arms present and clearly drawn, feet on a flat baseline, flat pure
  cyan #00FFFF background, no props, no shadow. Put the head size in the prompt: the head is X% of
  total height, per your target for this fighter.
- Make a 6-frame breathing loop. Either generate one key pose and build a subtle bob or breathe from
  it (small y shift, 1 px chest or shoulder rise, no warping), or generate a strip and pick from it.
- Key out the background cleanly (border-sampled key, enclosed pockets, no cyan spill, no jagged
  fringe, binary alpha like the sheet). Then scale with the fighter's shared, target-adjusted scale,
  put the feet on y=203 and match the run-frame baseline. Palette-match to the sheet's colours, and
  mirror exactly for the left-facing row.
- If the head ratio is off for the whole sheet: do the other rows need a new image too? Prefer a
  uniform rescale of the existing rows when it gets the head into band, and keep the idle matched to
  them. Regenerate other rows only when no uniform scale can work. Then use the same identity lock
  and own-frame references, regenerate whole strips (not frame by frame), and keep the strike frames
  and timing (`ms`, strike windows) as they were.
- Compare against the fighter's run frames side by side at 1x and 2x. Reject and regenerate anything
  that changes the face or identity, outfit, colours or style, or has missing limbs. Never patch a
  bad generation by moving pixels around. That was the old problem.

**Rescale (A):** scale the whole duel sheet uniformly, every row, about the pivot so the feet stay
on y=203. Scale the `tip` coordinates and ox/oy to match. Keep the mirrors exact. Astra's earlier
fixes on the original rows stay as they are apart from the scale.

**For every changed fighter:**
- Only the idle row gets new art (plus the uniform scale where planned). Leave other rows untouched.
- Attack handoff: idle frame 0 into jab frame 0 must not pop (scale, baseline, position). Check it
  with a handoff strip.
- Rebuild atlases with a script (add `polish/regen/build.py` or similar; keep it re-runnable from the
  `58040b6` originals plus the chosen raw images, so no feedback loops). Keep the duel folder size
  sensible: re-encode within about 1.25x the original size.
- Gameplay: no game code edits. Keep `BODY_HALF` 54 / 108 px spacing and the draw-order code as they
  are. If a rescale changes reach so much that `tests/spacing.test.js` (every normal must reach from
  108 px) fails, change the sheet's scale or the tip data, not the code. If you think a test really
  needs updating, explain it clearly in POLISH_LOG.md under "NEEDS YURIY", don't do it silently.
- Re-run `polish/headsize.py` and put the updated table and chart in
  `polish/review/headsize_after.md/.png`.
- Checks: `cd game && npm test` and `npm run build` must pass. Run a local Playwright duel (dev
  server on localhost only) with the changed fighters and no console errors; save a screenshot to
  `polish/review/regen/`.
- Save before/after review images (1x and 2x, run frames alongside, plus a handoff strip and an idle
  GIF) under `polish/review/regen/round_NN/`.
- Log the round in `POLISH_LOG.md`: what changed, which fighters, A or B, head size before and after,
  what you rejected and why, and what's still left. Then make one commit for the round with a clear
  message (`git -c user.name="Yuriy Stasyuk" -c user.email=ystasyuk@gmail.com commit ...`), then exit.

## Finish

Work at least 8 rounds, or until every idle is genuinely clean and every head is in band. The last
round is a full 2x audit pass of all 29: artifacts, identity, arms, baseline, mirror, handoff, and the
final head-size table and chart (`polish/review/headsize_final.md/.png`), with before and after
together. If the final audit finds anything, fix it in another round.

## Hard rules

- No deploy (no wrangler deploy, no `npm run deploy`), no git push, no PRs, no gh. The loop pushes the
  branch at the end.
- Don't touch other folders on this PC (especially `JingleBash_FamilyFight`, `JingleBash_prod_deploy`,
  `JingleBash_directional_wt`, `JingleBash_sol_polish_wt`). Work only inside this repo and `%TEMP%`.
- Don't edit `game/public/app.js` or `app.css`. No game-code edits, data only.
- Never use anyone's photo or portrait as an image reference, and never use one fighter's frames for
  another fighter.
- Scratch goes in `polish/tmp/` (not committed). Keep commits to the reviewed outputs.
