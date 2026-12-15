// audit 2026-12-15: regressions for the bugs the audit fixed.
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadAll } from "./_atlasNode.js";
const { index } = await loadAll();
const { Game, GROUND, JUMP_BUFFER } = await import("../src/game.js");
const { AIR_MOVE } = await import("../src/roster.js");
const T = 1 / 60;
function duel(a = "roman", b = "roman", gap = 108) {
  const g = new Game({ getContext: () => ({}) }, {});
  g.startRound([{ pid: "a", name: "A", char: a, team: 0 }, { pid: "b", name: "B", char: b, team: 1 }]);
  g.phase = "fight"; g.timer = 1e9;
  const A = g.get("a"), B = g.get("b"); A.x = 960 - gap / 2; B.x = 960 + gap / 2; A.inv = B.inv = 0; A.face = 1; B.face = -1;
  return { g, A, B };
}
const run = (g, s) => { for (let i = 0; i < Math.round(s * 60); i++) g.step(T); };

test("two rush specials fired head-on bounce off each other instead of locking both fighters until time runs out", () => {
  const riders = index.chars.filter((c) => { const { g, A } = duel(c, "roman", 1000); A.meter = 100; g.attack("a", "sp"); run(g, 1); return !!A.mode?.rule; });
  assert.ok(riders.length >= 5, riders.join());
  for (const a of riders) for (const b of riders) {
    const { g, A, B } = duel(a, b, 900); A.meter = B.meter = 100; g.attack("a", "sp"); g.attack("b", "sp");
    let t = 0; for (; t < 8 * 60 && (t < 30 || A.mode || B.mode || A.cast || B.cast); t++) g.step(T);
    assert.ok(t < 8 * 60, `${a} vs ${b}: still locked after 8 s`);
    assert.equal(A.hp, 100); assert.equal(B.hp, 100);
  }
});

test("a grounded punch or kick is not cancelled into a jump (no standing art in the air); a late jump press fires when it ends", () => {
  for (const move of ["lp", "hp", "lk", "hk"]) {
    const { g, A } = duel("roman", "roman", 900);
    g.attack("a", move); run(g, 0.05); g.jump("a"); run(g, 0.05);
    assert.equal(A.y, GROUND, move + ": jumped out of the attack");
    const end = A.atk.m.startup + A.atk.m.active + A.atk.m.recover;
    while (A.atk && A.atk.t < end - JUMP_BUFFER / 2) g.step(T);
    g.jump("a"); assert.equal(A.y, GROUND);
    run(g, 0.3); assert.ok(A.y < GROUND - 20, move + ": the buffered jump did not fire");
  }
  const { g, A } = duel("roman", "roman", 900);   // an early press is dropped, not stored for later
  g.attack("a", "hk"); g.jump("a"); run(g, 1.2); assert.equal(A.y, GROUND);
});

test("a button pressed on the takeoff tick is a jump attack, never a ground or crouch move that rises with the jump", () => {
  for (const b of ["lp", "lk"]) {
    const { g, A } = duel("roman", "roman", 900);
    g.setInput("a", { d: true }); g.step(T);
    g.setInput("a", {}); g.jump("a"); g.attack("a", b);
    assert.equal(A.atk.move, AIR_MOVE[b]);
  }
});
