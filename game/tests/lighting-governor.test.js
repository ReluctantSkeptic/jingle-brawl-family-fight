import test from "node:test";
import assert from "node:assert/strict";
import { LightingEngine } from "../src/lightingFx.js";

test("LightingEngine governor degrades on slow rAF interval even when renderMs is low", () => {
  const L = new LightingEngine();
  assert.equal(L.quality, "high");
  let t = 1000;
  // Simulate 40ms rAF intervals (25 fps) with modest 5ms JS render time
  for (let i = 0; i < 40; i++) {
    t += 40;
    L.recordFrame(t, 5);
  }
  assert.equal(L.quality, "low", "should degrade high -> medium -> low on sustained 40ms frames");
});

test("LightingEngine governor ignores tab-pause gaps (> 150ms) and recovers on smooth 60fps", () => {
  const L = new LightingEngine();
  L.quality = "low";
  L.emaRafMs = 16.6;
  L.emaMs = 4.0;
  let t = 1000;
  // Tab pause of 5000ms should not poison emaRafMs
  L.recordFrame(t, 4);
  t += 5000;
  L.recordFrame(t, 4);
  assert.ok(L.emaRafMs < 20, "pause gap ignored");
  // 200 smooth 16.6ms frames recover low -> medium -> high
  for (let i = 0; i < 200; i++) {
    t += 16.6;
    L.recordFrame(t, 4);
  }
  assert.equal(L.quality, "high");
});
