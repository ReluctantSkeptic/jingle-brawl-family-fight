import assert from "node:assert/strict";
import { test } from "node:test";
import { drawFightFrame } from "../src/fightAtlas.js";

const meta = { pivot: [128, 203], directions: { right: { idle: { frames: [{ x: 0, y: 0, w: 10, h: 10, ox: 100, oy: 100 }] } }, left: { idle: { frames: [{ x: 0, y: 0, w: 10, h: 10, ox: 100, oy: 100 }] } } } };
const draw = (atlas, scale) => { const log = {}; const c = { save() {}, restore() {}, drawImage() {}, get imageSmoothingEnabled() { return log.smooth; }, set imageSmoothingEnabled(v) { log.smooth = v; }, set imageSmoothingQuality(v) { log.q = v; } }; drawFightFrame(c, { img: {}, meta, ...atlas }, "idle", 0, 1, scale); return log; };

test("HD sheets drawn above 1:1 (adults) are smoothed; at or below 1:1 (kids) stay nearest-neighbour", () => {
  assert.deepEqual(draw({ smooth: true }, 1.3), { smooth: true, q: "high" });
  assert.equal(draw({ smooth: true }, 0.8).smooth, false);
  assert.equal(draw({ smooth: true }, 1).smooth, false);
});

test("pixel-art sheets (Ares/Vasily, Pixel-mode copies) stay nearest-neighbour even when upscaled", () => {
  assert.equal(draw({ smooth: false }, 1.4).smooth, false);
  assert.equal(draw({}, 1.4).smooth, false);
});
