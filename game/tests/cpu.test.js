// t195u: the CPU behavior picker (cpu.js): weighted moods that change every 1-3 s, specials at every level, guard, retreat jumps.
import assert from "node:assert/strict";
import { test } from "node:test";
import { Game, GROUND, LEFT, RIGHT } from "../src/game.js";
import { CPU_LEVELS, CPU_MOODS, pickMood, makeCpu } from "../src/cpu.js";

const T = 1 / 60;
const seeded = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function match(level, seed = 1, cpuChar = "remi", humanChar = "abby") {
  const g = new Game({ getContext: () => ({}) }, {});
  g.startRound([{ pid: "human", name: "H", char: humanChar, team: 0 }, { pid: "cpu", name: "C", char: cpuChar, team: 1 }]);
  g.phase = "fight"; g.timer = 1e9;
  const h = g.get("human"), c = g.get("cpu"); h.x = 500; c.x = 1400; h.inv = c.inv = 0;
  const ai = makeCpu(g, "cpu", () => level, seeded(seed)); ai.reset();
  return { g, h, c, ai };
}
// run with an immortal, idle human; `each` can drive the human
function run(m, secs, each = () => {}) {
  const log = { sp: 0, jumps: 0, attacks: 0, dmg: 0, moodAt: [], moods: [] };
  let mood = m.ai.mood, wasAir = false, atk = null, hp = m.h.hp;
  for (let i = 0; i < secs * 60; i++) {
    each(m.g, m.h, m.c, i); m.ai.step(T); m.g.step(T);
    if (m.h.hp < hp) log.dmg += hp - m.h.hp; m.h.hp = hp = 100; m.h.ko = false; m.c.hp = 100;
    if (m.ai.mood !== mood) { log.moodAt.push(i * T); log.moods.push(m.ai.mood); mood = m.ai.mood; }
    const air = m.c.y < GROUND - 1; if (air && !wasAir) log.jumps++; wasAir = air;
    if (m.c.atk && m.c.atk !== atk) { log.attacks++; atk = m.c.atk; } if (!m.c.atk) atk = null;
    if (m.c.cast || m.c.mode || m.g.ents.some((e) => e.owner === m.c && e.t < 0.02)) { if (!log.spOn) log.sp++; log.spOn = true; } else log.spOn = false;
  }
  return log;
}

test("t195u CPU: five levels, every one has every mood and throws specials sometimes; higher levels lean aggressive and react faster", () => {
  assert.equal(CPU_LEVELS.length, 5);
  for (const L of CPU_LEVELS) { for (const m of CPU_MOODS) assert.ok(L.moods[m] > 0, m); assert.ok(L.special > 0, "specials at every level"); assert.ok(L.mood[0] >= 1 && L.mood[1] <= 3); }
  for (let i = 1; i < 5; i++) {
    const a = CPU_LEVELS[i - 1], b = CPU_LEVELS[i], share = (L) => L.moods.rush / Object.values(L.moods).reduce((s, v) => s + v, 0);
    assert.ok(share(b) > share(a) && b.react < a.react && b.think < a.think, `level ${i + 1} is more aggressive and faster than ${i}`);
  }
  const rng = seeded(7), n = {}; for (let i = 0; i < 4000; i++) { const m = pickMood(CPU_LEVELS[4], rng); n[m] = (n[m] || 0) + 1; }
  assert.ok(n.rush > n.poke && n.poke > n.retreat, JSON.stringify(n));
});

test("t195u CPU: the mood changes every 1-3 s and cycles through rushdown, retreat, corner camping and blocking", () => {
  for (const level of [0, 4]) {
    const m = match(level, 3 + level), log = run(m, 90);
    const gaps = log.moodAt.slice(1).map((t, i) => t - log.moodAt[i]);
    assert.ok(gaps.length > 25, `changes (${gaps.length})`);
    assert.ok(gaps.every((d) => d <= 3.05), `no mood lasts over 3 s (max ${Math.max(...gaps).toFixed(2)})`);
    assert.ok(gaps.filter((d) => d >= 0.95).length >= gaps.length * 0.8, "moods mostly last at least ~1 s (a cornered retreat may flip early)");
    for (const mood of CPU_MOODS) assert.ok(log.moods.includes(mood), `level ${level + 1}: ${mood} shows up`);
  }
});

test("t195u CPU: stage 1 throws specials too; stage 5 hits an idle player harder and more often than stage 1", () => {
  const sum = (lvl) => [11, 12, 13].map((s) => run(match(lvl, s), 60)).reduce((a, b) => ({ sp: a.sp + b.sp, attacks: a.attacks + b.attacks, dmg: a.dmg + b.dmg }), { sp: 0, attacks: 0, dmg: 0 });
  const easy = sum(0), hard = sum(4); if (process.env.CPU_LOG) console.log(JSON.stringify({ easy, hard }));
  assert.ok(easy.sp >= 1, `stage 1 specials (${easy.sp})`); assert.ok(hard.sp >= 1);
  assert.ok(hard.attacks > easy.attacks * 1.3, `attacks ${easy.attacks} -> ${hard.attacks}`);
  assert.ok(hard.dmg > easy.dmg, `damage ${easy.dmg} -> ${hard.dmg}`);
  assert.ok(easy.dmg / 180 < 6, `stage 1 stays gentle (${(easy.dmg / 180).toFixed(1)} hp/s on an idle player)`);
});

test("t195u CPU: retreat backs off and jumps away; corner camping hangs at the wall behind it", () => {
  const m = match(2, 5); m.c.x = 1000; m.h.x = 800; m.ai.setMood("retreat"); m.ai.moodT = 9;
  let jumped = false; const x0 = m.c.x;
  for (let i = 0; i < 90; i++) { m.ai.step(T); m.g.step(T); jumped ||= m.c.y < GROUND - 1; }
  assert.ok(jumped, "jumped away"); assert.ok(m.c.x > x0 + 150, `moved away (${Math.round(m.c.x - x0)})`);
  const k = match(2, 6); k.c.x = 1200; k.h.x = 600; k.c.meter = 0; k.ai.setMood("camp"); k.ai.moodT = 9;
  for (let i = 0; i < 180; i++) { k.ai.step(T); k.g.step(T); }
  assert.ok(RIGHT - k.c.x < 130, `camped at the right wall (${Math.round(RIGHT - k.c.x)} px off it)`);
  k.c.meter = 100; let sp = false; for (let i = 0; i < 180 && !sp; i++) { k.ai.step(T); k.g.step(T); sp = !!(k.c.cast || k.g.ents.some((e) => e.owner === k.c)); }
  assert.ok(sp, "throws the special from the corner");
});

test("t195u CPU: the block mood guards the player's punches (1 chip, BLOCK!) and never blocks a special", () => {
  const m = match(4, 9); m.c.x = 700; m.h.x = 560; m.c.face = -1; m.h.face = 1; m.ai.setMood("block"); m.ai.moodT = 9;
  let blocks = 0;
  for (let i = 0; i < 240; i++) { if (i % 45 === 10) m.g.attack("human", "lp", 1); m.ai.moodT = 9; m.ai.step(T); m.g.step(T); blocks += m.g.pops.filter((p) => p.text === "BLOCK!" && p.t === 0).length; m.c.hp = Math.max(m.c.hp, 90); }
  const popped = m.g.pops.some((p) => p.text === "BLOCK!"); assert.ok(popped || blocks > 0, "BLOCK! shows");
  // a guarded fighter still eats a special (the jump rule)
  const s = match(4, 9); s.c.x = 1300; s.h.x = 500; s.c.face = -1; s.c.guard = true; s.h.meter = 100; s.g.attack("human", "sp", 1);
  for (let i = 0; i < 400; i++) { s.g.step(T); s.c.guard = s.c.y >= GROUND - 1 && !s.c.stun; }
  assert.ok(s.c.hp < 100, "special lands through the guard");
  assert.ok(LEFT < s.c.x);
});
