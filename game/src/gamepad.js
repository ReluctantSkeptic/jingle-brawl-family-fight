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
export const FIGHT_BUTTONS = { [BTN.X]: "lp", [BTN.Y]: "hp", [BTN.A]: "lk", [BTN.B]: "hk", [BTN.RB]: "sp", [BTN.RT]: "sp", [BTN.LB]: "jump", [BTN.LT]: "jump" };
export const PAD_LEGEND = [["X", "JAB"], ["Y", "BIG P"], ["A", "KICK"], ["B", "BIG K"], ["RB", "SP"], ["LB ▲", "JUMP"], ["START", "PAUSE"]];
export const PAD_HELP = "X/□ JAB · Y/△ BIG PUNCH · A/✕ KICK · B/○ BIG KICK · RB/R1 SPECIAL · ▲ or LB/L1 JUMP · START PAUSE";

const pressed = (b) => !!b && (typeof b === "object" ? b.pressed || b.value > 0.5 : b > 0.5);

// One pad -> plain state: buttons[] booleans plus merged stick + d-pad directions.
export function readPad(gp) {
  const buttons = Array.from(gp.buttons || [], pressed);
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

// Up to MAX_PLAYERS local seats. Seat 0 is 1P. A "soft" seat is the keyboard
// placeholder the screen starts with; the first pad to join takes it over if
// the keyboard has not been used, so a pads-only couch never waits on it.
export class Seats {
  constructor(max = MAX_PLAYERS) { this.max = max; this.list = []; }
  get count() { return this.list.length; }
  get full() { return this.list.length >= this.max; }
  at(i) { return this.list[i] || null; }
  indexOf(source) { return this.list.findIndex((s) => s.source === source); }
  has(source) { return this.indexOf(source) >= 0; }
  // Returns the seat index, or -1 when all seats are taken.
  join(source, { soft = false } = {}) {
    const have = this.indexOf(source);
    if (have >= 0) { if (!soft) this.list[have].soft = false; return have; }
    const softAt = this.list.findIndex((s) => s.soft);
    if (!soft && isPad(source) && softAt >= 0 && this.list.length === 1) {
      this.list[softAt] = { source, soft: false, connected: true };
      return softAt;
    }
    if (this.full) return -1;
    this.list.push({ source, soft, connected: true });
    return this.list.length - 1;
  }
  // Leaving closes the gap, so the remaining players stay 1P..nP.
  leave(source) {
    const i = this.indexOf(source);
    if (i < 0) return -1;
    this.list.splice(i, 1);
    return i;
  }
  setConnected(source, on) { const s = this.list[this.indexOf(source)]; if (s) s.connected = on; return !!s; }
  clear() { this.list = []; }
}

// Seat -> fighter: 1P keeps pid "human" (the 1P ladder, tests and HUD use it).
export const seatPid = (i) => (i === 0 ? "human" : "p" + (i + 1));
export const seatTeam = (i) => i % 2; // 1P+3P Candy Cane, 2P+4P Evergreen
// Local versus lineup. Three players get a CPU on Evergreen so it is 2 v 2.
export function versusLineup(picks) {
  const out = picks.slice(0, MAX_PLAYERS).map((char, i) => ({ seat: i, pid: seatPid(i), char, team: seatTeam(i) }));
  if (out.length === 3) out.push({ seat: -1, pid: "cpu", char: null, team: 1, cpu: true });
  return out;
}
