import assert from "node:assert/strict";
import { test } from "node:test";
import { Game, HIT_STOP, COMBO_CAP } from "../src/game.js";
import { attackFrame, drawFightFrame, fightAtlas, fighterScale, tipOffset, FIGHT_SCALE, preloadFightAtlas } from "../src/fightAtlas.js";
import { readFile } from "node:fs/promises";
import { BY_ID, MOVES, SPECIAL_VARIANTS } from "../src/roster.js";

// FGDF-55/56: Mars and Ares have new specials; these older checks run against the inactive fallbacks (thunder / block buddy), put back afterwards.
async function withOld(fn) {
  const keep = { mars: { ...BY_ID.mars }, ares: { ...BY_ID.ares }, paul: { ...BY_ID.paul } };
  for (const [id, v] of [["mars", "thunder"], ["ares", "buddy"], ["paul", "blunderbuss"]]) Object.assign(BY_ID[id], { projectile: null, rush: null, mat: null, vine: null }, SPECIAL_VARIANTS[id][v]);
  try { return await fn(); } finally { Object.assign(BY_ID.mars, keep.mars); Object.assign(BY_ID.ares, keep.ares); Object.assign(BY_ID.paul, keep.paul); }
}

const players = [{ pid: "a", name: "Alex", char: "nora", team: 0 }, { pid: "b", name: "Sam", char: "ares", team: 1 }];

function fight() {
  const game = new Game({ getContext: () => ({}) }, {});
  game.startRound(players);
  game.phase = "fight";
  return game;
}

test("an authored extension can arrive earlier or later inside the same active window", () => {
  const move = { startup: 0.1, active: 0.1, recover: 0.2 };
  const frame = (t, ms) => attackFrame(5, [1, 2], move, t, ms);
  assert.equal(frame(0.14, [100, 35, 65, 100, 100]), 2);
  assert.equal(frame(0.16, [100, 65, 35, 100, 100]), 1);
  assert.equal(frame(0.2, [100, 65, 35, 100, 100]), 3);
});

test("light attacks hit faster and for less than their heavy counterparts at 60 Hz", () => {
  function exchange(move) {
    const g = fight(), a = g.get("a"), b = g.get("b");
    a.x = 800; b.x = 910;
    g.attack("a", move);
    let hitFrame = 0;
    for (let frame = 1; frame <= 60; frame++) {
      g.step(1 / 60);
      if (!hitFrame && b.hp !== 100) hitFrame = frame;
      if (!a.atk) return { hitFrame, frames: frame, damage: 100 - b.hp };
    }
    assert.fail(move + " did not recover");
  }
  for (const [light, heavy, lightDamage, heavyDamage] of [
    ["lp", "hp", 3, 11], ["lk", "hk", 4, 13],
  ]) {
    const fast = exchange(light), slow = exchange(heavy);
    assert.equal(fast.damage, lightDamage);
    assert.equal(slow.damage, heavyDamage);
    assert.ok(fast.hitFrame > 0 && fast.hitFrame < slow.hitFrame);
    assert.ok(fast.frames < slow.frames);
  }
});

test("a heavy contact holds its two fighters while a teammate keeps moving", () => {
  const g = fight();
  g.startRound([...players, { pid: "c", name: "Lee", char: "bella", team: 0 }]);
  g.phase = "fight";
  const a = g.get("a"), b = g.get("b"), c = g.get("c");
  a.x = 800; b.x = 915; c.x = 250;
  g.setInput("c", { r: true });
  g.attack("a", "hp");
  while (b.hp === 100 && a.atk) g.step(1 / 60);
  assert.equal(b.hp, 89);
  const contactTime = a.atk.t, contactX = b.x, otherX = c.x;
  const frozen = Math.floor(HIT_STOP.heavy * 60 + 1e-9);
  for (let i = 0; i < frozen; i++) g.step(1 / 60);
  assert.equal(a.atk.t, contactTime);
  assert.equal(b.x, contactX);
  assert.ok(c.x > otherX);
  g.step(1 / 60);
  assert.ok(a.atk.t > contactTime && b.x > contactX);
});

test("a special in flight belongs to the round: a new round clears it", () => {
  const g = fight();
  g.doSpecial(g.get("a"));
  for (let i = 0; i < 5; i++) g.step(1 / 60);
  assert.ok(g.ents.some((e) => e.rule), "Nora's snowball rolls under the jump rule");
  g.startRound(players);
  for (let i = 0; i < 250; i++) g.step(1 / 60);
  assert.equal(g.ents.length, 0);
});

test("a charged move keeps its caster's fighter and a competing input keeps its meter", () => withOld(() => {
  const g = fight(), a = g.get("a"), b = g.get("b");
  a.meter = b.meter = 100;
  g.attack("b", "sp");
  b.char = "mars";
  assert.equal(a.meter, 100, "casting does not touch the other fighter's meter");
  for (let i = 0; i < 50; i++) g.step(1 / 60);
  assert.ok(g.ents.some(e => e.kind === "projectile" && e.proj.sheet === "fx/ares_buddy"), "the cast keeps Ares's own special (FGDF-36: his block buddy)");
}));

test("only a late normal tap chains after recovery, and releasing the controller cancels it", () => {
  const g = fight(), a = g.get("a");
  g.attack("a", "lp");
  g.attack("a", "hk");
  for (let i = 0; i < 18; i++) g.step(1 / 60);
  assert.equal(a.atk, null);
  for (const cancel of [false, true]) {
    g.attack("a", "lp");
    for (let i = 0; i < 14; i++) g.step(1 / 60);
    g.attack("a", "hp");
    assert.equal(a.atk.move, "lp");
    if (cancel) g.releaseInput("a");
    for (let i = 0; i < 4; i++) g.step(1 / 60);
    assert.equal(a.atk?.move, cancel ? undefined : "hp");
    for (let i = 0; i < 30; i++) g.step(1 / 60);
  }
});

test("turn and strike in the same host tick, hold through contact, then turn into a queued strike", () => {
  for (const side of [-1, 1]) {
    const g = fight(), a = g.get("a"), b = g.get("b");
    a.x = 900; b.x = 900 + 100 * side; a.face = -side;
    g.setInput("a", { l: side < 0, r: side > 0 }); g.attack("a", "lp");
    assert.equal(a.face, side);
    g.setInput("a", { l: side > 0, r: side < 0 });
    while (a.atk.t < 0.21) { g.step(1 / 60); assert.equal(a.face, side); }
    assert.equal(b.hp, 97);
    g.attack("a", "hp"); g.setInput("a", {});
    while (a.atk.move === "lp") g.step(1 / 60);
    assert.equal(a.atk.move, "hp"); assert.equal(a.face, -side);
  }
});

test("tapped aim persists at rest and in flight; auto-facing resumes when a rival crosses", () => {
  const g = fight(), a = g.get("a"), b = g.get("b");
  a.x = 900; b.x = 1200;
  g.setInput("a", { l: true }); g.setInput("a", {});
  for (let i = 0; i < 30; i++) g.step(1 / 60);
  assert.equal(a.face, -1);
  g.jump("a"); g.step(1 / 60);
  assert.ok(a.y < 985); assert.equal(a.face, -1);
  for (let i = 0; i < 60; i++) g.step(1 / 60);
  b.x = 700; g.step(1 / 60); b.x = a.x; g.step(1 / 60);
  assert.equal(a.face, -1);
  b.x = 1200; g.step(1 / 60); assert.equal(a.face, 1);
});

test("a late picker, decoded duel sheet or live handoff cannot replace a body mid-action", async (t) => withOld(async () => {
  const g = fight(), f = g.get("a");
  let body, tag;
  g.ctx = new Proxy({ drawImage(image) { body = image; } }, { get: (c, k) => c[k] || (() => {}) });
  g.drawSnowmanDummy = () => { body = null; };
  g.drawTag = (fighter, _y, name = fighter.name) => { tag = name; };
  const expect = (image, name) => {
    body = tag = undefined; g.drawFighter(f);
    assert.equal(body, image); assert.equal(tag, name);
  };
  g.img.sprites = {};
  f.char = "mars"; f.name = "Mars";
  g.attack(f.pid, "hk");
  const picker = { complete: true, naturalWidth: 768, naturalHeight: 1248 };
  g.img.sprites.mars = picker;
  expect(null, "Mars"); // picker arrived during a normal that started as the dummy
  for (let i = 0; i < 60; i++) g.step(1 / 60);
  assert.equal(f.atk, null); expect(picker, "Mars");

  g.special(f);
  t.mock.method(globalThis, "fetch", async url => ({ ok: true,
    json: async () => JSON.parse(await readFile(new URL("../public" + url, import.meta.url), "utf8")) }));
  const originalImage = globalThis.Image;
  globalThis.Image = class { async decode() {} };
  t.after(() => { if (originalImage) globalThis.Image = originalImage; else delete globalThis.Image; });
  await Promise.all(["mars", "ares"].map(preloadFightAtlas));
  expect(picker, "Mars"); // duel arrived during the cut-in
  f.char = "ares"; f.name = "Ares";
  expect(picker, "Mars"); // even the handoff does not change the onstage caster
  for (let i = 0; i < 31; i++) g.step(1 / 60);
  assert.equal(f.mode.type, "rush"); expect(picker, "Mars");
  for (let i = 0; i < 35; i++) g.step(1 / 60);
  assert.equal(f.spPoseT, 0); assert.equal(f.mode.type, "rush"); expect(picker, "Mars");
  // the jump rule (FGDF-25): the ride crosses the arena at the shared speed, then a short recovery; the caster's art holds throughout
  for (let i = 0; i < 600 && f.mode; i++) { g.step(1 / 60); if (f.mode) expect(picker, "Mars"); }
  for (let i = 0; i < 120 && f.spPoseT > 0; i++) g.step(1 / 60);
  assert.equal(f.mode, null); expect(fightAtlas("ares").img, "Ares");

  g.special(f); f.char = "mars"; f.name = "Mars";
  expect(fightAtlas("ares").img, "Ares"); // already decoded at the start
  for (let i = 0; i < 31; i++) g.step(1 / 60); expect(fightAtlas("ares").img, "Ares"); // ordinary release, no caster mode
  for (let i = 0; i < 60; i++) g.step(1 / 60); // the cast (incl. recovery) is over
  expect(fightAtlas("mars").img, "Mars");
}));

test("every selectable fighter draws the actual oriented cell and uses that cell's strike tip", async (t) => withOld(async () => {
  const read = async (url) => JSON.parse(await readFile(new URL("../public" + url, import.meta.url), "utf8"));
  const index = await read("/img/duel/index.json");
  assert.deepEqual([...index.chars].sort(), Object.keys(BY_ID).sort());
  assert.ok((await readFile(new URL("../public/img/atlas/ally_b.webp",import.meta.url))).length>1000,"unchanged-generation Ally B legacy art is retained as fallback");
  t.mock.method(globalThis, "fetch", async (url) => ({ ok: true, json: () => read(url) }));
  const originalImage = globalThis.Image;
  globalThis.Image = class { async decode() {} };
  t.after(() => { if (originalImage) globalThis.Image = originalImage; else delete globalThis.Image; });
  const g = fight(), f = g.get("a");
  for (const id of index.chars) {
    f.char = id;
    assert.equal(await preloadFightAtlas(id), true, id);
    const meta = await read(`/img/duel/${index.aliases?.[id] || id}.json`);
    const atlas = { meta, img: {} };
    for (const face of [-1, 1]) {
      f.face = face;
      const rows = meta.directions[face < 0 ? "left" : "right"];
      for (const [move, m] of Object.entries(MOVES)) {
        for (const t of [0, m.startup, m.startup + m.active * 0.85, m.startup + m.active + m.recover * 0.99]) {
          f.atk = { move, m, t, atlas: fightAtlas(id) };
          const [row, i] = g.atlasPick(f, atlas);
          assert.equal(row, move);
          const frame = rows[row].frames[i];
          let draw;
          // No scale/flip method: a second horizontal flip on a baked left cell is a bug.
          const ctx = { save() {}, restore() {}, drawImage(...args) { draw = args; } };
          assert.equal(drawFightFrame(ctx, atlas, row, i, face), frame);
          assert.deepEqual(draw.slice(1, 5), [frame.x, frame.y, frame.w, frame.h]);
          if (t >= m.startup && t < m.startup + m.active) {
            const tip = g.strikeTip(f, f.atk);
            const live = fightAtlas(id), o = tipOffset(live, face, row, frame.tip);
            assert.equal(live.height || 1, index.heights.scale[id], id + " height scale from index.json");
            assert.deepEqual({ x: tip.x, y: tip.y }, { x: f.x + o.x, y: f.y + o.y });
            assert.equal(tip.drawX, f.x + (frame.tip[0] + 0.5 - meta.pivot[0]) * fighterScale(live), "the burst is placed on the drawn tip");
            assert.equal(o.y, (frame.tip[1] - meta.pivot[1]) * fighterScale(live), "tips use the fighter's height scale");
            assert.equal(o.x, (frame.tip[0] + 0.5 - meta.pivot[0]) * FIGHT_SCALE * (index.reach?.[id]?.[row] || 1), "forward reach = authored x the index.json reach factor (rebuilt sheets keep the tuned reach)");
            assert.ok((tip.x - f.x) * face > 0, id + "/" + row);
          }
        }
      }
      f.atk = null;
      assert.equal(g.atlasPick(f, atlas)[0], "idle");
      f.vx = -face * 200; assert.equal(g.atlasPick(f, atlas)[0], "run"); f.vx = 0;
      g.special(f);
      assert.deepEqual(g.atlasPick(f, atlas), ["sp", 0]);
      f.cast.t = f.cast.dur * 0.99; assert.equal(g.atlasPick(f, atlas)[1], (BY_ID[id].vine?.castFrames ?? meta.strike.sp[0]) - 1);   // Faya's vine casts on 0-2
      f.cast = null; g.casts.length = 0; f.spPoseT = 0.54; assert.equal(g.atlasPick(f, atlas)[1], meta.strike.sp[0]);
      f.spPoseT = 0.001; assert.equal(g.atlasPick(f, atlas)[1], rows.sp.frames.length - 1);
      f.spPoseT = 0;
    }
  }
}));

test("connected normals chain Jab -> Kick -> Big Kick into one counted, scaled combo", () => {
  const g = fight(), a = g.get("a"), b = g.get("b");
  a.x = 800; b.x = 900; a.face = 1;
  const combos = [];
  g.hooks.onCombo = (_by, n) => combos.push(n);
  const moves = [];
  g.attack("a", "lp");
  // Press the next button early, the way a child mashes; the chain waits for contact.
  for (let i = 0; i < 90 && moves.length < 3; i++) {
    if (a.atk && moves.at(-1) !== a.atk.move) moves.push(a.atk.move);
    if (a.atk?.move === "lp" && i === 2) g.attack("a", "lk");
    if (a.atk?.move === "lk" && a.atk.t > 0.02) g.attack("a", "hk");
    g.step(1 / 60);
  }
  for (let i = 0; i < 40; i++) g.step(1 / 60);
  assert.deepEqual(moves, ["lp", "lk", "hk"]);
  assert.deepEqual(combos, [2, 3]);
  assert.equal(a.bestCombo, 3);
  // 3 + 4 + round(13 * 0.8)
  assert.equal(100 - b.hp, 3 + 4 + 10);
});

test("a whiffed early press is dropped instead of chaining", () => {
  const g = fight(), a = g.get("a");
  g.attack("a", "lp"); g.step(1 / 60); g.attack("a", "hk");
  for (let i = 0; i < 40; i++) g.step(1 / 60);
  assert.equal(a.atk, null);
});

test("mashing ends after the combo cap with a short escape window", () => {
  const g = fight(), a = g.get("a"), b = g.get("b");
  a.x = 800; b.x = 880; a.face = 1;
  let best = 0;
  g.hooks.onCombo = (_by, n) => { best = Math.max(best, n); };
  for (let i = 0; i < 240; i++) {
    if (i % 3 === 0) { g.attack("a", "lp"); b.x = Math.min(b.x, a.x + 90); }
    g.step(1 / 60);
  }
  assert.ok(best >= 3, "jabs link");
  assert.ok(best <= COMBO_CAP, "combo is capped at " + COMBO_CAP + " (got " + best + ")");
  assert.ok(b.hp > 60, "mashing jabs is not dominant: " + b.hp);
});

test("damage chunk lags behind the team bar, then drains to the real value", () => {
  const g = fight(), b = g.get("b");
  g.hurt(b, 20, 0, 0, 0.2, g.get("a"), false);
  g.step(1 / 60);
  assert.equal(g.hpLag[1], 1);
  for (let i = 0; i < 120; i++) g.step(1 / 60);
  assert.ok(Math.abs(g.hpLag[1] - g.teamHp(1)) < 1e-9);
});
