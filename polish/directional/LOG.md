# Directional idle rebuild: audit and rounds

Branch `art/directional-idle`, from `164a952` (the version prod runs).

## Audit method

- **Measure:** upper-body mirror symmetry, meaning the IoU of the alpha mask of the top 55% of the figure folded about its own centre line. A camera-facing pose folds onto itself (about 0.85 to 0.94). A side or three-quarter pose doesn't (the run rows score about 0.6 to 0.8). The score is shown per row below.
- **Eye check:** `idle_before_after.png`, plus a contact sheet of idle 0 and 3, jab, big punch, wave, hit, fail and run for every fighter.

## Per-row verdict (right-facing)

| row | verdict |
|---|---|
| run | side-facing for all 29: left alone |
| jab, big punch, kick, big kick, special | three-quarter and attacking to the right for all 29: left alone, with timing, strike windows and tips unchanged |
| jump | starts and ends in the guard crouch, airborne cels are side or three-quarter: left alone |
| hit | recoil leans to the side: left alone |
| wave, fail | frontal by design (win celebration and defeat): left alone |
| **idle** | **frontal or central guard for all 29 (both eyes to camera, chest square): redone** |

## Idle per fighter

| fighter | sheet | idle sym before | after | run (side reference) | run cel used | scale |
|---|---|---|---|---|---|---|
| abby | new | 0.90 | 0.70 | 0.66 | 3 | 1.0 |
| alla_s | new | 0.91 | 0.75 | 0.73 | 1 | 1.0 |
| ally_b | new | 0.87 | 0.75 | 0.70 | 3 | 1.0 |
| ares | original (Astra) | 0.88 | 0.80 | 0.83 | 6 | 0.88 |
| bella | original (Astra) | 0.81 | 0.78 | 0.73 | 7 | 0.9 |
| elizabeth | original (Astra) | 0.89 | 0.70 | 0.69 | 5 | 0.88 |
| em | original (Astra) | 0.81 | 0.83 | 0.75 | 2 | 0.96 |
| esther | original (Astra) | 0.92 | 0.75 | 0.72 | 1 | 0.86 |
| esty | original (Astra) | 0.90 | 0.90 | 0.89 | 6 | 0.86 |
| faya | new | 0.89 | 0.72 | 0.71 | 2 | 1.0 |
| gracy | original (Astra) | 0.87 | 0.65 | 0.62 | 4 | 0.92 |
| grandma_kb | new | 0.85 | 0.73 | 0.71 | 0 | 1.0 |
| grandma_st | new | 0.81 | 0.85 | 0.85 | 3 | 1.0 |
| grandpa | original (Astra) | 0.85 | 0.85 | 0.85 | 1 | 0.84 |
| grandpa_st | new | 0.91 | 0.74 | 0.69 | 0 | 1.0 |
| harper | original (Astra) | 0.85 | 0.76 | 0.69 | 0 | 0.9 |
| inna | original (Astra) | 0.93 | 0.80 | 0.76 | 2 | 1 |
| liliya | new | 0.92 | 0.76 | 0.76 | 3 | 1.0 |
| mars | original (Astra) | 0.92 | 0.82 | 0.87 | 4 | 0.86 |
| matt | new | 0.91 | 0.68 | 0.63 | 0 | 1.0 |
| nora | new | 0.87 | 0.74 | 0.76 | 2 | 1.0 |
| paul | new | 0.85 | 0.72 | 0.59 | 2 | 1.0 |
| phoebe | original (Astra) | 0.94 | 0.76 | 0.75 | 2 | 0.88 |
| remi | original (Astra) | 0.76 | 0.81 | 0.74 | 6 | 0.9 |
| roman | new | 0.85 | 0.69 | 0.61 | 2 | 1.0 |
| shiloh | original (Astra) | 0.90 | 0.84 | 0.86 | 6 | 0.88 |
| slavic | original (Astra) | 0.87 | 0.81 | 0.76 | 2 | 0.98 |
| vasily | original (Astra) | 0.91 | 0.79 | 0.78 | 6 | 0.9 |
| yuriy | new | 0.86 | 0.73 | 0.73 | 2 | 1.0 |

Every original-sheet idle (the 16 Astra sheets) was clearly central, so it was redone. On those sheets only the idle row changed: all other rows, both facings, are byte-identical in the json.

## Rounds

1. Built all 29 from each fighter's own side-facing run cel (head, torso, guard arms), scaled to the idle size and 60% straightened, on that fighter's own idle legs, with a 0-2 px breathing bob over 6 cels. No new images, and no Luna. Checks passed: verify.py found 0 problems (exact left mirror geometry and alpha, feet at y=203, every non-idle row and strike unchanged), metrics.py showed idle floor error 0, and npm test passed.
2. Eye check at 3x. Fixed: old frontal hands and hair leaking at the waist seam, and arm stubs at the seam. The legs mask is now restricted to the hip span. Frames are now picked to minimise arms hanging past the seam.
3. Eye check of the in-duel standoff (`idle_standoff_mirrored.png`, right-facing vs mirrored left-facing at 1.25x). Fixed: back arms cut flat at the seam (slavic, ares and others). Arms connected to the torso now continue below the seam. Re-verified: 0 problems, and tests passed.

## Known limits

- The run cels carry a running arm swing. For a few new-sheet fighters (grandma_st, grandpa_st, roman, matt, paul) the rear arm trails behind like a boxer's cocked arm, rather than tucking in.
- Some faces stay three-quarter (abby, alla_s, ally_b, bella, gracy, harper, shiloh), because their own run art is three-quarter. The bodies and fists face right.
- Attacks still start from the old three-quarter guard, so there is a small turn on the first attack cel.
- The atlases were re-encoded as lossy WebP: new sheets at q86, originals at q74 (they were more compressed to begin with). The duel folder total went from about 12.6 MB to about 14 MB.
