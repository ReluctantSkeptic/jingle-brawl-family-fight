// t215u: jump punch / jump kick (one air move per button kind), crouch on down, and the crouch low kick / uppercut.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { loadAll } from "./_atlasNode.js";
const { index, fa } = await loadAll();
const { Game, GROUND, BODY_HALF, CROUCH_HURT, HURT_H, pairGap } = await import("../src/game.js");
const { MOVES, AIR_MOVE, CROUCH_MOVE } = await import("../src/roster.js");
const { makeCpu } = await import("../src/cpu.js");

const NEW = { jp: 5, jk: 5, crouch: 2, clk: 5, cup: 5 };
const T = 1 / 60;
const ticks = (m) => { const out = []; for (let t = m.startup; t < m.startup + m.active; t += 1 / 60) out.push(t); return out; };
function duel(a = "roman", b = "roman") {
  const g = new Game({ getContext: () => ({}) }, {});
  g.startRound([{ pid: "a", name: "A", char: a, team: 0 }, { pid: "b", name: "B", char: b, team: 1 }]);
  g.phase = "fight"; g.timer = 1e9;
  const A = g.get("a"), B = g.get("b"); A.x = 900; B.x = 900 + 2 * BODY_HALF; A.inv = B.inv = 0; A.face = 1; B.face = -1;
  return { g, A, B };
}
const run = (g, s) => { for (let i = 0; i < s * 60; i++) g.step(T); };

test("every selectable fighter's sheet has the five new rows on both sides, mirrored, on the 2x grid, with strike tips", () => {
  for (const id of index.chars) {
    const meta = fa.fightAtlas(id).meta;
    for (const [row, n] of Object.entries(NEW)) {
      const R = meta.directions.right[row], L = meta.directions.left[row];
      assert.ok(R && L, `${id} ${row}`);
      assert.equal(R.frames.length, n, `${id} ${row} frames`); assert.equal(L.frames.length, n);
      assert.equal(R.ms.length, n);
      R.frames.forEach((f, k) => {
        const l = L.frames[k];
        for (const v of [f.ox, f.oy, f.w, f.h]) assert.equal(v % 2, 0, `${id} ${row}${k} on the 2x grid`);
        assert.ok(f.ox >= 0 && f.oy >= 0 && f.ox + f.w <= 256 && f.oy + f.h <= 208, `${id} ${row}${k} inside the cell`);
        assert.equal(l.ox, 256 - f.ox - f.w, `${id} ${row}${k} left = mirror`); assert.equal(l.oy, f.oy); assert.equal(l.w, f.w); assert.equal(l.h, f.h);
      });
      if (row === "crouch") { for (const f of R.frames) assert.equal(f.oy + f.h, 204, `${id} crouch feet on the pivot`); continue; }
      const [s0, s1] = meta.strike[row];
      for (let k = s0; k <= s1; k++) { const t = R.frames[k].tip; assert.ok(t, `${id} ${row}${k} tip`); assert.deepEqual(L.frames[k].tip, [255 - t[0], t[1]]); }
      if (row === "clk" || row === "cup") for (const f of R.frames) assert.ok(f.oy + f.h >= 196, `${id} ${row} stays on the floor`);
    }
    for (const mv of ["jp", "jk", "clk", "cup"]) assert.ok(index.reach[id][mv] > 0, `${id} ${mv} reach factor`);
  }
});

test("buttons map to the air moves in the air (one per jump) and to the crouch moves while holding down", () => {
  for (const b of ["lp", "hp", "lk", "hk"]) {
    const { g, A } = duel();
    g.jump("a"); g.step(T); g.step(T);
    g.attack("a", b); assert.equal(A.atk.move, AIR_MOVE[b]);
    A.atk = null; g.attack("a", b); assert.equal(A.atk, null, "a second air attack in the same jump is ignored");
    run(g, 1.2); assert.equal(A.y, GROUND); assert.equal(A.airAtk, false);
    g.setInput("a", { d: true }); g.step(T); assert.ok(A.crouch);
    g.attack("a", b); assert.equal(A.atk.move, CROUCH_MOVE[b]);
  }
  assert.equal(MOVES.jp.dmg, 6); assert.equal(MOVES.jk.dmg, 7); assert.equal(MOVES.clk.dmg, 5); assert.equal(MOVES.cup.dmg, 9);
});

test("a jump attack ends when the fighter lands", () => {
  const { g, A } = duel(); A.x = 300;
  g.jump("a"); run(g, 0.5);   // on the way down
  g.attack("a", "lk"); assert.equal(A.atk.move, "jk");
  A.atk.m = { ...A.atk.m, recover: 5 };   // would outlast the jump
  run(g, 0.6); assert.equal(A.y, GROUND); assert.equal(A.atk, null);
});

test("crouching: no walking, squat-in then hold, a shorter hurtbox; release stands up", () => {
  const { g, A } = duel(); A.x = 500;
  g.setInput("a", { r: true, d: true }); g.step(T);
  assert.ok(A.crouch); const x = A.x; run(g, 0.5); assert.equal(A.x, x, "can't walk while crouched");
  assert.equal(g.hurtTop(A), CROUCH_HURT); assert.ok(CROUCH_HURT < HURT_H);
  const at = fa.fightAtlas("roman"); A.crouchT = 0; assert.deepEqual(g.atlasPick(A, at), ["crouch", 0]); A.crouchT = 1; assert.deepEqual(g.atlasPick(A, at), ["crouch", 1]);
  g.setInput("a", { r: true }); g.step(T); assert.equal(A.crouch, false); run(g, 0.2); assert.ok(A.x > x, "walks again");
});

test("tall punches whiff over a crouching rival; kicks low and the crouch moves still hit; specials still hit a crouching fighter", () => {
  const tall = index.chars.filter((id) => index.heights.rank[id] >= 1.05);
  for (const id of tall) {
    const { g, A, B } = duel(id, "roman"); B.crouch = true;
    const reach = (move) => ticks(MOVES[move]).some((t) => { const atk = { atlas: fa.fightAtlas(id), move, m: MOVES[move], t }; return !!g.normalImpact(A, B, atk, GROUND - 145); });
    assert.equal(reach("lp"), false, `${id} jab passes over a crouch`);
    for (const mv of ["clk", "cup"]) assert.ok(reach(mv), `${id} ${mv} hits a crouching rival`);
    B.crouch = false; for (const mv of ["lp", "hp", "clk", "cup"]) assert.ok(reach(mv), `${id} ${mv} hits a standing rival`);
  }
  const { g, B } = duel(); B.crouch = true;
  assert.ok(g.bodyHit(B, B.x, B.y - 200, 20), "projectile specials use the full body: crouching never dodges a special");
});

test("the crouch moves and jump attacks connect, smallest vs largest fighters, at resting distance", () => {
  const ids = index.chars, H = index.heights.rank, by = ids.slice().sort((a, b) => H[a] - H[b]), EXT = [...by.slice(0, 2), ...by.slice(-2), "roman"];
  for (const a of EXT) for (const b of EXT) for (const face of [1, -1]) {
    const atlas = fa.fightAtlas(a), d = pairGap({ char: a }, { char: b });
    const A = { char: a, x: 900, y: GROUND, face }, B = { char: b, x: 900 + face * d, y: GROUND, face: -face };
    const g = new Game({ getContext: () => ({}) }, {});
    for (const mv of ["clk", "cup"]) assert.ok(ticks(MOVES[mv]).some((t) => g.normalImpact(A, B, { atlas, move: mv, m: MOVES[mv], t }, GROUND - 145)), `${a} ${mv} vs ${b}`);
    for (const mv of ["jp", "jk"]) {   // falling in from 60 px up, the air moves reach a standing rival
      const air = { ...A, y: GROUND - 60 };
      assert.ok(ticks(MOVES[mv]).some((t) => g.normalImpact(air, B, { atlas, move: mv, m: MOVES[mv], t }, GROUND - 145)), `${a} ${mv} vs ${b}`);
    }
  }
});

test("the low kick goes under a guard; the uppercut launches", () => {
  let { g, A, B } = duel();
  B.guard = true; g.setInput("a", { d: true }); g.step(T); g.attack("a", "lk"); run(g, 0.3);
  assert.ok(B.hp < 100 && B.hp <= 100 - MOVES.clk.dmg + 1, "clk is not blocked");
  ({ g, A, B } = duel());
  g.setInput("a", { d: true }); g.step(T); g.attack("a", "lp"); assert.equal(A.atk.move, "cup");
  let minY = B.y; for (let i = 0; i < 60; i++) { g.step(T); minY = Math.min(minY, B.y); }
  assert.ok(B.hp === 100 - MOVES.cup.dmg, `uppercut dmg ${100 - B.hp}`); assert.ok(GROUND - minY > 90, `launched ${GROUND - minY}px`);
});

test("the CPU sometimes crouches, throws crouch attacks and jump attacks, but stays about as busy as before", () => {
  const seeded = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const used = {}; let attacks = 0, secs = 0;
  for (const level of [0, 2, 4]) for (let seed = 1; seed <= 4; seed++) {
    const g = new Game({ getContext: () => ({}) }, {});
    g.startRound([{ pid: "human", name: "H", char: "yuriy", team: 0 }, { pid: "cpu", name: "C", char: "ares", team: 1 }]);
    g.phase = "fight"; g.timer = 1e9;
    const h = g.get("human"), c = g.get("cpu"); h.x = 700; c.x = 1200; h.inv = c.inv = 0;
    const ai = makeCpu(g, "cpu", () => level, seeded(seed)); ai.reset();
    let atk = null, crouched = false;
    for (let i = 0; i < 60 * 40; i++) {
      if (i % 50 === 0 && Math.abs(h.x - c.x) < 220) g.attack("human", ["lp", "hp", "hk"][i % 3]);   // the human throws something now and then
      ai.step(T); g.step(T); h.hp = 100; c.hp = 100; h.ko = c.ko = false;
      if (c.atk && c.atk !== atk) { used[c.atk.move] = (used[c.atk.move] || 0) + 1; attacks++; } atk = c.atk;
      if (c.crouch && !crouched) used.crouch = (used.crouch || 0) + 1; crouched = !!c.crouch;
    }
    secs += 40;
  }
  for (const k of ["crouch", "clk", "cup", "jp", "jk"]) assert.ok(used[k] > 0, `cpu used ${k}: ${JSON.stringify(used)}`);
  const fresh = ["clk", "cup", "jp", "jk"].reduce((s, k) => s + used[k], 0);
  assert.ok(fresh / attacks < 0.35, `new moves are a minority of the CPU's attacks: ${JSON.stringify(used)}`);
  assert.ok(attacks / secs < 1.6, `attack rate ${(attacks / secs).toFixed(2)}/s`);
});

test("input: keyboard down, the arcade touch pad, the phone pad and gamepad down all crouch", async () => {
  const solo = await readFile(new URL("../src/solo.js", import.meta.url), "utf8"), app = await readFile(new URL("../src/app.js", import.meta.url), "utf8");
  assert.match(solo, /ArrowDown: 'd'/); assert.match(solo, /padBtn\("d", \d, "▼", "Crouch", "pad-d"\)/); assert.match(solo, /d\.press\('stick-down', 'd'\)/);
  assert.match(app, /data-k="d"/); assert.match(app, /keys = \{ l: false, r: false, d: false \}/);
  const css = await readFile(new URL("../src/solo.css", import.meta.url), "utf8"); assert.match(css, /\.pad-d \{/); assert.match(css, /\.arc\[data-orient="port"\] \.pad-d \{/);
  const { g, A } = duel(); g.setInput("a", { l: false, r: false, d: true }); g.step(T); assert.ok(A.crouch, "an 'in' packet with d crouches (phones send keys as-is)");
  A.stinkT = 1; g.stink(A, 1); g.setInput("a", { d: true }); assert.equal(A.input.d, true, "the stink reverses left/right, not down");
});
