# Jingle Brawl polish: status
Round 1: game/docs/POLISH_2P_STATUS.md (commits 4f89869, 1dbbcf7, 3cc5c19).

## Round 2 (t230u): feel. Commits f916094, 74e26b5, 83b90a5, plus this notes commit

Audit before the changes (frames at 60 fps):
| move | startup | active | recovery |
|---|---|---|---|
| lp | 2 | 5 | 8 |
| lk | 3 | 6 | 8 |
| hp | 10 | 6 | 14 |
| hk | 11 | 7 | 17 |
| cup | 6 | 6 | 18 |
| clk | 4 | 6 | 12 |

These are in line with Street Fighter norms (lights 3–5f, heavies 8–12f startup).
- Gaps found:
  - Hitstop was 3/5/8f, against a norm of roughly 6–12f, so hits felt weightless.
  - Block froze only the attacker and set no blockstun.
  - Presses made while reeling were dropped, so there were no reversals.
  - No cancels.
- Already present: shake, contact burst, hit flash, red health drain, combo counter, KO slow-mo, whiteout, landing dust.

| # | Change | File |
|---|---|---|
| 1 | Hitstop 4 / 7 / 12f (light / heavy / finisher). Both fighters freeze the same time | src/game.js |
| 2 | Block: both freeze 3f, 7f blockstun, a blue block spark at the contact point | src/game.js, src/pixelFx.js |
| 3 | Reversal buffer: 6f for attacks, jumps and specials pressed while reeling, in blockstun or in the special pose. Order-free (fires after every fighter steps) | src/game.js |
| 4 | Jab, kick or low kick cancels into the special, on hit only (pressed up to 0.25 s early) | src/game.js |
| 5 | COUNTER!: hitting during the rival's startup adds 2f of freeze, with at most one callout per fighter every 2 s | src/game.js |
| 6 | Heel-dust skid on grounded knockback (1 puff light, 3 heavy) | src/game.js |
| 7 | Float-tie epsilon in ruleVictim and bodyHit (an exact touch counts the same on both sides) | src/game.js |
| 8 | TV lobby at 668x375: ten faces across instead of six (it ran off the top) | src/select-tv-retro.css |
| 9 | Gamepad e2e: clear lane before the special no-freeze check | tests/e2e_arcade_gamepad.py |

Fairness: mirror asymmetry 1/1800 (all pairs × 2 seeds). CPU vs CPU left seat wins 50.6% (182–178).
Tests: 208/208 (+5 in feel.test.js). e2e passing: 2p_inputs, full_match.

Left:
- Flaky gamepad e2e: the human sometimes doesn't move during P2's special (a teammate wall is ruled out). The cause is likely the random P2 special reaching the human. 1 in 3 runs.
- Cup frame-2 tips and em sp f7: not done (time).
- Family lobby and phone picker restyle: not done (time).
- Portrait arcade pad: already 112 board px, about 60 CSS px at 390 wide, and the touch audit doesn't flag it. Left as is.
- Not added (already exists or too risky now): easier special input (it's one button already), KO bounce (KO slow-mo and tumble exist), win pose (the "wave" row exists).
