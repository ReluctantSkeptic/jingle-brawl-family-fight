// Hitbox fairness (Dec 4 hitbox round). Size changes how a hit LOOKS (where the pixel burst sits, how close bodies rest),
// never whether it lands: reach stays the per-fighter tuned value, the hurtbox is the same for everyone, and every normal
// still connects at every resting distance, smallest vs largest fighter, both ways.
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadAll } from "./_atlasNode.js";
const { index, fa } = await loadAll();
const { Game, GROUND, BODY_HALF, MIN_PAIR, pairGap } = await import("../src/game.js");
const { MOVES } = await import("../src/roster.js");
const pfx = await import("../src/pixelFx.js");

const g = new Game({ getContext: () => ({}) }, {});
const ids = index.chars, H = index.heights.rank || index.heights.scale;   // relative height (baked sheets: frozen rank)
const byHeight = ids.slice().sort((a, b) => H[a] - H[b]);
const SMALL = byHeight.slice(0, 2), LARGE = byHeight.slice(-3);   // remi, shiloh / grandpa, slavic, vasily|paul|yuriy
const EXTREMES = [...SMALL, ...LARGE, "roman"];
const NORMALS = ["lp", "hp", "lk", "hk"];
const ticks = (m) => { const out = []; for (let t = m.startup; t < m.startup + m.active; t += 1 / 60) out.push(t); return out; };
const fighter = (char, x, face) => ({ char, x, y: GROUND, face });

test("extremes are what we think: two smallest kids about 60% of the largest adults (Dec 5: kids ~20% taller)", () => {
  assert.ok(H[SMALL[0]] < 0.72 && H[LARGE[2]] > 1.08, `${SMALL} ${LARGE}`);
  for (const id of ids) assert.ok(Array.isArray(index.body?.[id]) && index.body[id].length === 3, `body extents for ${id}`);
});

test("gameplay reach is size-blind: drawing a fighter taller or shorter never moves the gameplay strike tip forward/back", () => {
  for (const id of ids) {
    const atlas = fa.fightAtlas(id);
    for (const move of NORMALS) for (const face of [1, -1]) for (const t of ticks(MOVES[move])) {
      const f = fighter(id, 900, face), atk = { atlas, move, m: MOVES[move], t };
      const a = g.strikeTip(f, atk), tiny = g.strikeTip(f, { ...atk, atlas: { ...atlas, height: 0.5 } }), huge = g.strikeTip(f, { ...atk, atlas: { ...atlas, height: 1.2 } });
      assert.equal(a.x, tiny.x, `${id} ${move}`); assert.equal(a.x, huge.x, `${id} ${move}`);
    }
  }
});

test("hit or miss never depends on the target's size (same hurtbox for a kid and a grandpa)", () => {
  for (const id of ids) for (const move of NORMALS) for (const t of ticks(MOVES[move])) for (let d = 40; d <= 230; d += 3) {
    const f = fighter(id, 900, 1), atk = { atlas: fa.fightAtlas(id), move, m: MOVES[move], t };
    const hits = EXTREMES.map((tg) => !!g.normalImpact(f, fighter(tg, 900 + d, -1), atk, GROUND - 145));
    assert.ok(hits.every((h) => h === hits[0]), `${id} ${move} t=${t.toFixed(3)} at ${d}px: ${hits}`);
  }
  for (const tg of EXTREMES) for (const [x, y] of [[960, 760], [1000, 900], [890, 990]]) assert.equal(g.bodyHit(fighter(tg, 960, -1), x, y, 30), g.bodyHit(fighter("remi", 960, -1), x, y, 30));
});

test("resting distance: bodies touch, never closer than MIN_PAIR or further than 2 * BODY_HALF", () => {
  for (const a of ids) for (const b of ids) {
    const d = pairGap({ char: a }, { char: b });
    assert.ok(d >= MIN_PAIR && d <= 2 * BODY_HALF, `${a}+${b} ${d}`);
    assert.equal(d, pairGap({ char: b }, { char: a }));
  }
  assert.equal(pairGap({ char: "nobody" }, { char: "nobody" }), 2 * BODY_HALF, "no art: legacy spacing");
});

test("every normal connects at every resting distance, smallest vs largest fighters, both ways and both facings", () => {
  for (const atk of EXTREMES) for (const tg of EXTREMES) {
    if (atk === tg) continue;
    const atlas = fa.fightAtlas(atk), near = pairGap({ char: atk }, { char: tg });
    for (const move of NORMALS) for (const face of [1, -1]) for (let d = near; d <= 2 * BODY_HALF; d += 4) {
      const f = fighter(atk, 900, face), target = fighter(tg, 900 + face * d, -face);
      const ok = ticks(MOVES[move]).some((t) => g.normalImpact(f, target, { atlas, move, m: MOVES[move], t }, GROUND - 145));
      assert.ok(ok, `${atk} ${move} misses ${tg} at ${d}px (face ${face})`);
    }
  }
});

test("the shown contact point sits on the drawn bodies and the pixel burst covers any gap at resting distance", () => {
  for (const atk of ids) for (const tg of EXTREMES) {
    const atlas = fa.fightAtlas(atk), vis = fa.bodyExtent(fa.fightAtlas(tg));
    for (const move of NORMALS) for (const face of [1, -1]) for (const d of [pairGap({ char: atk }, { char: tg }), 2 * BODY_HALF]) {
      const f = fighter(atk, 900, face), target = fighter(tg, 900 + face * d, -face);
      for (const t of ticks(MOVES[move])) {
        const atk2 = { atlas, move, m: MOVES[move], t }, tip = g.strikeTip(f, atk2), at = g.normalImpact(f, target, atk2, GROUND - 145, tip);
        if (!at) continue;
        assert.ok(at.y >= target.y - vis.h * 0.9 - 1e-6 && at.y <= target.y, `${atk}->${tg} ${move}: burst above the drawn head`);
        assert.ok((at.x - f.x) * face >= 0 && (target.x - at.x) * face >= -1e-6, `${atk}->${tg} ${move}: burst outside the pair`);
        const edge = target.x - face * vis.chest, fist = tip.drawX, r = pfx.burstRadius(!!MOVES[move].heavy, at.cover);
        if ((edge - fist) * face > 0) assert.ok(Math.abs(at.x - fist) <= r + 1e-6 && Math.abs(edge - at.x) <= r + 1e-6, `${atk}->${tg} ${move} at ${d}px: gap ${((edge - fist) * face).toFixed(0)} not covered by r=${r.toFixed(0)}`);
      }
    }
  }
});
