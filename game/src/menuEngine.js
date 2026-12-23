// Unified stack-based console menu engine for every Jingle Brawl screen and modal.
//
// Guarantees:
//   1. Exclusive top-of-stack ownership: when a modal (e.g. Tournament Quit Step 1 or 2) is
//      pushed on top of a menu, ALL directional, Confirm, Back, and pointer input goes ONLY to
//      that top modal until it pops. Background menus are marked inert and never receive clicks.
//   2. Single source of truth for selection & highlight: at every moment, at most ONE item on
//      the active top-of-stack menu carries .is-selected; every other item is strictly NOT
//      highlighted (no competing :focus vs .is-hot vs .is-sel desync).
//   3. Simple, consistent controls everywhere:
//        - Up/Down move between rows; Left/Right move across buttons in a row.
//        - For 2-button prompts (mode: "toggle"), BOTH Left/Right AND Up/Down toggle cleanly.
//        - ONE Confirm activates ONLY the currently selected item on the top menu.
//        - ONE Back runs the top menu's onBack handler.
//   4. Single deduplicated input gate across W3C Gamepad API, Android TV native keys, keyboard,
//      and pointer (zero synthetic KeyboardEvent redispatch, movement-gated hover, hard lock on
//      route navigation).

import { BTN } from "./gamepad.js";
import {
  NAV_KEYS, CONFIRM_KEYS, BACK_KEYS,
  stepRows, stepToggle, createInputGate, padEchoHeld,
} from "./consoleNav.js";

function isVisibleItem(el) {
  if (!el) return false;
  if (el.hidden || el.disabled) return false;
  if (typeof el.closest === "function" && el.closest("[hidden]")) return false;
  // In real browsers, offsetParent === null means display:none (except fixed elements).
  if (typeof window !== "undefined" && el.offsetParent === null && typeof getComputedStyle === "function") {
    try { if (getComputedStyle(el).position !== "fixed") return false; } catch {}
  }
  return true;
}

function replayBump(el) {
  if (!el || !el.classList) return;
  el.classList.remove("is-bump");
  if (typeof el.offsetWidth === "number") void el.offsetWidth;
  el.classList.add("is-bump");
}

function resolveRows(menu) {
  const raw = typeof menu.getRows === "function" ? menu.getRows() : (menu.rows || []);
  return raw
    .map((row) => (Array.isArray(row) ? row : [row]).filter(isVisibleItem))
    .filter((row) => row.length > 0);
}

function flatItems(menu) {
  return resolveRows(menu).flat();
}

export function createMenuStack({ gate = createInputGate(), onSound = null, navigator: navObj } = {}) {
  const stack = [];
  let lastMouseX = null;
  let lastMouseY = null;

  function setClass(el, cls, on) {
    if (!el || !el.classList) return;
    el.classList.toggle(cls, !!on);
  }

  function clearHighlights(menu) {
    if (!menu) return;
    const items = menu._allKnown || new Set();
    for (const el of flatItems(menu)) items.add(el);
    for (const el of items) {
      setClass(el, "is-selected", false);
      setClass(el, "is-sel", false);
      if (el?.setAttribute) el.setAttribute("aria-selected", "false");
    }
  }

  function syncInert() {
    const active = stack[stack.length - 1] || null;
    const activeContainer = active?.container || null;
    for (let i = 0; i < stack.length; i++) {
      const c = stack[i].container;
      if (!c || c === activeContainer) continue;
      try { c.inert = i < stack.length - 1; } catch {}
    }
    if (activeContainer) {
      try { activeContainer.inert = false; } catch {}
    }
  }

  function paintActive({ animate = false, focus = true } = {}) {
    const active = stack[stack.length - 1] || null;
    // Clear highlights on all lower layers first.
    for (let i = 0; i < stack.length - 1; i++) clearHighlights(stack[i]);
    if (!active) { syncInert(); return null; }

    const items = flatItems(active);
    for (const el of items) active._allKnown.add(el);

    if (!items.includes(active.selected)) {
      const init = typeof active.initial === "function" ? active.initial(items) : active.initial;
      active.selected = items.includes(init) ? init : (items[0] || null);
    }

    for (const el of active._allKnown) {
      const on = el === active.selected;
      setClass(el, "is-selected", on);
      setClass(el, "is-sel", on);
      if (el?.setAttribute) el.setAttribute("aria-selected", on ? "true" : "false");
    }

    syncInert();

    const sel = active.selected;
    if (sel) {
      if (animate) replayBump(sel);
      if (focus && active.syncFocus !== false && typeof sel.focus === "function") {
        const doc = sel.ownerDocument || (typeof document !== "undefined" ? document : null);
        if (!doc || doc.activeElement !== sel) {
          try { sel.focus({ preventScroll: true }); } catch {}
        }
      }
    }
    return sel;
  }

  function makeEntry(spec) {
    return {
      ...spec,
      selected: null,
      memory: {},
      _allKnown: new Set(),
    };
  }

  function push(spec, { lock = true, silent = false } = {}) {
    const entry = makeEntry(spec);
    stack.push(entry);
    if (lock) gate.lockForScreenChange();
    const sel = paintActive({ animate: false, focus: !silent });
    if (sel && entry.onSelect) entry.onSelect(sel, null, { source: "init", silent });
    return entry;
  }

  function replace(spec, { lock = true, silent = false } = {}) {
    const prev = stack.pop();
    if (prev) {
      clearHighlights(prev);
      if (prev.container) { try { prev.container.inert = false; } catch {} }
    }
    return push(spec, { lock, silent });
  }

  function pop({ lock = true } = {}) {
    const removed = stack.pop();
    if (removed) {
      clearHighlights(removed);
      if (removed.container) { try { removed.container.inert = false; } catch {} }
    }
    if (lock) gate.lockForScreenChange();
    const sel = paintActive({ animate: false, focus: true });
    const active = stack[stack.length - 1] || null;
    if (active && sel && active.onSelect) active.onSelect(sel, null, { source: "restore", silent: true });
    return removed || null;
  }

  function clear({ lock = false } = {}) {
    while (stack.length) {
      const m = stack.pop();
      clearHighlights(m);
      if (m.container) { try { m.container.inert = false; } catch {} }
    }
    if (lock) gate.lockForScreenChange();
  }

  function top() {
    return stack[stack.length - 1] || null;
  }

  function select(el, { source = "program", animate = true, sound = false, focus = true } = {}) {
    const active = top();
    if (!active) return false;
    const items = flatItems(active);
    if (!items.includes(el)) return false;
    const prev = active.selected;
    if (prev === el && el.classList?.contains("is-selected")) {
      if (focus && active.syncFocus !== false && typeof el.focus === "function") {
        try { el.focus({ preventScroll: true }); } catch {}
      }
      return false;
    }
    active.selected = el;
    paintActive({ animate, focus });
    if (sound && onSound) onSound("focus");
    if (active.onSelect) active.onSelect(el, prev, { source });
    return true;
  }

  function move(dir, { source = "native" } = {}) {
    const active = top();
    if (!active || gate.isNavigationLocked()) return false;
    const rows = resolveRows(active);
    if (!rows.length) return false;
    const flat = rows.flat();
    let cur = active.selected;
    if (!flat.includes(cur)) {
      return select(flat[0], { source, animate: true, sound: true });
    }
    let next = cur;
    if (active.mode === "toggle") {
      next = stepToggle(rows, cur, dir);
    } else if (active.mode === "vertical") {
      if (dir !== "up" && dir !== "down") return false;
      next = stepRows(rows, cur, dir, active.memory);
    } else {
      next = stepRows(rows, cur, dir, active.memory);
    }
    if (!next || next === cur) return false;
    return select(next, { source, animate: true, sound: true });
  }

  function confirm({ source = "native" } = {}) {
    const active = top();
    if (!active || gate.isNavigationLocked()) return false;
    const items = flatItems(active);
    if (!items.length) return false;
    if (!items.includes(active.selected)) paintActive({ animate: false, focus: true });
    const el = active.selected;
    if (!el) return false;
    if (active.onConfirm) {
      active.onConfirm(el, { source });
      return true;
    }
    if (typeof el.click === "function") {
      el.click();
      return true;
    }
    return false;
  }

  function back({ source = "native" } = {}) {
    const active = top();
    if (!active || gate.isNavigationLocked()) return false;
    if (active.onBack) {
      active.onBack({ source });
      return true;
    }
    return false;
  }

  function isTextInput(el) {
    if (!el) return false;
    const tag = (el.tagName || "").toUpperCase();
    return tag === "INPUT" || tag === "TEXTAREA";
  }

  // Handle real keyboard / Android TV native keydown events.
  // Returns true if the event was consumed by the active menu.
  function handleKeyDown(ev) {
    const active = top();
    if (!active) return false;
    const k = ev.key;
    const dir = NAV_KEYS[k];
    const isConfirm = CONFIRM_KEYS.has(k);
    const isBack = BACK_KEYS.has(k);
    if (!dir && !isConfirm && !isBack) return false;

    // Allow Left/Right inside a focused text input (e.g. Join room code) when opted in.
    if (dir && (dir === "l" || dir === "r") && active.allowTextInputArrows && isTextInput(active.selected)) {
      return false;
    }
    // Allow typing Space/Backspace inside a focused text input (e.g. Join room code) except Escape.
    if (active.allowTextInputArrows && isTextInput(active.selected) && (k === "Backspace" || k === " ")) {
      return false;
    }

    if (gate.isNavigationLocked()) { ev.preventDefault?.(); return true; }

    // Drop Android TV native key echo when the same physical gamepad input is held.
    if (padEchoHeld(k, navObj)) { ev.preventDefault?.(); return true; }
    if (gate.nativeKey(ev, { source: "native" })) { ev.preventDefault?.(); return true; }

    ev.preventDefault?.();
    if (dir) { move(dir, { source: "native" }); return true; }
    if (isConfirm) { confirm({ source: "native" }); return true; }
    if (isBack) { back({ source: "native" }); return true; }
    return false;
  }

  function handleKeyUp(ev) {
    if (CONFIRM_KEYS.has(ev.key)) gate.noteConfirmRelease();
  }

  // Handle W3C Gamepad API events from PadTracker.poll() directly — zero synthetic KeyboardEvents.
  // Returns true if the event was consumed by the active menu.
  function handlePadEvent(e) {
    if (e.type !== "disconnect") gate.notePadActivity();
    if (e.type === "up" && (e.button === BTN.A || e.button === BTN.START)) {
      gate.noteConfirmRelease();
      return false;
    }
    const active = top();
    if (!active) return false;
    if (gate.isNavigationLocked()) return true;

    if (e.type === "nav") {
      if (gate.padAction("nav:" + e.dir)) return true;
      move(e.dir, { source: "pad" });
      return true;
    }
    if (e.type === "down" && (e.button === BTN.A || e.button === BTN.START)) {
      if (gate.padAction("confirm")) return true;
      confirm({ source: "pad" });
      return true;
    }
    if (e.type === "down" && (e.button === BTN.B || e.button === BTN.BACK)) {
      if (gate.padAction("back")) return true;
      back({ source: "pad" });
      return true;
    }
    return false;
  }

  // Find which item in the ACTIVE top-of-stack menu contains target (or null).
  function findActiveItem(target) {
    const active = top();
    if (!active || !target) return null;
    const items = flatItems(active);
    for (const el of items) {
      if (el === target || (typeof el.contains === "function" && el.contains(target))) return el;
    }
    return null;
  }

  // Bind delegated pointer hover + click on a root element.
  // Hover ONLY updates selection when the mouse actually moves (prevents stationary cursor from
  // hijacking controller nav when buttons shift underneath it).
  // Click ONLY activates items belonging to the active top-of-stack menu.
  function bindPointer(root) {
    if (!root || typeof root.addEventListener !== "function") return () => {};

    const onPointerMove = (e) => {
      if (e.pointerType !== "mouse" || gate.isNavigationLocked()) return;
      if (lastMouseX === e.clientX && lastMouseY === e.clientY) return;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      const item = findActiveItem(e.target);
      if (item) select(item, { source: "pointer", animate: true, sound: true, focus: true });
    };

    const onClick = (e) => {
      const active = top();
      if (!active) return;
      if (gate.isNavigationLocked()) { e.preventDefault?.(); e.stopPropagation?.(); return; }
      const item = findActiveItem(e.target);
      if (!item) return;
      // Sync selection to the clicked item first, then run onConfirm if provided.
      if (active.selected !== item) {
        select(item, { source: "pointer", animate: false, sound: false, focus: true });
      }
      if (active.onConfirm) {
        e.preventDefault?.();
        e.stopPropagation?.();
        active.onConfirm(item, { source: "pointer", event: e });
      }
    };

    root.addEventListener("pointermove", onPointerMove, { passive: true });
    root.addEventListener("click", onClick);
    return () => {
      root.removeEventListener("pointermove", onPointerMove);
      root.removeEventListener("click", onClick);
    };
  }

  return {
    gate,
    push,
    replace,
    pop,
    clear,
    top,
    size: () => stack.length,
    isOpen: (id) => stack.some((m) => m.id === id),
    getSelected: () => top()?.selected || null,
    refresh: (opts) => paintActive(opts),
    select,
    move,
    confirm,
    back,
    handleKeyDown,
    handleKeyUp,
    handlePadEvent,
    bindPointer,
    lockNavigation: () => gate.lockNavigation(),
    unlockNavigation: () => gate.unlockNavigation(),
  };
}
