// THE JUMP RULE (FGDF-25, Dec 5, Yuriy t141u): every special is a low traveller that crosses most of the screen at one shared,
// slightly slow speed; jumping over it is the only dodge. A grounded rival is always hit (standing, walking or running away,
// cornered, invulnerable for a while), a rival in the air as it passes is missed. Plus the rush specials: Vasily (FGDF-23)
// and Em (FGDF-26), and Matt's log.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Game, GROUND, LEFT, RIGHT, SPECIAL_RULE } from "../src/game.js";
import { BY_ID } from "../src/roster.js";

const T = 1 / 60, S = SPECIAL_RULE;
function duel(caster, rival = "remi", xs = [600, 1300]) {
  const g = new Game({ getContext: () => ({}) }, {});
  g.startRound([{ pid: "a", name: "A", char: caster, team: 0 }, { pid: "b", name: "B", char: rival, team: 1 }]);
  g.phase = "fight";
  const a = g.get("a"), b = g.get("b");
  a.x = xs[0]; b.x = xs[1]; a.y = b.y = GROUND; a.inv = b.inv = 0; a.face = Math.sign(b.x - a.x); b.meter = 0;
  return { g, a, b };
}
// the special in motion: its rule ent, or the caster mid-rush
const mover = (g, a) => g.ents.find((e) => e.rule && e.owner === a) || (a.mode?.rule ? a : null);
// cast and run until the special is spent (or `s` seconds); `each(i, m)` acts for the rival every tick
function cast(g, a, b, { side = Math.sign(b.x - a.x) || 1, each = () => {}, s = 8 } = {}) {
  a.meter = 100; g.attack("a", "sp", side); assert.ok(a.cast, `${a.char} special starts`);
  let seen = false, path = [];
  for (let i = 0; i < s * 60; i++) {
    const m = mover(g, a); if (m) { seen = true; path.push(m.x); } else if (seen) break;
    each(i, m); g.step(T); if (g.phase !== "fight") break;
  }
  return { need: g.specialHit(a.char), got: 100 - b.hp, path };
}
const IDS = Object.keys(BY_ID);

test("one shared rule: every special travels low at the same speed, from the caster toward the rival, most of the screen", () => {
  assert.ok(S.speed >= 450 && S.speed <= 550, "a little slow");
  for (const id of IDS) {
    const { g, a, b } = duel(id, "remi", [LEFT + 60, RIGHT]);
    b.inv = 99;   // untouchable, out of the way: watch the whole run
    b.x = RIGHT; const { path } = cast(g, a, b, { each: () => { b.y = GROUND - 300; b.vy = 0; } });
    assert.ok(path.length > 10, `${id}: something travels`);
    const v = (path[path.length - 1] - path[0]) / ((path.length - 1) / 60);
    assert.ok(Math.abs(v - S.speed) < S.speed * 0.06, `${id}: shared speed (${v | 0})`);
    const run = path[path.length - 1] - path[0];
    assert.ok(run > 0.8 * (RIGHT - LEFT), `${id}: crosses most of the arena (${run | 0} px)`);
  }
});

test("rule: a grounded rival is always hit, every fighter", () => {
  for (const id of IDS) { const { g, a, b } = duel(id); const { need, got } = cast(g, a, b); assert.ok(got >= need && got <= need + 1, `${id}: ${got}/${need}`); }
});

test("rule: walking or running away doesn't escape it (the wall stops you), every fighter", () => {
  for (const id of IDS) {
    const { g, a, b } = duel(id, "paul", [400, 900]);
    const { need, got } = cast(g, a, b, { each: () => g.setInput("b", { r: true }) });
    assert.ok(got >= need, `${id}: ${got}/${need}`);
  }
});

test("rule: running at it (through it) is touching it, every fighter", () => {
  for (const id of IDS) {
    const { g, a, b } = duel(id, "paul", [500, 1500]);
    const { need, got } = cast(g, a, b, { each: () => g.setInput("b", { l: true }) });
    assert.ok(got >= need, `${id}: ${got}/${need}`);
  }
});

test("rule: cornered behind the caster's back, it goes the rival's way, every fighter", () => {
  for (const id of IDS) {
    const { g, a, b } = duel(id, "remi", [1500, RIGHT]);
    a.face = -1; g.aim(a, -1);
    const { need, got } = cast(g, a, b, { side: -1 });
    assert.ok(got >= need, `${id}: ${got}/${need}`);
  }
});

test("rule: invulnerability doesn't let it pass (it waits on the rival), every fighter", () => {
  for (const id of IDS) {
    const { g, a, b } = duel(id);
    const { need, got } = cast(g, a, b, { each: (i) => { if (i === 25) b.inv = 1.6; } });
    assert.ok(got >= need, `${id}: ${got}/${need}`);
  }
});

test("rule: a well-timed jump clears it and it travels on, every fighter", () => {
  for (const id of IDS) {
    const { g, a, b } = duel(id, "remi", [500, 1300]);
    let jumped = false;
    const { got, path } = cast(g, a, b, { each: (i, m) => { if (m && !jumped && Math.abs(b.x - m.x) < 230) { jumped = true; g.jump("b"); } } });
    assert.ok(jumped, `${id}: the rival jumped`); assert.equal(got, 0, `${id}: jumped clean over it`);
    assert.ok(path[path.length - 1] > b.x + 150, `${id}: it went on past the rival`);
  }
});

test("rule: a rival already in the air as it passes is missed (no tracking upward)", () => {
  for (const id of IDS) {
    const { g, a, b } = duel(id, "remi", [500, 1300]);
    let up = 0;
    const { got } = cast(g, a, b, { each: () => { b.y = GROUND - S.clear - 4; b.vy = 0; } });
    assert.equal(got, 0, `${id}: missed the hovering rival`); void up;
  }
});

test("rule: in a 2v2 it hits the first grounded rival in its path, once", () => {
  for (const id of ["roman", "vasily", "em", "esty", "mars", "esther", "abby", "grandpa"]) {
    const g = new Game({ getContext: () => ({}) }, {});
    g.startRound([["a", "roman", 0], ["c", "slavic", 0], ["b", "remi", 1], ["d", "paul", 1]].map(([pid, char, team]) => ({ pid, name: pid, char: pid === "a" ? id : char, team })));
    g.phase = "fight";
    const a = g.get("a"), b = g.get("b"), d = g.get("d"); g.get("c").x = LEFT;
    a.x = 700; b.x = 1100; d.x = 1600; [a, b, d].forEach((f) => { f.inv = 0; f.y = GROUND; }); a.face = 1;
    const { need, got } = cast(g, a, b);
    assert.ok(got >= need, `${id} hits the first rival ${got}/${need}`); assert.equal(d.hp, 100, `${id}: only once`);
  }
});

test("the CPU uses its special from range and sometimes jumps incoming ones", async () => {
  const src = await (await import("node:fs/promises")).readFile(new URL("../src/solo.js", import.meta.url), "utf8");
  assert.match(src, /game\.incomingSpecial\(cpu\)/); assert.match(src, /L\.dodge/);
  const { g, a, b } = duel("roman", "remi", [500, 1300]);
  a.meter = 100; g.attack("a", "sp", 1);
  for (let i = 0; i < 40; i++) g.step(T);
  const d = g.incomingSpecial(b); assert.ok(d > 0 && d < 800, `incoming at ${d | 0} px`);
  assert.equal(g.incomingSpecial(a), Infinity, "your own special isn't incoming");
});

const V = BY_ID.vasily.rush;
test("Vasily's Venik Hurricane: spins across low, one damage event with a leaf burst at the rival, push-back, landing and locked recovery", () => {
  const { g, a, b } = duel("vasily", "remi", [400, 1500]);
  assert.equal(BY_ID.vasily.specialFx, "rush"); assert.equal(V.dmg, 16);
  a.meter = 100; g.attack("a", "sp", 1);
  for (let i = 0; i < Math.round(V.startup * 60) + 2; i++) g.step(T);
  assert.equal(a.mode?.type, "rush", "spinning after the wind-up"); const x0 = a.x;
  assert.ok(GROUND - a.y < S.clear, "low enough to jump over");
  for (let i = 0; i < 20; i++) g.step(T); assert.ok(a.x > x0 + S.speed * 0.3, "travels toward the rival");
  let hits = 0, hp = b.hp;
  for (let i = 0; i < 400 && a.mode; i++) { g.step(T); if (b.hp < hp) { hits++; hp = b.hp; } }
  assert.equal(a.mode, null); assert.equal(hits, 1); assert.equal(b.hp, 100 - V.dmg, "one damage event");
  const leaves = g.parts.filter((q) => q.type === "crumb" && /^#(2f7d2a|5cae38|9bd155)/.test(q.c));
  assert.ok(leaves.length >= 8, "leaf burst where the veniks connect"); assert.ok(leaves.every((q) => Math.abs(q.x - b.x) < 200), "at the rival");
  for (let i = 0; i < 20; i++) { g.step(T); assert.equal(b.hp, 100 - V.dmg, "no extra damage from the burst run"); }
  assert.ok(b.x > a.x + 60, "the rival is pushed away");
});

test("rush recovery: landing frame, can't act until it ends; the loop and landing come from the 8-frame sp row (Vasily, Em, Mars, Phoebe)", () => {
  for (const id of ["vasily", "em", "mars", "phoebe"]) {
    const R = BY_ID[id].rush;
    const { g, a, b } = duel(id, "remi", [800, 1000]);
    a.meter = 100; g.attack("a", "sp", 1);
    for (let i = 0; i < 200 && b.hp === 100; i++) g.step(T);
    assert.equal(b.hp, 100 - R.dmg); assert.ok(g.recovering(a));
    g.attack("a", "lp"); assert.equal(a.atk, null, "locked during recovery");
    const rows = { sp: { frames: Array(8).fill({}) } }, at = { meta: { strike: { sp: [3, 6] } } };
    const fakeAt = { ...at, meta: { ...at.meta, directions: { right: rows, left: rows } } };
    const pick = (f) => g.atlasPick(f, fakeAt);
    assert.equal(pick(a)[1], 7, "landing frame");
    const spin = { ...a, spPoseT: 0, spLand: false, mode: { type: "rush", t: 0, cfg: R } };
    const seen = new Set(); for (let t = 0; t < 1; t += 1 / 30) { spin.mode.t = t; seen.add(pick(spin)[1]); }
    assert.deepEqual([...seen].sort(), [3, 4, 5, 6], "spin loop frames");
    for (let i = 0; i < Math.round(R.recover * 60) + 2; i++) g.step(T);
    assert.ok(!g.recovering(a)); g.attack("a", "lp"); assert.ok(a.atk, "free after the recovery");
  }
});

const E = BY_ID.em.rush;
test("Em's Rolling Pin Pirouette: a low twirl across the yard, CLANG with flour and sparkles at the rival, 16 damage", () => {
  assert.equal(BY_ID.em.specialFx, "rush"); assert.equal(BY_ID.em.special, "Rolling Pin Pirouette"); assert.equal(E.dmg, 16);
  const { g, a, b } = duel("em", "remi", [400, 1500]);
  a.meter = 100; g.attack("a", "sp", 1);
  for (let i = 0; i < Math.round(E.startup * 60) + 2; i++) g.step(T);
  assert.equal(a.mode?.type, "rush"); assert.ok(GROUND - a.y < S.clear);
  for (let i = 0; i < 400 && a.mode; i++) g.step(T);
  assert.equal(b.hp, 100 - E.dmg);
  const flour = g.parts.filter((q) => q.type === "crumb" && E.burst.includes(q.c));
  assert.ok(flour.length >= 8 && flour.every((q) => Math.abs(q.x - b.x) < 200), "flour/sparkle burst at the rival");
  assert.ok(g.pops.some((p) => p.text === "CLANG!"));
});

const L = BY_ID.matt.projectile;
test("Matt's Timber Tumble: the log rolls along the floor (never up), knocks a grounded rival down once and breaks away", () => {
  assert.equal(BY_ID.matt.specialFx, "projectile"); assert.equal(L.dmg, 16);
  const { g, a, b } = duel("matt", "remi", [400, 1500]);
  a.meter = 100; g.attack("a", "sp", 1);
  for (let i = 0; i < Math.round(L.startup * 60) + 3; i++) g.step(T);
  const e = g.ents.find((x) => x.kind === "projectile"); assert.ok(e, "rolling");
  let hp = b.hp, hits = 0, broke = false;
  for (let i = 0; i < 400 && e.t < e.life; i++) {
    g.step(T); assert.ok(Math.abs(e.y - (GROUND - L.y)) < 1, "on the floor");
    if (b.hp < hp) { hits++; hp = b.hp; broke = g.ents.some((x) => x.kind === "fxbounce"); }
  }
  assert.equal(hits, 1); assert.equal(b.hp, 100 - L.dmg);
  assert.ok(broke, "the log breaks away"); assert.ok(b.stun > 0 || b.y < GROUND - 1, "knocked down");
});

const Y = BY_ID.esty.rush;
test("Esty's Booster Shot Slide: a low slide, syringe first, sparkle burst at the rival, then the one-knee landing and standing up", () => {
  assert.equal(BY_ID.esty.specialFx, "rush"); assert.equal(Y.dmg, 16); assert.equal(Y.hover, 0, "on the floor");
  const { g, a, b } = duel("esty", "remi", [400, 1500]);
  a.meter = 100; g.attack("a", "sp", 1);
  for (let i = 0; i < 400 && b.hp === 100; i++) g.step(T);
  assert.equal(b.hp, 100 - Y.dmg); assert.ok(g.pops.some((p) => p.text === "SPARKLE!"));
  const sparks = g.parts.filter((q) => q.type === "crumb" && Y.burst.includes(q.c));
  assert.ok(sparks.length >= 8 && sparks.every((q) => Math.abs(q.x - b.x) < 200), "sparkle burst at the rival");
  // sp row: slide loop 3-5, then the knee (6) and standing up (7) across the recovery
  const rows = { sp: { frames: Array(8).fill({}) } }, fakeAt = { meta: { strike: { sp: [3, 5] }, directions: { right: rows, left: rows } } };
  const slide = { ...a, spPoseT: 0, spLand: false, mode: { type: "rush", t: 0, cfg: Y } };
  const seen = new Set(); for (let t = 0; t < 1; t += 1 / 30) { slide.mode.t = t; seen.add(g.atlasPick(slide, fakeAt)[1]); }
  assert.deepEqual([...seen].sort(), [3, 4, 5]);
  const land = []; for (let i = 0; i < 60 && g.recovering(a); i++) { land.push(g.atlasPick(a, fakeAt)[1]); g.step(T); }
  assert.ok(land.includes(6) && land.includes(7) && land.indexOf(6) < land.indexOf(7), `knee then stand (${[...new Set(land)]})`);
});

const M = BY_ID.mars.rush;
test("Mars's Thunder Tail Tornado: an electric spin kick across low, lightning burst and ZAP at the rival, arcs on the way", () => {
  assert.equal(BY_ID.mars.specialFx, "rush"); assert.equal(M.dmg, 16);
  const { g, a, b } = duel("mars", "remi", [400, 1500]);
  a.meter = 100; g.attack("a", "sp", 1);
  let arcs = 0;
  for (let i = 0; i < 400 && b.hp === 100; i++) { g.step(T); if (a.mode?.rule && g.parts.some((q) => q.type === "bolt")) arcs++; assert.ok(!a.mode?.rule || GROUND - a.y < S.clear, "low enough to jump over"); }
  assert.equal(b.hp, 100 - M.dmg); assert.ok(arcs > 5, "electric arcs while spinning"); assert.ok(g.pops.some((p) => p.text === "ZAP!"));
});

const D = BY_ID.phoebe.rush;
test("Phoebe's Squishy Dumpling Cartwheel: a cartwheel across on the floor, SQUISH with a pink puff at the rival, 16 damage", () => {
  assert.equal(BY_ID.phoebe.specialFx, "rush"); assert.equal(D.dmg, 16); assert.equal(D.hover, 0);
  const { g, a, b } = duel("phoebe", "remi", [400, 1500]);
  a.meter = 100; g.attack("a", "sp", 1);
  for (let i = 0; i < 400 && b.hp === 100; i++) g.step(T);
  assert.equal(b.hp, 100 - D.dmg); assert.ok(g.pops.some((p) => p.text === "SQUISH!"));
  const puff = g.parts.filter((q) => q.type === "crumb" && D.burst.includes(q.c));
  assert.ok(puff.length >= 8 && puff.every((q) => Math.abs(q.x - b.x) < 200), "pink puff at the rival");
});
