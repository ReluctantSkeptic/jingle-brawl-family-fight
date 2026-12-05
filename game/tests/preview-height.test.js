import test from "node:test"; import assert from "node:assert/strict";
import { previewHeightFactor, PREVIEW_TALLEST_SCALE } from "../src/fightAtlas.js";
test("menu previews keep the in-game height ranking, tallest fills the slot, feet shared baseline", () => {
  assert.equal(previewHeightFactor({ height: PREVIEW_TALLEST_SCALE }), 1);
  assert.equal(previewHeightFactor({ height: 2 }), 1);
  assert.ok(Math.abs(previewHeightFactor({ height: 0.568 }) - 0.568 / 1.11) < 1e-9);
  assert.ok(previewHeightFactor({ height: 0.568 }) < previewHeightFactor({ height: 0.816 }) && previewHeightFactor({ height: 0.816 }) < previewHeightFactor({ height: 1.04 }));
  assert.equal(previewHeightFactor({}), 1 / PREVIEW_TALLEST_SCALE);
});

test("menu previews of the real sheets keep the height ladder (baked or draw-scaled): shortest kid about half of Roman", async () => {
  const { readFile } = await import("node:fs/promises"); const { loadAll } = await import("./_atlasNode.js"); const { index, fa } = await loadAll();
  const menu = {};
  for (const id of index.chars) {
    const a = fa.fightAtlas(id), hs = a.meta.directions.right.idle.frames.map((f) => a.meta.pivot[1] + 1 - f.oy).sort((x, y) => x - y);
    menu[id] = hs[hs.length >> 1] * previewHeightFactor(a);
  }
  const h = index.heights, ids = index.chars.slice().sort((a, b) => h.pct[a] - h.pct[b]);
  for (let i = 1; i < ids.length; i++) if (h.pct[ids[i]] > h.pct[ids[i - 1]]) assert.ok(menu[ids[i]] > menu[ids[i - 1]], `${ids[i]} taller than ${ids[i - 1]} in menus`);
  const r = Math.min(...Object.values(menu)) / menu.roman; assert.ok(r > 0.46 && r < 0.54, `shortest ${r.toFixed(3)} of Roman`);
});
