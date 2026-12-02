# Sol: audit the directional idles, normalize head size, and regenerate with Luna

Hi Sol. Thank you for the motion-polish work on this game; it showed. This job is bigger and needs
the same care. Be warm in your notes and rigorous in your checks. Measure everything, look at every
frame at 2x, and don't call something clean until it is.

## PRIORITY (Yuriy, 9:40 AM): do these first, in this order

Yuriy reviewed the lineup: "some are missing arm sections like Ares and Mars and Harper and Remi
and Phoebe and Elizabeth and Inna. There are sections missing from the reordering, use image gen to
fix." He also said "Grandpa K head way larger."

1. **Missing arms.** Regenerate with Luna the side-facing idle rows of **ares, mars, harper, remi,
   phoebe, elizabeth, inna**. Their pixel-moved idles are missing arm sections. This explicitly
   overrides any earlier rule never to generate frames for inna, em, ares or vasily, **for the idle
   row only**. Every other row of those sheets, including Astra's fixes, stays untouched. Each idle
   must have both arms fully present, clean edges, and the same style, outline, palette and
   proportions as that fighter's own run frames. Round 2 already regenerated remi, inna, elizabeth
   and harper. Re-check them at 2x for complete arms and hands, and redo any that still miss a
   section. Then do ares, mars and phoebe.
2. **Automatic limb check, all 29.** Write `polish/regen/limb_check.py`. Compare each idle frame's
   silhouette and arms with the same fighter's run frames: limb area (alpha area outside the torso
   and head core), the number of separate arm or hand blobs, and the extent of the arm regions. Flag
   idles whose limb area or arm count is clearly lower than the run frames, plus any cut-off parts
   (a straight alpha edge in mid-body, or detached islands). Save a labelled 2x contact sheet of the
   flagged ones to `polish/review/regen/limb_check.png` and a table to POLISH_LOG.md. Regenerate
   every flagged idle.
3. **Big heads.** Grandpa K (`grandpa`) has a head far too large relative to the others, and
   `yuriy` and `slavic` are also big-headed. Regenerate their idle with a noticeably smaller head:
   target head height (top of hair to chin) about the roster median head-to-body ratio for their
   body height, which is roughly 0.40 of standing height for adults. Put the ratio explicitly in the
   Luna prompt. In later rounds, regenerate their other rows too, using their own frames as
   references, but only if the head is still oversized next to the new idle. Keep identity, strike
   frames, tips and timing.
4. **Do NOT rescale fighters for height.** The deterministic normalizer (`polish/normalize_heights.py`
   on branch `art/height-normalize`) does that afterwards. Keep each sheet's existing scale and
   baseline.

5. **Luna does all drawing, cheaply** (Yuriy: "use luna for image gen uses way less tokens"). ALL
   image generation goes through Luna (`codex exec -m gpt-6-luna ...`). Never draw or generate
   images with your own reasoning. Your xhigh effort is for auditing and judging. Batch several
   fighters or poses into one Luna call where you can (for example one sheet with 3-4 fighters' key
   poses, each in its own cell on flat cyan). Generate one strong key pose per fighter and build the
   breathing bob from it, rather than many frames. At most 2 regenerations per fighter per round.
6. **Full head/body consistency in every pose** (Yuriy: "the sprites must require full consistency
   of head and body size in all poses"). Write `polish/regen/consistency_check.py`. For every
   fighter, measure head height/width and body height/width on every frame of every row (idle, run,
   jump, wave, lp, hp, lk, hk, sp, hit, fail) in both facings. Compare each with that fighter's
   run-row median and flag frames that deviate by more than about 5-8% (allow for real pose changes:
   crouch, jump tuck and kick extension change body height and width, so judge head size strictly and
   body size by limb length and torso). Report a per-fighter table every round in POLISH_LOG.md and
   `polish/review/regen/consistency.md`. Fix the outliers: rescale the frame about the feet pivot, or
   regenerate it through Luna, so head and body match the fighter's run frames, with feet on y=203.
   Every regenerated frame must match the reference head and body size of that fighter's run frames
   exactly. Measure it after keying and scaling, and fix the scale before committing.

After the priority list is clean, continue with the normal rounds below.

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
3. **Do NOT rescale fighters or change overall height.** A deterministic normalizer
   (`polish/normalize_heights.py` on branch `art/height-normalize`) applies the height tiers and the
   head-size normalization afterwards. When you regenerate, keep each fighter's existing scale, match
   the head-to-body ratio and style of that fighter's run frames, and keep head shapes consistent.
   Keep `polish/headsize.py` as a measurement and audit tool only (report, don't act on scale).
   Yuriy's height tiers (for context), shortest to tallest. Kids: Remi and Shiloh shortest; Nora;
   Harper, Mars, Elizabeth; Phoebe; Ares, Bella; Em, Gracy (and Esty, a guess);
   Abby (and Ally B, a guess); Esther is basically an adult. Adult women are mostly the same height:
   Liliya, Alla S, Faya, Grandma KB, Grandma ST, Inna, Esther. Adult men: Grandpa ST shortest; then
   Yuriy, Paul, Vasily (and Matt, a guess); then Grandpa KB (`grandpa`) and Slavic; Roman tallest.
4. **Plan per fighter.** For each of the 29, decide whether the idle needs regeneration (artifacts,
   front-facing leftovers, missing arms, or a head shape/ratio that doesn't match the fighter's own
   run frames). Each fighter is regenerated once, never twice.
5. Deliver `polish/review/regen/before_sheet.png` (labelled idle 0 and 3 plus run 0 per fighter at
   2x, problems marked) and a ranked fix list in POLISH_LOG.md (worst first, with the reason). Commit.

## Rounds 2 and later: fix the worst N (start with about 3-4 per round)

For each fighter in the round:

**Regenerate:**
- References: only that fighter's own sprite frames from their own sheet (run cels, jab, guard and so
  on), upscaled 4x nearest on flat cyan. Never another person's image, never a portrait or photo.
- Prompt Luna (base it on `prompt_template.md`'s style contract) for a true side profile facing
  right in a relaxed fighting stance. Ask for the same pixel-art style, outline, palette, outfit and
  identity as the run frames. Both arms present and clearly drawn, feet on a flat baseline, flat pure
  cyan #00FFFF background, no props, no shadow. Give the head-to-body ratio measured on this fighter's run frames in
  the prompt, so the new idle's head matches them.
- Make a 6-frame breathing loop. Either generate one key pose and build a subtle bob or breathe from
  it (small y shift, 1 px chest or shoulder rise, no warping), or generate a strip and pick from it.
- Key out the background cleanly (border-sampled key, enclosed pockets, no cyan spill, no jagged
  fringe, binary alpha like the sheet). Then scale to match the fighter's existing run-frame scale (do not change it),
  put the feet on y=203 and match the run-frame baseline. Palette-match to the sheet's colours, and
  mirror exactly for the left-facing row.
- Keep the strike frames and timing (`ms`, strike windows) of other rows exactly as they are.
- Compare against the fighter's run frames side by side at 1x and 2x. Reject and regenerate anything
  that changes the face or identity, outfit, colours or style, or has missing limbs. Never patch a
  bad generation by moving pixels around. That was the old problem.

**For every changed fighter:**
- Only the idle row gets new art, at the existing scale. Leave other rows untouched.
- Attack handoff: idle frame 0 into jab frame 0 must not pop (scale, baseline, position). Check it
  with a handoff strip.
- Rebuild atlases with a script (add `polish/regen/build.py` or similar; keep it re-runnable from the
  `58040b6` originals plus the chosen raw images, so no feedback loops). Keep the duel folder size
  sensible: re-encode within about 1.25x the original size.
- Gameplay: no game code edits. Keep `BODY_HALF` 54 / 108 px spacing and the draw-order code as they
  are. `tests/spacing.test.js` (every normal must reach from 108 px) must keep passing. If you think a test really
  needs updating, explain it clearly in POLISH_LOG.md under "NEEDS YURIY", don't do it silently.
- Re-run `polish/headsize.py` to confirm the new idle's head matches the fighter's run frames
  (`polish/review/headsize_after.md/.png`).
- Checks: `cd game && npm test` and `npm run build` must pass. Run a local Playwright duel (dev
  server on localhost only) with the changed fighters and no console errors; save a screenshot to
  `polish/review/regen/`.
- Save before/after review images (1x and 2x, run frames alongside, plus a handoff strip and an idle
  GIF) under `polish/review/regen/round_NN/`.
- Log the round in `POLISH_LOG.md`: what changed, which fighters, head-to-body ratio vs the run frames,
  what you rejected and why, and what's still left. Then make one commit for the round with a clear
  message (`git -c user.name="Yuriy Stasyuk" -c user.email=ystasyuk@gmail.com commit ...`), then exit.

## Finish

Work at least 8 rounds, or until every idle is genuinely clean and matches its own run frames. The last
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
