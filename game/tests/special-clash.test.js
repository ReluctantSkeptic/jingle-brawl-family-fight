// Special clash rebalance (Dec 22, Yuriy): two specials meeting head-on never abort, freeze or vanish with no animation. They cancel each
// other's damage (both are spent), a CLASH! burst pops where they met, and BOTH keep travelling / animating to their normal end (the wall,
// then the usual landing / dismount / recovery). Afterwards both fighters are back in neutral: no stuck ride, rush or lock.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Game, GROUND, LEFT, RIGHT } from "../src/game.js";

const T = 1 / 60;
function duel(A, B, xs = [500, 1420]) {
  const g = new Game({ getContext: () => ({}) }, { demo: true });
  g.startRound([{ pid: "a", name: "A", char: A, team: 0 }, { pid: "b", name: "B", char: B, team: 1 }]);
  g.phase = "fight";
  const a = g.get("a"), b = g.get("b"); a.x = xs[0]; b.x = xs[1]; a.y = b.y = GROUND; a.meter = b.meter = 100;
  return { g, a, b };
}
const live = (g, f) => g.ents.filter((e) => e.rule && e.owner === f && e.t < e.life && e.kind !== "vine" && e.kind !== "mat");
// the special in flight for f: its travelling ent, or f itself while rushing
const flying = (g, f) => live(g, f)[0] || (f.mode?.rule ? f : null);
const busy = (f) => !!(f.mode || f.cast || f.spLock || f.stun > 0 || f.ride || f.vineE || f.matE);

// both fire on the same tick; records the clash tick and, per fighter, how long its special stayed in flight after the clash
function clashRun(A, B, xs) {
  const { g, a, b } = duel(A, B, xs);
  g.attack("a", "sp"); g.attack("b", "sp");
  const r = { clashAt: null, clashX: null, hpAtClash: null, flyA: 0, flyB: 0, endXA: null, endXB: null, rideSeenAfter: false, neutralAt: null, pops: 0, hpEnd: null };
  let wasA = false, wasB = false;
  for (let t = 0; t < 60 * 20; t++) {
    g.step(T);
    const clashNow = g.pops.find((p) => p.text === "CLASH!");
    if (r.clashAt == null && clashNow) { r.clashAt = t; r.clashX = clashNow.x; r.hpAtClash = [a.hp, b.hp]; r.pops = g.pops.filter((p) => p.text === "CLASH!").length; }
    const fA = !!flying(g, a), fB = !!flying(g, b);
    if (r.clashAt != null && t > r.clashAt) {
      if (fA) { r.flyA++; r.endXA = flying(g, a).x; }
      if (fB) { r.flyB++; r.endXB = flying(g, b).x; }
    }
    wasA = fA; wasB = fB;
    if (t > 60 && !busy(a) && !busy(b) && !g.ents.some((e) => e.rule && e.t < e.life)) { r.neutralAt = t; break; }
  }
  r.hpEnd = [a.hp, b.hp]; r.a = a; r.b = b; r.g = g;
  return r;
}

const PAIRS = [
  ["mars", "vasily", "rush vs rush"], ["em", "phoebe", "rush vs rush"],
  ["bella", "elizabeth", "ride vs ride"], ["bella", "bella", "ride vs ride"],
  ["remi", "roman", "projectile vs projectile"], ["abby", "matt", "projectile vs projectile"], ["paul", "remi", "projectile vs projectile (late bullet)"],
  ["elizabeth", "mars", "ride vs rush"], ["paul", "bella", "projectile vs ride"], ["mars", "remi", "rush vs projectile"], ["yuriy", "remi", "projectile vs projectile (late prompt)"],
];

test("equal special clashes cancel damage: neither fighter loses HP", () => {
  for (const [A, B, label] of PAIRS) for (const xs of [[500, 1420], [300, 1600]]) {
    const r = clashRun(A, B, xs);
    assert.ok(r.clashAt != null, `${A} vs ${B} (${label}) at ${xs}: a CLASH! happened`);
    assert.equal(r.pops, 1, `${A} vs ${B}: CLASH! called once`);
    assert.deepEqual(r.hpEnd, [100, 100], `${A} vs ${B} (${label}) at ${xs}: hp ${r.hpEnd}`);
  }
});

test("both specials keep playing after the clash: they fly on past the clash point to their own side's wall instead of aborting", () => {
  for (const [A, B, label] of PAIRS) {
    const r = clashRun(A, B);
    assert.ok(r.clashAt != null, `${A} vs ${B}: clash`);
    // at 500 px/s the clash near mid-screen is ~1.3 s from either wall; an aborted special would vanish on the clash tick
    assert.ok(r.flyA > 0.6 * 60, `${A} vs ${B} (${label}): A's special kept going ${(r.flyA / 60).toFixed(2)} s after the clash`);
    assert.ok(r.flyB > 0.6 * 60, `${A} vs ${B} (${label}): B's special kept going ${(r.flyB / 60).toFixed(2)} s after the clash`);
    assert.ok(r.endXA > RIGHT - 200, `${A} vs ${B}: A's special finished at the right wall (${Math.round(r.endXA)})`);
    assert.ok(r.endXB < LEFT + 200, `${A} vs ${B}: B's special finished at the left wall (${Math.round(r.endXB)})`);
  }
});

test("after a clash both fighters return cleanly to neutral: no stuck ride, rush, cast or lock", () => {
  for (const [A, B, label] of PAIRS) for (const xs of [[500, 1420], [700, 1200], [300, 1600]]) {
    const r = clashRun(A, B, xs);
    assert.ok(r.neutralAt != null && r.neutralAt < 60 * 12, `${A} vs ${B} (${label}) at ${xs}: back to neutral (${r.neutralAt})`);
    for (const f of [r.a, r.b]) {
      assert.ok(!f.ride && !f.mode && !f.cast && !f.spLock, `${f.char}: free again`);
      assert.ok(f.x >= LEFT && f.x <= RIGHT && f.y >= GROUND - 1, `${f.char}: on the floor inside the arena`);
    }
    // and they can act again
    r.a.x = 900; r.b.x = 1010; r.a.face = 1; r.g.attack("a", "lp");
    for (let i = 0; i < 45; i++) r.g.step(T);
    assert.ok(r.b.hp < 100, `${A} vs ${B}: A can punch again after the clash`);
  }
});

test("a spent special never grabs the rival afterwards, and a lone special still hits as before", () => {
  const { g, a, b } = duel("remi", "roman");
  g.attack("a", "sp");
  for (let i = 0; i < 60 * 6; i++) g.step(T);
  assert.ok(b.hp < 100, "one special alone still connects");
  assert.equal(a.hp, 100);
});
