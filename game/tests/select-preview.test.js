import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";

test("featured select previews draw the in-game duel sheet at fighterScale with crisp pixel scaling", () => {
  const hatch = readFileSync(new URL("../src/hatch.js", import.meta.url), "utf8");
  assert.match(hatch, /preloadFightAtlas/);
  assert.match(hatch, /fighterScale\(at\) \* density/);
  assert.match(hatch, /feat-duel/);
  assert.match(hatch, /startActionCycle/);
  assert.doesNotMatch(hatch, /slot\.innerHTML = actionSprHtml/);
  const css = readFileSync(new URL("../src/picker-portraits.css", import.meta.url), "utf8");
  assert.match(css, /feat-duel/);
  assert.match(css, /image-rendering: pixelated !important/);
});

test("grid portraits declare the 480x640 source, not the old 96x104 hatch cell", () => {
  const app = readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
  assert.match(app, /width="480" height="640"/);
  assert.doesNotMatch(app, /tile-portrait" src="\$\{portraitUrl\(c\.id\)}" width="96" height="104"/);
});

test("every select tile, HUD face, and victory portrait uses the new pixel-art character style", () => {
  const roster = readFileSync(new URL("../src/roster.js", import.meta.url), "utf8");
  const ids = [...roster.matchAll(/^  ([a-z_]+): C\(/gm)].map((m) => m[1]);
  assert.ok(ids.length >= 20, "roster ids");
  for (const id of ids) {
    const picker = new URL(`../public/img/picker/${id}.webp`, import.meta.url);
    const face = new URL(`../public/img/faces/${id}.webp`, import.meta.url);
    const win = new URL(`../public/img/win/${id}.webp`, import.meta.url);
    const duel = new URL(`../public/img/duel/${id}.webp`, import.meta.url);
    assert.equal(existsSync(picker), true, `${id}: picker portrait`);
    assert.equal(existsSync(face), true, `${id}: HUD face`);
    assert.equal(existsSync(win), true, `${id}: win portrait`);
    assert.equal(existsSync(duel), true, `${id}: duel sprite sheet`);
    assert.ok(statSync(picker).size > 500, `${id} picker non-empty`);
    assert.ok(statSync(face).size > 500, `${id} face non-empty`);
    assert.ok(statSync(win).size > 500, `${id} win non-empty`);
  }
});
