# Jingle Brawl polish: status
Round 1: game/docs/POLISH_2P_STATUS.md (commits 4f89869, 1dbbcf7, 3cc5c19).

## Round 2 (t230u): feel
Audit, before the changes (60 fps frames):
- lp: 2f startup / 5f active / 8f recovery. hp: 10/6/14. hk: 11/7/17. cup: 6/6/18.
- Hitstop was light 3f, heavy 5f, finisher 8f, so hits felt weightless. Fighting-game norm is roughly 6–12f.
- Blocking froze only the attacker and set no blockstun, so a block could be answered on the very next frame.
- No buffer while reeling, so reversals were lost. No cancels.
- Already present: shake, a contact burst, hit flash, a red health drain (hpLag), combo counter, KO slow-mo, whiteout.

Done in round 2:
- Hitstop is now 4/7/12f, and both fighters freeze.
- Block: both fighters freeze 3f, 7f of blockstun, and a spark at the contact point.
- Reversal buffer: 6f for attacks, jumps and specials pressed while reeling or in blockstun.
- Jab, kick or low kick cancels into the special, on hit only.
- COUNTER! on a hit during the rival's startup: +2f freeze, one callout per fighter every 2 s.
- Float-tie epsilon in ruleVictim and bodyHit. Mirror asymmetry is now 1/1800. CPU vs CPU left seat wins 50.6% (360 matches).
- Tests: feel.test.js (5). Total 208/208.

Next: round-1 leftovers (TV lobby #char-grid, cup tips, em sp f7, portrait pad, flaky gamepad e2e), the before/after clip, and the UI contact image.
