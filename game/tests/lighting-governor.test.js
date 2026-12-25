import test from "node:test";
import assert from "node:assert/strict";
import { LightingEngine, isPerfProfile } from "../src/lightingFx.js";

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

test("isPerfProfile auto-enables on Shield TV and low-end Android, stays off on desktop, and respects overrides", () => {
  const shieldWin = { ShieldBridge: {}, navigator: { userAgent: "Mozilla/5.0 (Linux; Android 11; SHIELD Android TV)" } };
  const tvUaWin = { navigator: { userAgent: "Mozilla/5.0 (Linux; Android 11; SHIELD Android TV Build/RQ1A)" } };
  const lowEndWin = { navigator: { userAgent: "Mozilla/5.0 (Linux; Android 10; Pixel)", hardwareConcurrency: 4 } };
  const desktopWin = { navigator: { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0", hardwareConcurrency: 12 } };

  assert.equal(isPerfProfile(shieldWin), true, "ShieldBridge enables perf profile");
  assert.equal(isPerfProfile(tvUaWin), true, "Android TV UA enables perf profile");
  assert.equal(isPerfProfile(lowEndWin), true, "low-core Android enables perf profile");
  assert.equal(isPerfProfile(desktopWin), false, "desktop stays on full visual profile");

  // Overrides via __jbLightingQuality and localStorage.jb_lighting
  assert.equal(isPerfProfile({ ...shieldWin, __jbLightingQuality: "high" }), false, "__jbLightingQuality=high overrides Shield");
  assert.equal(isPerfProfile({ ...desktopWin, __jbLightingQuality: "off" }), true, "__jbLightingQuality=off forces perf profile");
  assert.equal(isPerfProfile({ ...shieldWin, localStorage: { getItem: (k) => (k === "jb_lighting" ? "medium" : null) } }), false, "localStorage=medium overrides Shield");
  assert.equal(isPerfProfile({ ...desktopWin, localStorage: { getItem: (k) => (k === "jb_lighting" ? "off" : null) } }), true, "localStorage=off forces perf profile");
});

test("LightingEngine in off quality does not auto-upgrade during smooth frames", () => {
  const L = new LightingEngine();
  L.quality = "off";
  let t = 1000;
  for (let i = 0; i < 200; i++) {
    t += 16.6;
    L.recordFrame(t, 2);
  }
  assert.equal(L.quality, "off");
  assert.equal(L.isOff(), true);
});
