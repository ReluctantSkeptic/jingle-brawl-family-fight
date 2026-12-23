
import test from "node:test";
import assert from "node:assert/strict";
import { stepLinear, stepGrid, stepRows, createInputGate, padEchoHeld } from "../src/consoleNav.js";
import { detectPadLayout, padLabelLayoutForId, menuButtonLetters } from "../src/gamepad.js";

test("linear menu step never wraps and ignores edges", () => {
  assert.equal(stepLinear(0, -1, 6), 0);
  assert.equal(stepLinear(5, 1, 6), 5);
  assert.equal(stepLinear(2, 1, 6), 3);
});

test("character grid: true 2D moves, no sideways wrap on Left from first tile", () => {
  const cols = 11, n = 31;
  assert.equal(stepGrid(0, "l", cols, n), 0);
  assert.equal(stepGrid(0, "up", cols, n), 0);
  assert.equal(stepGrid(0, "r", cols, n), 1);
  assert.equal(stepGrid(10, "r", cols, n), 10);      // end of row: no wrap to next row
  assert.equal(stepGrid(11, "l", cols, n), 11);      // start of row: no wrap to previous row
  assert.equal(stepGrid(5, "down", cols, n), 16);
  assert.equal(stepGrid(16, "down", cols, n), 27);
  assert.equal(stepGrid(27, "down", cols, n), 27);
  assert.equal(stepGrid(30, "down", cols, n), 30);
  assert.equal(stepGrid(10, "down", cols, n), 21);
  assert.equal(stepGrid(21, "down", cols, n), 30);   // short last row: land on its last item
});

test("row navigation: Down moves vertically, Left/Right horizontally, no wrap", () => {
  const back = "back", gp = "gamepads", ph = "phones", st = "stasyuk", kb = "kibitskiy";
  const rows = [[back], [gp, ph], [st, kb]];
  const mem = {};
  assert.equal(stepRows(rows, gp, "down", mem), st);
  assert.equal(stepRows(rows, st, "down", mem), st);
  assert.equal(stepRows(rows, st, "up", mem), gp);
  assert.equal(stepRows(rows, gp, "up", mem), back);
  assert.equal(stepRows(rows, back, "up", mem), back);
  assert.equal(stepRows(rows, gp, "r", mem), ph);
  assert.equal(stepRows(rows, ph, "r", mem), ph);
  assert.equal(stepRows(rows, st, "r", mem), kb);
  assert.equal(stepRows(rows, kb, "l", mem), st);
});

test("input gate drops the Android TV native echo of a pad press, keeps later presses", () => {
  let t = 1000;
  const g = createInputGate({ now: () => t, dupMs: 140 });
  assert.equal(g.padAction("nav:down"), false);
  t += 30;
  assert.equal(g.nativeKey({ key: "ArrowDown" }, { source: "native" }), true);
  t += 400;
  assert.equal(g.nativeKey({ key: "ArrowDown" }, { source: "native" }), false);
  t += 400;
  assert.equal(g.nativeKey({ key: "Enter" }, { source: "native" }), false);
  t += 20;
  assert.equal(g.padAction("confirm"), true);
});

test("input gate: confirm that changed screens cannot click the next screen", () => {
  let t = 0;
  const g = createInputGate({ now: () => t, lockMs: 320 });
  assert.equal(g.padAction("confirm"), false);
  g.lockForScreenChange();
  t += 50;
  assert.equal(g.nativeKey({ key: "Enter" }, { source: "native" }), true);
  assert.equal(g.nativeKey({ key: "Enter", repeat: true }, { source: "native" }), true);
  g.noteConfirmRelease();
  t += 400;
  assert.equal(g.padAction("confirm"), false);
});

test("pad echo detection: native Enter while pad A is held is an echo", () => {
  const mk = (down) => ({ connected: true, axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })) });
  assert.equal(padEchoHeld("Enter", { getGamepads: () => [mk([0])] }), true);
  assert.equal(padEchoHeld("Enter", { getGamepads: () => [mk([])] }), false);
  assert.equal(padEchoHeld("ArrowDown", { getGamepads: () => [mk([13])] }), true);
  assert.equal(padEchoHeld("Escape", { getGamepads: () => [mk([1])] }), true);
});

test("pad label layout: 8BitDo SN30 Pro uses Nintendo letters, Xbox uses Xbox letters", () => {
  assert.equal(padLabelLayoutForId("8BitDo SN30 Pro (Vendor: 2dc8 Product: 6101)"), "nintendo");
  assert.equal(padLabelLayoutForId("Pro Controller (Vendor: 057e Product: 2009)"), "nintendo");
  assert.equal(padLabelLayoutForId("Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)"), "xbox");
  assert.equal(detectPadLayout([{ id: "8BitDo SN30 Pro (Vendor: 2dc8 Product: 6101)" }], { shield: true, stored: null }), "nintendo");
  assert.equal(detectPadLayout([{ id: "Xbox One Wireless Controller (Vendor: 045e Product: 02e0)" }], { shield: false, stored: null }), "xbox");
  // SN30 Pro in X-Input mode spoofs an Xbox pad: on the Shield it still gets the SN30 Pro letters.
  assert.equal(detectPadLayout([{ id: "Xbox One Wireless Controller (Vendor: 045e Product: 02e0)" }], { shield: true, stored: null }), "nintendo");
  assert.equal(detectPadLayout([], { shield: true, stored: null }), "nintendo");
  assert.deepEqual(menuButtonLetters("nintendo"), { confirm: "B", back: "A" });
  assert.deepEqual(menuButtonLetters("xbox"), { confirm: "A", back: "B" });
});

import { stepToggle } from "../src/consoleNav.js";
import { createMenuStack } from "../src/menuEngine.js";
import { BTN } from "../src/gamepad.js";

function mockEl(id) {
  const classes = new Set();
  const attrs = new Map();
  let clicks = 0;
  let focused = false;
  return {
    id,
    hidden: false,
    disabled: false,
    classList: {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)),
      contains: (c) => classes.has(c),
    },
    setAttribute: (k, v) => attrs.set(k, v),
    getAttribute: (k) => attrs.get(k),
    focus: () => { focused = true; },
    isFocused: () => focused,
    click: () => { clicks++; },
    get clicks() { return clicks; },
  };
}

test("stepToggle: 2-button modal moves on Left/Right AND Up/Down", () => {
  const no = "NO", yes = "YES";
  const rows = [[no, yes]];
  assert.equal(stepToggle(rows, no, "r"), yes);
  assert.equal(stepToggle(rows, no, "down"), yes);
  assert.equal(stepToggle(rows, yes, "l"), no);
  assert.equal(stepToggle(rows, yes, "up"), no);
  assert.equal(stepToggle(rows, no, "l"), no);
  assert.equal(stepToggle(rows, yes, "r"), yes);
});

test("padEchoHeld catches generic non-standard D-pad axes 6/7", () => {
  const mkGeneric = (ax6, ax7) => ({ connected: true, mapping: "", axes: [0, 0, 0, 0, 0, 0, ax6, ax7], buttons: [] });
  assert.equal(padEchoHeld("ArrowDown", { getGamepads: () => [mkGeneric(0, 1)] }), true);
  assert.equal(padEchoHeld("ArrowUp", { getGamepads: () => [mkGeneric(0, -1)] }), true);
  assert.equal(padEchoHeld("ArrowRight", { getGamepads: () => [mkGeneric(1, 0)] }), true);
  assert.equal(padEchoHeld("ArrowLeft", { getGamepads: () => [mkGeneric(-1, 0)] }), true);
  assert.equal(padEchoHeld("ArrowDown", { getGamepads: () => [mkGeneric(0, 0)] }), false);
});

test("MenuStack: Quit modal pushed over Pause exclusively owns input & restores Pause on pop", () => {
  let t = 1000;
  const gate = createInputGate({ now: () => t, lockMs: 200, dupMs: 180 });
  const menus = createMenuStack({ gate });
  const pauseContainer = { inert: false };
  const quitContainer = { inert: false };
  const resume = mockEl("resume"), bracket = mockEl("bracket"), quitBtn = mockEl("quit");
  const noBtn = mockEl("no"), yesBtn = mockEl("yes");
  const log = [];

  menus.push({
    id: "pause", mode: "vertical", container: pauseContainer,
    rows: [[resume], [bracket], [quitBtn]], initial: resume,
    onConfirm: (el) => log.push("pause:" + el.id),
    onBack: () => log.push("pause:back"),
  }, { lock: false });

  // Move down twice to Quit on Pause
  menus.handleKeyDown({ key: "ArrowDown" });
  t += 100;
  menus.handleKeyDown({ key: "ArrowDown" });
  assert.equal(menus.getSelected(), quitBtn);
  assert.equal(quitBtn.classList.contains("is-selected"), true);
  assert.equal(resume.classList.contains("is-selected"), false);

  // Push Quit Step 1 modal on top of Pause
  menus.push({
    id: "quit-1", mode: "toggle", container: quitContainer,
    rows: [[noBtn, yesBtn]], initial: noBtn,
    onConfirm: (el) => log.push("quit1:" + el.id),
    onBack: () => { log.push("quit1:back"); menus.pop(); },
  });

  // Pause container is inert and loses highlight; ONLY NO is highlighted!
  assert.equal(pauseContainer.inert, true);
  assert.equal(quitContainer.inert, false);
  assert.equal(quitBtn.classList.contains("is-selected"), false);
  assert.equal(noBtn.classList.contains("is-selected"), true);
  assert.equal(yesBtn.classList.contains("is-selected"), false);

  // Pressing ArrowDown (NOT just ArrowRight!) moves cleanly to YES!
  t += 50;
  menus.handleKeyDown({ key: "ArrowDown" });
  assert.equal(menus.getSelected(), yesBtn);
  assert.equal(noBtn.classList.contains("is-selected"), false);
  assert.equal(yesBtn.classList.contains("is-selected"), true);

  // Pressing ArrowUp moves cleanly back to NO!
  t += 50;
  menus.handleKeyDown({ key: "ArrowUp" });
  assert.equal(menus.getSelected(), noBtn);
  assert.equal(noBtn.classList.contains("is-selected"), true);
  assert.equal(yesBtn.classList.contains("is-selected"), false);

  // Pressing Gamepad Right moves to YES, and Confirm activates ONLY quit-1 YES!
  t += 300;
  menus.handlePadEvent({ type: "nav", dir: "r" });
  assert.equal(menus.getSelected(), yesBtn);
  t += 100;
  menus.handlePadEvent({ type: "down", button: BTN.A });
  assert.deepEqual(log, ["quit1:yes"]);

  // Pressing Back pops Quit and cleanly restores Pause with quitBtn still selected!
  t += 300;
  menus.handlePadEvent({ type: "up", button: BTN.A });
  menus.handlePadEvent({ type: "down", button: BTN.B });
  assert.equal(menus.top().id, "pause");
  assert.equal(pauseContainer.inert, false);
  assert.equal(menus.getSelected(), quitBtn);
  assert.equal(quitBtn.classList.contains("is-selected"), true);
  assert.equal(yesBtn.classList.contains("is-selected"), false);
});

test("MenuStack: lockNavigation blocks all further moves and confirms during page wipe", () => {
  let t = 500;
  const gate = createInputGate({ now: () => t });
  const menus = createMenuStack({ gate });
  const fam = mockEl("family"), arc = mockEl("arcade"), st = mockEl("standings");
  const activated = [];
  menus.push({
    id: "menu", mode: "vertical", rows: [[fam], [arc], [st]], initial: fam,
    onConfirm: (el) => { activated.push(el.id); if (el === arc) menus.lockNavigation(); },
  }, { lock: false });

  menus.handleKeyDown({ key: "ArrowDown" });
  assert.equal(menus.getSelected(), arc);
  t += 100;
  menus.handleKeyDown({ key: "Enter" });
  assert.deepEqual(activated, ["arcade"]);
  // Even if Down + Enter arrive during the 260ms wipe, nothing moves or opens Standings!
  t += 50;
  menus.handleKeyDown({ key: "ArrowDown" });
  menus.handleKeyDown({ key: "Enter" });
  assert.equal(menus.getSelected(), arc);
  assert.deepEqual(activated, ["arcade"]);
});

test("input gate: per-padId confirm allows simultaneous 2P Ready while keeping echo & lock protection", () => {
  let t = 1000;
  const g = createInputGate({ now: () => t, dupMs: 180, lockMs: 320 });

  // Screen-change lock blocks both pads.
  g.lockForScreenChange();
  t += 50;
  assert.equal(g.padAction("confirm", { padId: 0 }), true);
  assert.equal(g.padAction("confirm", { padId: 1 }), true);

  // After lock expires, P1 and P2 pressing Ready within 10ms both succeed.
  t += 400;
  assert.equal(g.padAction("confirm", { padId: 0 }), false);
  t += 10;
  assert.equal(g.padAction("confirm", { padId: 1 }), false);

  // Same controller duplicate within 40ms is still dropped.
  t += 10;
  assert.equal(g.padAction("confirm", { padId: 0 }), true);
  assert.equal(g.padAction("confirm", { padId: 1 }), true);

  // Android TV native Enter echo within dupMs of pad confirm is still dropped.
  t += 10;
  assert.equal(g.nativeKey({ key: "Enter" }, { source: "native" }), true);
});

import fs from "node:fs";
import { teamsReady } from "../src/gamepad.js";

test("solo.js: versus lock guards against one-sided lineup when a 2P seat disconnects", () => {
  assert.equal(teamsReady([{ team: 0 }]), false);
  assert.equal(teamsReady([{ team: 1 }]), false);
  assert.equal(teamsReady([{ team: 0 }, { team: 1 }]), true);

  const solo = fs.readFileSync(new URL("../src/solo.js", import.meta.url), "utf8");
  const seatConfirmBlock = solo.slice(solo.indexOf("function seatConfirm("), solo.indexOf("function seatBack("));
  assert.match(seatConfirmBlock, /if\s*\(!teamsReady\(lobbyEntries\(\)\)\)\s*ensureTeams\(\);/);
  assert.match(seatConfirmBlock, /if\s*\(!teamsReady\(lobbyEntries\(\)\)\)\s*\{[\s\S]*?NEED A FIGHTER ON EACH TEAM[\s\S]*?return;\s*\}/);

  const lockVersusBlock = solo.slice(solo.indexOf("async function lockVersus("), solo.indexOf("// ------------------------------------------------------------------ versus"));
  const guardIdx = lockVersusBlock.indexOf("if (!teamsReady(nextLineup)) return false;");
  const lockIdx = lockVersusBlock.indexOf("selectLocked = true;");
  assert.ok(guardIdx > 0 && guardIdx < lockIdx, "lockVersus must check teamsReady before locking Select");
});

test("solo.js: empty P2 seat row uses touch-appropriate copy in touch hint mode", () => {
  const solo = fs.readFileSync(new URL("../src/solo.js", import.meta.url), "utf8");
  const paintSeatsBlock = solo.slice(solo.indexOf("function paintSeats("), solo.indexOf("function addCpu("));
  assert.match(paintSeatsBlock, /hint === 'touch'[\s\S]*?CPU OPPONENT/);
});

test("tournamentArena.js: canceling Quit on bracket with both players ready re-arms launch", () => {
  const tr = fs.readFileSync(new URL("../src/tournamentArena.js", import.meta.url), "utf8");
  const cancelBlock = tr.slice(tr.indexOf("function cancelQuit("), tr.indexOf("// ------------------------------------------------------------------ Controls"));
  assert.match(cancelBlock, /screen === "bracket"\s*&&\s*!startingFight\s*&&\s*ready\[0\]\s*&&\s*ready\[1\][\s\S]*?armBracketLaunch\(\)/);
  const armBlock = tr.slice(tr.indexOf("function armBracketLaunch("), tr.indexOf("function setPlayerReady("));
  assert.match(armBlock, /clearTimeout\(launchTimer\)/);
  assert.match(armBlock, /!quitOpen\s*&&\s*!startingFight/);
});

test("select-tv-retro.css: mobile media queries target modernized host lobby classes", () => {
  const css = fs.readFileSync(new URL("../src/select-tv-retro.css", import.meta.url), "utf8");
  assert.doesNotMatch(css, /\.logo\.small\s+span\b/);
  assert.doesNotMatch(css, /\.select-room\s+\.code\s+b\b/);
  assert.doesNotMatch(css, /\.select-dock\s+\.btn\b/);
  assert.match(css, /@media\s*\(max-width:760px\)[\s\S]*?\.host-logo\b/);
  assert.match(css, /@media\s*\(max-width:760px\)[\s\S]*?\.select-room-code\b/);
  assert.match(css, /@media\s*\(max-width:760px\)[\s\S]*?\.dock-btn\b/);
});

test("solo.js: onPad tracks controller connect/disconnect before menus early return", () => {
  const solo = fs.readFileSync(new URL("../src/solo.js", import.meta.url), "utf8");
  const onPadBlock = solo.slice(solo.indexOf("function onPad("), solo.indexOf("if (e.type === 'up') return;"));
  const connectIdx = onPadBlock.indexOf("if (e.type === 'connect')");
  const disconnectIdx = onPadBlock.indexOf("if (e.type === 'disconnect')");
  const menusIdx = onPadBlock.indexOf("if (menus.size() > 0)");
  assert.ok(connectIdx > 0 && disconnectIdx > 0 && menusIdx > 0);
  assert.ok(connectIdx < menusIdx, "connect must be tracked before menus.size() > 0 early return");
  assert.ok(disconnectIdx < menusIdx, "disconnect must be tracked before menus.size() > 0 early return");
});

test("home.js: Shield online handoff recovers by mounting view when startHost fails or rejects", () => {
  const home = fs.readFileSync(new URL("../src/home.js", import.meta.url), "utf8");
  const handoffBlock = home.slice(home.indexOf("const handoffMatch ="));
  assert.match(handoffBlock, /Promise\.resolve\(\)[\s\S]*?startHost\(handoffMatch\[1\],\s*\{\s*tournament:\s*true\s*\}\)/);
  assert.match(handoffBlock, /if\s*\(ok\s*!==\s*true\)\s*\{[\s\S]*?menus\.unlockNavigation\(\);[\s\S]*?mountInitialView\("family"\);/);
  assert.match(handoffBlock, /\.catch\(\(\)\s*=>\s*\{[\s\S]*?menus\.unlockNavigation\(\);[\s\S]*?mountInitialView\("family"\);/);
});

test("solo.js & tournamentArena.js: P pause/resume toggles ignore ev.repeat", () => {
  const solo = fs.readFileSync(new URL("../src/solo.js", import.meta.url), "utf8");
  const soloKey = solo.slice(solo.indexOf("function onKey("), solo.indexOf("const fromMenu ="));
  assert.match(soloKey, /screen === 'pause' && \(k === 'p' \|\| k === 'P'\)[\s\S]*?if \(!ev\.repeat\) pause\(false\)/);
  assert.match(soloKey, /down && \(k === 'p' \|\| k === 'P'\)[\s\S]*?if \(!ev\.repeat\) pause\(true\)/);

  const tr = fs.readFileSync(new URL("../src/tournamentArena.js", import.meta.url), "utf8");
  const trKey = tr.slice(tr.indexOf("function onKey("), tr.indexOf('addEventListener("keydown", onKey)'));
  assert.match(trKey, /screen === "pause" && !quitOpen && \(k === "p" \|\| k === "P"\)[\s\S]*?if \(!ev\.repeat\) setPaused\(false\)/);
  assert.match(trKey, /down && \(k === "p" \|\| k === "P"\)[\s\S]*?if \(!ev\.repeat\) setPaused\(true\)/);
});

test("solo.js: one-sided versus toast does not suggest removed ADD CPU control", () => {
  const solo = fs.readFileSync(new URL("../src/solo.js", import.meta.url), "utf8");
  const seatConfirmBlock = solo.slice(solo.indexOf("function seatConfirm("), solo.indexOf("function seatBack("));
  assert.doesNotMatch(seatConfirmBlock, /ADD CPU/);
});

test("app.js: tournament reshuffle/new bracket clears phone ready assignments and broadcasts", () => {
  const app = fs.readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
  const block = app.slice(app.indexOf('if (el.id === "thbShuf" || el.id === "thbNew")'), app.indexOf("function mountHostMenu("));
  assert.match(block, /p\.ready\s*=\s*false/);
  assert.match(block, /p\.char\s*=\s*null/);
  assert.match(block, /p\.team\s*=\s*null/);
  assert.match(block, /renderLobby\(\)/);
  assert.match(block, /broadcast\(\)/);
  assert.match(block, /reselect/);
  assert.match(app, /m\.t === "reselect"[\s\S]*?newPlayer\(\)/);
});

test("solo.js: unassigned replacement controller reclaims disconnected seat before Pause menu consumes Confirm", () => {
  const solo = fs.readFileSync(new URL("../src/solo.js", import.meta.url), "utf8");
  const menusBlock = solo.slice(solo.indexOf("if (menus.size() > 0)"), solo.indexOf("if (screen !== 'fight')"));
  const claimIdx = menusBlock.indexOf("reclaimSeat(source)");
  const handleIdx = menusBlock.indexOf("menus.handlePadEvent(e)");
  assert.ok(claimIdx > 0 && handleIdx > 0 && claimIdx < handleIdx, "reclaimSeat must run before menus.handlePadEvent");
  assert.match(menusBlock, /i < 0[\s\S]*?!s\.connected && !s\.soft/);
});

test("tournamentArena.js: bracket gamepad hint uses single-player READY wording", () => {
  const tr = fs.readFileSync(new URL("../src/tournamentArena.js", import.meta.url), "utf8");
  const block = tr.slice(tr.indexOf("function renderBracketHints("), tr.indexOf("function applyHints("));
  assert.doesNotMatch(block, /BOTH READY/);
  assert.match(block, /\["OK",\s*"READY",\s*"pad"\]/);
});

test("solo.js: controller fight guide updates face-button color classes with resolved layout letters", () => {
  const solo = fs.readFileSync(new URL("../src/solo.js", import.meta.url), "utf8");
  assert.match(solo, /const faceBtn = \(pos\) =>[\s\S]*?xb xb-\$\{lbl\.toLowerCase\(\)\}/);
  const watchBlock = solo.slice(solo.indexOf('root.querySelectorAll("[data-pad-face]")'), solo.indexOf('const padHint = $(".arc-padhint")'));
  assert.match(watchBlock, /el\.className\s*=\s*`xb xb-\$\{lbl\.toLowerCase\(\)\}`/);
});

test("solo.js: replacement controller D-pad/stage press reclaims a disconnected P1 seat before joining as P2", () => {
  const solo = fs.readFileSync(new URL("../src/solo.js", import.meta.url), "utf8");
  const start = solo.indexOf("if (screen === 'select' && !selectLocked && (e.type === 'nav' || stageDir !== 0))");
  const block = solo.slice(start, solo.indexOf("// A or START on a pad without a seat asks to join.", start));
  const claimIdx = block.indexOf("reclaimSeat(source)");
  const joinIdx = block.indexOf("joinSeat(source)");
  assert.ok(claimIdx > 0 && joinIdx > 0 && claimIdx < joinIdx, "reclaimSeat must run before joinSeat on D-pad/stage input");
  assert.match(block, /!s\.connected && !s\.soft/);
  const confirmBlock = solo.slice(solo.indexOf("// A or START on a pad without a seat asks to join."));
  assert.ok(confirmBlock.indexOf("reclaimSeat(source)") < confirmBlock.indexOf("joinSeat(source)"), "Confirm reclaims before joining");
});

test("app.js: corner QR SVG carries a 4-module white quiet zone", () => {
  const app = fs.readFileSync(new URL("../src/app.js", import.meta.url), "utf8");
  const m = app.match(/cornerQrSvg = crispSvg\(qr\.createSvgTag\(\{ cellSize: (\d+), margin: (\d+)/);
  assert.ok(m, "corner QR svg tag found");
  assert.ok(Number(m[2]) >= 4 * Number(m[1]), "quiet zone must be at least 4 modules");
});
