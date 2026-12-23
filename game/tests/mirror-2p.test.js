// polish 2p (Dec 15): real two-player fairness. The left seat (P1, team 0) and the right seat must be exact mirror images:
// the same scripted fight from either side plays out identically, two strikes on one tick trade, and specials that meet resolve.
import assert from "node:assert/strict";
import { test } from "node:test";
import { index, fa, Game, W, GROUND, runFight, makeScript, firstDivergence, rng } from "./_sim2p.js";
const { MOVES } = await import("../src/roster.js");
const ids = index.chars;

test("every strike tip reaches exactly as far facing left as facing right (pixel-centre mirror)", () => {
  for (const id of ids) {
    const atlas = fa.fightAtlas(id), R = atlas.meta.directions.right, L = atlas.meta.directions.left;
    for (const row of Object.keys(atlas.meta.strike)) if (R[row]) R[row].frames.forEach((fr, i) => {
      if (!fr.tip) return;
      const r = fa.tipOffset(atlas, 1, row, fr.tip), l = fa.tipOffset(atlas, -1, row, L[row].frames[i].tip);
      assert.ok(Math.abs(r.x + l.x) < 1e-9 && r.y === l.y, id + " " + row + " " + i + ": right " + r.x + " left " + l.x);
    });
  }
});

test("mirror match: every fighter vs itself, the same inputs from either seat play out as an exact mirror", () => {
  for (const id of ids) for (const s of [1, 2, 3]) {
    const sc = makeScript(s * 7919 + ids.indexOf(id) * 62);
    const d = firstDivergence(runFight(id, id, sc), runFight(id, id, sc, { mirror: true }));
    assert.equal(d, null, id + " seed " + s + " " + JSON.stringify(d));
  }
});

test("swapped sides: A left vs B right mirrors B left vs A right (sampled pairs)", () => {
  const r = rng(99);
  for (let k = 0; k < 60; k++) {
    const A = ids[(r() * ids.length) | 0], B = ids[(r() * ids.length) | 0], sc = makeScript(k * 131 + 7);
    const d = firstDivergence(runFight(A, B, sc), runFight(B, A, sc, { mirror: true }));
    assert.equal(d, null, A + " vs " + B + " #" + k + " " + JSON.stringify(d));
  }
});

test("who the host hears first never matters: P1-first and P2-first input order give the same fight", () => {
  for (const id of ["mars", "aura", "vasily", "grandpa", "elizabeth", "faya"]) {
    const sc = makeScript(4242 + ids.indexOf(id));
    const a = runFight(id, "roman", sc), b = runFight(id, "roman", sc, { order: [1, 0] });
    assert.deepEqual(a.log, b.log, id);
  }
});

test("two strikes connecting on the same tick trade: both fighters are hit (P1 no longer cancels P2)", () => {
  for (const move of ["lp", "lk", "hp", "hk"]) {
    const g = new Game({ getContext: () => ({}) }, { demo: true });
    g.startRound([{ pid: "a", name: "A", char: "roman", team: 0 }, { pid: "b", name: "B", char: "roman", team: 1 }]);
    g.phase = "fight";
    const a = g.get("a"), b = g.get("b"); a.x = 900; b.x = 1020;
    g.attack("a", move); g.attack("b", move);
    for (let i = 0; i < 40; i++) g.step(1 / 60);
    assert.ok(a.hp < 100 && b.hp < 100 && a.hp === b.hp, move + ": " + a.hp + " vs " + b.hp);
  }
});

function bothFire(A, B) {
  const g = new Game({ getContext: () => ({}) }, { demo: true });
  g.startRound([{ pid: "a", name: "A", char: A, team: 0 }, { pid: "b", name: "B", char: B, team: 1 }]);
  g.phase = "fight";
  const a = g.get("a"), b = g.get("b"); a.x = 500; b.x = 1420; a.meter = b.meter = 100;
  g.attack("a", "sp"); g.attack("b", "sp");
  const busy = (f) => !!(f.mode || f.cast || f.spLock || f.stun > 0 || f.ride);
  for (let t = 0; t < 60 * 12; t++) { g.step(1 / 60); if (t > 40 && !busy(a) && !busy(b) && !g.ents.some((e) => e.rule && e.t < e.life)) return { s: t / 60, a, b }; }
  return { s: Infinity, a, b };
}

test("a ridden or thrown special meeting a rush special head-on clashes instead of stalling ~10 s", () => {
  for (const [A, B] of [["elizabeth", "mars"], ["elizabeth", "vasily"], ["bella", "esty"], ["elizabeth", "elizabeth"], ["bella", "paul"], ["ally_b", "elizabeth"]]) {
    const r = bothFire(A, B);
    assert.ok(r.s < 8, A + " vs " + B + " took " + r.s + " s");
    assert.ok(!r.a.ride && !r.b.ride, "nobody is left riding a special that is gone");
  }
});

test("same special from both seats on the same tick does the same damage to both (vines and mats trade)", () => {
  for (const id of ["faya", "grandpa_st", "inna", "liliya", "mars", "aura", "yuriy"]) {
    const r = bothFire(id, id);
    assert.equal(r.a.hp, r.b.hp, id + ": " + r.a.hp + " vs " + r.b.hp);
  }
});
