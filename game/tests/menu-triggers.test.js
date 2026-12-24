import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { FIGHT_BUTTONS, BTN, isShoulderKey } from "../src/gamepad.js";

const read = (f) => fs.readFileSync(new URL("../src/" + f, import.meta.url), "utf8");

test("menus: shoulders/triggers never change the stage or cycle selections in character select", () => {
  const solo = read("solo.js");
  assert.doesNotMatch(solo, /stageDir/, "no shoulder stage-switch path for unassigned pads");
  assert.doesNotMatch(solo, /screen === 'select' && down && \(e\.button === BTN\.(RB|RT|LB|LT)/, "assigned pads: shoulders do not cycle the stage");
  const padMenu = solo.slice(solo.indexOf("function padMenu("), solo.indexOf("const SOLO_HINTS"));
  assert.doesNotMatch(padMenu, /cycleStage|BTN\.(LB|RB|LT|RT)/);
  assert.doesNotMatch(solo, /\["RB", "STAGE"/, "select hint no longer advertises RB = STAGE");
});

test("menus: shoulder keys (Android 102-105 / ButtonL1-R2) do nothing on the title attract or home menus", () => {
  const home = read("home.js");
  assert.match(home, /if \(stopDemo\) \{ e\.preventDefault\(\); if \(!isShoulderKey\(e\)\) endAttract/);
  assert.match(home, /!\[BTN\.LB, BTN\.RB, BTN\.LT, BTN\.RT\]\.includes\(e\.button\)\) endAttract/);
  for (const keyCode of [102, 103, 104, 105]) assert.equal(isShoulderKey({ keyCode }), true);
  const solo = read("solo.js");
  assert.match(solo, /if \(isShoulderKey\(ev\)\) \{[\s\S]*?screen === 'fight' && !paused[\s\S]*?return;/);
});

test("menu stacks only act on nav, A/START and B/BACK", () => {
  const me = read("menuEngine.js");
  const h = me.slice(me.indexOf("function handlePadEvent("), me.indexOf("function findActiveItem("));
  assert.doesNotMatch(h, /BTN\.(LB|RB|LT|RT|X|Y)/);
});

test("live fight: all four shoulders/triggers still fire SPECIAL", () => {
  for (const b of [BTN.LB, BTN.RB, BTN.LT, BTN.RT]) assert.equal(FIGHT_BUTTONS[b], "sp");
});
