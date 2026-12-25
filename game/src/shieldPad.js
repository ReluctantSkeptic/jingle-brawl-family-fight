// Shield TV wrapper -> page controller bridge.
//
// On the NVIDIA Shield the 8BitDo SN30 Pro pads (X-Input) identify as Xbox One S Bluetooth
// (045e:02e0). Chromium's Android Gamepad API maps that id with its "Xbox One S 2016 firmware"
// table, so in the page:
//   BUTTON_L1 (LB)  -> buttons[8] Select
//   BUTTON_R1 (RB)  -> buttons[9] Start   (paused the fight)
//   BUTTON_X (left) -> buttons[3] Y
//   BUTTON_Y (top)  -> buttons[4] LB
//   THUMBL/THUMBR (digital LT/RT) -> dropped
//   BUTTON_A / BUTTON_B -> buttons[0] / [1] (correct), d-pad hat -> 12-15 (correct)
// The wrapper's MainActivity.dispatchKeyEvent now consumes L1/R1/L2/R2/THUMBL/THUMBR and
// START/MENU from controllers and calls window.__jbPadEvent({type:'special'|'pause', device, down, rank, ...}).
// Face buttons and d-pad stay on the Gamepad API (so a pad still gets "activated" by its first
// face-button press); the scrambled X/Y are unscrambled here.

export const shieldPad = {
  active: false,          // set once the wrapper has delivered an event
  specialDown: new Set(), // pad indices whose shoulder/trigger is held (wrapper side)
  log: [],
};

const listeners = new Set();
export function onShieldPad(fn) { listeners.add(fn); return () => listeners.delete(fn); }

// TV remote Back (wrapper -> window.__jbRemoteBack()). The mounted screen registers a handler that
// returns "exit" only when Back should leave the app (title / main menu), otherwise "handled".
let remoteBackHandler = null;
export function setRemoteBackHandler(fn) { remoteBackHandler = fn; }
export function runRemoteBack() {
  shieldPad.active = true;
  if (typeof remoteBackHandler !== "function") return "none";
  try { return remoteBackHandler() === "exit" ? "exit" : "handled"; } catch (err) { console.error(err); return "handled"; }
}
// Once the wrapper has spoken, it owns controller Start: the Gamepad API copy of Start (which can
// arrive a frame later, or mislabeled) must not toggle the pause menu straight back closed.
export function shieldOwnsStart() { return shieldPad.active || isShieldWrapper(); }

export function isShieldWrapper() {
  try { return !!globalThis.ShieldBridge; } catch { return false; }
}

const XBOX_2016_ID = /vendor:\s*045e\s*product:\s*02e0/i;

// pads: navigator.getGamepads() snapshot. Returns the Gamepad API index for a wrapper event.
export function resolveShieldPadIndex(ev, pads) {
  const list = Array.from(pads || []).filter((p) => p && p.connected !== false);
  const order = Array.isArray(ev?.order) ? ev.order : [];
  const rank = Number.isInteger(ev?.rank) ? ev.rank : order.indexOf(ev?.device);
  if (rank >= 0 && list.some((p) => p.index === rank)) return rank;
  if (list.length === 1) return list[0].index;
  if (rank >= 0 && rank < 4) return rank;
  return list[0]?.index ?? 0;
}

// Undo Chromium's 045e:02e0 face-button scramble and silence the mislabeled Select/Start slots.
// buttons: boolean array from readPad. Only in the Shield wrapper, only for 045e:02e0 pads.
export function fixShieldButtons(gp, buttons) {
  if (!isShieldWrapper() && !shieldPad.active) return buttons;
  if (!XBOX_2016_ID.test(String(gp?.id || ""))) return buttons;
  const left = !!buttons[3];    // physical left face button (printed Y) arrived as Y
  const top = !!buttons[4];     // physical top face button (printed X) arrived as LB
  buttons[2] = left;            // -> X slot = jab
  buttons[3] = top;             // -> Y slot = big punch
  buttons[4] = false;
  buttons[5] = false;
  buttons[8] = false;           // LB arrives here as Select
  buttons[9] = false;           // RB arrives here as Start (pause)
  return buttons;
}

function install() {
  const g = globalThis;
  if (g.__jbPadEventInstalled) return;
  g.__jbPadEventInstalled = true;
  g.__jbRemoteBack = () => runRemoteBack();
  g.__jbPadEvent = (ev) => {
    if (!ev || typeof ev !== "object") return false;
    shieldPad.active = true;
    let pads = [];
    try { pads = g.navigator?.getGamepads ? Array.from(g.navigator.getGamepads()) : []; } catch {}
    const index = resolveShieldPadIndex(ev, pads);
    const down = ev.down !== false;
    if (ev.type === "special") { if (down) shieldPad.specialDown.add(index); else shieldPad.specialDown.delete(index); }
    shieldPad.log.push({ ...ev, index, t: Date.now() });
    if (shieldPad.log.length > 40) shieldPad.log.shift();
    const e = { type: ev.type, down, index, device: ev.device, source: ev.source };
    for (const fn of listeners) { try { fn(e); } catch (err) { console.error(err); } }
    return true;
  };
}
install();
