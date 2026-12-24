// One input mode for every bottom key-hint bar: 'gamepad' | 'touch' | 'keyboard'.
//   gamepad  - any gamepad is connected, or running inside the Shield Android TV APK
//   touch    - no gamepad and a touch-primary device (phones / tablets)
//   keyboard - desktop PC with no gamepad
// Pure detection (env injectable) so node tests can drive it.
import { getPadLayout } from "./gamepad.js";

export function connectedPadCount(nav = globalThis.navigator) {
  try {
    if (!nav?.getGamepads) return 0;
    return Array.from(nav.getGamepads()).filter((g) => g && g.connected !== false).length;
  } catch {
    return 0;
  }
}

export function isShieldApp(win = globalThis, nav = win?.navigator) {
  try { if (win?.ShieldBridge) return true; } catch {}
  const ua = String(nav?.userAgent || "");
  return /Android/i.test(ua) && /\bTV\b|SHIELD|BRAVIA|AFT[A-Z]|GoogleTV/i.test(ua);
}

function mq(win, q) {
  try { return !!win?.matchMedia?.(q).matches; } catch { return false; }
}

export function isTouchPrimary(win = globalThis, nav = win?.navigator) {
  const coarse = mq(win, "(pointer: coarse)");
  const fine = mq(win, "(pointer: fine)");
  if (coarse && !fine) return true;
  const ua = String(nav?.userAgent || "");
  const mobile = /Android|iPhone|iPad|iPod|Mobile|Tablet/i.test(ua) || (/Macintosh/i.test(ua) && (nav?.maxTouchPoints || 0) > 1);
  return mobile && mq(win, "(hover: none)") && !fine;
}

export function detectInputHintMode({ win = globalThis, nav = win?.navigator, padCount = null } = {}) {
  const pads = padCount ?? connectedPadCount(nav);
  if (pads > 0 || isShieldApp(win, nav)) return "gamepad";
  if (isTouchPrimary(win, nav)) return "touch";
  return "keyboard";
}

export function getInputHintMode() {
  return detectInputHintMode();
}

// Resolve positional face-button tokens (OK/BK, SOUTH/EAST/WEST/NORTH, or Xbox-named A/B/X/Y)
// to the printed face-button letter for the active controller layout:
//   xbox:     SOUTH/OK/A -> A, EAST/BK/B -> B, WEST/X -> X, NORTH/Y -> Y
//   nintendo: SOUTH/OK/A -> B, EAST/BK/B -> A, WEST/X -> Y, NORTH/Y -> X
// Non-face labels (D-PAD, LB, RB, START, etc.) are returned unchanged.
const PAD_FACE_LABELS = {
  xbox: { OK: "A", BK: "B", SOUTH: "A", EAST: "B", WEST: "X", NORTH: "Y", A: "A", B: "B", X: "X", Y: "Y" },
  nintendo: { OK: "A", BK: "B", SOUTH: "A", EAST: "B", WEST: "Y", NORTH: "X", A: "A", B: "B", X: "Y", Y: "X" },   // hotfix: A/B caps swapped to Xbox positions
};

export function resolvePadLabel(label, layout) {
  const k = String(label || "").toUpperCase();
  const style = (layout ?? getPadLayout()) === "nintendo" ? "nintendo" : "xbox";
  return PAD_FACE_LABELS[style][k] ?? label;
}

// Calls fn(mode) now and whenever the mode may change: gamepad connect/disconnect
// events, pointer-type media changes, and a light poll (browsers only reveal a
// pad after a button press, so events alone are not enough).
export function watchInputHintMode(fn, { interval = 500 } = {}) {
  let last = null;
  const check = () => {
    // The pad's printed-letter layout (Xbox vs 8BitDo SN30 Pro) is part of the key, so hints
    // redraw when a controller connects or switches between X-Input and D-Input.
    const m = getInputHintMode();
    const k = m + ":" + getPadLayout();
    if (k !== last) { last = k; fn(m); }
  };
  check();
  if (typeof addEventListener === "function") {
    addEventListener("gamepadconnected", check);
    addEventListener("gamepaddisconnected", check);
    try {
      for (const q of ["(pointer: coarse)", "(pointer: fine)"]) matchMedia(q).addEventListener?.("change", check);
    } catch {}
  }
  const timer = setInterval(check, interval);
  return { check, stop: () => clearInterval(timer) };
}
