import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";

test("FGDF-39: featured select previews draw the in-game duel sheet at fighterScale, not the 96x104 hatch atlas", () => {
  const hatch = readFileSync(new URL("../src/hatch.js", import.meta.url), "utf8");
  assert.match(hatch, /preloadFightAtlas/);
  assert.match(hatch, /fighterScale\(at\) \* density/);
  assert.match(hatch, /feat-duel/);
  assert.match(hatch, /startActionCycle/);
  assert.doesNotMatch(hatch, /slot\.innerHTML = actionSprHtml/);
  const css = readFileSync(new URL("../src/picker-portraits.css", import.meta.url), "utf8");
  assert.match(css, /feat-duel/);
  assert.match(css, /image-rendering: auto !important/);
});

test("FGDF-39: grid portraits declare the 480x640 source, not the old 96x104 hatch cell", () => {
  const app = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
  assert.match(app, /width="480" height="640"/);
  assert.doesNotMatch(app, /tile-portrait" src="\$\{portraitUrl\(c\.id\)}" width="96" height="104"/);
});
test("FGDF-51: every select tile and HUD face is a 3D-style portrait, never a pixel bust", () => {
  const roster = readFileSync(new URL("../src/roster.js", import.meta.url), "utf8");
  const ids = [...roster.matchAll(/^  ([a-z_]+): C\(/gm)].map((m) => m[1]);
  assert.ok(ids.length >= 20, "roster ids");
  const MIN_PICKER = 8000;  // the FGDF-44 pixel busts were ~2 KB; 3D tiles are 20 KB and up
  const MIN_FACE = 5000;
  for (const id of ids) {
    const picker = new URL(`../public/img/picker/${id}.webp`, import.meta.url);
    const face = new URL(`../public/img/faces/${id}.webp`, import.meta.url);
    assert.equal(existsSync(picker), true, `${id}: picker portrait`);
    assert.equal(existsSync(face), true, `${id}: HUD face`);
    const pz = statSync(picker).size, fz = statSync(face).size;
    assert.ok(pz > MIN_PICKER, `${id} picker is a 3D portrait (${pz} bytes), not a pixel bust`);
    assert.ok(fz > MIN_FACE, `${id} HUD face is a 3D portrait (${fz} bytes), not a pixel bust`);
  }
});
