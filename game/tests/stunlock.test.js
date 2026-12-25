// polish 2p: no loops. A hit that lands before the rival had any time to act keeps counting toward the combo cap, so mashing at
// the wall always reaches the cap's knockdown + invulnerability instead of restarting the combo forever.
import assert from "node:assert/strict";
import { test } from "node:test";
import { index, Game, rng } from "./_sim2p.js";
const { COMBO_CAP, COMBO_GRACE } = await import("../src/game.js");

function duel(id = "mars") {
  const g = new Game({ getContext: () => ({}) }, { demo: true });
  g.startRound([{ pid: "a", name: "A", char: id, team: 0 }, { pid: "b", name: "B", char: "remi", team: 1 }]);
  g.phase = "fight"; return g;
}

test("a hit on the tick the stun runs out still counts toward the cap (and the cap still knocks down with invulnerability)", () => {
  const g = duel(), a = g.get("a"), b = g.get("b");
  b.combo = { team: 0, n: COMBO_CAP - 1, normals: COMBO_CAP - 1, dmg: 20, by: a }; b.stun = 0; b.freeT = 0;
  g.hurt(b, 3, 200, 80, 0.3, a, false, { x: b.x, y: b.y - 100 }, 1);
  assert.equal(b.combo.normals, COMBO_CAP);
  assert.ok(b.inv > 0.5, "the capped hit gives the rival its getaway invulnerability");
});

test("a rival who has been free for the grace time starts a fresh combo", () => {
  const g = duel(), a = g.get("a"), b = g.get("b");
  b.combo = { team: 0, n: 3, normals: 3, dmg: 20, by: a }; b.stun = 0;
  for (let i = 0; i < Math.ceil(COMBO_GRACE * 60) + 1; i++) g.step(1 / 60);
  assert.equal(b.combo, null);
});

test("mashing every button at the wall never locks a passive rival for more than 2.6 s or 35 damage", () => {
  const MOVES = ["lp", "lk", "hp", "hk"], ids = index.chars;
  const cases = [["mars", 13], ["elizabeth", 9], ["alla_s", 15], ["abby", 13], ["esther", 16], ["bella", 23]];
  for (const [id, s] of cases) {
    const r = rng(s * 977 + ids.indexOf(id) * 13 + 5);
    const realRandom = Math.random; Math.random = rng(3);
    const g = duel(id), a = g.get("a"), b = g.get("b"); a.meter = 0; a.x = 1700; b.x = 1800;
    let streak = 0, best = 0, from = b.hp, worstDmg = 0;
    for (let t = 0; t < 60 * 12 && g.phase === "fight"; t++) {
      g.setInput("a", { l: false, r: r() < 0.2, d: r() < 0.25 });
      if (r() < 0.5) g.attack("a", MOVES[(r() * 4) | 0]);
      if (r() < 0.03) g.jump("a");
      g.step(1 / 60);
      if (b.stun > 0 || g.time < b.hitStopUntil) { if (!streak) from = b.hp; streak++; best = Math.max(best, streak); worstDmg = Math.max(worstDmg, from - b.hp); } else streak = 0;
    }
    Math.random = realRandom;
    assert.ok(best / 60 <= 2.6 && worstDmg <= 35, id + ": locked " + (best / 60).toFixed(2) + " s for " + worstDmg);
  }
});

test("spamming Big Kick (hk) in a corner pushes attacker back and never locks defender past the cap", () => {
  const g = duel("mars"), a = g.get("a"), b = g.get("b");
  a.meter = 0; b.meter = 0; a.x = 1700; b.x = 1810; a.face = 1; b.face = -1;
  b.hp = 500; b.maxHp = 500;
  let streak = 0, bestStreak = 0, shortGap = 0, effStreak = 0, bestEff = 0;
  for (let t = 0; t < 60 * 6; t++) {
    if (t % 6 === 0) g.attack("a", "hk");
    g.step(1 / 60);
    const cantAct = b.stun > 0 || g.time < b.hitStopUntil;
    if (cantAct) {
      streak++; bestStreak = Math.max(bestStreak, streak);
      effStreak += 1 + shortGap; shortGap = 0;
      bestEff = Math.max(bestEff, effStreak);
    } else {
      streak = 0; shortGap++;
      if (shortGap > 15) { effStreak = 0; shortGap = 0; }
    }
  }
  assert.ok(a.x < 1660, "corner pushback pushes attacker away from the corner (a.x=" + Math.round(a.x) + ")");
  assert.ok(bestEff / 60 <= 2.4, "Big Kick spam cannot lock defender continuously (" + (bestEff / 60).toFixed(2) + "s)");
});

test("Winter Backyard planter wall: spamming kicks at the wall face cannot lock the defender", () => {
  const g = duel("mars");
  g.stageId = "village";
  const a = g.get("a"), b = g.get("b");
  a.meter = 0; b.meter = 0; a.x = 1440; b.x = 1545; a.face = 1; b.face = -1;
  b.hp = 500; b.maxHp = 500;
  let effStreak = 0, bestEff = 0, shortGap = 0;
  for (let t = 0; t < 60 * 6; t++) {
    g.setInput("a", { l: false, r: t % 20 < 4, d: false });
    if (t % 6 === 0) g.attack("a", t % 12 === 0 ? "lk" : "hk");
    g.step(1 / 60);
    const cantAct = b.stun > 0 || g.time < b.hitStopUntil;
    if (cantAct) { effStreak += 1 + shortGap; shortGap = 0; bestEff = Math.max(bestEff, effStreak); }
    else { shortGap++; if (shortGap > 15) { effStreak = 0; shortGap = 0; } }
  }
  assert.ok(bestEff / 60 <= 2.2, "Backyard wall kick spam cannot lock defender (" + (bestEff / 60).toFixed(2) + "s)");
});

test("downed fighter after combo cap cannot be re-hit while falling and wakes up with invulnerability", () => {
  const g = duel("mars"), a = g.get("a"), b = g.get("b");
  b.combo = { team: 0, n: COMBO_CAP - 1, normals: COMBO_CAP - 1, juggles: 0, dmg: 20, by: a, startedAt: g.time };
  b.stun = 0; b.freeT = 0;
  assert.equal(g.hurt(b, 4, 260, 60, 0.3, a, false, { x: b.x, y: b.y - 100 }, 1), true);
  assert.equal(b.downed, true, "capped hit marks defender downed");
  // Even if invulnerability were zeroed, a downed fighter cannot be re-hit
  b.inv = 0;
  assert.equal(g.hurt(b, 4, 260, 60, 0.3, a, false, { x: b.x, y: b.y - 100 }, 1), false, "downed fighter rejects hits");
  // Step until landed and stun ends -> wake-up grants invulnerability
  for (let i = 0; i < 90 && b.downed; i++) g.step(1 / 60);
  assert.equal(b.downed, false, "defender wakes up after landing");
  assert.ok(b.inv >= 0.6, "wake-up grants free invulnerability (" + b.inv.toFixed(2) + "s)");
});

test("hitstun scales down across consecutive hits while normal 2-3 hit combos still connect", () => {
  const g = duel("mars"), a = g.get("a"), b = g.get("b");
  a.x = 800; b.x = 900; a.face = 1; b.face = -1;
  g.hurt(b, 3, 50, 0, 0.3, a, false, { x: b.x, y: b.y - 100 }, 1);
  const stun1 = b.stun;
  b.stun = 0.05;
  g.hurt(b, 4, 50, 0, 0.3, a, false, { x: b.x, y: b.y - 100 }, 1);
  const stun2 = b.stun;
  b.stun = 0.05;
  g.hurt(b, 4, 50, 0, 0.3, a, false, { x: b.x, y: b.y - 100 }, 1);
  const stun3 = b.stun;
  assert.equal(b.combo.normals, 3, "3-hit combo connects cleanly");
  assert.ok(stun2 < stun1 && stun3 < stun2, "hitstun decays each hit: " + [stun1, stun2, stun3].map((v) => v.toFixed(3)).join(" > "));
});
