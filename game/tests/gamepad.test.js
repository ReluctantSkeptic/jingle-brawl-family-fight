import assert from "node:assert/strict";
import { test } from "node:test";
import { readPad, PadTracker, Seats, BTN, FIGHT_BUTTONS, MAX_PLAYERS, padSource, seatPid, cpuPid, buildLineup, teamsReady } from "../src/gamepad.js";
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
  assert.equal(FIGHT_BUTTONS[BTN.LB], "sp");
  assert.equal(FIGHT_BUTTONS[BTN.LT], "sp");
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

test("hotplug: nobody is renumbered. A port belongs to its player; a leaver frees only theirs", () => {
  const s = new Seats();
  ["kb", padSource(0), padSource(1), padSource(2)].forEach((x) => s.join(x));
  assert.deepEqual(s.list.map((x) => x.port), [1, 2, 3, 4]);
  assert.equal(s.leave(padSource(0)), 1);
  assert.deepEqual(s.list.map((x) => [x.source, x.port]), [["kb", 1], ["pad:1", 3], ["pad:2", 4]], "the others keep 1P, 3P, 4P");
  assert.equal(s.join(padSource(5)), 1, "the newly plugged pad takes the freed port 2P, in port order");
  assert.deepEqual(s.list.map((x) => x.port), [1, 2, 3, 4]);
  assert.equal(s.setConnected("pad:1", false), true);
  assert.equal(s.at(2).connected, false);
  assert.equal(s.leave("nobody"), -1);
});

test("an unplugged seat stays, and a pad with a new index takes it back (its port, team and fighter stay)", () => {
  const s = new Seats();
  [padSource(0), padSource(1), padSource(2)].forEach((x) => s.join(x));
  s.setTeam(padSource(1), 0);
  s.setConnected(padSource(1), false);
  assert.equal(s.count, 3, "the seat is not removed");
  assert.equal(s.claim(padSource(0)), -1, "a pad that already has a seat claims nothing");
  assert.equal(s.claim(padSource(7)), 1, "a new pad takes over the unplugged seat");
  assert.deepEqual(s.list.map((x) => [x.source, x.port, x.team, x.connected]), [["pad:0", 1, 0, true], ["pad:7", 2, 0, true], ["pad:2", 3, 0, true]]);
  assert.equal(s.claim(padSource(8)), -1, "nothing left to claim");
  const lineup = buildLineup(s.list.map((x, i) => ({ char: "c" + i, team: x.team, port: x.port, seat: i })));
  assert.deepEqual(lineup.map((l) => [l.pid, l.port]), [["human", 1], ["p2", 2], ["p3", 3]]);
});

test("a fighter's pid and tag follow its port even when a lower port is empty or sits out", () => {
  const lineup = buildLineup([{ char: "a", team: 0, port: 2, seat: 0 }, { char: "b", team: 1, port: 4, seat: 1 }]);
  assert.deepEqual(lineup.map((l) => [l.pid, l.port, l.seat]), [["p2", 2, 0], ["p4", 4, 1]]);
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

test("teams are chosen, not tied to the seat: new entries fill the smaller team", () => {
  const s = new Seats();
  s.join(padSource(0)); s.join(padSource(1)); s.join(padSource(2)); s.join(padSource(3));
  assert.deepEqual(s.list.map((x) => x.team), [0, 1, 0, 1], "default alternates Candy Cane / Evergreen");
  assert.equal(s.setTeam(padSource(1), 0), true);
  assert.deepEqual(s.list.map((x) => x.team), [0, 0, 0, 1]);
  assert.equal(s.setTeam("nobody", 1), false);
  assert.deepEqual(buildLineup(s.list.map((x, i) => ({ char: "c" + i, team: x.team }))).map((l) => [l.pid, l.team]), [["human", 0], ["p2", 0], ["p3", 0], ["p4", 1]]);
});

test("CPUs: add and remove, share the four slots, land on the smaller team", () => {
  const s = new Seats();
  s.join(padSource(0));
  assert.equal(s.addCpu("faya", 1), 0);
  assert.equal(s.cpus[0].team, 1, "1P (Candy Cane) alone: the CPU goes to Evergreen");
  assert.equal(s.addCpu("matt", 1), 1);
  assert.equal(s.cpus[1].team, 1, "tie (1 v 1) goes to the asker's opponent side");
  assert.equal(s.addCpu("abby", 0), 2);
  assert.equal(s.cpus[2].team, 0, "Candy Cane (1) is smaller than Evergreen (2)");
  assert.equal(s.full, true);
  assert.equal(s.total, 4);
  assert.equal(s.addCpu("x", 0), -1, "a 5th fighter is refused");
  assert.equal(s.join(padSource(1)), 1, "a person joining a full lobby replaces the newest CPU");
  assert.equal(s.count, 2); assert.equal(s.cpus.length, 2);
  assert.equal(s.join(padSource(2)), 2, "and again");
  assert.equal(s.join(padSource(3)), 3);
  assert.equal(s.count, 4); assert.equal(s.cpus.length, 0);
  assert.equal(s.join(padSource(4)), -1, "5th still refused");
  const t = new Seats(); t.addCpu("a", 1); t.addCpu("b", 1);
  assert.equal(t.removeCpu().char, "b");
  assert.equal(t.removeCpu().char, "a");
  assert.equal(t.removeCpu(), null, "nothing left to remove");
  t.addCpu("a", 1); const before = t.cpus[0].team;
  assert.equal(t.flipCpu(), true); assert.equal(t.cpus[0].team, 1 - before);
  t.clearCpus(); assert.equal(t.flipCpu(), false);
});

test("1-4 players, humans and CPUs mixed, always at most four fighters", () => {
  for (let humans = 1; humans <= 4; humans++) for (let cpus = 0; cpus <= 4; cpus++) {
    const s = new Seats();
    for (let i = 0; i < humans; i++) s.join(padSource(i));
    for (let k = 0; k < cpus; k++) s.addCpu("c" + k, 1);
    assert.equal(s.total, Math.min(4, humans + cpus), `${humans} humans + ${cpus} cpus`);
    const lineup = buildLineup(s.list.map((x, i) => ({ char: "h" + i, team: x.team })), s.cpus);
    assert.ok(lineup.length <= MAX_PLAYERS);
    assert.deepEqual(lineup.filter((l) => l.cpu).map((l) => l.pid), s.cpus.map((_, k) => cpuPid(k)));
    assert.equal(new Set(lineup.map((l) => l.pid)).size, lineup.length, "unique pids");
  }
  assert.deepEqual([0, 1, 2, 3].map(cpuPid), ["cpu", "cpu2", "cpu3", "cpu4"]);
  assert.equal(seatPid(0), "human");
});

test("a match needs a fighter on each team", () => {
  assert.equal(teamsReady([{ team: 0 }, { team: 0 }]), false);
  assert.equal(teamsReady([{ team: 1 }]), false);
  assert.equal(teamsReady([{ team: 0 }, { team: 1 }]), true);
  assert.equal(teamsReady([{ team: 0 }, { team: 0 }, { team: 0 }, { team: 1 }]), true, "3 v 1 is allowed");
  const s = new Seats(); s.join("kb"); s.join(padSource(0)); s.setTeam("kb", 1); s.setTeam(padSource(0), 1);
  assert.equal(teamsReady([...s.list, ...s.cpus]), false, "everyone on Evergreen");
  s.addCpu("faya", 1);
  assert.equal(s.cpus[0].team, 0, "the empty team is the smaller one, so a new CPU fixes it");
  assert.equal(teamsReady([...s.list, ...s.cpus]), true);
});

test("four local fighters all keep body spacing (no walking through) and still land hits", () => {
  const g = new Game({ getContext: () => ({}) }, {});
  g.startRound(buildLineup(["yuriy", "faya", "matt", "abby"].map((char, i) => ({ char, team: i % 2 }))).map((l) => ({ ...l, name: l.pid })));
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
  g.startRound(buildLineup(["yuriy", "faya", "matt", "abby"].map((char, i) => ({ char, team: i % 2 }))).map((l) => ({ ...l, name: l.pid })));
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

test("a special does not pause the match: the clock, other fighters and their attacks keep going", () => {
  const g = new Game({ getContext: () => ({}) }, {});
  g.startRound(buildLineup(["yuriy", "faya", "matt", "abby"].map((char, i) => ({ char, team: i % 2 }))).map((l) => ({ ...l, name: l.pid })));
  g.phase = "fight";
  const a = g.get("human"), b = g.get("p2"), c = g.get("p3");
  a.meter = 100; a.x = 400; b.x = 1500; c.x = 700; g.get("p4").x = 1700;
  g.attack("human", "sp");
  assert.ok(a.cast, "the caster is winding up");
  const t0 = g.timer, bx = b.x, cx = c.x;
  g.setInput("p2", { l: true }); g.setInput("p3", { r: true });
  g.attack("p3", "lp");
  for (let i = 0; i < 15; i++) g.step(1 / 60);
  assert.ok(a.cast, "still winding up");
  assert.ok(g.timer < t0 - 0.2, "round clock keeps running");
  assert.ok(b.x < bx - 80, "2P keeps walking");
  assert.ok(c.atk || c.x > cx, "3P keeps acting");
  const ax = a.x; g.setInput("human", { r: true }); g.jump("human");
  g.step(1 / 60);
  assert.equal(a.x, ax, "only the caster is held");
  g.setInput("human", {});
  for (let i = 0; i < 130; i++) g.step(1 / 60);
  assert.equal(a.cast, null, "the special has fired");
  assert.equal(a.meter < 100, true);
});

test("a caster is held and cannot be hit during the wind-up, and a round ending cancels it", () => {
  const g = new Game({ getContext: () => ({}) }, {});
  g.startRound([{ pid: "a", name: "A", char: "yuriy", team: 0 }, { pid: "b", name: "B", char: "inna", team: 1 }]);
  g.phase = "fight";
  const a = g.get("a"), b = g.get("b");
  a.meter = 100; a.x = 900; b.x = 980;
  g.attack("a", "sp");
  g.attack("b", "lp");
  for (let i = 0; i < 12; i++) g.step(1 / 60);
  assert.equal(a.hp, 100, "untouchable while casting");
  g.endRound(1);
  g.step(1 / 60);
  assert.equal(a.cast, null, "no special after the round is over");
});

// Hotfix 2026-12-24: every shoulder/trigger fires SPECIAL; menu letters are A = OK, B = Back.
test("hotfix: LB/RB/LT/RT all map to special, and analog trigger buttons past 0.5 count as pressed", async () => {
  const { isShoulderKey } = await import("../src/gamepad.js");
  for (const b of [BTN.LB, BTN.RB, BTN.LT, BTN.RT]) assert.equal(FIGHT_BUTTONS[b], "sp");
  assert.equal(FIGHT_BUTTONS[BTN.START], undefined);
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }));
  buttons[BTN.LT] = { pressed: false, value: 0.7 };
  const s = readPad({ index: 0, id: "8Bitdo SN30 Pro (Vendor: 045e Product: 02e0)", mapping: "standard", axes: [0, 0, 0, 0], buttons });
  assert.equal(s.buttons[BTN.LT], true);
  assert.equal(s.buttons[BTN.RT], false);
  assert.equal(isShoulderKey({ keyCode: 104 }), true);
  assert.equal(isShoulderKey({ keyCode: 13 }), false);
});

test("hotfix: non-standard pad exposing L2/R2 only as axes resting at -1", () => {
  const buttons = Array.from({ length: 6 }, () => ({ pressed: false, value: 0 }));
  const gp = { index: 7, id: "generic", mapping: "", axes: [0, 0, 0, 0, -1, -1, 0, 0], buttons };
  assert.equal(readPad(gp).buttons[BTN.LT] ?? false, false);
  gp.axes = [0, 0, 0, 0, 0.6, -1, 0, 0];
  const s = readPad(gp);
  assert.equal(s.buttons[BTN.LT], true);
  assert.equal(s.buttons[BTN.RT] ?? false, false);
});
