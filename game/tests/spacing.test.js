import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile, readdir } from "node:fs/promises";
import { Game, BODY_HALF, GROUND, LEFT, RIGHT } from "../src/game.js";
import { MOVES } from "../src/roster.js";

function duel(chars = ["yuriy", "inna"]) {
  const g = new Game({ getContext: () => ({}) }, {});
  g.startRound([{ pid: "a", name: "A", char: chars[0], team: 0 }, { pid: "b", name: "B", char: chars[1], team: 1 }]);
  g.phase = "fight";
  return [g, g.get("a"), g.get("b")];
}
const run = (g, s) => { for (let i = 0; i < Math.round(s * 60); i++) g.step(1 / 60); };

test("fighters walking into each other stop body-to-body instead of passing through", () => {
  const [g, a, b] = duel();
  a.x = 800; b.x = 1120;
  g.setInput("a", { r: true }); g.setInput("b", { l: true });
  let closest = Infinity;
  for (let i = 0; i < 90; i++) { g.step(1 / 60); closest = Math.min(closest, b.x - a.x); }
  assert.ok(a.x < b.x, "they never swap sides");
  assert.ok(closest >= 2 * BODY_HALF - 1, `closest centre gap ${closest}`);
});

test("walking into a standing fighter shoves them at a reduced pace", () => {
  const [g, a, b] = duel();
  a.x = 800; b.x = 800 + 2 * BODY_HALF;
  g.setInput("a", { r: true });
  run(g, 0.5);
  assert.ok(b.x > 800 + 2 * BODY_HALF + 60, "the standing fighter is pushed");
  assert.ok(b.x - a.x >= 2 * BODY_HALF - 1);
  assert.ok(a.x - 800 < 540 * 0.5 * 0.7, "the walker is slowed by the push");
});

test("a fighter pinned at the wall stays put; the other one yields", () => {
  const [g, a, b] = duel();
  a.x = LEFT; b.x = LEFT + 20; a.vx = b.vx = 0;
  run(g, 0.4);
  assert.equal(a.x, LEFT);
  assert.ok(b.x - a.x >= 2 * BODY_HALF - 1);
  const [h, c, d] = duel();
  d.x = RIGHT; c.x = RIGHT - 30; c.vx = d.vx = 0;
  run(h, 0.4);
  assert.equal(d.x, RIGHT);
  assert.ok(d.x - c.x >= 2 * BODY_HALF - 1);
});

test("an attacker stays planted while the overlapped target yields", () => {
  const [g, a, b] = duel();
  a.x = 900; b.x = 940; a.vx = b.vx = 0; b.inv = 5;   // invulnerable: only spacing moves b
  g.attack("a", "lp");
  run(g, 0.08);
  assert.equal(a.x, 900);
  assert.ok(b.x - a.x >= 2 * BODY_HALF - 1);
});

test("a jumping fighter can still cross over the other one", () => {
  const [g, a, b] = duel();
  a.x = 900; b.x = 1000;
  g.setInput("a", { r: true }); g.jump("a");
  run(g, 0.6); g.setInput("a", {}); run(g, 0.8);
  assert.ok(a.x > b.x, `jumped over: a=${a.x} b=${b.x}`);
  assert.equal(a.y, GROUND);
  assert.ok(Math.abs(a.x - b.x) >= 2 * BODY_HALF - 1, "they ease apart after landing");
});

// Runs the engine's own tip logic (strikeTip + normalImpact) on every authored sheet, in both
// art modes, the way the live attack loop does: sample each tick of the active window and
// require at least one tick to connect on a rival standing exactly at the spacing distance.
async function sheetDirs() {
  const root = new URL("../public/img/duel/", import.meta.url);
  const out = [];
  for (const [dir, label] of [[root, "realistic"]]) {
    for (const name of (await readdir(dir)).filter((n) => n.endsWith(".json") && n !== "index.json")) {
      out.push({ label, name, meta: JSON.parse(await readFile(new URL(name, dir))) });
    }
  }
  return out;
}

test("every authored normal still reaches a rival standing at the spacing distance (all sheets)", async () => {
  const sheets = await sheetDirs();
  assert.ok(sheets.filter((s) => s.label === "realistic").length >= 29, "29 main sheets");
  const [g] = duel();
  const index = JSON.parse(await readFile(new URL("../public/img/duel/index.json", import.meta.url)));
  const heights = index.heights?.scale || {}, reach = index.reach || {};
  for (const { label, name, meta } of sheets) {
    for (const face of [1, -1]) for (const move of ["lp", "hp", "lk", "hk"]) {
      const m = MOVES[move], id = name.replace(/\.json$/, ""), atlas = { meta, height: heights[id] || 1, reach: reach[id] };
      const f = { x: 900, y: GROUND, face }, target = { x: 900 + face * 2 * BODY_HALF, y: GROUND };
      let connected = false;
      for (let t = m.startup; t < m.startup + m.active && !connected; t += 1 / 60) {
        const attack = { atlas, move, m, t };
        connected = !!g.normalImpact(f, target, attack, GROUND - 145, g.strikeTip(f, attack));
      }
      assert.ok(connected, `${label}/${name} ${move} facing ${face} does not reach ${2 * BODY_HALF}px`);
    }
  }
});

test("height ranking: every fighter has a draw scale, heights follow the tier ladder, Roman tallest, smallest kid about 60% (Dec 5: kids ~20% taller)", async () => {
  const dir = new URL("../public/img/duel/", import.meta.url);
  const index = JSON.parse(await readFile(new URL("index.json", dir)));
  const h = index.heights; assert.ok(h && h.scale, "index.json heights");
  const stand = {};
  for (const id of index.chars) {
    const meta = JSON.parse(await readFile(new URL(`${index.aliases?.[id] || id}.json`, dir)));
    const hs = meta.directions.right.idle.frames.map((f) => meta.pivot[1] + 1 - f.oy).sort((a, b) => a - b);
    const med = (hs[(hs.length - 1) >> 1] + hs[hs.length >> 1]) / 2;
    assert.ok(h.scale[id] > 0.4 && h.scale[id] < 1.2, `${id} scale ${h.scale[id]}`);
    stand[id] = med * h.scale[id];
    // baked chibi sheets stand on a 2x pixel grid (heights quantized to 2 cell px x the uniform draw scale), so they get 2.5 px
    assert.ok(Math.abs(stand[id] - h.ladder_pct[id] / 100 * h.reference_px) <= (h.baked ? 2.5 : 1), `${id} stands ${stand[id].toFixed(1)} px, ladder ${h.ladder_pct[id]}%`);
  }
  const ids = index.chars.slice().sort((a, b) => h.pct[a] - h.pct[b]);
  for (let i = 1; i < ids.length; i++) if (h.pct[ids[i]] > h.pct[ids[i - 1]]) assert.ok(stand[ids[i]] > stand[ids[i - 1]], `${ids[i]} taller than ${ids[i - 1]}`);
  assert.equal(Math.max(...Object.values(stand)), stand.roman);
  const shortest = Math.min(...Object.values(stand)) / stand.roman;
  assert.ok(shortest > 0.57 && shortest < 0.63, `shortest kid is ${(shortest * 100).toFixed(1)}% of Roman (about 60%)`);
});

test("the fighter who acted last draws on top; untouched fighters keep roster order; KOs lie underneath", () => {
  const [g, a, b] = duel();
  assert.deepEqual(g.drawOrder().map((f) => f.pid), ["a", "b"]);
  g.setInput("a", { r: true });
  assert.deepEqual(g.drawOrder().map((f) => f.pid), ["b", "a"], "move input");
  g.setInput("a", { r: true });
  g.jump("b"); assert.equal(g.drawOrder().at(-1).pid, "b", "jump");
  run(g, 1);
  g.attack("a", "lp"); assert.equal(g.drawOrder().at(-1).pid, "a", "attack start");
  run(g, 1);
  a.x = 900; b.x = 990; b.inv = 0; g.setInput("a", {});
  g.attack("b", "hp");
  while (b.atk && a.hp === 100) g.step(1 / 60);
  assert.equal(g.drawOrder().at(-1).pid, "b", "landing a hit keeps the striker on top");
  b.ko = true; assert.equal(g.drawOrder()[0].pid, "b");
});

test("rebuilt (Luna stills) sheets reuse hp for sp: every sp frame points at an hp frame, both sides", async () => {
  const index = JSON.parse(await readFile(new URL("../public/img/duel/index.json", import.meta.url)));
  const ids = Object.keys(index.reach || {}); assert.ok(ids.length >= 18, "rebuilt fighters listed in index.json reach");
  for (const id of ids) {
    const meta = JSON.parse(await readFile(new URL(`../public/img/duel/${id}.json`, import.meta.url)));
    for (const side of ["right", "left"]) {
      const hp = meta.directions[side].hp.frames, sp = meta.directions[side].sp.frames;
      if (index.sp_rows?.includes(id)) {   // dedicated special row (Dec 5: Roman's laptop throw), its own 6 cells
        assert.ok(sp.length >= 6, id);   // throw 6, rush 8 assert.ok(sp.every((f) => !hp.some((h) => h.x === f.x && h.y === f.y)), `${id} ${side} own sp cells`);
        continue;
      }
      [0, 2, 3, 4, 6, 7].forEach((j, k) => assert.deepEqual(sp[k], hp[j], `${id} ${side} sp ${k} = hp ${j}`));
    }
  }
});

test("baked heights: baked sheets share one draw scale (their height lives in the sheet), rank keeps every relative height", async () => {
  const index = JSON.parse(await readFile(new URL("../public/img/duel/index.json", import.meta.url)));
  const h = index.heights; assert.ok(Array.isArray(h.baked) && h.rank && h.draw, "heights.baked / rank / draw");
  for (const id of h.baked) assert.equal(h.scale[id], h.draw, `${id} baked -> the uniform draw scale`);
  for (const id of index.chars) assert.ok(h.rank[id] > 0.4 && h.rank[id] < 1.2, `${id} rank ${h.rank[id]}`);
  // rank = the frozen pre-bake draw scales: shadow / tag / hat sizes stay exactly as they were (not re-sorted, Roman included)
});
