# pipeline_v1: one locked recipe for Jingle Brawl fighter sheets

This is the pipeline built after the Dec 4 audit (`pipeline_audit_dec4/audit.md`). Every earlier round
used a different recipe, and that is why the sprite sets drift. This one is frozen. A new person gets a
`people.json` entry and nothing else. Do not edit the template, kit, order or post-process for one
fighter. If the recipe has to change, bump it to `pipeline_v2` and re-run everyone.

## What is fixed

| Piece | Frozen choice | Why |
|---|---|---|
| Model | `codex exec -m gpt-6-luna` through `../luna_still.py` (`--ignore-user-config`; `~/.codex/config.toml` stays untouched) | R4 masters ran with no `-m` and so used the CLI default model |
| Style anchor | `kit/style_kit.png` (K3): seven invented generic characters (toddler, small child, boy, older girl, woman, man, elderly man) drawn by Luna in the consistent group's style. Prompt: `kit/mannequin_prompt.txt` | Before this, each fighter copied its OWN previous sheet, so every lineage carried forward. Real people as style refs leaked identity (the Esther portrait, Grandma KB → Grandma St) |
| Prompt | `template.txt`. The only slots are `{who}` `{facts}` `{refs}` `{group}` `{prop}` `{layout}` `{poses}` | Earlier rounds switched between "chunky pixel-art" and "clean cel-shaded" depending on set membership |
| Proportions | `groups.json`: toddler 0.42 / kid 0.38 / adult 0.33 / elder 0.34 head share, with wording that points at the matching kit figure | Per-fighter `--r-ask` values and changing head-percentage asks |
| Identity | The person's own approved portrait as ref 3, "identity only; facts win". Optional `hair_ref`, a real-photo crop for "hairstyle only" | Portrait eye size and rendering leaked (Phoebe) |
| Order | 1) `ih` sheet (guard, breathing, hit) from kit + guide + portrait. 2) every other row in ONE parallel round from the anchor guard of step 1 + guide + kit | Splices, retakes and resumes after a 429 mixed several rounds into one sheet |
| Anchor | The cleanest guard cell of `ih` (cells 1/6/2/5, chosen by spill, then ring), recorded in `anchor.txt` | In proof A, a magenta-tinted guard cell spread into every row |
| Ref resize | LANCZOS everywhere (anchor guard to 880 px on magenta 1024²) | NEAREST vs LANCZOS refs produced two looks |
| Post-process | `generate2dsprite process` (magenta, soft key, cell 384, fit 0.85, registered, lanczos), then ONE LANCZOS scale per sheet so the guard is **170 px**, written to `frames170/` | Per-row match-height splicing and the pixel-mode copies |
| QA | `qa_run.py` + `thresholds.json` (taken from the consistent group) + `face_strip.png` for a by-eye check of head and eye | Nothing was measured before |

## Run

From `polish/forge` (Windows: `py` = Python 3.12):

```
py pipeline_v1/run.py phoebe --out _pipeline_v1_runs/<run> --rows jw,hp      # ih first, then rows
py pipeline_v1/run.py phoebe --out _pipeline_v1_runs/<run> --only rows --rows fail,lp
py pipeline_v1/qa_run.py _pipeline_v1_runs/<run>/phoebe
```

Rows available: `ih jw hp fail lp`. The pose texts are frozen from `full_prep.py` (Dec 4). Output goes
only to `--out`. Nothing writes to `game/`. Shipping is a separate, manual step, and only after QA passes
and Yuriy approves.

## Add a person

Add an entry to `people.json` with these keys:

- `who`: a one-line description.
- `group`: one of `toddler`, `kid`, `adult`, `elder`.
- `facts`: hair, clothes and colours, stated explicitly. These override the portrait, for example a
  dress instead of the portrait's top.
- `portrait`: the approved portrait.
- `hair_ref` (optional): a crop of the real hair from the person's original photos.

Never use another person's image as a reference.

## QA gate (`thresholds.json`)

Measured on the guard cell normalised to 170 px:

| Metric | Gate | Group (13 consistent fighters) |
|---|---|---|
| ring (dark share of outer 2 px) | ≥ 0.95 | min 0.912, p10 0.96, median 0.995 |
| thick (dark px within 4 px of edge ÷ edge length) | 2.8 – 3.9 | 2.26 – 3.70 |
| flat (interior gradient > 28 share) | 0.13 – 0.40 | 0.146 – 0.392 |
| colors (4-bit quantised) | 140 – 340 | 145 – 333 |
| spill (magenta-hue pixels) | ≤ 0.005 | 0 |
| row guard width vs ih guard | ± 12 % | n/a |

The known soft or thin-outline fighters fail this gate (ally_b, abby, faya, yuriy, the b193a8c alla_s).
Head size and eye size are **not** measured automatically: the heuristics broke on long hair and on
fists held at the chin. Check `face_strip.png` by eye against the kit. A vision-model check through
Sol/Astra was planned, but neither model is available on this Codex ChatGPT login.

## Kit leak test (Dec 4)

Phoebe, Ally S and Paul were each run through three candidate kits:

- K1 (`kit/style_board_color.png`): a board of real exemplar guards. Good style, but it carries a family
  likeness, and Paul came out bulkier.
- K2 (`kit/style_board_mono.png`): the same board, colourised grayscale. Ally S drifted toward realism
  with a smaller head, and showed more spill.
- K3 (`kit/style_kit.png`): invented mannequins. This was the cleanest result, with identity coming from
  each person's portrait.

K3 is locked. The mannequins' stern faces leaked at first, so the template carries the EXPRESSION line.

## Known limits

- Luna still varies from run to run (see audit, proof C vs D). Generate `ih` and check it before
  running the rows. If it fails QA or the face strip, re-run `ih` only.
- On long-haired kids, `thick` reads about 3.9–4.1: the hair strand lines sit near the edge. Look at the
  result before re-running.
- Not yet proven on toddlers or elders.
