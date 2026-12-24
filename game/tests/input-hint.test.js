import test from "node:test";
import assert from "node:assert/strict";
import { detectInputHintMode, isShieldApp, isTouchPrimary, resolvePadLabel } from "../src/inputHint.js";

const win = (queries = {}, extra = {}) => ({ matchMedia: (q) => ({ matches: !!queries[q] }), ...extra });
const nav = (ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120", pads = [], maxTouchPoints = 0) => ({ userAgent: ua, maxTouchPoints, getGamepads: () => pads });
const pad = { index: 0, connected: true };

test("desktop PC with no gamepad -> keyboard", () => {
  assert.equal(detectInputHintMode({ win: win({ "(pointer: fine)": true }), nav: nav() }), "keyboard");
});
test("any connected gamepad -> gamepad (even on a touch laptop)", () => {
  assert.equal(detectInputHintMode({ win: win({ "(pointer: fine)": true, "(pointer: coarse)": true }), nav: nav(undefined, [null, pad]) }), "gamepad");
});
test("Shield APK bridge -> gamepad", () => {
  assert.equal(detectInputHintMode({ win: win({}, { ShieldBridge: {} }), nav: nav("Mozilla/5.0 (Linux; Android 11) Chrome/120") }), "gamepad");
});
test("Android TV UA -> gamepad", () => {
  assert.ok(isShieldApp(win(), nav("Mozilla/5.0 (Linux; Android 9; SHIELD Android TV) AppleWebKit")));
  assert.ok(!isShieldApp(win(), nav("Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile")));
});
test("touch phone / tablet with no gamepad -> touch", () => {
  assert.equal(detectInputHintMode({ win: win({ "(pointer: coarse)": true, "(hover: none)": true }), nav: nav("Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile", [], 5) }), "touch");
  assert.ok(isTouchPrimary(win({ "(hover: none)": true }), nav("Mozilla/5.0 (Macintosh; Intel Mac OS X) Safari", [], 5)));
});
test("touch laptop with a mouse/trackpad -> keyboard", () => {
  assert.equal(detectInputHintMode({ win: win({ "(pointer: coarse)": true, "(pointer: fine)": true }), nav: nav("Mozilla/5.0 (Windows NT 10.0) Chrome/120", [], 10) }), "keyboard");
});
test("resolvePadLabel translates face buttons for Xbox and Nintendo layouts", () => {
  for (const [tok, expected] of [["OK", "A"], ["BK", "B"], ["SOUTH", "A"], ["EAST", "B"], ["WEST", "X"], ["NORTH", "Y"], ["A", "A"], ["B", "B"], ["X", "X"], ["Y", "Y"]]) {
    assert.equal(resolvePadLabel(tok, "xbox"), expected, `xbox ${tok}`);
  }
  for (const [tok, expected] of [["OK", "A"], ["BK", "B"], ["SOUTH", "A"], ["EAST", "B"], ["WEST", "Y"], ["NORTH", "X"], ["A", "A"], ["B", "B"], ["X", "Y"], ["Y", "X"]]) {
    assert.equal(resolvePadLabel(tok, "nintendo"), expected, `nintendo ${tok}`);
  }
  for (const other of ["D-PAD", "LB", "RB", "START"]) {
    assert.equal(resolvePadLabel(other, "xbox"), other);
    assert.equal(resolvePadLabel(other, "nintendo"), other);
  }
});
