import { fixShieldButtons } from "./shieldPad.js";
// Gamepads plugged into the computer that shows Arcade (HTML5 Gamepad API).
// Pure helpers (no DOM), so node tests can drive them with fake pads.
//
// Browsers only reveal a pad after one of its buttons is pressed, so nothing
// here needs a connect event: every poll reads navigator.getGamepads() and a
// pad that shows up with a button down is a join request.

export const MAX_PLAYERS = 4;
export const STICK = 0.5;

// "standard" mapping indices (Xbox names; PlayStation in comments).
export const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15, HOME: 16 };
const NAMES = Object.fromEntries(Object.entries(BTN).map(([k, v]) => [v, k]));

// Street Fighter layout on the face buttons, same shape as the keyboard:
// punches on top (X/Square = Jab, Y/Triangle = Big Punch),
// kicks below (A/Cross = Kick, B/Circle = Big Kick), Special on RB/R1 or RT/R2,
// Jump on up (stick or d-pad) or LB/L1 / LT/L2.
export const FIGHT_BUTTONS = { [BTN.X]: "lp", [BTN.Y]: "hp", [BTN.A]: "lk", [BTN.B]: "hk", [BTN.RB]: "sp", [BTN.RT]: "sp", [BTN.LB]: "sp", [BTN.LT]: "sp" };   // hotfix: all four shoulders/triggers = SPECIAL
export const PAD_LEGEND = [["X", "JAB"], ["Y", "BIG PUNCH"], ["A", "KICK"], ["B", "BIG KICK"], ["LB RB LT RT", "SPECIAL"], ["▲", "JUMP"], ["▼", "CROUCH"], ["START", "PAUSE"]];   // polish 2p: the same move names on every screen
export const PAD_HELP = "X/□ JAB · Y/△ BIG PUNCH · A/✕ KICK · B/○ BIG KICK · LB/L1 RB/R1 LT/L2 RT/R2 SPECIAL · ▲ JUMP · ▼ CROUCH · START PAUSE";

const pressed = (b) => !!b && (typeof b === "object" ? b.pressed || b.value > 0.5 : b > 0.5);

// L2/R2 sometimes reach the page only as analog axes (value 0..1 at rest 0, or -1..1 at rest -1).
// On a "standard" pad the triggers are always buttons 6/7. On a non-standard pad, triggers are
// checked at axes 4/5 only when that axis was seen resting at -1, so a stick is never mistaken
// for a trigger.
const triggerRest = new Map();   // pad index -> { axisIndex: rest }
function applyTriggerAxes(gp, buttons) {
  if (gp.mapping === "standard") return;
  const ax = gp.axes || [];
  if ((gp.buttons || []).length > BTN.RT) return;   // triggers already reported as buttons
  if (ax.length < 8) return;
  let rest = triggerRest.get(gp.index);
  if (!rest) { rest = {}; triggerRest.set(gp.index, rest); }
  for (const [axis, btn] of [[4, BTN.LT], [5, BTN.RT]]) {
    const v = ax[axis];
    if (typeof v !== "number") continue;
    // Only trust an axis that was seen resting at -1 (a stick never rests there).
    if (v <= -0.9) rest[axis] = -1;
    if (rest[axis] === -1 && (v + 1) / 2 > 0.5) buttons[btn] = true;
  }
}

// Android key codes for the four shoulders/triggers, if a WebView delivers them as key events.
export const SHOULDER_KEYCODES = new Set([102, 103, 104, 105]);   // BUTTON_L1, R1, L2, R2
export const isShoulderKey = (ev) => SHOULDER_KEYCODES.has(ev?.keyCode) || /^(ButtonL1|ButtonR1|ButtonL2|ButtonR2)$/.test(ev?.code || "");

// One pad -> plain state: buttons[] booleans plus merged stick + d-pad directions.
export function readPad(gp) {
  const buttons = Array.from(gp.buttons || [], pressed);
  fixShieldButtons(gp, buttons);   // Shield wrapper: undo Chromium's 045e:02e0 X/Y scramble, drop mislabeled Select/Start
  applyTriggerAxes(gp, buttons);
  const ax = gp.axes || [];
  let x = ax[0] || 0, y = ax[1] || 0;
  // Generic (non-standard) pads often report the d-pad on axes 6/7 instead of buttons 12-15.
  if (gp.mapping !== "standard" && ax.length >= 8) { if (Math.abs(ax[6]) > STICK) x = ax[6]; if (Math.abs(ax[7]) > STICK) y = ax[7]; }
  const dir = {
    l: !!buttons[BTN.LEFT] || x < -STICK,
    r: !!buttons[BTN.RIGHT] || x > STICK,
    up: !!buttons[BTN.UP] || y < -STICK,
    down: !!buttons[BTN.DOWN] || y > STICK,
  };
  if (dir.l && dir.r) dir.l = dir.r = false;
  return { index: gp.index, id: gp.id || "Gamepad", buttons, ...dir };
}

// Edge detector over every connected pad. poll() returns events:
//   { type: "connect" | "disconnect", index, id }
//   { type: "down" | "up", index, button: <index>, name: "A" | ... }
//   { type: "dir", index, dir: "l" | "r" | "up" | "down", down: bool }
//   { type: "nav", index, dir }   (menu direction with auto-repeat)
export class PadTracker {
  constructor({ delay = 0.35, rate = 0.11 } = {}) { this.prev = new Map(); this.delay = delay; this.rate = rate; }
  state(index) { return this.prev.get(index)?.s || null; }
  get indices() { return [...this.prev.keys()]; }
  poll(list, now = 0) {
    const out = [];
    const seen = new Set();
    for (const gp of list || []) {
      if (!gp || gp.connected === false) continue;
      const s = readPad(gp); seen.add(s.index);
      let p = this.prev.get(s.index);
      if (p && p.s.id !== s.id) { out.push({ type: "disconnect", index: s.index, id: p.s.id }); this.prev.delete(s.index); p = null; }
      if (!p) { out.push({ type: "connect", index: s.index, id: s.id }); p = { s: { buttons: [], l: false, r: false, up: false, down: false }, rep: {} }; }
      s.buttons.forEach((b, i) => { if (b !== !!p.s.buttons[i]) out.push({ type: b ? "down" : "up", index: s.index, button: i, name: NAMES[i] || "B" + i }); });
      for (const d of ["l", "r", "up", "down"]) {
        if (s[d] !== p.s[d]) {
          out.push({ type: "dir", index: s.index, dir: d, down: s[d] });
          if (s[d]) { out.push({ type: "nav", index: s.index, dir: d }); p.rep[d] = now + this.delay; } else delete p.rep[d];
        } else if (s[d] && p.rep[d] !== undefined && now >= p.rep[d]) {
          out.push({ type: "nav", index: s.index, dir: d }); p.rep[d] = now + this.rate;
        }
      }
      this.prev.set(s.index, { s, rep: p.rep });
    }
    for (const [index, p] of [...this.prev]) if (!seen.has(index)) { this.prev.delete(index); out.push({ type: "disconnect", index, id: p.s.id }); }
    return out;
  }
}

export const padSource = (index) => "pad:" + index;
export const isPad = (source) => typeof source === "string" && source.startsWith("pad:");

// Up to MAX_PLAYERS entries: human seats (keyboard / one per pad) plus CPU fighters.
// Seat 0 is 1P. Every entry picks a team (0 Candy Cane, 1 Evergreen). A "soft" seat
// is the keyboard placeholder the screen starts with; the first pad to join takes it
// over if the keyboard has not been used, so a pads-only couch never waits on it.
export class Seats {
  constructor(max = MAX_PLAYERS) { this.max = max; this.list = []; this.cpus = []; }
  get count() { return this.list.length; }
  get total() { return this.list.length + this.cpus.length; }
  get full() { return this.total >= this.max; }
  // The team with fewer entries; on a tie, `prefer` (default: alternate).
  defaultTeam(prefer) {
    const all = [...this.list, ...this.cpus];
    const n0 = all.filter((e) => e.team === 0).length, n1 = all.length - n0;
    return n0 < n1 ? 0 : n1 < n0 ? 1 : prefer ?? all.length % 2;
  }
  // CPU fighters. A new CPU lands on the smaller team (a tie goes to `prefer`).
  addCpu(char, prefer) {
    if (this.full) return -1;
    this.cpus.push({ char, team: this.defaultTeam(prefer) });
    return this.cpus.length - 1;
  }
  removeCpu() { return this.cpus.pop() || null; }
  flipCpu() { const c = this.cpus.at(-1); if (!c) return false; c.team = 1 - c.team; return true; }
  clearCpus() { this.cpus = []; }
  setTeam(source, team) { const s = this.list[this.indexOf(source)]; if (!s) return false; s.team = team === 1 ? 1 : 0; return true; }
  at(i) { return this.list[i] || null; }
  indexOf(source) { return this.list.findIndex((s) => s.source === source); }
  has(source) { return this.indexOf(source) >= 0; }
  // Stable player numbers: a seat gets the lowest free port (1P-4P) when it joins and
  // keeps it until that person leaves. Other seats never renumber (a Smash-style port).
  freePort() { for (let p = 1; p <= this.max; p++) if (!this.list.some((s) => s.port === p)) return p; return 0; }
  // Returns the seat index (the list stays in port order), or -1 when all seats are taken.
  join(source, { soft = false } = {}) {
    const have = this.indexOf(source);
    if (have >= 0) { if (!soft) this.list[have].soft = false; return have; }
    const softAt = this.list.findIndex((s) => s.soft);
    if (!soft && isPad(source) && softAt >= 0 && this.list.length === 1) {
      this.list[softAt] = { source, soft: false, connected: true, team: this.list[softAt].team, port: this.list[softAt].port };
      return softAt;
    }
    if (this.full && !soft && this.cpus.length) this.cpus.pop(); // a person takes a CPU's place
    if (this.full) return -1;
    const port = this.freePort(), team = this.defaultTeam();
    const at = this.list.findIndex((s) => s.port > port);
    const seat = { source, soft, connected: true, team, port };
    if (at < 0) { this.list.push(seat); return this.list.length - 1; }
    this.list.splice(at, 0, seat);
    return at;
  }
  // A pad that lost its seat (new index after a reconnect, or a replacement pad) takes
  // over the first seat whose controller is gone. Returns that seat index, or -1.
  claim(source) {
    if (this.has(source)) return -1;
    const i = this.list.findIndex((s) => !s.connected && !s.soft);
    if (i < 0) return -1;
    this.list[i].source = source; this.list[i].connected = true;
    return i;
  }
  // Only a deliberate leave frees a port; the others keep their numbers.
  leave(source) {
    const i = this.indexOf(source);
    if (i < 0) return -1;
    this.list.splice(i, 1);
    return i;
  }
  setConnected(source, on) { const s = this.list[this.indexOf(source)]; if (s) s.connected = on; return !!s; }
  clear() { this.list = []; this.cpus = []; }
}

// Port (index 0 = 1P) -> fighter pid. 1P keeps "human" (the 1P ladder, tests and HUD use it).
export const seatPid = (i) => (i === 0 ? "human" : "p" + (i + 1));
// Player colours (cursor, strip, tag over the fighter): 1P red, 2P blue, 3P green, 4P orange.
export const PORT_COLORS = ["#ff2e48", "#2e8bff", "#23b45a", "#e8961a"];
export const cpuPid = (k) => (k === 0 ? "cpu" : "cpu" + (k + 1));
// Local versus lineup from humans [{char, team, port, seat}] and CPUs [{char, team}].
// A human's pid and tag follow their port, not their place in the list.
export function buildLineup(humans, cpus = []) {
  const out = humans.slice(0, MAX_PLAYERS).map((h, i) => ({ seat: h.seat ?? i, port: h.port ?? i + 1, pid: seatPid((h.port ?? i + 1) - 1), char: h.char, team: h.team }));
  cpus.slice(0, MAX_PLAYERS - out.length).forEach((c, k) => out.push({ seat: -1, pid: cpuPid(k), char: c.char, team: c.team, cpu: true }));
  return out;
}
// A match needs a fighter on each team.
export const teamsReady = (entries) => entries.some((e) => e.team === 0) && entries.some((e) => e.team === 1);
export const TEAM_SHORT = ["CANDY", "GREEN"];

// ----------------------------------------------------------------------------------------------
// Printed face-button letters: X-Input (Xbox layout) vs Nintendo-labelled pads (8BitDo SN30 Pro).
//
// The W3C "standard" mapping and Android are POSITIONAL:
//   buttons[0] = BOTTOM face button, buttons[1] = RIGHT face button.
// Menus use buttons[0] as Confirm and buttons[1] as Back.
//
//   Xbox-labelled pad (Xbox layout): bottom = "A", right = "B"
//        -> Confirm = A (green), Back = B (red).
//   8BitDo SN30 Pro (Nintendo letters printed on the plastic): bottom = "B", right = "A".
//     * D-Input / Android mode (Start + B, id "8BitDo SN30 Pro", Vendor 2dc8 Product 6101/6001):
//       Android's key layout Vendor_2dc8_Product_6101.kl (AOSP, 2020) deliberately swaps the
//       label-ordered HID buttons so they become positional: the bottom button (printed B) sends
//       KEYCODE_BUTTON_A -> buttons[0], the right button (printed A) sends KEYCODE_BUTTON_B -> buttons[1].
//     * X-Input mode (Start + X): the pad pretends to be an Xbox controller (045e), and Xbox is
//       positional too: bottom (printed B) -> buttons[0], right (printed A) -> buttons[1].
//     * Switch mode (Start + Y): presents as a Switch Pro Controller; Android/Chrome standard mapping
//       is positional as well.
//   So on an SN30 Pro, in EVERY mode, Confirm (buttons[0]) is the button printed "B" and Back
//   (buttons[1]) is the button printed "A". The prompts therefore show  B = Confirm, A = Back
//   whenever a Nintendo-labelled pad is detected, and A = Confirm, B = Back for Xbox pads.
//
// Caveat: in X-Input mode over Bluetooth the SN30 Pro reports itself as an Xbox controller
// (045e:02e0 "Xbox One Wireless Controller"), which cannot be told apart from a real Xbox pad by id.
// For that case the layout follows the last Nintendo-labelled pad seen on this device, and defaults
// to the SN30 Pro (Nintendo letters) inside the Shield TV app.
export const NINTENDO_LABEL_ID = /8bitdo|sn30|sf30|pro 2|2dc8|nintendo|057e|pro controller|joy-?con/i;
export const XBOX_LABEL_ID = /xbox|x-box|xinput|045e/i;

const LAYOUT_KEY = "jb.padLabelLayout";

// "nintendo" | "xbox" | null (unknown id)
export function padLabelLayoutForId(id) {
  const s = String(id || "");
  if (NINTENDO_LABEL_ID.test(s)) return "nintendo";
  if (XBOX_LABEL_ID.test(s)) return "xbox";
  return null;
}

function storedLayout() { try { return globalThis.localStorage?.getItem(LAYOUT_KEY) || null; } catch { return null; } }
function storeLayout(v) { try { globalThis.localStorage?.setItem(LAYOUT_KEY, v); } catch {} }

function shieldApp() {
  try { if (globalThis.ShieldBridge) return true; } catch {}
  const ua = String(globalThis.navigator?.userAgent || "");
  return /Android/i.test(ua) && /\bTV\b|SHIELD|BRAVIA|AFT[A-Z]|GoogleTV/i.test(ua);
}

// Layout for the prompts. pads = navigator.getGamepads() list (optional).
export function detectPadLayout(pads, { shield = shieldApp(), stored = storedLayout() } = {}) {
  const ids = Array.from(pads || []).filter((p) => p && p.connected !== false).map((p) => p.id || "");
  const kinds = ids.map(padLabelLayoutForId);
  if (kinds.includes("nintendo")) { if (stored !== "nintendo") storeLayout("nintendo"); return "nintendo"; }
  if (kinds.includes("xbox")) {
    // Ambiguous: a real Xbox pad, or an SN30 Pro in X-Input mode spoofing one.
    if (stored === "nintendo" || shield) return "nintendo";
    return "xbox";
  }
  if (stored === "nintendo" || stored === "xbox") return stored;
  return shield ? "nintendo" : "xbox";
}

export function getPadLayout() {
  let pads = [];
  try { pads = globalThis.navigator?.getGamepads ? Array.from(globalThis.navigator.getGamepads()) : []; } catch {}
  return detectPadLayout(pads);
}
// Back-compat alias.
export const getPadInputStyle = getPadLayout;

// Prompt letters for the two menu actions under a layout.
export function menuButtonLetters() {
  // Hotfix (X-Input, swapped A/B caps): the bottom button is labeled A = OK, the right button B = Back.
  return { confirm: "A", back: "B" };
}
