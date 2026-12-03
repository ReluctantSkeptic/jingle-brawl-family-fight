# Sprite bake-off: Roman, idle row (Dec 3 2026)

Same row, same character, two methods. Game format: 256x208 cell, pivot 128,203, facing right, FIGHT_SCALE 1.25.
Both methods get the same placement step (common.py fit_cell): one shared scale per row so the median figure height equals Roman's run-row height (187.5 px), feet on y=203, centred on the run row's torso x. Left = exact mirror.

## Method A: trimmed battle-row skill (hatch-pet row strip) + Luna
- `method_a.py`: own sheet frames (run 0, run 3, lp 0) x4 as the identity ref, then one `codex exec -m gpt-6-luna` image call for a 6-frame strip on cyan. Code only keys, splits and places.
- `method_a/`: take 1, my first character description (said "short dark hair" and did not stress the chibi look). Luna drew it off-model. 29,797 tokens, about 42 s.
- `method_a_take2/`: corrected description (curly hair, chibi big head) plus a save-path fix. 31,271 tokens, 64.5 s.
- Luna ran at the user's Codex config effort (xhigh).

## Method B: agent-sprite-forge (539cdd6), used as intended
- `master_still.py generate` (route codex-cli, 1 take), then `approve`, then `video2dsprite/sprite_set.py plan --actions idle`, then `run`.
- The master is a Codex image call. Forge runs it with `--ignore-user-config`, reasoning low and no `-m`, so it can't pick Luna. 42 s, tokens not reported.
- The idle comes from one 6 s 720p image-to-video clip through the local Grok CLI (grok-acp, about 30 s, estimateUsd 0). The last frame can't be pinned on this route.
- Forge keyed, gated (all pass), registered and picked a 70-frame / 2.9 s loop at 24 fps; status needs-visual-review.
- `method_b_fit.py` maps the package atlas into game cells: `game_cells/full_loop` has all 70 frames, `game_cells/sampled8` has 8 evenly sampled frames at 365 ms.

## Review
- `compare/compare_2up_ingame.png` and `compare/compare_2up_loop.gif` compare A take 2 with B sampled8.
- `compare/a_take1/` shows the same comparison with A take 1. `compare/closeup_x3.png` shows A1, A2 and B.
- Each method folder has `strip_ingame.png`, `strip_2x.png`, `loop_2x.gif` and `row_cells_right_left.png`.
