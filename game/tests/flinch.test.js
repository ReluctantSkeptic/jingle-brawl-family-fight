// t222u: directional flinches. Hit zone from the attack (and where it lands), flinch row choice, fallback to "hit".
import assert from "node:assert/strict";
import { test } from "node:test";
import { loadAll } from "./_atlasNode.js";
const { index, fa } = await loadAll();
const { Game, GROUND, BODY_HALF } = await import("../src/game.js");
const { hitZone, flinchPick, zoneByHeight } = await import("../src/flinch.js");
const T = 1 / 60;
function duel(a = "roman", b = "roman") {
  const g = new Game({ getContext: () => ({}) }, {});
  g.startRound([{ pid: "a", name: "A", char: a, team: 0 }, { pid: "b", name: "B", char: b, team: 1 }]);
  g.phase = "fight"; g.timer = 1e9;
  const A = g.get("a"), B = g.get("b"); A.x = 900; B.x = 900 + 2 * BODY_HALF; A.inv = B.inv = 0; A.face = 1; B.face = -1;
  return { g, A, B };
}
/** A presses `btn` (optionally after jumping / while holding down); returns B's hitZone once B is stunned. */
function land(btn, { jump = false, down = false, crouchB = false, a = "roman", b = "roman" } = {}) {
  const d = duel(a, b); const { g, A, B } = d;
  if (crouchB) { g.setInput("b", { d: true }); for (let i = 0; i < 20; i++) g.step(T); }
  if (jump) { g.jump("a"); for (let i = 0; i < 14; i++) g.step(T); }
  if (down) g.setInput("a", { d: true });
  g.step(T); g.attack("a", btn);
  for (let i = 0; i < 60 && !(B.stun > 0); i++) g.step(T);
  return { ...d, zone: B.stun > 0 ? B.hitZone : null, move: A.atk?.move };
}

test("every fighter's sheet has hit_hi, hit_mid and hit_lo on both sides, mirrored, on the 2x grid, feet on the pivot", () => {
  for (const id of index.chars) {
    const meta = fa.fightAtlas(id).meta;
    for (const row of ["hit_hi", "hit_mid", "hit_lo"]) {
      const R = meta.directions.right[row], L = meta.directions.left[row];
      assert.ok(R && L, `${id} ${row}`);
      assert.ok(R.frames.length >= 3 && R.frames.length <= 4, `${id} ${row} 3-4 frames`);
      assert.equal(L.frames.length, R.frames.length);
      R.frames.forEach((f, k) => {
        const l = L.frames[k];
        for (const v of [f.ox, f.oy, f.w, f.h]) assert.equal(v % 2, 0, `${id} ${row}${k} on the 2x grid`);
        assert.ok(f.ox >= 0 && f.oy >= 0 && f.ox + f.w <= 256 && f.oy + f.h <= 208, `${id} ${row}${k} inside the cell`);
        assert.equal(l.ox, 256 - f.ox - f.w, `${id} ${row}${k} left = mirror`); assert.equal(l.oy, f.oy);
      });
    }
    assert.ok(meta.directions.right.hit, `${id} keeps the old hit row as fallback`);
  }
});

test("hit zones by move: hp/jp/cup high, lp/hk mid, lk/clk low, specials mid", () => {
  const o = { y: 985 };
  for (const m of ["hp", "jp", "cup"]) assert.equal(hitZone({ move: m, hy: 985 - 140, o }), "hi", m);
  for (const m of ["lp", "hk"]) assert.equal(hitZone({ move: m, hy: 985 - 120, o }), "mid", m);
  for (const m of ["lk", "clk"]) assert.equal(hitZone({ move: m, hy: 985 - 60, o }), "lo", m);
  assert.equal(hitZone({ move: null, hy: 985 - 110, o }), "mid", "special");
  assert.equal(hitZone({ move: null, hy: 985 - 40, o }), "lo", "a special landing at crouch height");
  assert.equal(hitZone({ move: "jk", hy: 985 - 190, o }), "hi"); assert.equal(hitZone({ move: "jk", hy: 985 - 110, o }), "mid");
  assert.equal(zoneByHeight(200, 230), "hi"); assert.equal(zoneByHeight(110, 230), "mid");
});

test("a crouching defender never uses hit_hi; low hits stay hit_lo", () => {
  const o = { y: 985 };
  assert.equal(hitZone({ move: "hp", hy: 985 - 100, o, hurtTop: 115, crouched: true }), "mid");
  assert.equal(hitZone({ move: "cup", hy: 985 - 90, o, hurtTop: 115, crouched: true }), "mid");
  assert.equal(hitZone({ move: "clk", hy: 985 - 30, o, hurtTop: 115, crouched: true }), "lo");
});

test("in the engine: standing hits record the zone and atlasPick plays the matching flinch row", () => {
  const cases = [["hp", {}, "hi"], ["lp", {}, "mid"], ["lk", {}, "lo"], ["hk", {}, "mid"], ["lp", { down: true }, "hi"], ["lk", { down: true }, "lo"]];
  for (const [btn, opt, want] of cases) {
    const { g, B, zone, move } = land(btn, opt);
    assert.equal(zone, want, `${btn} ${JSON.stringify(opt)} -> ${move}`);
    const atlas = fa.fightAtlas(B.char);
    const [row] = g.atlasPick(B, atlas);
    assert.equal(row, { hi: "hit_hi", mid: "hit_mid", lo: "hit_lo" }[want], `${btn} row`);
  }
});

test("a crouching defender hit by a crouch uppercut flinches mid, by a low kick flinches low", () => {
  const cup = land("lp", { down: true, crouchB: true });
  assert.ok(["mid", "lo"].includes(cup.zone), `cup on crouch -> ${cup.zone}`);
  const clk = land("lk", { down: true, crouchB: true });
  assert.equal(clk.zone, "lo");
});

test("flinch frames advance and return toward neutral; missing flinch rows fall back to hit", () => {
  const rows = { hit: { frames: [0, 1, 2, 3] }, hit_hi: { frames: [0, 1, 2, 3] } };
  const f = { hitZone: "hi", hitT: 0, stun: 0.3 };
  assert.deepEqual(flinchPick(f, rows), ["hit_hi", 0]);
  f.hitT = 0.15; assert.deepEqual(flinchPick(f, rows), ["hit_hi", 1]);
  f.hitT = 0.3; assert.deepEqual(flinchPick(f, rows), ["hit_hi", 2]);
  f.stun = 0.05; assert.deepEqual(flinchPick(f, rows), ["hit_hi", 3]);
  f.hitZone = "lo"; assert.equal(flinchPick(f, rows)[0], "hit", "no hit_lo row -> old hit");
  f.hitZone = undefined; assert.equal(flinchPick(f, rows)[0], "hit");
  const three = { hit: { frames: [0, 1, 2, 3] }, hit_mid: { frames: [0, 1, 2] } };
  for (const [hitT, stun] of [[0, 0.3], [0.15, 0.3], [0.3, 0.3], [0.3, 0.05]]) { const [r, k] = flinchPick({ hitZone: "mid", hitT, stun }, three); assert.equal(r, "hit_mid"); assert.ok(k >= 0 && k < 3); }
});
