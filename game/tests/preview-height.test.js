import test from "node:test"; import assert from "node:assert/strict";
import { previewHeightFactor, PREVIEW_TALLEST_SCALE } from "../src/fightAtlas.js";
test("menu previews keep the in-game height ranking, tallest fills the slot, feet shared baseline", () => {
  assert.equal(previewHeightFactor({ height: PREVIEW_TALLEST_SCALE }), 1);
  assert.equal(previewHeightFactor({ height: 2 }), 1);
  assert.ok(Math.abs(previewHeightFactor({ height: 0.568 }) - 0.568 / 1.11) < 1e-9);
  assert.ok(previewHeightFactor({ height: 0.568 }) < previewHeightFactor({ height: 0.816 }) && previewHeightFactor({ height: 0.816 }) < previewHeightFactor({ height: 1.04 }));
  assert.equal(previewHeightFactor({}), 1 / PREVIEW_TALLEST_SCALE);
});
