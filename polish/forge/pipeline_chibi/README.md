# pipeline_chibi: the Nov 30 chibi look, rebuilt as a locked pipeline

Yuriy's target, from Dec 4 (t128u/t129u): the **Nov 30 originals**, meaning the duel sheets at git `9299d54`, `game/public/img/duel`. They are big-head chunky
chibi pixel art with a dark outline and rich pixel shading, in a Street Fighter stance turned three-quarters to the right.
Only the rendered look changes. Everything worked out since then stays: the 11-row layout, frame counts, strike windows and contact frames, the 8-frame run, the
draw-time height scales (`index.json heights`), and the hitbox/fairness system from `17d9f8c`.

## How the Nov 30 originals were made (recovered from git and the working folders)

| Stage | When / where | What it did |
|---|---|---|
| 1. Identity art | Aug 2026, `AresBdaySmash/public/previews/<id>.webp` | A 3-D "Pixar-like" full-body preview per person, 576x720 |
| 2. Chibi base sheet | Aug 8 2026, Codex **hatch-pet** skill (`$imagegen`), `design/hatch-runs/<id>` | The preview went in as the identity reference, with house style "Codex digital pet sprite style: pixel-art-adjacent, compact chibi proportions, thick dark 1-2 px outline, visible stepped pixel edges, limited palette, flat cel shading…". Output: an 8x9 sheet of 192x208 cells, front-facing pet rows on a cyan key |
| 3. Fight poses | Nov 28, Grok Bot `ares-sprite-lab` (box), `bin/prompt.py` + `make_attack_rows.py` | One 1024² still per pose. Refs: the person's own hatch idle ×5 NEAREST on #0000FF, plus an Ares jab pose ref ("pose style only, do NOT copy its face"). Prompt: "chunky pixel-art … visible square pixel blocks about 8–12 px wide, thick 1-px black outline, flat cel shading, limited palette, no anti-aliasing". Guard text: "guard stance … fists up near chin and chest … **shoulders slightly turned**". Post: the generator's own pixel grid was detected (pitch ≈7 px), one colour was sampled per cell, colours were locked to a 32-colour k-means palette of the person's hatch sheet, and the result was rendered NEAREST into cells → `game/public/img/fight` (`cbcb0ed`) |
| 4. Duel sheets | Nov 29, Codex on the PC, `JingleBash_FamilyFight/game/scripts/build_duel_atlases.py` + `sprite_grid.py` | fight cels → `clean_matte` → **SpriteGrid**: BOX ½ (a 256x208 cell = 128x104 real pixels), ONE learned palette per fighter (≤64, 46–52 for the busiest), binary alpha (coverage ≥ 96), NEAREST ×2. Result: exact 2x2 pixel blocks, 38–58 colours per guard. Published in `9299d54` (Nov 30 11:44) |

Why Nora, Phoebe and Ares were the bad ones:
- Their duel idle came from the front-facing or soft cels and not from the Nov 28 three-quarter guard.
- Nora's source cel was soft (3-D-looking), and the grid could not add the missing outline.

The Dec 1 batch (`jb-battle-sheets`, 13 fighters) used the same house-style prompt, a `moves.GUARD` "body turned three-quarters toward the right", and the person's own sprite ×4 plus portrait as refs. Its post-process was different: LANCZOS to 190 px. That gives thousands of colours and no 2x grid, which is the first drift away from the Nov 30 look.

## This pipeline

| Piece | Choice |
|---|---|
| Model | `codex exec -m gpt-6-luna` through `../luna_still.py` (`~/.codex/config.toml` untouched). The Nov 28 stills came from the box image tool, but Luna is the allowed generator here |
| Style kit | `kit/style_kit.png`: the right-facing idle frame 0 of 14 good Nov 30 sheets at native pixel scale (NEAREST ×2, white). Nine kids: bella mars remi shiloh harper gracy em esty elizabeth. Five adults: grandpa inna slavic vasily yuriy. Excluded: nora, phoebe, ares (the broken ones), esther (her portrait leaked identity on Dec 1), abby (changed Dec 1), and every proof subject (`kit/exemplars.json`) |
| Anti-leak | Fourteen different people, so no single face dominates. The kit is labelled "NONE of them is this character … style only … do NOT copy faces, hair, hats, clothes, skin, accessories". Identity comes only from the person's own portrait, the `people.json` facts, and an optional real-photo hair crop ("hairstyle only") |
| Prompt | `template.txt`, identity slots only. Covers chibi style, big readable eyes, a 1–2 px dark outline, hard-edged pixel shading, low native resolution, and the three-quarter Street Fighter stance in every row |
| Order | 1) `ih` (guard + breathing + hit, 2x5) from [kit, guide, portrait, (hair)]. 2) all other sheets in ONE parallel round from [own guard on the chibi grid, NEAREST-upscaled, guide, kit] |
| Post | `build.py` = `build_full.py` (the current contract: guard 170 px, feet y=203, pivot [128,203], 256x208 cells, 11 rows, sp = hp 0,2,3,4,6,7, left = mirror, tips = farthest pixel, strike/ms copied) followed by the Nov 29 **SpriteGrid** before packing |
| QA | `qa.py` + `thresholds.json`, derived from the 16 good originals: exact 2x grid, no semi-alpha, 32–64 colours, outline ring ≥ 0.80, top-half mass 0.47–0.65, guard w/h 0.48–0.70, guard height 160–180, row guards within ±12 % of the ih guard. Facing and likeness are checked by eye |
| Fairness | `fair.py` copies game/ into scratch, swaps in the new sheets, re-runs `body_extents.py`, re-derives `index.json reach` (old tuned reach ÷ new drawn reach, as `reach_keep.py`), then runs `hit-fairness.test.js` + `round.test.js` |

```
py pipeline_chibi/run.py <id> --out _pipeline_chibi_runs/<run> --rows jw,hp,lp,lk,hk,fail,run   # (run/lp/lk/hk sheets: add pose lists from full_prep.py)
py pipeline_chibi/build.py <id> --root _pipeline_chibi_runs/<run> --out _pipeline_chibi_runs/<run>/<id>/pixel/<id>   # folder must be "pixel": lossless WebP
py pipeline_chibi/qa.py _pipeline_chibi_runs/<run>/<id>
py pipeline_chibi/fair.py _pipeline_chibi_runs/<run> <id> [...]
```
Keep Luna calls to about 5 at once: 10 parallel calls got 429 Too Many Requests.
Nothing here writes to game/. Shipping a sheet happens in a separate step, only after Yuriy approves.

## Files kept out of git

These stay on the PC and are not committed:
- `kit/style_kit.png`: rebuild it from git with `py pipeline_chibi/make_kit.py`, which reads the `9299d54` sheets and gives an identical image.
- `kit/guide6/8/10.png`: the same files as the committed `pipeline_v1/kit`.
- `kit/guide9.png`: `retakes/guide9/guide.png`.
- `kit/portraits/nora.png`: Nora's original 3-D preview (`AresBdaySmash/public/previews/nora.webp`, also the box `ares-sprite-lab/pack/runs/nora/references/reference-01.webp`). There is no approved Nora portrait in `polish/forge`.

## Proof (Dec 4, scratch `_pipeline_chibi_runs/proofA|proofB`)

**Subjects and rows:** Nora, Phoebe, Ares, Paul and Ally S, two runs each. Each run made ih (idle + hit), jw (jump + wave) and hp (heavy punch, so also sp). The other rows (fail, lp, lk, hk, run) kept the current frames, rescaled and gridded. All 30 Luna sheets came out OK; 10 needed a retry after a 429 burst limit.

**QA:**
- 9 of 10 pass.
- Ally S A failed: the hp guard is 14 % narrower than the ih guard.
- Every built sheet has exact 2x2 blocks and 54–61 colours (originals: 38–58), no semi-alpha, and a guard of 166–172 px.

**Fairness:**
- `body_extents.py` and the reach re-derivation ran on both runs.
- `hit-fairness.test.js` + `round.test.js`: 20/20 pass on both runs.
- The three-quarter stance and the bigger heads push the guard fists and chest forward. Body extents grow by up to +14 px guard and +13 px chest (Ally S 31/23 → 44/36). Resting distance (`pairGap`, clamped 60–108) grows a little to match. Gameplay reach does not change, because `reach[id]` is re-derived to keep the tuned `_old` values.

## Projectile specials (Dec 5, FGDF-20/22: Roman's Laptop Hadouken)
- Dedicated sp row: people.json `sp_prop` + run.py SHEETS["sp"] (SP_THROW poses: guard, prop appears, hold, wind-up, release with empty hands, follow-through).
  build.py uses <run>/<id>/sp/sheet_raw.png when present (strike.sp = [4, 5]) instead of repointing sp at hp; list the id in index.json `sp_rows`.
- Projectile strip: `py pipeline_chibi/projectile.py gen <id> <dir> @<desc.txt>` (Luna 2x2 flight frames), then
  `build <dir> game/public/img/duel/fx/<name> --w 76` (2x grid + outline, right-facing strip); list it in index.json `fx[id]`.
- Game config: roster.js PROJECTILES (speed, dmg, kb, up, stun, startup, recover, spawnX, y, r, fps) + `specialFx: "projectile"`.
- In-game frames/GIF/MP4: `py pipeline_chibi/special_shots.py http://127.0.0.1:8799 <out> --id <id>` (wrangler dev on 8799).

## Rush specials + guaranteed hits (Dec 5, FGDF-22/23)
- people.json `"sp_kind": "rush"` + `sp_prop`: run.py draws an 8-frame sp row (0 guard, 1 prop appears, 2 wind-up, 3-6 spin loop, 7 landing);
  build.py builds it 2x4 with strike.sp = [3, 6] and drops stray neighbour-cell bits (DESPECK). List the id in index.json `sp_rows`.
- Game: roster.js RUSHES (dmg, speed, startup, recover, kb/up/stun, hover, spinFps, bursts, pushBack) + `specialFx: "rush"`.
- Every special is a guaranteed hit (game.js SPECIAL_HIT / specialHit): target locked at the wind-up; a homing star tops up if the special's own effects miss.
- special_shots.py: `--jump` (rival keeps jumping), `--n` frames; key stills 1_startup / 2_release / 3_mid / 4_hit.
