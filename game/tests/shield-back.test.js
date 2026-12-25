import test from "node:test";
import assert from "node:assert/strict";
import { shieldPad, runRemoteBack, setRemoteBackHandler, shieldOwnsStart } from "../src/shieldPad.js";

test("remote Back asks the mounted screen and relays exit only from title/main menu", () => {
  assert.equal(runRemoteBack(), "none", "no screen registered");
  const calls = [];
  setRemoteBackHandler(() => { calls.push("fight"); return "handled"; });
  assert.equal(globalThis.__jbRemoteBack(), "handled");
  setRemoteBackHandler(() => "exit");
  assert.equal(globalThis.__jbRemoteBack(), "exit");
  setRemoteBackHandler(() => { throw new Error("boom"); });
  assert.equal(globalThis.__jbRemoteBack(), "handled", "a failing handler never exits the app");
  assert.equal(calls.length, 1);
  setRemoteBackHandler(null);
});

test("wrapper pause events reach listeners even when the pad index cannot be matched", () => {
  // resolveShieldPadIndex falls back to 0 when nothing is connected; the screens must not need a seat.
  const before = shieldPad.log.length;
  globalThis.__jbPadEvent({ type: "pause", device: 99, down: true, rank: -1, order: [] });
  assert.equal(shieldPad.log.length, before + 1);
  assert.equal(shieldPad.log.at(-1).type, "pause");
  shieldPad.active = false;
});

test("the Shield wrapper owns controller Start", () => {
  shieldPad.active = false;
  delete globalThis.ShieldBridge;
  assert.equal(shieldOwnsStart(), false);
  globalThis.ShieldBridge = {};
  assert.equal(shieldOwnsStart(), true);
  delete globalThis.ShieldBridge;
});
