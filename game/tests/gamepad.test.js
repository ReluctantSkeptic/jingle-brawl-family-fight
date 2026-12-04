import assert from "node:assert/strict";
import { test } from "node:test";
import { readPad, PadTracker, Seats, BTN, FIGHT_BUTTONS, MAX_PLAYERS, padSource, seatPid, versusLineup } from "../src/gamepad.js";
import { Game, BODY_HALF, GROUND } from "../src/game.js";

// Fake Gamepad API objects: pad(0, { buttons: [BTN.A], x: -1 })
function pad(index, { buttons = [], axes = [0, 0, 0, 0], id = "Xbox Wireless Controller (STANDARD GAMEPAD)", mapping = "standard", x, y } = {}) {
  const ax = axes.slice(); if (x !== undefined) ax[0] = x; if (y !== undefined) ax[1] = y;
  return { index, id, mapping, connected: true, axes: ax, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: buttons.includes(i), value: buttons.includes(i) ? 1 : 0 })) };
}

test("standard pad maps to the arcade fight buttons (SF layout: punches on top, kicks below)", () => {
  assert.equal(FIGHT_BUTTONS[BTN.X], "lp");
  assert.equal(FIGHT_BUTTONS[BTN.Y], "hp");
  assert.equal(FIGHT_BUTTONS[BTN.A], "lk");
  assert.equal(FIGHT_BUTTONS[BTN.B], "hk");
  assert.equal(FIGHT_BUTTONS[BTN.RB], "sp");
  assert.equal(FIGHT_BUTTONS[BTN.RT], "sp");
  assert.equal(FIGHT_BUTTONS[BTN.LB], "jump");
  assert.equal(FIGHT_BUTTONS[BTN.START], undefined, "START pauses, it is not an attack");
});

test("stick and d-pad both move; opposite directions cancel; stick has a dead zone", () => {
  assert.equal(readPad(pad(0, { x: -0.9 })).l, true);
  assert.equal(readPad(pad(0, { x: -0.3 })).l, false, "dead zone");
  assert.equal(readPad(pad(0, { buttons: [BTN.RIGHT] })).r, true);
  assert.equal(readPad(pad(0, { buttons: [BTN.UP] })).up, true);
  assert.equal(readPad(pad(0, { y: -0.95 })).up, true);
  const both = readPad(pad(0, { buttons: [BTN.LEFT, BTN.RIGHT] }));
  assert.equal(both.l || both.r, false);
  // generic pad: d-pad on axes 6/7
  const generic = readPad({ index: 1, id: "USB Gamepad", mapping: "", axes: [0, 0, 0, 0, 0, 0, 1, 0], buttons: [] });
  assert.equal(generic.r, true);
  // button given as plain value
  assert.equal(readPad({ index: 2, axes: [], buttons: [{ pressed: false, value: 0.8 }] }).buttons[0], true);
});

test("tracker reports hotplug and button edges, and repeats held menu directions", () => {
  const t = new PadTracker({ delay: 0.3, rate: 0.1 });
  let ev = t.poll([pad(0, { buttons: [BTN.A] })], 0);
  assert.deepEqual(ev.map((e) => e.type), ["connect", "down"], "first sighting with A held is a connect + press (join request)");
  assert.equal(ev[1].button, BTN.A);
  assert.deepEqual(t.poll([pad(0, { buttons: [BTN.A] })], 0.016), [], "held is not a new press");
  ev = t.poll([pad(0)], 0.03);
  assert.deepEqual(ev.map((e) => e.type), ["up"]);
  ev = t.poll([pad(0, { buttons: [BTN.DOWN] })], 1);
  assert.deepEqual(ev.filter((e) => e.type === "nav").map((e) => e.dir), ["down"]);
  assert.equal(t.poll([pad(0, { buttons: [BTN.DOWN] })], 1.2).filter((e) => e.type === "nav").length, 0, "no repeat before the delay");
  assert.equal(t.poll([pad(0, { buttons: [BTN.DOWN] })], 1.31).filter((e) => e.type === "nav").length, 1, "auto-repeat");
  ev = t.poll([null, pad(1, { buttons: [BTN.START] })], 2);
  assert.deepEqual(ev.map((e) => e.type + e.index).sort(), ["connect1", "disconnect0", "down1"], "unplug pad 0, plug pad 1");
  // Chrome keeps the slot but flips connected=false
  ev = t.poll([{ ...pad(1), connected: false }], 3);
  assert.deepEqual(ev.map((e) => e.type), ["disconnect"]);
  // same index, different device = unplug + plug
  t.poll([pad(2)], 4);
  ev = t.poll([pad(2, { id: "DualSense Wireless Controller" })], 5);
  assert.deepEqual(ev.map((e) => e.type), ["disconnect", "connect"]);
});

test("four players max: a fifth pad cannot join", () => {
  const s = new Seats();
  assert.equal(MAX_PLAYERS, 4);
  for (let i = 0; i < 4; i++) assert.equal(s.join(padSource(i)), i);
  assert.equal(s.full, true);
  assert.equal(s.join(padSource(4)), -1, "5th pad refused");
  assert.equal(s.join("kb"), -1, "keyboard refused too when 4 pads hold the seats");
  assert.equal(s.count, 4);
  assert.equal(s.join(padSource(2)), 2, "re-joining an existing pad keeps its seat");
});

test("hotplug: leaving frees a seat (players stay 1P..nP) and a new pad can take it", () => {
  const s = new Seats();
  ["kb", padSource(0), padSource(1), padSource(2)].forEach((x) => s.join(x));
  assert.equal(s.leave(padSource(0)), 1);
  assert.deepEqual(s.list.map((x) => x.source), ["kb", "pad:1", "pad:2"]);
  assert.equal(s.join(padSource(5)), 3, "the newly plugged pad becomes 4P");
  assert.equal(s.setConnected("pad:1", false), true);
  assert.equal(s.at(1).connected, false);
  assert.equal(s.leave("nobody"), -1);
});

test("a pad takes over the untouched keyboard placeholder as 1P; a used keyboard keeps its seat", () => {
  const s = new Seats();
  s.join("kb", { soft: true });
  assert.equal(s.join(padSource(0)), 0, "pad replaces the soft keyboard seat");
  assert.deepEqual(s.list.map((x) => x.source), ["pad:0"]);
  const t = new Seats();
  t.join("kb", { soft: true }); t.join("kb");
  assert.equal(t.join(padSource(0)), 1, "keyboard was used, pad becomes 2P");
});

test("versus lineup: 1P+3P Candy Cane vs 2P+4P Evergreen, 3 players get a CPU partner", () => {
  assert.deepEqual(versusLineup(["yuriy", "faya"]).map((l) => [l.pid, l.team]), [["human", 0], ["p2", 1]]);
  const three = versusLineup(["yuriy", "faya", "matt"]);
  assert.deepEqual(three.map((l) => [l.pid, l.team, !!l.cpu]), [["human", 0, false], ["p2", 1, false], ["p3", 0, false], ["cpu", 1, true]]);
  assert.deepEqual(versusLineup(["a", "b", "c", "d", "e"]).map((l) => l.pid), ["human", "p2", "p3", "p4"], "never more than 4");
  assert.equal(seatPid(0), "human");
});

test("four local fighters all keep body spacing (no walking through) and still land hits", () => {
  const g = new Game({ getContext: () => ({}) }, {});
  g.startRound(versusLineup(["yuriy", "faya", "matt", "abby"]).map((l) => ({ ...l, name: l.pid })));
  g.phase = "fight";
  assert.equal(g.fighters.length, 4, "no training snowman added");
  assert.deepEqual(g.fighters.map((f) => f.team).sort(), [0, 0, 1, 1]);
  // Everyone walks to the middle and keeps pushing.
  const xs = { human: 700, p3: 820, p2: 1220, p4: 1100 };
  for (const f of g.fighters) { f.x = xs[f.pid]; f.inv = 9; }
  g.setInput("human", { r: true }); g.setInput("p3", { r: true });
  g.setInput("p2", { l: true }); g.setInput("p4", { l: true });
  let closest = Infinity;
  for (let i = 0; i < 150; i++) {
    g.step(1 / 60);
    const live = g.fighters.filter((f) => f.y >= GROUND - 1).map((f) => f.x).sort((a, b) => a - b);
    for (let k = 1; k < live.length; k++) closest = Math.min(closest, live[k] - live[k - 1]);
  }
  assert.ok(closest >= 2 * BODY_HALF - 1, `closest pair ${closest}`);
  const order = g.fighters.slice().sort((a, b) => a.x - b.x).map((f) => f.pid);
  assert.deepEqual(order, ["human", "p3", "p4", "p2"], "nobody passed through anybody");
  // 3P (Candy Cane) jabs 4P (Evergreen) from the push distance.
  for (const f of g.fighters) { g.setInput(f.pid, {}); f.inv = 0; }
  const p3 = g.get("p3"), p4 = g.get("p4");
  p3.face = 1; p4.x = p3.x + 2 * BODY_HALF;
  g.attack("p3", "lp");
  for (let i = 0; i < 40 && p4.hp === 100; i++) g.step(1 / 60);
  assert.ok(p4.hp < 100, "the jab connects at 108 px");
  assert.equal(g.get("human").hp, 100, "no friendly fire on 1P");
});

test("with four on the floor a fighter can still jump over the crowd and land clear", () => {
  const g = new Game({ getContext: () => ({}) }, {});
  g.startRound(versusLineup(["yuriy", "faya", "matt", "abby"]).map((l) => ({ ...l, name: l.pid })));
  g.phase = "fight";
  const xs = { human: 600, p2: 800, p3: 1000, p4: 1300 };
  for (const f of g.fighters) { f.x = xs[f.pid]; f.inv = 9; }
  for (let i = 0; i < 5; i++) g.step(1 / 60);
  const a = g.get("human"), b = g.get("p2");
  g.setInput("human", { r: true }); g.jump("human");
  for (let i = 0; i < 36; i++) g.step(1 / 60);
  g.setInput("human", {});
  for (let i = 0; i < 60; i++) g.step(1 / 60);
  assert.ok(a.x > b.x, `jumped over p2: ${a.x} vs ${b.x}`);
  assert.equal(a.y, GROUND);
  const xsNow = g.fighters.map((f) => f.x).sort((p, q) => p - q);
  for (let k = 1; k < xsNow.length; k++) assert.ok(xsNow[k] - xsNow[k - 1] >= 2 * BODY_HALF - 1, `eased apart after landing: ${xsNow.join(",")}`);
});
