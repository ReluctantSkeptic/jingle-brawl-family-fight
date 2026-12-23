import assert from "node:assert/strict";
import { test } from "node:test";
import { drawFightFrame } from "../src/fightAtlas.js";

const meta = { pivot: [128, 203], directions: { right: { idle: { frames: [{ x: 0, y: 0, w: 10, h: 10, ox: 100, oy: 100 }] } }, left: { idle: { frames: [{ x: 0, y: 0, w: 10, h: 10, ox: 100, oy: 100 }] } } } };
const draw = (atlas, scale) => { const log = {}; const c = { save() {}, restore() {}, drawImage() {}, get imageSmoothingEnabled() { return log.smooth; }, set imageSmoothingEnabled(v) { log.smooth = v; }, set imageSmoothingQuality(v) { log.q = v; } }; drawFightFrame(c, { img: {}, meta, ...atlas }, "idle", 0, 1, scale); return log; };

test("HD sheets are smoothed at every scale: adults above 1:1, kids below it, and 1:1", () => {
  for (const s of [1.3, 0.8, 1, 0.71]) assert.deepEqual(draw({ smooth: true }, s), { smooth: true, q: "high" });
});

test("pixel-art sheets (Ares, Pixel-mode copies) stay nearest-neighbour even when upscaled", () => {
  assert.equal(draw({ smooth: false }, 1.4).smooth, false);
  assert.equal(draw({}, 1.4).smooth, false);
});

test("baked chibi sheets (index.json heights.baked) load nearest-neighbour; every other sheet stays smoothed", async () => {
  const { loadAll } = await import("./_atlasNode.js"); const { index, fa } = await loadAll();
  for (const id of index.chars) assert.equal(fa.fightAtlas(id).smooth, !index.heights.baked.includes(id), id);
  for (const id of index.heights.baked) assert.equal(draw({ smooth: fa.fightAtlas(id).smooth }, 1.39).smooth, false, id);
});
