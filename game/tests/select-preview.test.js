import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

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
