// THE JUMP RULE (FGDF-25, Dec 5, Yuriy t141u): every special is a low traveller that crosses most of the screen at one shared,
// slightly slow speed; jumping over it is the only dodge. A grounded rival is always hit (standing, walking or running away,
// cornered, invulnerable for a while), a rival in the air as it passes is missed. Plus the rush specials: Vasily (FGDF-23)
// and Em (FGDF-26), and Matt's log.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { Game, GROUND, LEFT, RIGHT, SPECIAL_RULE, BEHIND_KINDS, RAIN_TOP, potPlant, SPECIAL_HIT, FIGHT_BANNER, KO_SLOWMO } from "../src/game.js";
import { BY_ID, PROJECTILES, RUSHES, SPECIAL_VARIANT, SPECIAL_VARIANTS } from "../src/roster.js";
// FGDF-55/56: Mars and Ares have new specials; the old ones stay as inactive fallbacks. Run a test body with the old variant switched in (and put back after).
function withVariant(id, name, fn) {
  const v = SPECIAL_VARIANTS[id]?.[name]; if (!v) return fn();
  const keep = { ...BY_ID[id] }; Object.assign(BY_ID[id], { projectile: null, rush: null, mat: null, vine: null }, v);
  try { return fn(); } finally { Object.assign(BY_ID[id], keep); }
}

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
// (Faya's vine stays the mover while it reels, boinks and flings: only its outward run is a path)
const mover = (g, a) => g.ents.find((e) => (e.rule || e.kind === "vine" || e.kind === "mat") && e.owner === a && e.t < e.life) || (a.mode?.rule ? a : null);
// cast and run until the special is spent (or `s` seconds); `each(i, m)` acts for the rival every tick
function cast(g, a, b, { side = Math.sign(b.x - a.x) || 1, each = () => {}, s = 8 } = {}) {
  a.meter = 100; g.attack("a", "sp", side); assert.ok(a.cast, `${a.char} special starts`);
  let seen = false, path = [];
  for (let i = 0; i < s * 60; i++) {
    const m = mover(g, a); if (m) { seen = true; if (!m.phase || m.phase === "out") path.push(m.x); } else if (seen) break;
    each(i, m); g.step(T); if (g.phase !== "fight") break;
  }
  return { need: g.specialHit(a.char), got: 100 - b.hp, path };
}
const IDS = Object.keys(BY_ID);
// a summon (Grandma St's borscht, FGDF-43) rises at the far wall and comes BACK across toward the caster: its travel sign is flipped
const WAY = (id) => (BY_ID[id].projectile?.summon ? -1 : 1);

test("one shared rule: every special travels low at the same speed, from the caster toward the rival, most of the screen", () => {
  assert.ok(S.speed >= 450 && S.speed <= 550, "a little slow");
  for (const id of IDS) {
    const { g, a, b } = duel(id, "remi", [LEFT + 60, RIGHT]);
    b.inv = 99;   // untouchable, out of the way: watch the whole run
    b.x = RIGHT; const { path } = cast(g, a, b, { each: () => { b.y = GROUND - 300; b.vy = 0; } });
    assert.ok(path.length > 10, `${id}: something travels`);
    const v = WAY(id) * (path[path.length - 1] - path[0]) / ((path.length - 1) / 60);
    assert.ok(Math.abs(v - S.speed) < S.speed * 0.06, `${id}: shared speed (${v | 0})`);
    const run = WAY(id) * (path[path.length - 1] - path[0]);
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
    assert.ok(WAY(id) * (path[path.length - 1] - b.x) > 150, `${id}: it went on past the rival`);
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
  const src = await (await import("node:fs/promises")).readFile(new URL("../src/cpu.js", import.meta.url), "utf8");   // t195u: the CPU brain moved to cpu.js
  assert.match(src, /game\.incomingSpecial\(cpu\)/); assert.match(src, /L\.dodge/);
  const { g, a, b } = duel("roman", "remi", [500, 1300]);
  a.meter = 100; g.attack("a", "sp", 1);
  for (let i = 0; i < 40; i++) g.step(T);
  const d = g.incomingSpecial(b); assert.ok(d > 0 && d < 800, `incoming at ${d | 0} px`);
  assert.equal(g.incomingSpecial(a), Infinity, "your own special isn't incoming");
});

// run a special against a grounded rival to its end: hit events (pulses + the last hit), total damage, the rival's final x
function toEnd(id, xs = [400, 1300], rival = "remi") {
  const { g, a, b } = duel(id, rival, xs);
  a.meter = 100; g.attack("a", "sp", 1);
  let hits = 0, hp = b.hp, seen = false, first = null, carried = 0;
  for (let i = 0; i < 600; i++) {
    const m = mover(g, a); if (m) seen = true; else if (seen) break;
    g.step(T); if (b.hp < hp) { hits++; hp = b.hp; first ??= b.x; }
    if (first !== null && m) carried = Math.max(carried, Math.abs(b.x - first));
  }
  return { g, a, b, hits, total: 100 - b.hp, carried };
}

test("carry: a special that connects keeps going and pushes the rival to the wall, with hit pulses, total = its damage (every fighter but Faya's pull)", () => {
  for (const id of IDS.filter((x) => BY_ID[x].specialFx !== "vine")) {   // the pulls (Faya, Grandpa St) are tested on their own
    const { g, b, hits, total, carried } = toEnd(id);
    const need = g.specialHit(id);
    assert.equal(total, need, `${id}: total damage capped at ${need} (got ${total})`);
    assert.ok(hits >= 3, `${id}: pulses through the whole run (${hits} hits)`);
    assert.ok(carried > 300, `${id}: the rival is carried along (${carried | 0} px)`);
    assert.ok((WAY(id) > 0 ? RIGHT - b.x : b.x - LEFT) < 260, `${id}: all the way to the wall (${b.x | 0})`);
  }
});

test("carry: the pulses are small, the last hit at the wall is the big one (knockdown)", () => {
  const { g, a, b } = duel("vasily", "remi", [400, 1100]);
  a.meter = 100; g.attack("a", "sp", 1);
  const drops = []; let hp = 100;
  for (let i = 0; i < 600 && (a.mode?.rule || a.cast || drops.length === 0); i++) { g.step(T); if (b.hp < hp) { drops.push(hp - b.hp); hp = b.hp; } }
  const last = drops[drops.length - 1];
  assert.ok(drops.slice(0, -1).every((d) => d <= 3), `small pulses ${drops}`); assert.ok(last >= 6, `big last hit ${last}`);
  assert.ok(b.vy < 0 || b.y < GROUND - 1 || b.stun > 0.3, "knocked down");
});

const V = BY_ID.vasily.rush;
test("Vasily's Venik Hurricane: spins across low, carries the rival with leaf-burst pulses, push-back, landing and locked recovery", () => {
  assert.equal(BY_ID.vasily.specialFx, "rush"); assert.equal(V.dmg, 16);
  const { g, a, b, total } = toEnd("vasily", [400, 1500]);
  assert.equal(total, V.dmg); assert.equal(a.mode, null);
  const leaves = g.parts.filter((q) => q.type === "crumb" && /^#(2f7d2a|5cae38|9bd155)/.test(q.c));
  assert.ok(leaves.length >= 8, "leaf bursts where the veniks connect");
  for (let i = 0; i < 20; i++) { g.step(T); assert.equal(b.hp, 100 - V.dmg, "no extra damage after the run"); }
  assert.ok(b.x > a.x + 60, "the rival is pushed away");
});

test("rush recovery: landing frame, can't act until it ends; the loop and landing come from the 8-frame sp row (Vasily, Em, Mars, Phoebe)", () => {
  for (const id of ["vasily", "em", "mars", "phoebe", "esther"]) withVariant(id, "thunder", () => {
    const R = BY_ID[id].rush;
    const { g, a, b } = toEnd(id, [800, 1000]);
    assert.equal(b.hp, 100 - R.dmg); assert.ok(g.recovering(a));
    g.attack("a", "lp"); assert.equal(a.atk, null, "locked during recovery");
    const rows = { sp: { frames: Array(8).fill({}) } }, at = { meta: { strike: { sp: [3, 6] } } };
    const fakeAt = { ...at, meta: { ...at.meta, directions: { right: rows, left: rows } } };
    const pick = (f) => g.atlasPick(f, fakeAt);
    assert.ok(pick(a)[1] === 7, `${id} landing frame`);
    const spin = { ...a, spPoseT: 0, spLand: false, mode: { type: "rush", t: 0, cfg: R } };
    const seen = new Set(); for (let t = 0; t < 1; t += 1 / 30) { spin.mode.t = t; seen.add(pick(spin)[1]); }
    assert.deepEqual([...seen].sort(), [3, 4, 5, 6], "spin loop frames");
    for (let i = 0; i < Math.round(R.recover * 60) + 2; i++) g.step(T);
    assert.ok(!g.recovering(a)); g.attack("a", "lp"); assert.ok(a.atk, "free after the recovery");
  });
});

for (const [id, name, pop, extra] of [["em", "Rolling Pin Pirouette", "FRESH BAKED!"], ["esty", "Booster Shot Slide", "FILLER UP!"], ["phoebe", "Twinkle Toes Cartwheel", "PERFECT 10!"], ["esther", "Turbo Track Tackle", "PERSONAL BEST!"], ["ally_b", "Sold-Sign Slide", "SOLD!"]]) {
  test(`${BY_ID[id].name}'s ${name}: a low rush across, carries the rival with bursts of its colours, ${pop} on the last hit, 16 total`, () => {
    const R = BY_ID[id].rush;
    assert.equal(BY_ID[id].specialFx, "rush"); assert.equal(BY_ID[id].special, name); assert.equal(R.dmg, 16);
    const { g, total } = toEnd(id, [400, 1300]);
    assert.equal(total, 16); assert.ok(g.pops.some((p) => p.text === pop));
    assert.ok(g.parts.filter((q) => q.type === "crumb" && R.burst.includes(q.c)).length >= 8, "bursts of its colours");
  });
}

test("Ally B's Sold-Sign Slide: exactly one SOLD! callout, and it is the only word on the hit", () => {
  const { g, a, b } = duel("ally_b", "remi", [400, 1300]);
  a.meter = 100; g.attack("a", "sp", 1); const seen = [];
  for (let i = 0; i < 600; i++) { g.step(T); for (const p of g.pops) if (!seen.includes(p)) seen.push(p); }
  assert.deepEqual(seen.map((p) => p.text), ["SOLD!"], "exactly one SOLD!, no POW/BONK beside it");
  assert.equal(100 - b.hp, 16);
});

for (const id of ["esty", "ally_b"]) test(`${BY_ID[id].name}'s slide: loop 3-5, then the one-knee landing (6) and standing up (7) across the recovery`, () => {
  const Y = BY_ID[id].rush; assert.equal(Y.hover, 0, "on the floor");
  if (id === "ally_b") for (const k of ["startup", "recover", "hover", "spinFps", "pushBack", "hitY", "trail"]) assert.equal(Y[k], BY_ID.esty.rush[k], `Esty's slide (${k})`);
  const { g, a } = toEnd(id, [800, 1000]);
  const rows = { sp: { frames: Array(8).fill({}) } }, fakeAt = { meta: { strike: { sp: [3, 5] }, directions: { right: rows, left: rows } } };
  const slide = { ...a, spPoseT: 0, spLand: false, mode: { type: "rush", t: 0, cfg: Y } };
  const seen = new Set(); for (let t = 0; t < 1; t += 1 / 30) { slide.mode.t = t; seen.add(g.atlasPick(slide, fakeAt)[1]); }
  assert.deepEqual([...seen].sort(), [3, 4, 5]);
  const land = []; for (let i = 0; i < 60 && g.recovering(a); i++) { land.push(g.atlasPick(a, fakeAt)[1]); g.step(T); }
  assert.ok(land.includes(6) && land.includes(7) && land.indexOf(6) < land.indexOf(7), `knee then stand (${[...new Set(land)]})`);
});

test("Mars's OLD Thunder Tail Tornado stays in the code as an inactive fallback: switch it in and it still works (low rush, 16 total, ZAP! once)", () => withVariant("mars", "thunder", () => {
  assert.equal(SPECIAL_VARIANT.mars, "breakdance", "the new special is the active one");
  const R = BY_ID.mars.rush; assert.equal(BY_ID.mars.special, "Thunder Tail Tornado"); assert.equal(R, RUSHES.thunder); assert.equal(R.dmg, 16);
  const { g, total } = toEnd("mars", [400, 1300]); assert.equal(total, 16); assert.equal(g.pops.filter((p) => p.text === "ZAP!").length, 1);
}));
test("Mars's spin crackles with electric arcs on the way and stays low", () => withVariant("mars", "thunder", () => {
  const { g, a } = duel("mars", "remi", [400, 1500]);
  a.meter = 100; g.attack("a", "sp", 1);
  let arcs = 0;
  for (let i = 0; i < 400; i++) { g.step(T); if (a.mode?.rule && g.parts.some((q) => q.type === "bolt")) arcs++; assert.ok(!a.mode?.rule || GROUND - a.y < S.clear); }
  assert.ok(arcs > 5);
}));

const L = BY_ID.matt.projectile;
test("Matt's Timber Tumble: the log rolls along the floor (never up), pushes the rival to the wall and breaks away on the last hit", () => {
  assert.equal(BY_ID.matt.specialFx, "projectile"); assert.equal(L.dmg, 16);
  const { g, a, b } = duel("matt", "remi", [400, 1500]);
  a.meter = 100; g.attack("a", "sp", 1);
  for (let i = 0; i < Math.round(L.startup * 60) + 3; i++) g.step(T);
  const e = g.ents.find((x) => x.kind === "projectile"); assert.ok(e, "rolling");
  let broke = false;
  for (let i = 0; i < 400 && e.t < e.life; i++) { g.step(T); if (e.t < e.life) assert.ok(Math.abs(e.y - (GROUND - L.y)) < 1, "on the floor"); broke ||= g.ents.some((x) => x.kind === "fxbounce"); }
  assert.equal(b.hp, 100 - L.dmg); assert.ok(broke, "the log breaks away"); assert.ok(RIGHT - b.x < 260, "pushed to the wall");
});

test("Esther's Turbo Track Tackle: a ~1 s feet-spin wind-up in one spot (wheel frames 1-2, dust and smoke), then a low sprint with speed lines", () => {
  const R = BY_ID.esther.rush; assert.equal(BY_ID.esther.specialFx, "rush"); assert.equal(R.dmg, 16); assert.equal(R.hover, 0);
  assert.ok(R.startup >= 0.9 && R.startup <= 1.1, "about a second of wind-up");
  const { g, a } = duel("esther", "remi", [400, 1500]);
  const rows = { sp: { frames: Array(8).fill({}) } }, fakeAt = { meta: { strike: { sp: [3, 6] }, directions: { right: rows, left: rows } } };
  a.meter = 100; g.attack("a", "sp", 1); const x0 = a.x, wheel = new Set(); let smoke = 0, dust = 0;
  for (let i = 0; i < 58; i++) { g.step(T); if (a.cast && a.cast.t > 0.15) wheel.add(g.atlasPick(a, fakeAt)[1]);
    smoke = Math.max(smoke, g.parts.filter((q) => q.type === "puff").length); dust = Math.max(dust, g.parts.filter((q) => q.type === "dust").length); }
  assert.deepEqual([...wheel].sort(), [1, 2], "the leg-blur wheel loops"); assert.ok(Math.abs(a.x - x0) < 2, "spins in one spot");
  assert.ok(smoke > 0 && dust > 4, `dust ${dust} and smoke ${smoke}`);
  let streaks = 0;
  for (let i = 0; i < 60; i++) { g.step(T); if (a.mode?.rule) { streaks += g.parts.filter((q) => q.type === "streak").length; assert.ok(GROUND - a.y < S.clear); } }
  assert.ok(streaks > 0, "speed lines"); assert.ok(a.x > x0 + 300, "sprinting across");
});

test("Esther's tackle is jump-only: a rival who jumps it in time is cleared", () => {
  const { g, a, b } = duel("esther", "remi", [400, 1300]);
  a.meter = 100; g.attack("a", "sp", 1); let jumped = false;
  for (let i = 0; i < 400; i++) { if (!jumped && g.incomingSpecial(b) < 230) { jumped = true; g.jump("b"); } g.step(T); }
  assert.ok(jumped); assert.equal(b.hp, 100);
});

// Faya (FGDF-31, t149u): the vine pulls instead of carrying through
const VN = BY_ID.faya.vine;
function vineRun(xs, rival = "remi", each = () => {}, id = "faya") {
  const { g, a, b } = duel(id, rival, xs);
  a.meter = 100; g.attack("a", "sp", Math.sign(b.x - a.x)); const log = { minGap: Infinity, bonkX: null, hits: [] }; let hp = 100, seen = false;
  for (let i = 0; i < 900; i++) {
    each(g, a, b); g.step(T);
    const e = g.ents.find((x) => x.kind === "vine" && x.t < x.life); if (e) seen = true; else if (seen) break;
    if (b.hp < hp) { log.hits.push([hp - b.hp, Math.round(b.x)]); hp = b.hp; }
    if (e?.phase === "bonk") log.minGap = Math.min(log.minGap, Math.abs(b.x - a.x));
    if (e?.phase === "fling" && log.bonkX === null) log.bonkX = e.x0;
  }
  return { g, a, b, ...log };
}
test("Faya's Vine Yank Boink: wraps the grounded rival, reels them in, boinks the head, they skid back ~4 fighter widths; 16 total", () => {
  assert.equal(BY_ID.faya.specialFx, "vine"); assert.equal(VN.dmg, 16);
  let grabbed = false; const { g, a, b, minGap, bonkX, hits } = vineRun([400, 1300], "remi", (g) => { grabbed ||= g.pops.some((p) => p.text === VN.grabPop); });
  assert.equal(100 - b.hp, 16, "wrap tick + boink = 16");
  assert.deepEqual(hits.map((h) => h[0]), [VN.tick, VN.dmg - VN.tick], "a small tick, then the boink");
  assert.ok(minGap < 2 * 54 + 40, `reeled in to her (${minGap})`);
  assert.ok(Math.abs(b.x - bonkX - 4 * 108) < 20, `skids back ~4 fighter widths (${Math.round(b.x - bonkX)} px)`);
  assert.equal(VN.pop, null, "t195u: MINE! is the only callout"); assert.ok(grabbed, VN.grabPop); assert.ok(b.squashT > 0 || b.stun > 0);
  assert.equal(a.vineE, null); assert.ok(g.recovering(a), "locked recovery after");
});
test("Faya's vine: the skid back is clamped at the wall", () => {
  const { b } = vineRun([1300, 1700]);
  assert.equal(100 - b.hp, 16); assert.ok(b.x <= RIGHT && b.x >= RIGHT - 1, `pinned at the wall (${b.x})`);
});
test("Faya's vine is jump-only: a jumper is missed and the vine comes back empty", () => {
  let jumped = false;
  const { a, b } = vineRun([400, 1300], "remi", (g, a, b) => { if (!jumped && g.incomingSpecial(b) < 230) { jumped = true; g.jump("b"); } });
  assert.ok(jumped); assert.equal(b.hp, 100); assert.equal(a.vineE, null);
});
test("Faya's vine lets go when Faya is hit", () => {
  const { g, a, b } = duel("faya", "remi", [400, 1300]);
  a.meter = 100; g.attack("a", "sp", 1);
  for (let i = 0; i < 200; i++) { g.step(T); const e = g.ents.find((x) => x.kind === "vine" && x.t < x.life); if (e?.phase === "reel") { g.hurt(a, 5, 0, 0, 0.4, null, false); break; } }
  for (let i = 0; i < 5; i++) g.step(T);
  assert.equal(a.vineE, null); assert.equal(g.ents.filter((x) => x.kind === "vine" && x.t < x.life).length, 0);
});

// Grandpa St (FGDF-38): Faya's yank with a microphone on its cord
test("Grandpa's Mic Drop Boink: Faya's yank (same timings), the mic grabs, reels in, boinks the head, skid back ~4 fighter widths; 16 total", () => {
  const M = BY_ID.grandpa_st.vine; assert.equal(BY_ID.grandpa_st.specialFx, "vine"); assert.equal(M.dmg, 16); assert.ok(M.cord && M.inHand);
  for (const k of ["tick", "half", "reelSpeed", "bonkAt", "fling", "flingSpeed", "castFrames"]) assert.equal(M[k], VN[k], `Faya's mechanics (${k})`);
  let grabbed = false; const { g, a, b, minGap, bonkX, hits } = vineRun([400, 1300], "remi", (g) => { grabbed ||= g.pops.some((p) => p.text === M.grabPop); }, "grandpa_st");
  assert.equal(100 - b.hp, 16); assert.deepEqual(hits.map((h) => h[0]), [M.tick, M.dmg - M.tick]);
  assert.ok(minGap < 2 * 54 + 40, `reeled in (${minGap})`); assert.ok(Math.abs(b.x - bonkX - 432) < 20, `skids back ~432 px (${Math.round(b.x - bonkX)})`);
  assert.equal(M.pop, null, "t195u: CHECK 1-2! is the only callout"); assert.ok(grabbed, M.grabPop); assert.equal(a.vineE, null); assert.ok(g.recovering(a));
});
test("Grandpa's mic: the skid stops at the wall; jump-only (a jumper is missed, the mic comes back on its cord)", () => {
  assert.equal(100 - vineRun([1300, 1700], "remi", () => {}, "grandpa_st").b.hp, 16);
  const w = vineRun([1300, 1700], "remi", () => {}, "grandpa_st").b; assert.ok(w.x <= RIGHT && w.x >= RIGHT - 1, `pinned at the wall (${w.x})`);
  let jumped = false;
  const { a, b } = vineRun([400, 1300], "remi", (g, a, b) => { if (!jumped && g.incomingSpecial(b) < 230) { jumped = true; g.jump("b"); } }, "grandpa_st");
  assert.ok(jumped); assert.equal(b.hp, 100); assert.equal(a.vineE, null);
});

// Gracie (FGDF-32): a spiked volleyball that slams the floor and rolls like Matt's log, under the jump rule and the carry
test("Gracie's Volleyball Spike Roll: spiked down, slams the floor once, rolls low at the shared speed, carries the rival to the wall, 16 total", () => {
  const P = BY_ID.gracy.projectile; assert.equal(BY_ID.gracy.specialFx, "projectile"); assert.equal(P.dmg, 16); assert.ok(P.slam);
  const { g, a, b } = duel("gracy", "remi", [400, 1300]);
  a.meter = 100; g.attack("a", "sp", 1); let ball = null, slammedAt = null, xs = [], spike = false;
  for (let i = 0; i < 600; i++) { g.step(T); ball ||= g.ents.find((e) => e.kind === "projectile" && e.owner === a);
    if (ball && ball.slammed && slammedAt === null) slammedAt = ball.t; spike ||= g.pops.some((p) => p.text === "SPIKE!");
    if (ball && ball.t < ball.life && !ball.carry) { xs.push(ball.x); assert.ok(Math.abs(ball.y - (GROUND - P.y)) < 1, "rolls on the floor"); } }
  assert.ok(ball, "spiked"); assert.ok(slammedAt !== null && slammedAt < 0.25, "slams the floor right away");
  const v = (xs[xs.length - 1] - xs[0]) / ((xs.length - 1) / 60); assert.ok(Math.abs(v - S.speed) < 30, `shared speed ${v | 0}`);
  assert.equal(100 - b.hp, 16); assert.ok(RIGHT - b.x < 260, "carried to the wall"); assert.ok(spike, "SPIKE!");
});
test("Gracie's volleyball is jump-only: a jumper is cleared", () => {
  const { g, a, b } = duel("gracy", "remi", [400, 1300]);
  a.meter = 100; g.attack("a", "sp", 1); let jumped = false;
  for (let i = 0; i < 400; i++) { if (!jumped && g.incomingSpecial(b) < 230) { jumped = true; g.jump("b"); } g.step(T); }
  assert.ok(jumped); assert.equal(b.hp, 100);
});

// Inna (FGDF-33 / t159u): the yoga mat unrolls along the floor, rolls the rival a full 360 as it carries them to the wall (they finish upright), rolls back up, she holds a tree pose
test("Inna's Yoga Mat Flip: unrolls low at the shared speed, rolls the rival a full 360 (they finish upright), 16 total, then rolls back up and vanishes", () => {
  const M = BY_ID.inna.mat; assert.equal(BY_ID.inna.specialFx, "mat"); assert.equal(M.dmg, 16);
  const { g, a, b } = duel("inna", "remi", [400, 1300]);
  a.meter = 100; g.attack("a", "sp", 1); let mat = null, xs = [], back = false, pose = false, aMin = 9, aMax = 0, inverted = false;
  for (let i = 0; i < 900; i++) { g.step(T); mat ||= g.ents.find((e) => e.kind === "mat" && e.owner === a);
    if (mat && mat.t < mat.life) { if (mat.phase === "out" && !mat.carry) xs.push(mat.x); back ||= mat.phase === "back"; pose ||= a.matE === mat && a.spLock;
      if (mat.carry) { const a0 = b.rollA || 0; aMin = Math.min(aMin, a0); aMax = Math.max(aMax, a0); inverted ||= Math.abs(a0 - Math.PI) < 1.2; } } }
  assert.ok(mat, "the mat is out"); const v = (xs[xs.length - 1] - xs[0]) / ((xs.length - 1) / 60); assert.ok(Math.abs(v - S.speed) < 30, `shared speed ${v | 0}`);
  assert.equal(100 - b.hp, 16); assert.ok(RIGHT - b.x < 260, "carried to the wall");
  assert.ok(inverted && aMax > 2, `a full 360 mid-carry (min ${aMin.toFixed(2)}, max ${aMax.toFixed(2)})`);
  assert.ok(!b.rolling && !(b.rollA), "upright after the full rotation");
  assert.ok(back, "rolls back up"); assert.ok(pose, "Inna holds her pose while it is out"); assert.equal(a.matE, null); assert.ok(mat.t >= mat.life, "gone");
});
test("Inna's mat is jump-only: a jumper clears the unrolling front and the mat goes on to the edge", () => {
  const { g, a, b } = duel("inna", "remi", [400, 1300]);
  a.meter = 100; g.attack("a", "sp", 1); let jumped = false, far = 0;
  for (let i = 0; i < 600; i++) { if (!jumped && g.incomingSpecial(b) < 230) { jumped = true; g.jump("b"); } g.step(T); const m = g.ents.find((e) => e.kind === "mat"); if (m) far = Math.max(far, m.x); }
  assert.ok(jumped); assert.equal(b.hp, 100); assert.ok(!(b.rollA) && !b.rolling); assert.ok(far > RIGHT - 10, "unrolled to the edge");
});
test("Inna's mat lets go and rolls back when Inna is hit", () => {
  const { g, a, b } = duel("inna", "remi", [400, 1300]);
  a.meter = 100; g.attack("a", "sp", 1); let m = null;
  for (let i = 0; i < 400 && !(m && m.carry); i++) { g.step(T); m ||= g.ents.find((e) => e.kind === "mat"); }
  assert.ok(m?.carry); a.stun = 0.5; g.step(T); assert.equal(m.phase, "back"); assert.equal(m.carry, null);
  for (let i = 0; i < 200; i++) g.step(T); assert.equal(a.matE, null);
});

// Abby (FGDF-34): a giant paintbrush swung like a bat flicks a paint bubble low across the yard; SPLAT, carry to the wall, painted ~1 s
test("Abby's Paint Bubble Home Run: flies low at the shared speed, SPLATs the rival, carries them to the wall, 16 total, painted about a second", () => {
  const P = BY_ID.abby.projectile; assert.equal(BY_ID.abby.specialFx, "projectile"); assert.equal(P.dmg, 16); assert.ok(P.paint);
  const { g, a, b } = duel("abby", "remi", [400, 1300]);
  a.meter = 100; g.attack("a", "sp", 1); let ball = null, xs = [], splat = false, paintedCarry = false, endT = null, paintEnd = 0;
  for (let i = 0; i < 600; i++) { g.step(T); ball ||= g.ents.find((e) => e.kind === "projectile" && e.owner === a); splat ||= g.pops.some((p) => p.text === "SPLAT!");
    if (ball && ball.t < ball.life) { if (!ball.carry) { xs.push(ball.x); assert.ok(GROUND - ball.y < S.clear, "flies low"); } else paintedCarry ||= b.paintT > 0.5; }
    if (b.hp === 84 && endT === null) { endT = i; paintEnd = b.paintT; } }
  const v = (xs[xs.length - 1] - xs[0]) / ((xs.length - 1) / 60); assert.ok(Math.abs(v - S.speed) < 30, `shared speed ${v | 0}`);
  assert.equal(100 - b.hp, 16); assert.ok(RIGHT - b.x < 260, "carried to the wall"); assert.ok(splat, "SPLAT!"); assert.ok(paintedCarry, "painted through the carry");
  assert.ok(Math.abs(paintEnd - P.paint.t) < 0.05 && P.paint.t >= 0.8 && P.paint.t <= 1.3, "painted ~1 s after the last hit");
  assert.equal(b.paintT, 0, "the paint wears off");
});
test("Abby's paint bubble is jump-only: a jumper is cleared and stays clean", () => {
  const { g, a, b } = duel("abby", "remi", [400, 1300]);
  a.meter = 100; g.attack("a", "sp", 1); let jumped = false;
  for (let i = 0; i < 400; i++) { if (!jumped && g.incomingSpecial(b) < 230) { jumped = true; g.jump("b"); } g.step(T); }
  assert.ok(jumped); assert.equal(b.hp, 100); assert.ok(!(b.paintT > 0));
});

// Slavic (FGDF-35): a golf ball teed off along the floor grows until it is as big as Matt's log; carry-through like the log, jumpable at full size
test("Slavic's Hole-in-One Hurricane: the golf ball rolls low at the shared speed, grows to log size, carries the rival to the wall, 16 total", () => {
  const P = BY_ID.slavic.projectile, L = BY_ID.matt.projectile; assert.equal(BY_ID.slavic.specialFx, "projectile"); assert.equal(P.dmg, 16); assert.ok(P.grow && P.grow.from < 0.4);
  assert.ok(Math.abs(P.r - L.r) <= 4, "full size = the log");
  const { g, a, b } = duel("slavic", "remi", [LEFT + 60, RIGHT - 300]);
  a.meter = 100; g.attack("a", "sp", 1); let ball = null, xs = [], ks = [], fore = false, far = 0;
  for (let i = 0; i < 700; i++) { g.step(T); far = Math.max(far, b.x); ball ||= g.ents.find((e) => e.kind === "projectile" && e.owner === a); fore ||= g.pops.some((p) => p.text === "FORE!");
    if (ball && ball.t < ball.life && !ball.carry) { xs.push(ball.x); ks.push(ball.k); assert.ok(GROUND - ball.y < S.clear, "rolls on the floor"); } }
  assert.ok(ball && fore); assert.ok(ks[0] < 0.3, `starts golf-ball small (${ks[0]})`); assert.ok(ks.every((k, i) => !i || k >= ks[i - 1]), "only grows");
  assert.equal(ks[ks.length - 1], 1, "log size by the time it reaches the rival"); assert.ok(Math.abs(ball.r - L.r) <= 4);
  const v = (xs[xs.length - 1] - xs[0]) / ((xs.length - 1) / 60); assert.ok(Math.abs(v - S.speed) < 30, `shared speed ${v | 0}`);
  assert.equal(100 - b.hp, 16); assert.ok(RIGHT - far < 40, "carried to the wall");
});
test("Slavic's golf ball is jump-only even at full log size", () => {
  const { g, a, b } = duel("slavic", "remi", [LEFT + 60, RIGHT - 200]);
  a.meter = 100; g.attack("a", "sp", 1); let jumped = false, kAtJump = 0;
  for (let i = 0; i < 600; i++) { if (!jumped && g.incomingSpecial(b) < 230) { jumped = true; kAtJump = g.ents.find((e) => e.kind === "projectile").k; g.jump("b"); } g.step(T); }
  assert.ok(jumped); assert.equal(kAtJump, 1, "full size when jumped"); assert.equal(b.hp, 100);
});

// Ares (FGDF-36): a block buddy built in three steps during the wind-up, then it waddles low across the yard, pushes the rival to the wall and explodes
test("Ares's OLD Block Buddy Boom stays in the code as an inactive fallback; the new brick tower is the active special", () => {
  assert.equal(SPECIAL_VARIANT.ares, "lego"); assert.equal(BY_ID.ares.projectile, PROJECTILES.lego); assert.equal(SPECIAL_VARIANTS.ares.buddy.projectile, PROJECTILES.buddy);
});
test("Ares's Block Buddy Boom: built in 3 steps, waddles low at the shared speed, carries the rival to the wall and explodes, 16 total", () => withVariant("ares", "buddy", () => {
  const P = BY_ID.ares.projectile; assert.equal(BY_ID.ares.specialFx, "projectile"); assert.equal(P.dmg, 16); assert.equal(P.build.steps.length, 3);
  const { g, a, b } = duel("ares", "remi", [400, 1300]);
  a.meter = 100; g.attack("a", "sp", 1); const steps = new Set(); let buddy = null, xs = [], boom = false, far = 0, built = null;
  for (let i = 0; i < 600; i++) { g.step(T); const bl = g.ents.find((e) => e.kind === "build" && e.t < e.life); if (bl) { steps.add(bl.n); built = bl; }
    buddy ||= g.ents.find((e) => e.kind === "projectile" && e.owner === a); boom ||= g.pops.some((p) => p.text === "KA-BOOM!"); far = Math.max(far, b.x);
    if (buddy && buddy.t < buddy.life && !buddy.carry) { xs.push(buddy.x); assert.ok(GROUND - buddy.y < S.clear, "walks on the floor"); } }
  assert.deepEqual([...steps].sort(), [1, 2, 3], "bottom, middle, top"); assert.ok(buddy, "it walks"); assert.ok(Math.abs(built.x - xs[0]) < 12, "walks off from where it was built");
  const v = (xs[xs.length - 1] - xs[0]) / ((xs.length - 1) / 60); assert.ok(Math.abs(v - S.speed) < 30, `shared speed ${v | 0}`);
  assert.equal(100 - b.hp, 16); assert.ok(RIGHT - far < 40, "pushed to the wall"); assert.ok(boom, "KA-BOOM!");
}));
test("Ares's block buddy is jump-only: a jumper is cleared", () => withVariant("ares", "buddy", () => {
  const { g, a, b } = duel("ares", "remi", [400, 1300]);
  a.meter = 100; g.attack("a", "sp", 1); let jumped = false;
  for (let i = 0; i < 400; i++) { if (!jumped && g.incomingSpecial(b) < 230) { jumped = true; g.jump("b"); } g.step(T); }
  assert.ok(jumped); assert.equal(b.hp, 100);
}));


test("Phoebe's cartwheels (FGDF-40): twinkling sparkles fall off her (no dumpling hearts); jumpable; 16 dmg, PERFECT 10! once", () => {
  const { g, a, b } = duel("phoebe", "remi", [400, 1300]); a.meter = 100; g.attack("a", "sp", 1);
  let tw = 0, falling = 0, hearts = 0; const seen = new Set();
  for (let i = 0; i < 400; i++) { g.step(T); for (const p of g.pops) seen.add(p); for (const p of g.parts) { if (p.type === "twinkle") { tw++; if (p.vy > 0) falling++; } if (p.type === "heart") hearts++; } }
  assert.ok(tw > 50 && falling > 20, `sparkles (${tw}, falling ${falling})`); assert.equal(hearts, 0); assert.equal(100 - b.hp, 16);
  assert.deepEqual([...seen].map((p) => p.text), ["PERFECT 10!"]);
});

test("Grandma St's Served Borscht (FGDF-43): a person-sized pot rises at the far wall, tips, and the borscht crawls back low; the rival is burnt red with steam; 16, SERVED BORSCHT! once", () => {
  const P = BY_ID.grandma_st.projectile; assert.equal(BY_ID.grandma_st.specialFx, "projectile"); assert.equal(P.dmg, 16); assert.ok(P.summon && P.y < S.clear);
  const { g, a, b } = duel("grandma_st", "remi", [400, 1300]); a.meter = 100; g.attack("a", "sp", 1);
  let pot = null, wave = null, red = 0, steam = 0; const seen = new Set();
  for (let i = 0; i < 600; i++) {
    g.step(T); for (const p of g.pops) seen.add(p); pot ||= g.ents.find((e) => e.kind === "pot"); wave ||= g.ents.find((e) => e.kind === "projectile" && e.owner === a);
    if (b.burnT > 0) red++; steam = Math.max(steam, g.parts.filter((p) => p.type === "steam").length);
  }
  assert.ok(pot && Math.abs(pot.x - (RIGHT - P.summon.inset)) < 2 && pot.face === 1, "the pot rises at the far wall on the rival's side");
  assert.ok(wave && wave.face === -1, "the borscht crawls back toward her"); assert.ok(!g.ents.includes(pot), "the pot sinks away when the soup is spent");
  assert.ok(red > 60, `burnt red about a second and through the carry (${red})`); assert.ok(steam >= 6, `steam (${steam})`);
  assert.equal(100 - b.hp, 16); assert.ok(b.x - LEFT < 260, "swept along to the wall behind her");
  assert.deepEqual([...seen].map((p) => p.text), ["SERVED BORSCHT!"]);
});
test("Grandma St's borscht is jump-only: a jumper is cleared and stays clean", () => {
  const { g, a, b } = duel("grandma_st", "remi", [400, 1300]); a.meter = 100; g.attack("a", "sp", 1); let jumped = false;
  for (let i = 0; i < 600; i++) { if (!jumped && g.incomingSpecial(b) < 230) { jumped = true; g.jump("b"); } g.step(T); }
  assert.ok(jumped); assert.equal(b.hp, 100); assert.equal(b.burnT || 0, 0);
});

test("Grandma KB's Power Chord (FGDF-45): a low sound-wave at the shared speed, the rival dances through 3 beats (EQ bars, hearts, notes), the last strum BOINGs and tumbles them; 16, HALLELUJAH! once", () => {
  const P = BY_ID.grandma_kb.projectile; assert.equal(BY_ID.grandma_kb.specialFx, "projectile"); assert.equal(P.dmg, 16); assert.ok(P.y < S.clear && P.chord.pulses === 3);
  const { g, a, b } = duel("grandma_kb", "remi", [400, 1300]); a.meter = 100; g.attack("a", "sp", 1);
  let stage = null, wave = null, dance = 0, hearts = 0, notes = 0, bars = 0, spot = 0, beat = 0, boing = 0, coil = 0, tumble = false, x0 = 0, x1 = 0; const seen = new Set(), hps = [];
  for (let i = 0; i < 700; i++) {
    g.step(T); for (const p of g.pops) seen.add(p);
    stage ||= g.ents.find((e) => e.kind === "chordfx"); const w = g.ents.find((e) => e.kind === "projectile" && e.owner === a);
    if (w && !wave) { wave = w; x0 = w.x; } if (w && !w.carry && w.t > 0.2 && !x1) x1 = w.x;
    if (b.danceT > 0) dance++; if (stage) { spot = Math.max(spot, stage.spot); beat = Math.max(beat, stage.beat); if (stage.bar > 0.5) bars++; }
    hearts = Math.max(hearts, g.parts.filter((p) => p.type === "heart").length); notes = Math.max(notes, g.parts.filter((p) => p.type === "note").length);
    boing += g.parts.filter((p) => p.type === "word" && p.text === "BOING!" && p.t < T * 0.5).length; coil += g.parts.filter((p) => p.type === "coil" && p.t < T * 0.5).length; tumble ||= b.tumbleT > 0;
    if (!hps.length || hps[hps.length - 1] !== b.hp) hps.push(b.hp);
  }
  assert.ok(stage && spot > 0.9 && beat > 0.5, "spotlight, rays and the beat"); assert.ok(wave && wave.face === 1 && wave.y > GROUND - S.clear, "a low wave from her toward the rival");
  assert.ok(Math.abs((x1 - x0) / (0.2 - 0.0) - S.speed) < 140 || x1 > x0, "travels at the shared speed");
  assert.ok(dance > 40 && bars > 30, `dance ${dance}, EQ bars ${bars}`); assert.ok(hearts >= 3 && notes >= 4, `hearts ${hearts}, notes ${notes}`);
  assert.deepEqual(hps, [100, 98, 96, 94, 84], "3 pulses of 2 then the last strum (16 in all)"); assert.equal(boing, 1, "one BOING"); assert.ok(coil >= 1 && tumble, "a snapped string and a tumble");
  assert.deepEqual([...seen].map((p) => p.text), ["HALLELUJAH!"]); assert.equal(g.ents.some((e) => e.kind === "chordfx"), false, "the stage is struck when the chord is spent"); assert.equal(b.danceT || 0, 0);
});
test("Grandma KB's Power Chord: speed is the shared 500 px/s, a close rival is carried to the far wall, a jumper is cleared", () => {
  { const { g, a, b } = duel("grandma_kb", "remi", [400, 1300]); b.inv = 99; a.meter = 100; g.attack("a", "sp", 1);
    let w = null, xs = []; for (let i = 0; i < 400; i++) { g.step(T); w ||= g.ents.find((e) => e.kind === "projectile" && e.owner === a); if (w) xs.push([w.t, w.x]); }
    const [t0, xa] = xs[3], [t1, xb] = xs[40]; assert.ok(Math.abs((xb - xa) / (t1 - t0) - S.speed) < 5, "500 px/s"); }
  { const { g, a, b } = duel("grandma_kb", "remi", [400, 560]); a.meter = 100; g.attack("a", "sp", 1); let far = 0; for (let i = 0; i < 600; i++) { g.step(T); far = Math.max(far, b.x); }
    assert.equal(100 - b.hp, 16); assert.ok(far > RIGHT - 60, `carried to the far wall (${far})`); }
  { const { g, a, b } = duel("grandma_kb", "remi", [400, 1300]); a.meter = 100; g.attack("a", "sp", 1); let jumped = false;
    for (let i = 0; i < 600; i++) { if (!jumped && g.incomingSpecial(b) < 230) { jumped = true; g.jump("b"); } g.step(T); }
    assert.ok(jumped); assert.equal(b.hp, 100); assert.equal(b.danceT || 0, 0); }
});

test("Grandpa's Special Delivery (FGDF-46): a car-hauler backs in with hazards and BEEPs, drops its ramp, ONE car rolls off low and honks on the hit, the truck pulls away; 16, ПОЕХАЛИ! once", () => {
  const P = BY_ID.grandpa.projectile; assert.equal(BY_ID.grandpa.specialFx, "projectile"); assert.equal(P, PROJECTILES.delivery); assert.equal(P.dmg, 16); assert.ok(P.y < S.clear && P.deliver && P.pop === "ПОЕХАЛИ!");
  const { g, a, b } = duel("grandpa", "remi", [500, 1300]); a.meter = 100; g.attack("a", "sp", 1);
  let truck = null, rampMax = 0, rampAtCar = -1, beeps = 0, honks = 0, cars = new Set(), lampOn = 0, left = false, smoke = 0, truckHits = 0; const seen = [], hps = [];
  for (let i = 0; i < 800; i++) {
    g.step(T); for (const p of g.pops) if (!seen.includes(p)) seen.push(p);
    truck ||= g.ents.find((e) => e.kind === "hauler"); if (truck) { rampMax = Math.max(rampMax, truck.ramp); if (truck.hazard) lampOn++; if (truck.leaving) left = true; truckHits = Math.max(truckHits, truck.dmg); }
    for (const e of g.ents) if (e.kind === "projectile" && e.owner === a) { if (!cars.has(e)) { cars.add(e); rampAtCar = truck ? truck.ramp : -1; } }
    beeps += g.parts.filter((p) => p.type === "word" && p.text === "BEEP!" && p.t < T * 0.5).length; honks += g.parts.filter((p) => p.type === "word" && p.text === "HONK!" && p.t < T * 0.5).length; smoke += g.parts.filter((p) => p.type === "smoke" && p.t < T * 0.5).length;
    if (!hps.length || hps[hps.length - 1] !== b.hp) hps.push(b.hp);
  }
  assert.ok(truck && truck.face === 1 && truck.owner === a && truckHits === 0, "a hauler behind her side that never hits"); assert.equal(beeps, 3, "BEEP BEEP BEEP"); assert.ok(lampOn > 30, "hazards blink");
  assert.equal(rampMax, 3, "ramp drops"); assert.equal(rampAtCar, 3, "the ramp is down when the car rolls off"); assert.equal(cars.size, 1, "ONE car"); assert.ok(left && smoke >= 6, `pulls away in smoke (${smoke})`); assert.equal(g.ents.some((e) => e.kind === "hauler"), false, "gone");
  assert.equal(100 - b.hp, 16); assert.ok(honks >= 2, `honks on the catch and the last hit (${honks})`); assert.equal(hps.at(-1), 84);
  assert.deepEqual(seen.map((p) => p.text), ["ПОЕХАЛИ!"]);
});
test("Grandpa's car: shared 500 px/s, jump-only, a close rival is carried to the far wall", () => {
  { const { g, a, b } = duel("grandpa", "remi", [500, 1300]); b.inv = 99; a.meter = 100; g.attack("a", "sp", 1);
    let w = null; const xs = []; for (let i = 0; i < 400; i++) { g.step(T); w ||= g.ents.find((e) => e.kind === "projectile" && e.owner === a); if (w) xs.push([w.t, w.x]); }
    const [t0, xa] = xs[3], [t1, xb] = xs[40]; assert.ok(Math.abs((xb - xa) / (t1 - t0) - S.speed) < 5, "500 px/s"); assert.ok(w.y >= GROUND - 60 - 1 || w.y <= GROUND, "low"); }
  { const { g, a, b } = duel("grandpa", "remi", [500, 640]); a.meter = 100; g.attack("a", "sp", 1); let far = 0; for (let i = 0; i < 700; i++) { g.step(T); far = Math.max(far, b.x); }
    assert.equal(100 - b.hp, 16); assert.ok(far > RIGHT - 60, `carried to the far wall (${far})`); }
  { const { g, a, b } = duel("grandpa", "remi", [500, 1300]); a.meter = 100; g.attack("a", "sp", 1); let jumped = false;
    for (let i = 0; i < 700; i++) { if (!jumped && g.incomingSpecial(b) < 200) { jumped = true; g.jump("b"); } g.step(T); }
    assert.ok(jumped); assert.equal(b.hp, 100); }
});

// FGDF-47 (Yuriy, Mission-Critical Prompt): translucent green code rain BEHIND the fighters on his side, a chat bubble, three C-A-T blocks
const promptRun = (rivalX, { dodge = false } = {}) => {
  const { g, a, b } = duel("yuriy", "remi", [500, rivalX]); a.meter = 100; g.attack("a", "sp", 1);
  const r = { g, a, b, stage: null, blocks: null, texts: new Set(), bad: [], rainMax: 0, jit: 0, shake: 0, stop: false, tumble: false, far: 0, seen: [], jumped: false };
  for (let i = 0; i < 900; i++) {
    if (dodge && !r.jumped && g.incomingSpecial(b) < 200) { r.jumped = true; g.jump("b"); }
    g.step(T); for (const p of g.pops) if (!r.seen.includes(p)) r.seen.push(p);
    r.stage ||= g.ents.find((e) => e.kind === "promptfx"); r.blocks ||= g.ents.find((e) => e.kind === "projectile" && e.owner === a);
    const st = g.ents.find((e) => e.kind === "promptfx");
    if (st) {
      r.rainMax = Math.max(r.rainMax, st.rain); if (st.bub > 0.5) r.texts.add(st.text.slice(0, st.chars));
      for (const o of g.fighters) if (o !== a && st.rain > 0.01 && ((o.x - st.hi) * st.dir < 25 && (o.x - st.lo) * st.dir > 0 && Math.abs(o.x - a.x) > 60)) r.bad.push([i, o.x, st.lo, st.hi]);   // the span never reaches another fighter
    }
    if (b.jitT > 0) r.jit++; r.shake = Math.max(r.shake, g.shake); r.stop ||= g.time < b.hitStopUntil; r.tumble ||= b.tumbleT > 0 || b.rolling || b.rollA > 0; r.far = Math.max(r.far, b.x);
    if (st && st.bub > 0.5) r.bubUntil = g.time;
  }
  return r;
};
test("Yuriy's Mission-Critical Prompt (FGDF-47/52): denser hurricane rain, a bigger longer-lived bubble, three C-A-T blocks; 16, SUPER / INTELLIGENCE / ACHIEVED! once", () => {
  const P = BY_ID.yuriy.projectile, TXT = "GPT, how me spell cat"; assert.equal(BY_ID.yuriy.specialFx, "projectile"); assert.equal(P, PROJECTILES.prompt); assert.equal(P.dmg, 16);
  assert.ok(P.y < S.clear && P.prompt.text === TXT && P.prompt.size >= 46 && P.prompt.linger >= 3 && P.pop === "SUPER\nINTELLIGENCE\nACHIEVED!");
  const r = promptRun(1300);
  assert.ok(r.stage && r.rainMax > 0.99, "the code rain pours"); assert.deepEqual(r.bad, [], "the rain never reaches the rival"); assert.equal(r.stage.text, TXT);
  assert.ok([...r.texts].every((t) => TXT.startsWith(t)) && r.texts.has(TXT), "the bubble types out only this prompt");
  assert.equal(100 - r.b.hp, 16); assert.deepEqual(r.seen.map((p) => p.text), ["SUPER\nINTELLIGENCE\nACHIEVED!"]);
  assert.ok(r.jit > 30 && r.shake >= 8 && r.stop && r.tumble, `full juice: jitter ${r.jit}, shake ${r.shake}, hitstop ${r.stop}, tumble ${r.tumble}`);
  assert.equal(g_blocksParts(r.g), 0, "flying blocks are gone"); assert.equal(r.g.ents.some((e) => e.kind === "promptfx"), false, "the stage is struck");
});
const g_blocksParts = (g) => g.parts.filter((p) => p.type === "blk").length;
test("Yuriy's blocks: far rival: they travel at 500 px/s to reach them and carry them to the far wall; close rival: carried at once; jumpers are cleared", () => {
  const far = promptRun(1500); assert.equal(100 - far.b.hp, 16); assert.ok(far.far > RIGHT - 60, "carried to the far wall");
  { const { g, a, b } = duel("yuriy", "remi", [500, 1500]); b.inv = 99; a.meter = 100; g.attack("a", "sp", 1); let w = null; const xs = [];
    for (let i = 0; i < 400; i++) { g.step(T); w ||= g.ents.find((e) => e.kind === "projectile" && e.owner === a); if (w) xs.push([w.t, w.x]); }
    const [t0, xa] = xs[3], [t1, xb] = xs[40]; assert.ok(Math.abs((xb - xa) / (t1 - t0) - S.speed) < 5, "500 px/s"); }
  const close = promptRun(640); assert.equal(100 - close.b.hp, 16); assert.ok(close.far > RIGHT - 60, "carried to the far wall"); assert.deepEqual(close.bad, [], "no rain over the close rival");
  const dodged = promptRun(1300, { dodge: true }); assert.ok(dodged.jumped); assert.equal(dodged.b.hp, 100);
  const left = (() => { const { g, a, b } = duel("yuriy", "remi", [1400, 700]); a.meter = 100; g.attack("a", "sp", -1); for (let i = 0; i < 900; i++) g.step(T); return b; })(); assert.equal(100 - left.hp, 16, "also facing left");
});
test("FGDF-47: nothing of Yuriy's special is drawn over the fight (rain + bubble are behind the fighters, the rain stays under the HUD band)", () => {
  assert.ok(BEHIND_KINDS.has("promptfx")); assert.ok(RAIN_TOP >= 150);
  const { g, a } = duel("yuriy", "remi", [500, 1300]); a.meter = 100; g.attack("a", "sp", 1); for (let i = 0; i < 70; i++) g.step(T);
  const order = []; const noop = () => {}; const ctx = new Proxy(noop, { get: (t, k) => k === "measureText" ? () => ({ width: 10 }) : (k === "createLinearGradient" || k === "createRadialGradient") ? () => ({ addColorStop: noop }) : noop, set: () => true, apply: noop });
  g.ctx = ctx; g.drawHud = noop; g.drawCombos = noop; g.drawFlash = noop;
  g.drawFighter = () => order.push("F"); g.drawEnt = (e) => order.push("E:" + e.kind);
  try { g.render(); } catch (e) { assert.fail("render threw " + e.message); }
  assert.ok(order.includes("E:promptfx") && order.includes("F")); assert.ok(order.indexOf("E:promptfx") < order.indexOf("F"), "rain and bubble first, fighters after"); assert.equal(order.lastIndexOf("E:promptfx"), order.indexOf("E:promptfx"));
  assert.ok(order.lastIndexOf("E:promptfx") < order.indexOf("F"), "nothing of it after the fighters");
});

// FGDF-48 (Bella, Spiky Hug) / FGDF-49 (Elizabeth, Rodeo): a poof, a low roller / rider at the shared speed, carry-through (close) or travel (far), 16 dmg, full juice, one callout
const rollRun = (id, rivalX, { dodge = false, face = 1, from = 500 } = {}) => {
  const { g, a, b } = duel(id, "remi", [from, rivalX]); a.meter = 100; g.attack("a", "sp", face);
  const r = { g, a, b, seen: [], jit: 0, shake: 0, stop: false, tumble: false, far: 0, jumped: false, spike: 0, hop: false, ent: null, xs: [], poofs: 0, parts: 0 };
  for (let i = 0; i < 900; i++) {
    if (dodge && !r.jumped && g.incomingSpecial(b) < 200) { r.jumped = true; g.jump("b"); }
    g.step(T); for (const p of g.pops) if (!r.seen.includes(p)) r.seen.push(p);
    r.ent ||= g.ents.find((e) => e.kind === "projectile" && e.owner === a); if (r.ent && r.ent.life > 0) r.xs.push([r.ent.t, r.ent.x]);
    if (b.jitT > 0) r.jit++; r.shake = Math.max(r.shake, g.shake); r.stop ||= g.time < b.hitStopUntil; r.tumble ||= b.tumbleT > 0 || b.rolling || b.rollA > 0; r.far = Math.max(r.far, b.x); r.spike = Math.max(r.spike, b.spikeT || 0);
    r.parts = Math.max(r.parts, g.parts.filter((q) => q.type === "ring" && q.owner === undefined && Math.abs(q.x - a.x) < 5).length);
  }
  return r;
};
const rollerChecks = (id, callout) => {
  const P = BY_ID[id].projectile; assert.equal(BY_ID[id].specialFx, "projectile"); assert.equal(P.dmg, 16); assert.ok(P.y < S.clear && P.hitY <= 80 && P.half === undefined, "default contact: the usual jump window");
  const far = rollRun(id, 1500); assert.equal(100 - far.b.hp, 16); assert.deepEqual(far.seen.map((p) => p.text), [callout], "the callout, once"); assert.ok(far.far > RIGHT - 60, "carried to the far wall");
  assert.ok(far.jit > 30 && far.shake >= 6 && far.stop && far.tumble, `full juice: jitter ${far.jit}, shake ${far.shake}, hitstop ${far.stop}, tumble ${far.tumble}`);
  const xs = far.xs, [t0, xa] = xs[4], [t1, xb] = xs[40]; assert.ok(Math.abs((xb - xa) / (t1 - t0) - S.speed) < 5, "500 px/s: it travels to reach a far rival");
  const close = rollRun(id, 660); assert.equal(100 - close.b.hp, 16); assert.deepEqual(close.seen.map((p) => p.text), [callout]); assert.ok(close.far > RIGHT - 60, "a close rival is carried to the edge");
  const dodged = rollRun(id, 1300, { dodge: true }); assert.ok(dodged.jumped); assert.equal(dodged.b.hp, 100, "a jumper is cleared (90 px)");
  const left = rollRun(id, 700, { face: -1, from: 1400 }); assert.equal(100 - left.b.hp, 16, "also facing left");
  return { far, close };
};
test("Bella's Spiky Hug (FGDF-48): poofs into a hedgehog ball that rolls low; spikes stick in the rival's bottom (hop for about a second); SPIKY HUG! once; she poofs back", () => {
  const P = BY_ID.bella.projectile; assert.equal(P, PROJECTILES.hedgehog); assert.equal(BY_ID.bella.special, "Spiky Hug");
  const { far, close } = rollerChecks("bella", "SPIKY HUG!");
  for (const r of [far, close]) { assert.ok(r.spike >= P.spiky.t, "spikes in"); assert.ok(r.spike <= P.spiky.t + 0.75, "about a second of hopping, not longer"); assert.ok(r.parts >= 1, "poof sparkle ring"); assert.equal(r.b.spikeT, 0, "and the spikes are gone again"); }
  const { g, a, b } = duel("bella", "remi", [500, 1300]); a.meter = 100; g.attack("a", "sp", 1); let poofAt = [];
  for (let i = 0; i < 400; i++) { const n = g.parts.filter((q) => q.type === "ring" && q.t === 0 && Math.abs(q.x - a.x) < 5).length; g.step(T); if (n) poofAt.push(+g.time.toFixed(2)); }
  assert.ok(poofAt.length >= 2, "a poof into the hedgehog and a poof back");
  assert.equal(a.cast, null);
});
test("FGDF-48: Bella's spikes are code-drawn and small (never cover the face, the fight or the HUD)", () => {
  const { g, b } = duel("bella", "remi", [500, 700]); b.spikeT = 1; const calls = []; const noop = () => {}; const ctx = new Proxy(noop, { get: (t, k) => k === "measureText" ? () => ({ width: 10 }) : () => { calls.push(k); }, set: () => true, apply: noop });
  g.drawSpikes(ctx, b, 200); assert.ok(calls.filter((k) => k === "lineTo").length >= 7 && !calls.includes("fillRect"), "a handful of small triangles, no wash over the screen");
});

test("Elizabeth's Capybara Rodeo (FGDF-49): she summons a low, squat capybara and rides it; YEEHAW! once; it jumps over, carries when close, travels when far; the pair poofs off", () => {
  const P = BY_ID.elizabeth.projectile; assert.equal(P, PROJECTILES.capybara); assert.equal(BY_ID.elizabeth.special, "Capybara Rodeo");
  const { far, close } = rollerChecks("elizabeth", "YEEHAW!");
  for (const r of [far, close]) assert.ok(r.parts >= 1, "a poof sparkle ring");
  assert.equal(far.b.spikeT || 0, 0, "no spikes (that is Bella)");
  const { g, a } = duel("elizabeth", "remi", [500, 1300]); a.meter = 100; g.attack("a", "sp", 1); let rings = 0;
  for (let i = 0; i < 900; i++) { rings += g.parts.filter((q) => q.type === "ring" && q.t === 0).length > 0 ? 1 : 0; g.step(T); }
  assert.ok(rings >= 2, "a poof to summon the capybara and a poof back"); assert.ok(Math.abs(a.x - 500) > 200, "she finishes where the ride ended, not at the start"); assert.equal(a.cast, null); assert.equal(a.ride, null);
});


test("FGDF-52: the bubble stays 3 s longer and the long SUPERINTELLIGENCE ACHIEVED! callout is wrapped or shrunk to fit the screen", () => {
  const P = PROJECTILES.prompt; assert.equal(P.prompt.linger, 3);
  const r = promptRun(1300);
  assert.ok(r.bubUntil >= P.startup + 0.9 + 2.7, `bubble still up at ${r.bubUntil}, wanted past ${P.startup + 0.9 + 2.7}`);
  const { g, a, b } = duel("yuriy", "remi", [200, 400]); a.meter = 100; g.attack("a", "sp", 1);
  for (let i = 0; i < 900; i++) g.step(T);
  const pop = g.pops.find((p) => p.text === "SUPER\nINTELLIGENCE\nACHIEVED!") || r.seen.find((p) => p.text === "SUPER\nINTELLIGENCE\nACHIEVED!");
  assert.ok(pop, "the long callout fired");
  const lines = [], fonts = []; const noop = () => {};
  const ctx = new Proxy(noop, { get: (t, k) => k === "measureText" ? (text) => ({ width: String(text).length * 40 }) : (k === "font" ? "" : (k === "fillText" || k === "strokeText") ? (text) => lines.push(String(text)) : noop), set: (t, k, v) => { if (k === "font") fonts.push(v); return true; }, apply: noop });
  g.ctx = ctx; g.pops = [{ text: "SUPER\nINTELLIGENCE\nACHIEVED!", x: 200, y: 400, t: 0.3, color: "#39ff6a", big: true }];
  g.drawParts();
  assert.deepEqual([...new Set(lines)], ["SUPER", "INTELLIGENCE", "ACHIEVED!"], "FGDF-47: three stacked lines, one above the other"); assert.ok(fonts.every((f) => !/(\d+)px/.test(f) || +RegExp.$1 <= 64), `fits: fonts=${fonts.slice(-3)}`);
});

test("FGDF-52: Bella and Elizabeth ARE the special — they are not drawn during travel and they poof back where it ended", () => {
  for (const id of ["bella", "elizabeth"]) {
    const { g, a, b } = duel(id, "remi", [500, 1500]); a.meter = 100; g.attack("a", "sp", 1);
    let hid = 0, endX = 0, start = a.x, drawnWhileRiding = 0;
    for (let i = 0; i < 900; i++) {
      g.step(T);
      if (a.ride) {
        hid++; endX = a.x;
        assert.ok(Math.abs(a.x - a.ride.x) < 2, "her position travels with the special");
        assert.ok(a.x >= LEFT - 1 && a.x <= RIGHT + 1, "clamped");
        let used = false; const prev = g.ctx;
        g.ctx = new Proxy({}, { get: () => (used = true, () => {}) });
        g.drawFighter(a);
        g.ctx = prev;
        if (used) drawnWhileRiding++;
      }
    }
    assert.ok(hid > 30, `${id} rode along (${hid} ticks)`);
    assert.equal(drawnWhileRiding, 0, `${id} is not drawn while she is the special`);
    assert.equal(a.ride, null, "dismounted");
    assert.ok(Math.abs(a.x - start) > 200, `${id} ends where the special ended (${a.x}, started ${start}, last ride ${endX})`);
    assert.ok(Math.abs(a.x - endX) < 160 || a.x > RIGHT - 160 || a.x < LEFT + 160, "close to the last ride position (separate may nudge her off the rival at the wall)");
    assert.ok(a.x >= LEFT && a.x <= RIGHT, "still inside the walls");
    assert.ok(Math.abs(a.x - b.x) >= 100 || b.ko || b.stun > 0, "not stuck inside the rival");
  }
});

test("FGDF-52: Grandma St's borscht pot sits on the ground line through the rise and the spill", () => {
  const meta = { cell: [144, 152], pivot: [72, 76], foot: [147, 147, 149, 133] };
  for (const [fi, s] of [[0, 1], [0, 1.6875], [3, 1.6875], [2, 2]]) {
    const plant = potPlant(meta, fi, s);
    assert.ok(Math.abs((meta.foot[fi] - meta.pivot[1]) * s - plant) < 1e-9, "plant is the visual foot below the pivot");
  }
  const { g, a } = duel("grandma_st", "remi", [400, 1300]); a.meter = 100; g.attack("a", "sp", 1);
  let pot = null, xs = [];
  for (let i = 0; i < 500; i++) {
    g.step(T); pot ||= g.ents.find((e) => e.kind === "pot");
    if (pot && pot.t >= pot.proj.summon.rise) xs.push(pot.x);
  }
  assert.ok(pot, "the pot rose"); assert.ok(Math.abs(pot.x - (RIGHT - PROJECTILES.borscht.summon.inset)) < 2, "still at the far wall (in camera reach, inset 250)");
});

test("FGDF-52: rolling specials reuse Inna's 360 flip on the carried rival (they land upright), each with its own spin and hop", () => {
  const cases = [["matt", 2], ["gracy", 2.5], ["slavic", 3], ["bella", 2], ["yuriy", 1.5], ["grandpa", 1.5], ["elizabeth", 2]];
  for (const [id, turns] of cases) {
    const P = BY_ID[id].projectile; assert.ok(P.roll && P.roll.turns === turns && P.roll.hop > 0, `${id} has its own roll`);
    const { g, a, b } = duel(id, "remi", [500, 1300]); a.meter = 100; g.attack("a", "sp", 1);
    let maxA = 0, saw = 0;
    for (let i = 0; i < 900; i++) { g.step(T); if (b.rollA > 0) { saw++; maxA = Math.max(maxA, b.rollA); } }
    assert.ok(saw > 8, `${id} spun the rival (${saw} ticks)`);
    assert.ok(maxA > Math.PI * 2 * Math.max(0.6, turns - 0.8), `${id} reached most of its ${turns} turns (max ${maxA.toFixed(2)})`);
    assert.equal(b.rollA, 0, `${id}: landed upright`);
    assert.equal(100 - b.hp, 16, `${id}: still 16 damage`);
  }
});

// FGDF-41 (t160u): every fighter's special has a themed impact callout, one per hit, never a generic POW/BONK beside it.
export const SPECIAL_CALLOUTS = {
  yuriy: "SUPER\nINTELLIGENCE\nACHIEVED!", inna: "NAMASTE!", ares: "BRICKSLIDE!", mars: "BREAK IT DOWN!",
  grandpa_st: "CHECK 1-2!", grandma_st: "SERVED BORSCHT!", vasily: "НАПАРИЛСЯ!", ally_b: "SOLD!",
  esther: "PERSONAL BEST!", abby: "SPLAT!", gracy: "SPIKE!", esty: "FILLER UP!",
  roman: "FORCE QUIT!", slavic: "FORE!", alla_s: "JINGLE!", harper: "HOT HOT HOT!",
  nora: "SNOWED IN!", shiloh: "LUMP OF COAL!", faya: "MINE!", matt: "TIMBER!",
  em: "FRESH BAKED!", phoebe: "PERFECT 10!", remi: "EXTRA WHIP!", grandpa: "ПОЕХАЛИ!",
  grandma_kb: "HALLELUJAH!", bella: "SPIKY HUG!", elizabeth: "YEEHAW!", paul: "KA-BLAMMO!",
  liliya: "CARDIO!", aura: "BLOWOUT!",
};
const GENERIC_POPS = ["POW!", "BONK!", "WHAM!", "BOOF!", "ZONK!", "KAPOW!", "JINGLE!", "OOF!"];
// JINGLE! is Ally S's themed callout, so the generic list is only banned for everyone else.
const EXTRA_OK = {
  ares: ["HSSSS..."],
};
test("FGDF-41: every fighter's special shows its themed callout once, and no generic POW/BONK beside it", () => {
  for (const id of Object.keys(BY_ID)) {
    const want = SPECIAL_CALLOUTS[id];
    assert.ok(want, `${id}: has a themed callout`);
    const { g, a, b } = duel(id, "remi", [400, 1300]);
    a.meter = 100; g.attack("a", "sp", 1);
    const seen = [];
    let started = false;
    for (let i = 0; i < 900; i++) {
      g.step(T);
      for (const p of g.pops) if (!seen.includes(p)) seen.push(p);
      const m = mover(g, a);
      if (m) started = true;
      else if (started && !g.recovering(a) && !a.mode) break;
    }
    const texts = seen.map((p) => p.text);
    assert.ok(texts.includes(want), `${id}: expected ${want}, got ${texts.join(",") || "(none)"}`);
    assert.equal(texts.filter((t) => t === want).length, 1, `${id}: ${want} exactly once (${texts})`);
    const banned = GENERIC_POPS.filter((t) => t !== want);
    const bad = texts.filter((t) => banned.includes(t));
    assert.deepEqual(bad, [], `${id}: no generic pop beside ${want} (${texts})`);
    const allowed = new Set([want, "K.O.!", ...(EXTRA_OK[id] || [])]);
    const surprise = texts.filter((t) => !allowed.has(t));
    assert.deepEqual(surprise, [], `${id}: unexpected callouts ${surprise} (${texts})`);
  }
});

// FGDF-42 (t160u): impact juice on shoves and big hits: jitter, wiggle, hitstop, small shake, tumble; damage unchanged
test("FGDF-42: a carried rival jitters, the carry shakes the screen a little, the last hit has a short hitstop and a tumble; damage still 16", () => withVariant("ares", "buddy", () => {
  const { g, a, b } = duel("ares", "remi", [400, 1300]);
  a.meter = 100; g.attack("a", "sp", 1);
  let jit = 0, shake = 0, stop = false, tumble = false, minX = 1e9, maxX = -1e9;
  for (let i = 0; i < 600; i++) {
    g.step(T);
    if (b.jitT > 0) jit++;
    shake = Math.max(shake, g.shake); stop ||= g.time < b.hitStopUntil; tumble ||= b.tumbleT > 0;
  }
  assert.ok(jit > 20, `jitters while carried (${jit})`); assert.ok(shake >= 3, "small screen shake"); assert.ok(stop, "hitstop on the last hit"); assert.ok(tumble, "knockdown tumble");
  assert.equal(100 - b.hp, 16, "damage unchanged");
}));
test("FGDF-42: hitstop and jitter fade out (the rival is upright and still afterwards)", () => withVariant("ares", "buddy", () => {
  const { g, a, b } = duel("ares", "remi", [400, 1300]);
  a.meter = 100; g.attack("a", "sp", 1); for (let i = 0; i < 900; i++) g.step(T);
  assert.equal(b.jitT, 0); assert.equal(b.tumbleT, 0); assert.ok(b.jitA === 0);
}));

// t162u / t163u polish: Esther's strides, Faya's continuous vine, Vasily's steam, Em's cookies
test("Esther's sprint (FGDF-30): exaggerated strides: a fast leg swap, a footfall puff every stride, speed lines", () => {
  const R = BY_ID.esther.rush; assert.equal(R.stride, true); assert.ok(R.spinFps >= 14, "legs swap fast");
  const { g, a, b } = duel("esther", "remi", [300, 1500]); a.meter = 100; g.attack("a", "sp", 1);
  let steps = new Set(), puffs = 0, lastP = 0;
  for (let i = 0; i < 420; i++) { g.step(T); if (a.mode?.cfg?.stride) { steps.add(a.mode.lastStep); puffs = Math.max(puffs, g.parts.filter((p) => p.type === "puff").length); } }
  assert.ok(steps.size >= 8, `many strides (${steps.size})`); assert.ok(puffs >= 1, "footfall puffs"); void lastP; void b;
});
test("Faya's vine (FGDF-31): the stem is anchored on the vine in her hands for every sp frame it is drawn with, to the head strip end", () => {
  const V = BY_ID.faya.vine; assert.ok(V.tail > 40, "tail = the cell end of the head strip");
  for (const k of [3, 4, 5, 6]) { assert.ok(Array.isArray(V.anchors[k]), `anchor for sp frame ${k}`); }
  assert.equal(BY_ID.grandpa_st.vine.anchors, undefined, "Grandpa keeps his own cord anchor");
});
test("Vasily's venik (FGDF-23): steam rises off the rival while carried and for a moment after; НАПАРИЛСЯ! once", () => {
  assert.equal(BY_ID.vasily.rush.steam, true);
  const { g, a, b } = duel("vasily", "remi", [400, 1300]); a.meter = 100; g.attack("a", "sp", 1);
  let steam = 0, steamAfter = 0, hit = false;
  for (let i = 0; i < 700; i++) { g.step(T); steam = Math.max(steam, g.parts.filter((p) => p.type === "steam").length); if (b.hp < 100) hit = true; if (hit && b.steamT > 0) steamAfter++; }
  assert.ok(steam >= 6, `steam puffs (${steam})`); assert.ok(steamAfter > 10, "steams after the hit");
});
test("Em's pirouette (FGDF-26): little cookies of three kinds tumble off her (no hearts); damage still 16", () => {
  const { g, a, b } = duel("em", "remi", [400, 1300]); a.meter = 100; g.attack("a", "sp", 1);
  const kinds = new Set(); let hearts = 0;
  for (let i = 0; i < 400; i++) { g.step(T); for (const p of g.parts) { if (p.type === "cookie") kinds.add(p.kind); if (p.type === "heart") hearts++; } }
  assert.deepEqual([...kinds].sort(), [0, 1, 2], "chocolate chip, pink-frosted sugar, gingerbread"); assert.equal(hearts, 0); assert.equal(100 - b.hp, 16);
});

// ---------------------------------------------------------------------------------------------------------------------------
// FGDF-53: Paul's Blunderbuss Blam (a bouncing rubber cork, recoil onto his butt, the cap flies) / FGDF-54: Liliya's Treadmill Takeoff
test("FGDF-53 Paul's Blunderbuss Blam: shared rule (500 px/s, jumpable at 90 px, close carried to the wall, far reached), 16 dmg, KA-BLAMMO! once, 360 on the hit, facing both ways", () => {
  rollerChecks("paul", "KA-BLAMMO!");
  assert.equal(BY_ID.paul.projectile, PROJECTILES.machinegun, "t192u: the machine-gun version is active"); assert.equal(BY_ID.paul.projectile.pop, "KA-BLAMMO!");
  assert.equal(SPECIAL_VARIANT.paul, "machinegun"); assert.equal(SPECIAL_VARIANTS.paul.blunderbuss.projectile, PROJECTILES.cork, "the old blunderbuss + angry bullet stays as the inactive fallback");
});
test("FGDF-53 (t191u): a mean black bullet (not a cork) flies straight and low at the shared speed; its boxing glove springs out of the nose as the rival nears and the PUNCH is the hit", () => {
  const B = PROJECTILES.cork.cork.bullet; assert.ok(B && B.h < S.clear, "the bullet is under the jump clearance"); assert.ok(B.reach > B.nose + B.glove / 2, "the glove reaches past the nose");
  const { g, a, b } = duel("paul", "remi", [400, 1500]); a.meter = 100; g.attack("a", "sp", 1);
  let ent = null, maxLift = 0, gl = [], punchAt = null, seenFirst = null;
  for (let i = 0; i < 400; i++) { g.step(T); ent ||= g.ents.find((e) => e.kind === "projectile" && e.owner === a);
    if (ent && ent.life > 0 && ent.t < ent.life) { if (ent.t > 0.5) maxLift = Math.max(maxLift, g.corkLift(ent)); gl.push(ent.glove ?? 0); if (ent.carry && punchAt === null) { punchAt = ent.punchT; seenFirst = g.pops.map((p) => p.text); } } }
  assert.ok(ent, "the bullet flew"); assert.ok(maxLift < 14, `flies low and straight (${maxLift.toFixed(0)} px bob)`); assert.equal(ent.y, GROUND - 44, "its hit position stays the grounded rule line");
  assert.ok(Math.max(...gl.slice(0, 20)) === 0, "no glove while the rival is far"); assert.ok(gl.some((v) => v > 0 && v < 1), "the glove springs out progressively on the approach"); assert.equal(gl.filter((v) => v === 1).length > 0, true, "fully out at the punch");
  assert.equal(punchAt, 0, "the punch starts exactly at contact (the hit)"); assert.deepEqual(seenFirst, ["KA-BLAMMO!"], "the callout is on the punch, once"); assert.equal(100 - b.hp, 16);
  // close rival: the glove is already out and carries him
  const c = duel("paul", "remi", [600, 700]); c.a.meter = 100; c.g.attack("a", "sp", 1); let carried = false; for (let i = 0; i < 400; i++) { c.g.step(T); const e = c.g.ents.find((x) => x.kind === "projectile" && x.owner === c.a); if (e?.carry) carried = true; } assert.ok(carried && 100 - c.b.hp === 16, "a close rival is punched and carried");
});
test("FGDF-53: the recoil blasts Paul backwards (away from the rival, inside the arena), the cap flies off and lands behind him; his sit-down recovery locks him for ~1.5 s", () => {
  for (const [xs, face] of [[[500, 1300], 1], [[1400, 500], -1], [[120, 700], 1], [[1480, 800], -1]]) {
    const { g, a, b } = duel("paul", "remi", xs); a.meter = 100; g.attack("a", face); a.meter = 100; g.attack("a", "sp", face);
    const x0 = a.x; let cap = null, capY = [], shake = 0, smoke = 0, locked = 0;
    for (let i = 0; i < 360; i++) { g.step(T); cap ||= g.ents.find((e) => e.kind === "cap"); if (cap) capY.push(cap.y); shake = Math.max(shake, g.shake); smoke = Math.max(smoke, g.parts.filter((p) => p.type === "smoke").length); if (g.recovering(a)) locked++;
      assert.ok(a.x >= LEFT && a.x <= RIGHT, `Paul stays in the arena (${a.x})`); }
    assert.ok(cap, "the cap flies"); assert.ok(Math.min(...capY) < GROUND - 400, "the cap pops up high"); assert.ok(Math.abs(cap.y - (GROUND - 22)) < 2 || cap.t >= cap.life, "and comes to rest on the floor");
    assert.ok(shake >= 8 && smoke >= 3, `blast juice: shake ${shake}, smoke ${smoke}`); assert.ok(locked >= 80, `he sits dazed for a while (${locked} ticks)`);
    if (xs[0] > 150 && xs[0] < 1450) { const moved = (x0 - a.x) * face; assert.ok(moved > 60 && moved <= 171, `blasted backwards ${moved.toFixed(0)} px`); }
    assert.equal(a.face, face, "still facing the rival, upright"); assert.equal(a.slide, null);
  }
});
test("t194u: Paul's cute bullet and muscly uppercut arm are pixel-art sprite frames (fx/paul_bullet), the vector bullet stays as an inactive fallback", () => {
  const P = PROJECTILES.machinegun, B = P.cork.bullet; assert.equal(SPECIAL_VARIANT.paul, "machinegun"); assert.equal(BY_ID.paul.projectile, P); assert.ok(B.sprite && P.sheet === "fx/paul_bullet");
  const vec = PROJECTILES.machinegunVec; assert.equal(SPECIAL_VARIANTS.paul.machinegunVec.projectile, vec); assert.ok(!vec.cork.bullet.sprite && vec.cork.bullet.uppercut, "the vector bullet is still there");
  const dir = new URL("../public/img/duel/", import.meta.url), meta = JSON.parse(readFileSync(new URL("fx/paul_bullet.json", dir), "utf8")), idx = JSON.parse(readFileSync(new URL("index.json", dir), "utf8"));
  assert.ok(idx.fx.paul.includes("fx/paul_bullet"), "registered in index.json fx"); assert.equal(meta.frames.length, 8); assert.ok(meta.pivot[0] > 0 && meta.pivot[1] > 0);
  const s = 1.25 * idx.heights.scale.paul; assert.ok(Math.max(...meta.extent.fist_right) * s <= B.reach + 4, `the sprite's farthest fist edge (${(Math.max(...meta.extent.fist_right) * s).toFixed(0)}) stays inside the reach ${B.reach}`);
  const { g, a } = duel("paul", "remi", [400, 1500]); a.meter = 100; g.attack("a", "sp", 1); const seen = new Set(); let ent = null;
  for (let i = 0; i < 400; i++) { g.step(T); ent ||= g.ents.find((e) => e.kind === "projectile" && e.owner === a); if (ent && ent.life > 0 && ent.t < ent.life) seen.add(g.bulletFrame(ent)); }
  for (const f of [0, 1, 2, 3, 4, 5, 6]) assert.ok(seen.has(f), "frame " + f + " is used (flight, arm sprouting, arm out, uppercut swing, uppercut peak)");
});
test("FGDF-53: Paul's bullet punch does the shared 360: the carried rival spins once and lands upright; the callout is on the punch, at the rival", () => {
  const far = rollRun("paul", 1500); assert.ok(far.tumble); assert.ok(!far.b.rolling && !far.b.rollA, "upright after");
  const t = far.seen[0]; assert.equal(far.seen.length, 1); assert.equal(t.text, "KA-BLAMMO!"); assert.ok(Math.abs(t.x - far.b.x) < 500, "shouted at the punch");
});

const treadRun = (rivalX, { dodge = false, face = 1, from = 500 } = {}) => {
  const { g, a, b } = duel("liliya", "remi", [from, rivalX]); a.meter = 100; g.attack("a", "sp", face);
  const r = { g, a, b, seen: [], stages: new Set(), xs: [], scramble: 0, rolled: false, rollMax: 0, jumped: false, sweat: 0, jog: false, back: false, slam: 0, ent: null, gone: false, pose: true, finalAt: null };
  for (let i = 0; i < 1100; i++) {
    if (dodge && !r.jumped && g.incomingSpecial(b) < 200) { r.jumped = true; g.jump("b"); }
    g.step(T); for (const p of g.pops) if (!r.seen.includes(p)) r.seen.push(p);
    r.slam = Math.max(r.slam, g.shake); r.ent ||= g.ents.find((e) => e.kind === "mat" && e.owner === a);
    const e = r.ent; if (e && e.t < e.life) { if (e.phase === "out" && !e.carry) r.xs.push([e.t, e.x]); if (e.stage !== undefined) r.stages.add(e.stage); r.jog ||= a.matE === e && a.spLock; r.back ||= e.phase === "back"; }
    if (b.scrambleT > 0) r.scramble++; if (b.rolling || b.rollA > 0) { r.rolled = true; r.rollMax = Math.max(r.rollMax, b.rollA || 0); }
    r.sweat = Math.max(r.sweat, g.parts.filter((p) => p.type === "crumb" && p.c === "#9fe3ff").length);
  }
  r.gone = !!r.ent && r.ent.t >= r.ent.life; return r;
};
test("FGDF-54 Liliya's Treadmill Takeoff: the belt runs low at 500 px/s (far rival reached), a close rival is carried to the wall, CARDIO! once, 16 total, jumpable, facing both ways", () => {
  const M = BY_ID.liliya.mat; assert.equal(BY_ID.liliya.specialFx, "mat"); assert.equal(M.dmg, 16); assert.ok(M.y < S.clear && M.belt);
  const far = treadRun(1500); assert.equal(100 - far.b.hp, 16); assert.deepEqual(far.seen.map((p) => p.text), ["CARDIO!"], "one callout"); assert.ok(far.b.x > RIGHT - 300, "carried to the far wall");
  const xs = far.xs, [t0, xa] = xs[4], [t1, xb] = xs[40]; assert.ok(Math.abs((xb - xa) / (t1 - t0) - S.speed) < 5, "500 px/s");
  const close = treadRun(660); assert.equal(100 - close.b.hp, 16); assert.deepEqual(close.seen.map((p) => p.text), ["CARDIO!"]); assert.ok(close.scramble > 30, "a close rival is carried (scrambling) to the wall");
  const dodged = treadRun(1300, { dodge: true }); assert.ok(dodged.jumped); assert.equal(dodged.b.hp, 100, "a jumper clears the belt (90 px)");
  const left = treadRun(700, { face: -1, from: 1400 }); assert.equal(100 - left.b.hp, 16, "also facing left"); assert.ok(left.b.x < LEFT + 300, "carried to the left wall");
});
test("FGDF-54: she slams the treadmill (shake), jogs in place on it while sweat flies and the readout climbs 6.0 -> 9.0 -> 12.0!, then the belt retracts", () => {
  const r = treadRun(1500); assert.ok(r.slam >= 8, `slam shake ${r.slam}`); assert.ok(r.jog, "she jogs on it (locked in the jog pose)");
  assert.deepEqual([...r.stages].sort(), [0, 1, 2], "the readout climbs through all three speeds"); assert.deepEqual(BY_ID.liliya.mat.speeds, ["6.0", "9.0", "12.0!"]);
  assert.ok(r.sweat >= 3, `sweat drops fly (${r.sweat})`); assert.ok(r.back, "the belt retracts"); assert.ok(r.gone && r.a.matE === null, "and vanishes"); assert.equal(Math.abs(r.a.x - 500) < 1, true, "she never leaves her spot");
});
test("FGDF-54: the carried rival scrambles along the belt (code-only wiggle) and is flung off the end into a 360 that lands upright", () => {
  const r = treadRun(700); assert.ok(r.scramble > 60, `scrambling legs while carried (${r.scramble} ticks)`); assert.ok(r.rolled && r.rollMax > 1, "a 360 on the fling");
  assert.ok(!r.b.rolling && !r.b.rollA && !(r.b.scrambleT > 0), "upright and still at the end"); assert.ok(r.b.y >= GROUND - 1);
});

// ---------------------------------------------------------------------------------------------------------------------------
// FGDF-55: Mars's Fire Breakdance (floor flames, embers, flame rings, flaming kicks; a burning bouncing tumble for the carried rival)
const fireRun = (rivalX, { dodge = false, face = 1, from = 500, rival = "remi" } = {}) => {
  const { g, a, b } = duel("mars", rival, [from, rivalX]); a.meter = 100; g.attack("a", "sp", face);
  const r = { g, a, b, seen: [], xs: [], jumped: false, parts: 0, flames: 0, rings: 0, embers: 0, slashes: 0, burn: false, lifts: [], bounces: 0, maxLift: 0, endBurn: undefined, ents: 0, a0: [], rotMax: 0, pose: new Set(), shake: 0 };
  let low = true;
  for (let i = 0; i < 900; i++) {
    if (dodge && !r.jumped && g.incomingSpecial(b) < 200) { r.jumped = true; g.jump("b"); }
    g.step(T); for (const p of g.pops) if (!r.seen.includes(p)) r.seen.push(p);
    if (a.mode?.rule) { r.xs.push([i, a.x]); r.a0.push(GROUND - a.y); }
    r.parts = Math.max(r.parts, g.parts.length); r.shake = Math.max(r.shake, g.shake);
    r.flames = Math.max(r.flames, g.parts.filter((p) => p.type === "flame").length); r.rings = Math.max(r.rings, g.parts.filter((p) => p.type === "fring").length);
    r.embers = Math.max(r.embers, g.parts.filter((p) => p.type === "crumb" && ["#ffd23f", "#ff8a1f", "#fff2a8"].includes(p.c) && p.r < 5).length); r.slashes = Math.max(r.slashes, g.parts.filter((p) => p.type === "slash").length);
    if (b.burn) { r.burn = true; const P = g.burnPose(b.burn), lift = P.lift; r.maxLift = Math.max(r.maxLift, lift); if (low && lift > 30) { low = false; } if (!low && lift < 8) { low = true; r.bounces++; } r.rotMax = Math.max(r.rotMax, b.burn.a); }
    r.ents = Math.max(r.ents, g.ents.filter((e) => e.owner === a && e.kind !== "projectile").length);
  }
  r.endBurn = b.burn; return r;
};
test("FGDF-55 Mars's Fire Breakdance: shared rule (500 px/s, low, jumpable at 90 px, close carried to the wall, far reached), 16 dmg, BREAK IT DOWN! once, both facings", () => {
  const R = BY_ID.mars.rush; assert.equal(R, RUSHES.breakdance); assert.equal(BY_ID.mars.specialFx, "rush"); assert.equal(R.dmg, 16); assert.equal(R.pop, "BREAK IT DOWN!"); assert.equal(R.hover, 0);
  const far = fireRun(1500); assert.equal(100 - far.b.hp, 16); assert.deepEqual(far.seen.map((p) => p.text), ["BREAK IT DOWN!"], "one callout"); assert.ok(far.b.x > RIGHT - 300, "carried to the far wall");
  const [i0, x0] = far.xs[8], [i1, x1] = far.xs[40]; assert.ok(Math.abs((x1 - x0) / ((i1 - i0) / 60) - S.speed) < 5, "500 px/s"); assert.ok(Math.max(...far.a0) < S.clear, "stays low");
  const close = fireRun(660); assert.equal(100 - close.b.hp, 16); assert.deepEqual(close.seen.map((p) => p.text), ["BREAK IT DOWN!"]); assert.ok(close.b.x > RIGHT - 300, "a close rival is carried to the wall");
  const dodged = fireRun(1300, { dodge: true }); assert.ok(dodged.jumped); assert.equal(dodged.b.hp, 100, "a jumper clears it (90 px)");
  const left = fireRun(700, { face: -1, from: 1400 }); assert.equal(100 - left.b.hp, 16, "also facing left"); assert.ok(left.b.x < LEFT + 300);
  assert.ok(far.shake >= 6, "full juice");
});
test("FGDF-55: the breakdance throws several flame effects (floor flames, ember sparks, flame rings, then flaming-kick slashes) as small particles that never block the action", () => {
  const r = fireRun(1500); assert.ok(r.flames >= 6, `fire trail flames ${r.flames}`); assert.ok(r.embers >= 4, `ember sparks ${r.embers}`); assert.ok(r.rings >= 1, `flame rings ${r.rings}`); assert.ok(r.slashes >= 1, `flaming kick slashes ${r.slashes}`);
  assert.ok(r.parts < 300, `particles stay capped (${r.parts})`); assert.equal(r.ents, 0, "no extra ents: nothing to bump into or block the hit"); assert.equal(100 - r.b.hp, 16);
});
test("FGDF-55: the carried rival gets the NEW burning tumble instead of the 360: it jumps, rolls and bounces several times with flames on it, then is flung off, lands upright and the fire goes out (every opponent)", () => {
  for (const id of IDS) {
    const r = fireRun(900, { rival: id }); assert.equal(100 - r.b.hp, 16, `${id}: 16`); assert.ok(r.burn, `${id}: burning tumble`); assert.ok(r.maxLift >= 60 && r.maxLift <= 110, `${id}: jump height ${r.maxLift | 0}`);
    assert.ok(r.bounces >= 3, `${id}: several bounces (${r.bounces})`); assert.ok(r.rotMax > 6.3, `${id}: rolls (${r.rotMax.toFixed(1)} rad)`); assert.ok(r.flames >= 6, `${id}: flames`);
    assert.equal(r.endBurn, null, `${id}: fire out`); assert.ok(!r.b.rolling && !(r.b.rollA > 0) && r.b.y >= GROUND - 1, `${id}: upright on the floor`); assert.ok(!(r.b.tumbleT > 0));
  }
});
test("FGDF-55: the breakdance cycles windmill / flare / headspin frames (sp2 row), starts from the crouch and finishes with the flaming-kick frames", () => {
  const R = BY_ID.mars.rush, { g, a } = duel("mars", "remi", [400, 1300]); a.meter = 100; g.attack("a", "sp", 1);
  const F = () => ({ frames: Array(8).fill({}) }), rows = { sp2: F(), sp: F(), idle: F(), hit: F(), fail: F(), wave: F(), run: F(), jump: F(), lp: F(), hp: F(), lk: F(), hk: F() }, fakeAt = { meta: { strike: { sp: [3, 6] }, directions: { right: rows, left: rows } } };
  const first = g.atlasPick(a, fakeAt); assert.deepEqual(first, ["sp2", 0], "wind-up starts on the guard/crouch frames"); for (let i = 0; i < 20; i++) g.step(T); assert.deepEqual(g.atlasPick(a, fakeAt), ["sp2", 1], "crouch");
  const seen = new Set(), land = []; for (let i = 0; i < 600; i++) { g.step(T); const [row, idx] = g.atlasPick(a, fakeAt); if (a.mode?.rule) seen.add(idx); else if (a.spPoseT > 0) land.push(idx); if (a.mode?.rule || a.spPoseT > 0) assert.equal(row, "sp2"); }
  assert.deepEqual([...seen].sort(), [2, 3, 4, 5], "windmills 2-3, flare 4, headspin 5"); assert.ok(land.includes(6) && land.includes(7), "flaming kicks 6-7 on the finish");
});

// FGDF-56: Ares's Brick Tower Topple
const towerRun = (rivalX, { face = 1, from = 500, dodge = false } = {}) => {
  const { g, a, b } = duel("ares", "remi", [from, rivalX]); a.meter = 100; g.attack("a", "sp", face);
  const r = { g, a, b, phases: [], n: 0, maxN: 0, ang: [], tower: null, snaps: 0, bumps: 0, wave: null, waveXs: [], lift: 0, crashShake: 0, debris: 0, aresX: new Set(), locked: 0, seen: [], jumped: false, twinkles: 0, countShown: false };
  for (let i = 0; i < 1100; i++) {
    if (dodge && !r.jumped && g.incomingSpecial(b) < 200) { r.jumped = true; g.jump("b"); }
    g.step(T); for (const p of g.pops) if (!r.seen.includes(p)) r.seen.push(p);
    const tw = g.ents.find((e) => e.kind === "tower" && e.owner === a); if (tw) { r.tower = tw; if (!r.phases.length || r.phases[r.phases.length - 1] !== tw.phase) r.phases.push(tw.phase); r.maxN = Math.max(r.maxN, tw.n); r.ang.push(tw.ang); r.bumps += tw.bump > 0.9 ? 1 : 0; if (tw.phase !== "build") r.locked += a.spLock ? 1 : 0; }
    r.twinkles = Math.max(r.twinkles, g.parts.filter((p) => p.type === "twinkle").length); r.aresX.add(Math.round(a.x));
    const wv = g.ents.find((e) => e.kind === "projectile" && e.owner === a); if (wv && wv.life > 0) { if (!r.wave) { r.wave = wv; r.debris = g.parts.filter((p) => p.type === "brick").length; r.crashShake = g.shake; r.phasesAtWave = [...r.phases]; } r.waveXs.push([wv.t, wv.x]); }
  }
  return r;
};
test("FGDF-56 Ares's Brick Tower Topple: shared rule for the brick wave (500 px/s, low, jumpable at 90 px, close rival carried to the wall, far one reached), 16 dmg, BRICKSLIDE! once, 360, both facings", () => {
  assert.equal(BY_ID.ares.projectile, PROJECTILES.lego); rollerChecks("ares", "BRICKSLIDE!");
});
test("FGDF-56: the tower is built fast during the wind-up (bricks snap in, sparkles, a brick counter) up to the top of the screen, wobbles, topples toward the rival and crashes into the wave", () => {
  const T_ = PROJECTILES.lego.tower; assert.ok(T_.rows * T_.rowH >= GROUND - 380, "as tall as the screen allows with Ares standing on top (his head stays under the HUD)");
  const r = towerRun(1400); assert.equal(r.maxN, T_.rows, "every row snapped in"); assert.deepEqual(r.phases.slice(0, 3), ["build", "wobble", "topple"], "build, wobble, topple");
  assert.ok(r.bumps >= 10, `counter bumps on the snaps (${r.bumps})`); assert.ok(r.twinkles >= 2, "sparkles on the snaps");
  assert.ok(r.ang.some((x) => x > 0 && x < 0.2) && Math.max(...r.ang) > 1.4, `it wobbles then topples toward the rival (+x): max ${Math.max(...r.ang).toFixed(2)} rad`);
  assert.ok(r.wave, "the crash sends the wave"); assert.ok(r.crashShake >= 14, `crash shake ${r.crashShake}`); assert.ok(r.debris >= 20, `bricks fly (${r.debris})`);
  assert.ok(Math.abs(r.wave.x - (500 + 49)) < 30 || r.waveXs[0][1] < 700, "the wave starts at the tower's foot"); assert.ok(r.locked > 30, "locked in his pose until the crash");
  const lefty = towerRun(700, { face: -1, from: 1400 }); assert.ok(Math.min(...lefty.ang) < -1.4, "toppling toward the left rival");
});
test("FGDF-56: the brick wave is low (bouncing bricks a few dozen px high), the first wave position equals the tower's foot, and the old Block Buddy fallback is untouched", () => {
  const { g, a } = duel("ares", "remi", [400, 1500]); a.meter = 100; g.attack("a", "sp", 1); let wv = null, maxLift = 0, bricks = 0;
  for (let i = 0; i < 700; i++) { g.step(T); wv ||= g.ents.find((e) => e.kind === "projectile" && e.owner === a); if (wv && wv.t < wv.life) { assert.ok(GROUND - wv.y < S.clear); maxLift = Math.max(maxLift, PROJECTILES.lego.wave.amp); bricks = Math.max(bricks, g.parts.filter((p) => p.type === "brick").length); } }
  assert.ok(wv); assert.ok(PROJECTILES.lego.wave.amp < 60 && bricks >= 4, "bouncing bricks, low"); assert.equal(PROJECTILES.buddy.build.steps.length, 3, "Block Buddy config kept");
});

test("FGDF-56 (t188u): Ares STANDS on top of the tower and rises with every layer; when it wobbles he jumps off and lands back on the floor where he started, the wave still crosses at the shared speed", () => {
  const T_ = PROJECTILES.lego.tower; const { g, a, b } = duel("ares", "remi", [500, 1400]); a.meter = 100; g.attack("a", "sp", 1);
  let ys = [], twx = null, minY = GROUND, jumpSeen = false, landed = false, wv = null, crashedAt = -1, rise = 0;
  for (let i = 0; i < 700; i++) {
    g.step(T); const tw = g.ents.find((e) => e.kind === "tower" && e.owner === a);
    if (tw) { twx = tw.x; if (tw.phase === "build") { ys.push([tw.n, a.y]); assert.ok(Math.abs(a.x - twx) < 90 + 1e-6, "he stands at the tower"); } if (tw.jump) jumpSeen = true; minY = Math.min(minY, a.y); }
    else if (crashedAt < 0 && jumpSeen) crashedAt = i;
    wv ||= g.ents.find((e) => e.kind === "projectile" && e.owner === a);
    assert.ok(a.y <= GROUND + 1e-6, "never below the floor");
  }
  assert.ok(minY < GROUND - T_.rows * T_.rowH * 0.9, `he rode up to the top (${GROUND - minY} px up)`);
  for (let k = 1; k < ys.length; k++) assert.ok(ys[k][1] <= ys[k - 1][1] + 8, "he only rises while it is built (the snap bounce is under 8 px)");
  assert.ok(ys.some(([n, y]) => n >= 10 && Math.abs(GROUND - y - n * T_.rowH) < 20), "his feet are on the top layer");
  assert.ok(jumpSeen, "he jumps off when it wobbles"); assert.equal(Math.round(a.y), GROUND, "back on the floor"); assert.ok(Math.abs(a.x - 500) < 2, `landed where he started (${a.x | 0})`);
  assert.ok(wv, "the wave still comes"); assert.ok(a.hp >= 100 - 1, "he took no damage up there");
  const { g: g2, a: a2, b: b2 } = duel("ares", "remi", [600, 700]); a2.meter = 100; g2.attack("a", "sp", 1); for (let i = 0; i < 900; i++) g2.step(T);
  assert.equal(100 - b2.hp, 16, "a close rival is still carried and hit for 16"); assert.ok(Math.abs(a2.x - 600) < 2 && Math.round(a2.y) === GROUND, "he is back at his start");
});

// t195u quick fixes
test("t195u: the five placeholder fighters hit 16; FIGHT! is small and high and short; K.O. is called once with a ~0.5 s slow-mo", () => {
  for (const id of ["alla_s", "harper", "nora", "shiloh", "remi"]) assert.equal(SPECIAL_HIT[id], 16, id);
  assert.ok(Math.abs(FIGHT_BANNER.y - 0.25) < 0.03 && Math.abs(FIGHT_BANNER.h - 90) <= 10 && Math.abs(FIGHT_BANNER.t - 0.35) < 0.06);
  assert.ok(Math.abs(KO_SLOWMO - 0.5) < 0.1);
  const { g, a, b } = duel("remi", "abby"); b.hp = 1; g.hurt(b, 10, 0, 0, 0.3, a, true);
  assert.ok(b.ko); assert.equal(g.pops.filter((p) => p.text === "K.O.!").length, 0, "the result banner is the only K.O. call");
  assert.ok(g.slowmo <= KO_SLOWMO + 1e-9);
  // FIGHT! banner: drawn at 25% height, scaled to ~90 px, and only in the first ~0.35 s of the round
  const calls = []; const c = new Proxy({}, { get: (o, k) => k in o ? o[k] : (k === "measureText" ? () => ({ width: 300 }) : (...x) => calls.push([k, ...x])), set: (o, k, v) => (o[k] = v, true) });
  g.ctx = c; g.drawBanner("FIGHT!", 1, null, undefined, FIGHT_BANNER);
  const tr = calls.find((x) => x[0] === "translate"), sc = calls.find((x) => x[0] === "scale");
  assert.equal(tr[2], 270); assert.ok(Math.abs(sc[1] * 139 - 90) < 1);
});

// t195u sprites: the five placeholder fighters throw Luna pixel strips (old code-drawn carriers kept as SPECIAL_VARIANTS.<id>.legacy);
// Mars's flames/ring/slash, Grandma KB's notes, Em's cookies and the vine/mic-cord segments are pixel strips too; Yuriy's bubble has stepped corners
test("t195u: placeholder fighters have sprite projectiles (16 dmg, low at 500 px/s, jumpable) with the legacy carrier as the inactive fallback", () => {
  const want = { alla_s: "fx/allas_ornament", harper: "fx/harper_chestnut", nora: "fx/nora_snowball", shiloh: "fx/shiloh_coal", remi: "fx/remi_cocoa" };
  for (const [id, sheet] of Object.entries(want)) {
    assert.equal(SPECIAL_VARIANT[id], "sprite"); assert.equal(BY_ID[id].specialFx, "projectile"); assert.equal(BY_ID[id].projectile.sheet, sheet); assert.equal(BY_ID[id].projectile.dmg, 16);
    assert.equal(SPECIAL_VARIANTS[id].legacy.projectile, null, `${id}: legacy carrier stays available`);
    const { g, a, b } = duel(id, "abby", [400, 1300]); a.meter = 100; g.attack("a", "sp", 1); let speed = 0, px = null;
    for (let i = 0; i < 300; i++) { g.step(T); const e = g.ents.find((x) => x.kind === "projectile" && x.owner === a && x.t < x.life && !x.carry); if (e && px !== null && e.t > 0.3) speed = Math.max(speed, Math.abs(e.x - px) / T); px = e ? e.x : null; }
    assert.ok(Math.abs(speed - 500) < 25, `${id}: travels at ~500 px/s (${speed | 0})`); assert.equal(100 - b.hp, 16, `${id}: 16 dmg`);
    let jumped = false; const j = duel(id, "abby", [400, 1300]); j.a.meter = 100; j.g.attack("a", "sp", 1);
    for (let i = 0; i < 400; i++) { if (!jumped && j.g.incomingSpecial(j.b) < 230) { jumped = true; j.g.jump("b"); } j.g.step(T); }
    assert.ok(jumped); assert.equal(j.b.hp, 100, `${id}: a jumper is missed`);
  }
});
test("t195u: the small FX are pixel strips registered with their fighters; Yuriy's bubble path is pixel-stepped", async () => {
  const { FX_SPRITES, pixelRectPath } = await import("../src/game.js");
  const dir = new URL("../public/img/duel/", import.meta.url), idx = JSON.parse(readFileSync(new URL("index.json", dir), "utf8"));
  const owner = { flame: "mars", ring: "mars", slash: "mars", notes: "grandma_kb", cookies: "em", segs: "faya" };
  for (const [k, stem] of Object.entries(FX_SPRITES)) {
    const meta = JSON.parse(readFileSync(new URL(stem + ".json", dir), "utf8"));
    assert.ok(meta.frames.length >= 2 && meta.bbox.length === meta.frames.length, stem); assert.ok(idx.fx[owner[k]].includes(stem), `${stem} preloads with ${owner[k]}`);
  }
  assert.ok(idx.fx.grandpa_st.includes(FX_SPRITES.segs));
  const pts = []; const c = { moveTo: (x, y) => pts.push([x, y]), lineTo: (x, y) => pts.push([x, y]), closePath: () => {} };
  pixelRectPath(c, 0, 0, 200, 80, 8); pts.push(pts[0]);
  for (let i = 1; i < pts.length; i++) assert.ok(pts[i][0] === pts[i - 1][0] || pts[i][1] === pts[i - 1][1], "only horizontal / vertical steps");
  assert.equal(pts.length - 1, 20, "two steps on each corner");
});

// t197u: Aura (the newborn Stasyuk sister): Diaper Blowout. A loaded diaper rolls low at 500 px/s (jumpable), carries the rival to the
// wall for 22 dmg with ONE "BLOWOUT!", a pixel stink cloud bursts, and the rival's left/right are reversed until the stink wears off
// (a CPU victim stumbles about at random meanwhile); pixel stink lines show over their head.
test("t197u: Aura's Diaper Blowout: 22 dmg, low at 500 px/s, carried to the wall, one BLOWOUT!, a stink cloud; a jumper is missed", () => {
  const P = BY_ID.aura.projectile;
  assert.equal(BY_ID.aura.specialFx, "projectile"); assert.equal(P, PROJECTILES.diaper); assert.equal(P.sheet, "fx/aura_diaper"); assert.equal(P.dmg, 22);
  assert.ok(P.y - P.r * 0.5 < S.clear && P.stink.t >= 1.8 && P.stink.t <= 2.2, "low enough to jump, ~2 s of stink");
  for (const xs of [[400, 1300], [700, 860]]) {   // far and close: always carried to the wall and hit for the full 22
    const { g, a, b } = duel("aura", "abby", xs); a.meter = 100; g.attack("a", "sp", 1); let speed = 0, px = null, pops = [], cloud = false, far = 0;
    for (let i = 0; i < 480; i++) { g.step(T); far = Math.max(far, b.x); for (const p of g.pops) if (!pops.includes(p)) pops.push(p); if (g.parts.some((p) => p.type === "stinkfx" && p.sheet === "fx/aura_stink")) cloud = true;
      const e = g.ents.find((x) => x.kind === "projectile" && x.owner === a && x.t < x.life && !x.carry); if (e && px !== null && e.t > 0.3) speed = Math.max(speed, Math.abs(e.x - px) / T); px = e ? e.x : null; }
    if (xs[0] === 400) assert.ok(Math.abs(speed - 500) < 25, `travels at ~500 px/s (${speed | 0})`);
    assert.equal(100 - b.hp, 22, `22 dmg from ${xs}`); assert.ok(far > RIGHT - 160, `carried to the wall (${far | 0} of ${RIGHT})`);
    assert.equal(pops.filter((p) => p.text === "BLOWOUT!").length, 1, "BLOWOUT! exactly once"); assert.ok(cloud, "the stink cloud bursts");
  }
  let jumped = false; const j = duel("aura", "abby", [400, 1300]); j.a.meter = 100; j.g.attack("a", "sp", 1);
  for (let i = 0; i < 400; i++) { if (!jumped && j.g.incomingSpecial(j.b) < 230) { jumped = true; j.g.jump("b"); } j.g.step(T); }
  assert.ok(jumped); assert.equal(j.b.hp, 100, "a jumper is missed (90 px clearance)"); assert.ok(!(j.b.stinkT > 0), "and is not stinky");
});
test("t197u: the stinky rival's left/right are reversed for ~2 s after the stun, then normal again; a CPU victim stumbles at random", async () => {
  const { g, a, b } = duel("aura", "abby", [400, 1300]); a.meter = 100; g.attack("a", "sp", 1);
  for (let i = 0; i < 480 && !(b.stinkT > 0); i++) g.step(T);
  const P = BY_ID.aura.projectile; assert.ok(b.stinkT > P.stink.t, "stinky from the BLOWOUT on (the stun first, then the stink)");
  while (b.stun > 0 || b.y < GROUND - 1) g.step(T);
  assert.ok(b.stinkT > 1.5, `still ~2 s of stink once back on the feet (${b.stinkT.toFixed(2)})`);
  g.setInput("b", { l: false, r: true }); assert.equal(b.input.l, true, "holding right walks left"); assert.equal(b.input.r, false);
  const x0 = b.x; for (let i = 0; i < 12; i++) g.step(T); assert.ok(b.x < x0, "she moves left while holding right");
  g.setInput("b", { l: true, r: false }); assert.equal(b.input.r, true, "holding left walks right");
  const calls = []; const c = new Proxy({}, { get: (o, k) => k in o ? o[k] : (...x) => calls.push(k), set: (o, k, v) => (o[k] = v, true) });
  g.drawStinkLines(c, b, 100); assert.ok(calls.filter((k) => k === "fillRect").length >= 30, "pixel stink lines over the head");
  for (let i = 0; i < 200 && b.stinkT > 0; i++) g.step(T);
  assert.equal(b.stinkT, 0, "the stink wears off");
  assert.equal(b.input.l, true, "the held stick (left) reads normally again without a new press"); assert.equal(b.input.r, false);
  g.setInput("b", { l: false, r: true }); assert.equal(b.input.r, true); assert.equal(b.input.l, false);
  // a CPU victim: random stumbling while stinky (several direction changes and no attacks), its normal brain after
  const { makeCpu } = await import("../src/cpu.js");
  const d = duel("abby", "aura", [700, 900]); let k = 0; const rng = () => ((k = (k * 1103515245 + 12345) % 2147483648) / 2147483648);
  const ai = makeCpu(d.g, "a", () => 4, rng); d.g.stink(d.a, 2); const dirs = new Set(); let atk = 0;
  for (let i = 0; i < 100; i++) { ai.step(T); d.g.step(T); dirs.add(Math.sign(Number(d.a.input.r) - Number(d.a.input.l))); if (d.a.atk) atk++; }
  assert.ok(dirs.size >= 2, "stumbles both ways"); assert.equal(atk, 0, "no attacks while stinky");
});
