import test from "node:test";
import assert from "node:assert/strict";
import { shieldPad, resolveShieldPadIndex, fixShieldButtons } from "../src/shieldPad.js";
import { readPad, BTN } from "../src/gamepad.js";

const XID = "Xbox One Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02e0)";
const pad = (index, down = [], id = XID) => ({ index, id, connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })) });

test("wrapper events map to the pad's rank among controllers", () => {
  const pads = [pad(0), pad(1)];
  assert.equal(resolveShieldPadIndex({ device: 12, rank: 1, order: [7, 12] }, pads), 1);
  assert.equal(resolveShieldPadIndex({ device: 7, rank: 0, order: [7, 12] }, pads), 0);
});

test("a single connected pad always receives the wrapper event", () => {
  assert.equal(resolveShieldPadIndex({ device: 12, rank: 1, order: [7, 12] }, [null, pad(1)]), 1);
});

test("Shield wrapper unscrambles X/Y and drops mislabeled Select/Start for 045e:02e0", () => {
  globalThis.ShieldBridge = {};
  try {
    shieldPad.active = true;
    // Chromium 2016 table: left face (BUTTON_X) -> buttons[3]; top face (BUTTON_Y) -> buttons[4]; RB -> buttons[9]; LB -> buttons[8]
    let s = readPad(pad(0, [3]));
    assert.equal(s.buttons[BTN.X], true, "left face = X slot (jab)");
    assert.equal(!!s.buttons[BTN.Y], false);
    s = readPad(pad(0, [4]));
    assert.equal(s.buttons[BTN.Y], true, "top face = Y slot (big punch)");
    assert.equal(!!s.buttons[BTN.LB], false, "top face no longer fires special");
    s = readPad(pad(0, [9, 8]));
    assert.equal(!!s.buttons[BTN.START], false, "RB can no longer pause");
    assert.equal(!!s.buttons[BTN.BACK], false);
    s = readPad(pad(0, [0, 1, 12]));
    assert.equal(s.buttons[BTN.A], true); assert.equal(s.buttons[BTN.B], true); assert.equal(s.buttons[BTN.UP], true);
    // other pads untouched
    s = readPad(pad(0, [3], "8BitDo SN30 Pro (Vendor: 2dc8 Product: 6101)"));
    assert.equal(s.buttons[3], true); assert.equal(!!s.buttons[2], false);
  } finally { delete globalThis.ShieldBridge; shieldPad.active = false; }
});

test("outside the Shield wrapper nothing is remapped", () => {
  shieldPad.active = false;
  const b = fixShieldButtons({ id: XID }, [false, false, false, true, true, false, false, false, true, true]);
  assert.equal(b[3], true); assert.equal(b[4], true); assert.equal(b[9], true);
});

test("__jbPadEvent delivers special/pause with a resolved index", () => {
  const seen = [];
  // listeners are registered by screens; call the handler directly
  const before = shieldPad.log.length;
  globalThis.__jbPadEvent({ type: "special", device: 5, down: true, rank: 0, order: [5] });
  globalThis.__jbPadEvent({ type: "special", device: 5, down: false, rank: 0, order: [5] });
  assert.equal(shieldPad.log.length, before + 2);
  assert.equal(shieldPad.active, true);
  assert.equal(shieldPad.specialDown.size, 0);
  shieldPad.active = false;
  void seen;
});
