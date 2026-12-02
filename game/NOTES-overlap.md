# Fighter spacing and draw order

Implemented in `src/game.js` (`separate()`, `acted()` and `drawOrder()`); tested in `tests/spacing.test.js`.

## Draw order: last actor on top
- Each fighter has an `actT` stamp from a game-wide counter (`acted()`).
- These events stamp it:
  - pressing a new move direction (`setInput`)
  - starting any attack or special (`attack`)
  - jumping (`jump`)
  - landing a hit (`hurt`, on the source).
- Being hit does not raise the target. The striker stays on top, so the fist or foot draws over the body it hits.
- `render()` draws fighters in `drawOrder()`:
  1. KO'd bodies first, underneath everyone.
  2. Everyone else from oldest `actT` to newest, so the newest is on top.
- The sort is stable, so fighters with equal stamps keep their roster order.

## Soft body separation (pushbox)
- The pushbox half-width is `BODY_HALF = 48` px, the same half-width the hurtbox uses (`bodyHit`, `normalImpact`). Grounded fighters keep their centres at least 96 px apart.
- Every authored normal (jab, punch, kick, big kick) for all 29 sheets still connects from 96 px, because `normalImpact` accepts `tip + 56 px`. The shortest move is the light kick, at about 113 px. A test enforces this for every sheet.
- At most `PUSH_SPEED * dt` (1500 px/s) is corrected per tick, so two fighters that land on top of each other ease apart instead of snapping.
- How the push is split:
  - Normally it's split evenly. Walking into someone shoves them at half walking speed, as in classic fighting games.
  - A fighter in an attack stays planted, and the other one yields.
  - A fighter pinned at `LEFT`/`RIGHT` doesn't move, and the other one takes the whole push.
- These cases are skipped:
  - KO'd fighters
  - special modes (rodeo charge, flop, stocking)
  - anyone more than 60 px above the floor, so jumping over a rival still works.
- Knockback, hit stop, attack timing, damage and specials are unchanged. Separation runs once per physics tick, after movement and attacks.
