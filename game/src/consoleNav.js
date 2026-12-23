// Console-style menu navigation shared by every menu screen (Home, Standings, Family Battle,
// Tournament, Arcade). Pure helpers, no DOM, so node tests can drive them.
//
// Rules (one video-game-console style everywhere):
//   * Up/Down move vertically, Left/Right move horizontally (no wrap-around at edges).
//   * 2-button toggle modals (e.g. [NO, YES]): ANY direction (Left/Right OR Up/Down) moves
//     cleanly between the buttons so players can never get stuck.
//   * One Confirm (bottom/primary pad button, Enter) and one Back (B, Escape / Android Back).
//   * A press that changes screen never also activates something on the next screen:
//     Confirm/Back are ignored for a short lock after every screen change and until the
//     button has been released (fresh press required).

// Step inside one row/column of 'len' items. Returns the new index (same index at an edge).
export function stepLinear(index, delta, len, { wrap = false } = {}) {
  if (len <= 0) return -1;
  const i = index < 0 ? 0 : index;
  let n = i + delta;
  if (wrap) n = (n + len) % len;
  else n = Math.max(0, Math.min(len - 1, n));
  return n;
}

// True 2D grid step. 'count' items laid out row-major in 'cols' columns; the last row may be short.
// Left/Right stay inside the row (no wrap to the next row). Up/Down stay inside the column; moving
// down into a short last row lands on its last item, and from a short last row Up goes straight up.
export function stepGrid(index, dir, cols, count) {
  if (count <= 0 || cols <= 0) return index;
  const i = Math.max(0, Math.min(count - 1, index));
  const row = Math.floor(i / cols), col = i % cols;
  const rows = Math.ceil(count / cols);
  const rowStart = row * cols, rowEnd = Math.min(count - 1, rowStart + cols - 1);
  if (dir === "l") return i > rowStart ? i - 1 : i;
  if (dir === "r") return i < rowEnd ? i + 1 : i;
  if (dir === "up") return row > 0 ? i - cols : i;
  if (dir === "down") {
    if (row >= rows - 1) return i;
    const below = i + cols;
    if (below < count) return below;
    return count - 1; // short last row: land on its last item
  }
  return i;
}

// Rows of focusable items -> move. 'rows' is an array of arrays; 'current' is the focused item.
// Left/Right move within the row; Up/Down move to the nearest row above/below, keeping the column
// (or the remembered column) and clamping to that row's length. No wrap.
export function stepRows(rows, current, dir, memory = {}) {
  const live = rows.map((r) => r.filter(Boolean)).filter((r) => r.length);
  let ri = live.findIndex((r) => r.includes(current));
  if (ri < 0) return live[0]?.[0] ?? null;
  const ci = live[ri].indexOf(current);
  if (dir === "l" || dir === "r") {
    memory.col = stepLinear(ci, dir === "l" ? -1 : 1, live[ri].length);
    return live[ri][memory.col];
  }
  if (dir === "up" || dir === "down") {
    const ni = ri + (dir === "up" ? -1 : 1);
    if (ni < 0 || ni >= live.length) return current;
    const want = Math.min(memory.col ?? ci, live[ni].length - 1);
    return live[ni][Math.max(0, want)];
  }
  return current;
}

// Toggle navigation for simple 1-row / 2-button prompts (e.g. [NO, YES]):
// Left or Up moves toward index 0; Right or Down moves toward the next item (no wrap).
// For 2 items, both horizontal and vertical directions move cleanly between NO and YES.
export function stepToggle(rows, current, dir) {
  const flat = rows.flat().filter(Boolean);
  if (!flat.length) return null;
  const i = flat.indexOf(current);
  if (i < 0) return flat[0];
  const delta = (dir === "r" || dir === "down") ? 1 : (dir === "l" || dir === "up") ? -1 : 0;
  if (!delta) return current;
  return flat[stepLinear(i, delta, flat.length)];
}

// Group visible elements into visual rows by their vertical centre (tolerance in px).
export function rowsByPosition(elements, tol = 24) {
  const items = elements.filter(Boolean).map((el) => {
    const r = el.getBoundingClientRect();
    return { el, cx: r.left + r.width / 2, cy: r.top + r.height / 2, ok: r.width > 0 && r.height > 0 };
  }).filter((x) => x.ok).sort((a, b) => a.cy - b.cy || a.cx - b.cx);
  const rows = [];
  for (const it of items) {
    const row = rows.find((r) => Math.abs(r.cy - it.cy) <= tol);
    if (row) row.items.push(it); else rows.push({ cy: it.cy, items: [it] });
  }
  return rows.map((r) => r.items.sort((a, b) => a.cx - b.cx).map((x) => x.el));
}

// ----------------------------------------------------------------------------------------------
// Input gate: kills double-fires (Android TV delivers a gamepad press BOTH as a native key event
// such as Enter / DPAD arrows AND through the W3C Gamepad API, which the game polls and turns into
// the same action) and stops a press that changed screens from clicking on the next screen.
export const NAV_KEYS = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "l", ArrowRight: "r" };
export const CONFIRM_KEYS = new Set(["Enter", " "]);
export const BACK_KEYS = new Set(["Escape", "Backspace", "BrowserBack", "GoBack"]);

export function createInputGate({ dupMs = 180, lockMs = 320, now = () => (globalThis.performance?.now?.() ?? Date.now()) } = {}) {
  let padSeenAt = -1e9;          // last time the Gamepad API reported any pad activity
  let lockUntil = -1e9;          // confirm/back locked until this time (after a screen change)
  let navLocked = false;         // hard lock while leaving the page (e.g. wipe -> /solo?arcade)
  let heldConfirm = false;       // confirm pressed and not yet released
  let confirmLockedUntilRelease = false;
  const lastAction = new Map();  // action -> { t, src }

  return {
    // Call for every Gamepad API event (connect/down/nav/dir).
    notePadActivity() { padSeenAt = now(); },
    padsActive(withinMs = 1500) { return now() - padSeenAt < withinMs; },
    // Screen/modal changed: ignore confirm/back briefly, and require confirm to be released first
    // if it is still held.
    lockForScreenChange() { lockUntil = now() + lockMs; if (heldConfirm) confirmLockedUntilRelease = true; },
    // Hard-lock all menu actions once page navigation has been triggered.
    lockNavigation() { navLocked = true; },
    unlockNavigation() { navLocked = false; },
    isNavigationLocked() { return navLocked; },
    noteConfirmRelease() { heldConfirm = false; confirmLockedUntilRelease = false; },
    // Should this native keyboard event be ignored?
    nativeKey(e, { source = "native" } = {}) {
      if (navLocked) return true;
      const k = e.key;
      const isConfirm = CONFIRM_KEYS.has(k), isBack = BACK_KEYS.has(k), dir = NAV_KEYS[k];
      if (!isConfirm && !isBack && !dir) return false;
      if ((isConfirm || isBack) && e.repeat) return true;
      const t = now();
      const action = dir ? "nav:" + dir : isConfirm ? "confirm" : "back";
      if ((isConfirm || isBack) && (t < lockUntil || confirmLockedUntilRelease)) return true;
      const prev = lastAction.get(action);
      // Same action from a different source within dupMs = the same physical press seen twice.
      if (prev && prev.src !== source && t - prev.t < dupMs) { lastAction.set(action, { t, src: prev.src }); return true; }
      // Same action, same source, impossibly fast (synthesised duplicates).
      if (prev && prev.src === source && t - prev.t < 40 && !e.repeat) return true;
      lastAction.set(action, { t, src: source });
      if (isConfirm) heldConfirm = true;
      return false;
    },
    // Should this Gamepad API menu action ("confirm" | "back" | "nav:up" ...) be ignored?
    // Pass { padId } when multiple controllers may press the same button simultaneously
    // (e.g. Tournament dual-ready) so per-controller 40ms debounce doesn't drop the second pad,
    // while still enforcing screen-change lock and cross-source (Android TV Enter) echo suppression.
    padAction(action, { padId } = {}) {
      if (navLocked) return true;
      const t = now();
      this.notePadActivity();
      const isBtn = action === "confirm" || action === "back";
      if (isBtn && (t < lockUntil || (action === "confirm" && confirmLockedUntilRelease))) return true;
      const prev = lastAction.get(action);
      if (prev && prev.src !== "pad" && t - prev.t < dupMs) return true;
      const debounceKey = padId != null ? `${action}:${padId}` : action;
      const prevSame = lastAction.get(debounceKey);
      if (prevSame && prevSame.src === "pad" && t - prevSame.t < 40 && !action.startsWith("nav:")) return true;
      lastAction.set(action, { t, src: "pad" });
      if (debounceKey !== action) lastAction.set(debounceKey, { t, src: "pad" });
      if (action === "confirm") heldConfirm = true;
      return false;
    },
  };
}

// Tag synthetic keyboard events if any legacy caller still uses them.
export function markPadKey(ev) { try { Object.defineProperty(ev, "fromPad", { value: true }); } catch { ev.fromPad = true; } return ev; }
export const isPadKey = (ev) => !!ev?.fromPad;

// Android TV turns a gamepad press into a native key too (A -> Enter/DPAD_CENTER, d-pad -> arrows).
// While the matching pad button / direction is physically held, that native key is only an echo.
export function padEchoHeld(key, nav = globalThis.navigator) {
  let pads = [];
  try { pads = nav?.getGamepads ? Array.from(nav.getGamepads()) : []; } catch { return false; }
  const on = (b) => !!b && (b.pressed || b.value > 0.5);
  for (const gp of pads) {
    if (!gp || gp.connected === false) continue;
    const b = gp.buttons || [], ax = gp.axes || [];
    const hatX = gp.mapping !== "standard" && ax.length >= 8 ? (ax[6] ?? 0) : 0;
    const hatY = gp.mapping !== "standard" && ax.length >= 8 ? (ax[7] ?? 0) : 0;
    if ((key === "Enter" || key === " ") && (on(b[0]) || on(b[9]))) return true;
    if ((key === "Escape" || key === "Backspace" || key === "BrowserBack" || key === "GoBack") && (on(b[1]) || on(b[8]))) return true;
    if (key === "ArrowLeft" && (on(b[14]) || (ax[0] ?? 0) < -0.5 || hatX < -0.5)) return true;
    if (key === "ArrowRight" && (on(b[15]) || (ax[0] ?? 0) > 0.5 || hatX > 0.5)) return true;
    if (key === "ArrowUp" && (on(b[12]) || (ax[1] ?? 0) < -0.5 || hatY < -0.5)) return true;
    if (key === "ArrowDown" && (on(b[13]) || (ax[1] ?? 0) > 0.5 || hatY > 0.5)) return true;
  }
  return false;
}
