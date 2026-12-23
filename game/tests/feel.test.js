// polish r2 (Dec 15): fighting-game feel. Hitstop weight, block freeze + blockstun, reversal buffer, light-into-special cancel, counter hits.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Game, GROUND } from "./_sim2p.js";
const { HIT_STOP, INPUT_BUFFER, BLOCK_STUN } = await import("../src/game.js");

function duel(a = "yuriy", b = "paul", gap = 120) {
  const g = new Game({ getContext: () => ({}) }, { demo: true });
  g.startRound([{ pid: "p1", name: "a", char: a, team: 0 }, { pid: "p2", name: "b", char: b, team: 1 }]);
  g.phase = "fight"; g.timer = 99;
  const p1 = g.get("p1"), p2 = g.get("p2");
  p1.x = 900; p2.x = 900 + gap; p1.face = 1; p2.face = -1; p1.meter = p2.meter = 0;
  return { g, p1, p2 };
}
const run = (g, n, each) => { for (let i = 0; i < n; i++) { each?.(i); g.step(1 / 60); } };

test("hitstop is weighted: light 4f, heavy 7f, finisher 12f, and both fighters freeze the same", () => {
  assert.ok(Math.abs(HIT_STOP.light * 60 - 4) < 0.1 && Math.abs(HIT_STOP.heavy * 60 - 7) < 0.1 && Math.abs(HIT_STOP.finish * 60 - 12) < 0.1);
  const { g, p1, p2 } = duel();
  g.attack("p1", "lp"); let hitAt = -1;
  run(g, 20, () => { if (hitAt < 0 && p2.hp < 100) hitAt = g.time; });
  assert.ok(p2.hp < 100, "the jab lands");
  const { g: g2, p1: a, p2: b } = duel(); g2.attack("p1", "lp");
  for (let i = 0; i < 20 && b.hp === 100; i++) g2.step(1 / 60);
  assert.equal(a.hitStopUntil, b.hitStopUntil);
  assert.ok(a.hitStopUntil - g2.time > HIT_STOP.light - 0.02);
});

test("a blocked strike freezes both fighters and puts the defender in blockstun", () => {
  const { g, p1, p2 } = duel();
  g.guard("p2", true); g.attack("p1", "lp");
  for (let i = 0; i < 20 && !(p2.blockT > 0); i++) g.step(1 / 60);
  assert.ok(p2.blockT > 0 && p2.blockT <= BLOCK_STUN, "blockstun set");
  assert.equal(p1.hitStopUntil, p2.hitStopUntil, "both freeze on block");
  g.attack("p2", "lp");
  assert.equal(p2.atk, null, "cannot swing out of blockstun at once");
  for (let i = 0; i < 30 && !(g.time >= p2.hitStopUntil && p2.blockT < 0.05); i++) g.step(1 / 60);
  g.attack("p2", "lp"); assert.equal(p2.atk, null, "still in blockstun");
  run(g, 6);
  assert.ok(p2.atk, "the buffered press fires on the first free frame");
});

test("a press made in the last frames of hitstun comes out as a reversal; an early one is dropped", () => {
  const { g, p1, p2 } = duel();
  p2.stun = 0.05; g.attack("p2", "lp");
  run(g, 8);
  assert.ok(p2.atk || p2.hp < 100 || p1.hp < 100, "reversal jab came out");
  const d = duel(); d.p2.stun = 0.5; d.g.attack("p2", "lp");
  run(d.g, 40);
  assert.equal(d.p2.atk, null, "a press 0.5 s early is not kept");
  assert.ok(INPUT_BUFFER >= 4 / 60 && INPUT_BUFFER <= 6 / 60 + 1e-9);
});

test("a special pressed during a connecting jab cancels into the special; a whiffed jab does not", () => {
  const { g, p1, p2 } = duel(); p1.meter = 100;
  g.attack("p1", "lp"); g.attack("p1", "sp");
  run(g, 25);
  assert.ok(p1.meter < 100 || p1.cast || p1.mode || g.casts.length || g.ents.length, "the special fired from the jab");
  const w = duel("yuriy", "paul", 700); w.p1.meter = 100;
  w.g.attack("p1", "lp"); w.g.attack("p1", "sp");
  run(w.g, 25);
  assert.equal(w.p1.meter >= 99, true, "no cancel on a whiff (meter kept)");
});

test("hitting a fighter during their wind-up is a COUNTER: extra freeze and one callout", () => {
  const { g, p1, p2 } = duel("yuriy", "paul", 120);
  g.attack("p2", "hk");   // slow startup
  g.attack("p1", "lp");
  for (let i = 0; i < 20 && p2.hp === 100; i++) g.step(1 / 60);
  assert.ok(p2.hp < 100, "the jab beats the big kick's startup");
  assert.ok(g.pops.some((p) => p.text === "COUNTER!"), "COUNTER! callout");
  assert.ok(p1.hitStopUntil - g.time > HIT_STOP.light, "counter freezes longer than a plain jab");
});
