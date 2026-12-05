// Every special is a guaranteed hit (Dec 5, Yuriy t136u): once a special's wind-up completes it deals its target at least
// game.specialHit(char), whatever the target does: jumping, running away, cornered at the edge behind the caster's back, or
// invulnerable for a while. Plus Vasily's rush special (FGDF-23): spins toward the target until it connects once.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Game, GROUND, LEFT, RIGHT, SPECIAL_HIT } from "../src/game.js";
import { BY_ID } from "../src/roster.js";

const T = 1 / 60;
function duel(caster, rival = "remi", xs = [600, 1300]) {
  const g = new Game({ getContext: () => ({}) }, {});
  g.startRound([{ pid: "a", name: "A", char: caster, team: 0 }, { pid: "b", name: "B", char: rival, team: 1 }]);
  g.phase = "fight";
  const a = g.get("a"), b = g.get("b");
  a.x = xs[0]; b.x = xs[1]; a.y = b.y = GROUND; a.inv = b.inv = 0; a.face = Math.sign(b.x - a.x); b.meter = 0;
  return { g, a, b };
}
// run until the target has taken the guaranteed damage (or give up after `s` seconds); `each` acts for the target every tick
function cast(g, a, b, { side = Math.sign(b.x - a.x) || 1, each = () => {}, s = 10 } = {}) {
  a.meter = 100; g.attack("a", "sp", side); assert.ok(a.cast, `${a.char} special starts`);
  const need = g.specialHit(a.char);
  for (let i = 0; i < s * 60 && 100 - b.hp < need; i++) { each(i); g.step(T); if (g.phase !== "fight") break; }
  return { need, got: 100 - b.hp };
}
const IDS = Object.keys(BY_ID);

test("every fighter's special has a guaranteed damage in the existing range (cost stays the full meter)", () => {
  for (const id of IDS) { const n = new Game({ getContext: () => ({}) }, {}).specialHit(id); assert.ok(n >= 9 && n <= 24, `${id} ${n}`); }
  assert.equal(SPECIAL_HIT.present, 14);
});

test("guaranteed: standing rival, every fighter", () => {
  for (const id of IDS) { const { g, a, b } = duel(id); const { need, got } = cast(g, a, b); assert.ok(got >= need, `${id}: ${got}/${need}`); }
});

test("guaranteed: the rival keeps jumping, every fighter", () => {
  for (const id of IDS) {
    const { g, a, b } = duel(id);
    const { need, got } = cast(g, a, b, { each: () => { if (b.y >= GROUND - 1 && b.stun <= 0) g.jump("b"); } });
    assert.ok(got >= need, `${id}: ${got}/${need}`);
  }
});

test("guaranteed: the rival runs away to the far edge, every fighter", () => {
  for (const id of IDS) {
    const { g, a, b } = duel(id, "paul", [400, 900]);
    const { need, got } = cast(g, a, b, { each: () => g.setInput("b", { r: true }) });
    assert.ok(got >= need, `${id}: ${got}/${need}`);
  }
});

test("guaranteed: cornered behind the caster's back (caster faces the other wall), every fighter", () => {
  for (const id of IDS) {
    const { g, a, b } = duel(id, "remi", [1500, RIGHT]);
    a.face = -1; g.aim(a, -1);
    const { need, got } = cast(g, a, b, { side: -1 });
    assert.ok(got >= need, `${id}: ${got}/${need}`);
  }
});

test("guaranteed: an invulnerable rival is hit as soon as it can be, every fighter", () => {
  for (const id of IDS) {
    const { g, a, b } = duel(id);
    const { need, got } = cast(g, a, b, { each: (i) => { if (i === 25) b.inv = 1.6; } });
    assert.ok(got >= need, `${id}: ${got}/${need}`);
  }
});

test("2v2: the special locks the nearest enemy at the wind-up and lands on that one", () => {
  for (const id of ["roman", "vasily", "esther", "abby", "yuriy"]) {
    const g = new Game({ getContext: () => ({}) }, {});
    g.startRound([["a", "roman", 0], ["c", "slavic", 0], ["b", "remi", 1], ["d", "paul", 1]].map(([pid, char, team]) => ({ pid, name: pid, char: pid === "a" ? id : char, team })));
    g.phase = "fight";
    const a = g.get("a"), b = g.get("b"), d = g.get("d"); g.get("c").x = LEFT;
    a.x = 700; b.x = 1100; d.x = 1600; [a, b, d].forEach((f) => { f.inv = 0; f.y = GROUND; }); a.face = 1;
    const { need, got } = cast(g, a, b);
    assert.ok(got >= need, `${id} hits the locked target ${got}/${need}`);
  }
});

const V = BY_ID.vasily.rush;
test("Vasily's Venik Hurricane: spins toward the rival (tracking a jump), one damage event, push-back, landing and locked recovery", () => {
  const { g, a, b } = duel("vasily", "remi", [400, 1500]);
  assert.equal(BY_ID.vasily.specialFx, "rush"); assert.equal(V.dmg, 16);
  a.meter = 100; g.attack("a", "sp", 1);
  for (let i = 0; i < Math.round(V.startup * 60) + 2; i++) g.step(T);
  assert.equal(a.mode?.type, "rush", "spinning after the wind-up"); const x0 = a.x;
  for (let i = 0; i < 20; i++) g.step(T); assert.ok(a.x > x0 + V.speed * 0.25, "travels toward the rival");
  g.jump("b");
  let hits = 0, hp = b.hp;
  for (let i = 0; i < 300 && a.mode; i++) { g.step(T); if (b.hp < hp) { hits++; hp = b.hp; } }
  assert.equal(a.mode, null); assert.equal(hits, 1); assert.equal(b.hp, 100 - V.dmg, "one damage event");
  const leaves = g.parts.filter((q) => q.type === "crumb" && /^#(2f7d2a|5cae38|9bd155)/.test(q.c));
  assert.ok(leaves.length >= 8, "leaf burst where the veniks connect"); assert.ok(leaves.every((q) => Math.abs(q.x - b.x) < 200), "at the rival, not at the kick");
  for (let i = 0; i < 20; i++) { g.step(T); assert.equal(b.hp, 100 - V.dmg, "no extra damage from the burst run"); }
  assert.ok(b.x > a.x + 60, "the rival is pushed away");
});

test("Vasily's recovery: landing frame, can't act until it ends; the spin loop and landing come from the 8-frame sp row", () => {
  const { g, a, b } = duel("vasily", "remi", [800, 1000]);
  a.meter = 100; g.attack("a", "sp", 1);
  for (let i = 0; i < 200 && b.hp === 100; i++) g.step(T);
  assert.equal(b.hp, 100 - V.dmg); assert.ok(g.recovering(a));
  g.attack("a", "lp"); assert.equal(a.atk, null, "locked during recovery");
  const rows = { sp: { frames: Array(8).fill({}) } }, at = { meta: { strike: { sp: [3, 6] } } };
  const fakeAt = { ...at, meta: { ...at.meta, directions: { right: rows, left: rows } } };
  const pick = (f) => g.atlasPick(f, fakeAt);
  assert.equal(pick(a)[1], 7, "landing frame");
  const spin = { ...a, spPoseT: 0, spLand: false, mode: { type: "rush", t: 0, cfg: V } };
  const seen = new Set(); for (let t = 0; t < 1; t += 1 / 30) { spin.mode.t = t; seen.add(pick(spin)[1]); }
  assert.deepEqual([...seen].sort(), [3, 4, 5, 6], "spin loop frames");
  for (let i = 0; i < Math.round(V.recover * 60) + 2; i++) g.step(T);
  assert.ok(!g.recovering(a)); g.attack("a", "lp"); assert.ok(a.atk, "free after the recovery");
});

test("the CPU uses projectile and rush specials from range", async () => {
  const src = await (await import("node:fs/promises")).readFile(new URL("../src/solo.js", import.meta.url), "utf8");
  assert.match(src, /BY_ID\[cpu\.char\]\?\.projectile \|\| BY_ID\[cpu\.char\]\?\.rush \? 1500 : 900/);
});

const L = BY_ID.matt.projectile;
test("Matt's Timber Tumble: a log rolls along the floor, hops up to a jumping rival, knocks them down once, breaks away", () => {
  assert.equal(BY_ID.matt.specialFx, "projectile"); assert.ok(L.ground && L.dmg === 16);
  const { g, a, b } = duel("matt", "remi", [400, 1500]);
  a.meter = 100; g.attack("a", "sp", 1);
  for (let i = 0; i < Math.round(L.startup * 60) + 3; i++) g.step(T);
  const e = g.ents.find((x) => x.kind === "projectile"); assert.ok(e, "rolling");
  for (let i = 0; i < 20; i++) { g.step(T); assert.ok(Math.abs(e.y - (GROUND - L.y)) < 1, "on the floor while far"); }
  let lift = 0, hp = b.hp, hits = 0, broke = false;
  for (let i = 0; i < 300 && e.t < e.life; i++) {
    if (Math.abs(b.x - e.x) < 380 && b.y >= GROUND - 1 && b.stun <= 0 && b.hp === 100) g.jump("b");
    g.step(T); lift = Math.max(lift, GROUND - L.y - e.y);
    if (b.hp < hp) { hits++; hp = b.hp; broke = g.ents.some((x) => x.kind === "fxbounce"); }
  }
  assert.equal(hits, 1); assert.equal(b.hp, 100 - L.dmg);
  assert.ok(lift > 40, `hopped up to the airborne rival (${lift | 0}px)`);
  assert.ok(broke, "the log breaks away"); assert.ok(b.stun > 0 || b.y < GROUND - 1, "knocked down");
  assert.equal(g.ents.filter((x) => x.kind === "projectile").length, 0);
});
