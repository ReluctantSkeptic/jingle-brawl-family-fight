
// Jingle Brawl - How to Play gamepad diagram, drawn natively as SVG (crisp at any size).
// Mapping source of truth (read 2026-12-24 from the working tree):
//   game/src/gamepad.js  FIGHT_BUTTONS: index 2 (left face)=lp Jab, index 3 (top face)=hp Big Punch, A(0)=lk Kick, B(1)=hk Big Kick,
//                        LB(4) RB(5) LT(6) RT(7) = sp Special
//   game/src/roster.js   MOVES / AIR_MOVE / CROUCH_MOVE: crouch+punch = Uppercut, crouch+kick = Low Kick,
//                        air punch = Jump Punch, air kick = Jump Kick
//   game/src/solo.js     padFight: Start = pause, D-pad/stick up = jump; syncPadDirs: down = crouch
//   game/src/game.js     guard(): "the CPU's block mood; no button maps to it"  -> no Block label
//   menus (solo.js padMenu, menuEngine.js, home.js): D-pad/stick = move, A or Start = OK, B or Select = Back,
//                        shoulders/triggers do nothing.
export const MAPPING = [
  { button: "Y (left face)",   index: 2,  fight: "Jab",                         menu: "-" },
  { button: "X (top face)",    index: 3,  fight: "Big Punch",                   menu: "- (Family bracket: reshuffle)" },
  { button: "A (bottom face)", index: 0,  fight: "Kick",                        menu: "OK / forward" },
  { button: "B (right face)",  index: 1,  fight: "Big Kick",                    menu: "Back" },
  { button: "L1, L2, R1, R2",  index: "4,6,5,7", fight: "Special (only when the meter is full)", menu: "- (ignored)" },
  { button: "D-pad / stick Left, Right", index: "14,15", fight: "Move",          menu: "Move" },
  { button: "D-pad / stick Up", index: 12, fight: "Jump",                       menu: "Move up" },
  { button: "D-pad / stick Down", index: 13, fight: "Crouch",                    menu: "Move down" },
  { button: "Start",           index: 9,  fight: "Pause",                       menu: "OK / Start (Pause menu: Resume)" },
  { button: "Select",          index: 8,  fight: "- (does nothing in a fight)", menu: "Back" },
];

const C = {
  ink: "#0b0720", navy: "#171143", panel: "#1d1650", panel2: "#241b5e",
  gold: "#ffd23f", gold2: "#ffa21f", gold3: "#a8541a",
  body: "#c9c3d6", bodyHi: "#ece8f4", bodyLo: "#8d86a3", bodyDk: "#5d5772",
  shell: "#3a3358", line: "#efe9ff", snow: "#f4faff",
  A: "#3ccf5a", Adk: "#1c7f34", B: "#f2414f", Bdk: "#9c1624",
  X: "#3aa0ff", Xdk: "#1a5aa8", Y: "#ffd23f", Ydk: "#b8860b",
  dpad: "#2b2740", dpadHi: "#4a4468",
};
const BTN_COLOR = { A: [C.A, C.Adk], B: [C.B, C.Bdk], X: [C.X, C.Xdk], Y: [C.Y, C.Ydk] };

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;");
const r2 = (n) => Math.round(n);

// Stepped pixel rounded-rect path (corners cut in pixel steps).
function stepRect(x, y, w, h, s = 8) {
  return "M" + (x + 2 * s) + " " + y + " H" + (x + w - 2 * s) + " L" + (x + w - s) + " " + (y + s) + " L" + (x + w) + " " + (y + 2 * s) +
    " V" + (y + h - 2 * s) + " L" + (x + w - s) + " " + (y + h - s) + " L" + (x + w - 2 * s) + " " + (y + h) + " H" + (x + 2 * s) +
    " L" + (x + s) + " " + (y + h - s) + " L" + x + " " + (y + h - 2 * s) + " V" + (y + 2 * s) + " L" + (x + s) + " " + (y + s) + " Z";
}
function text(x, y, str, { size = 32, font = "J25", fill = "#fff", anchor = "start", shadow = C.ink, ls = 1 } = {}) {
  const fam = font === "PS" ? "'Press Start 2P', monospace" : font === "J20" ? "'Jersey 20', monospace" : "'Jersey 25', monospace";
  const sh = shadow ? '<text x="' + (x + 3) + '" y="' + (y + 3) + '" font-family="' + fam + '" font-size="' + size + '" text-anchor="' + anchor + '" letter-spacing="' + ls + '" fill="' + shadow + '">' + esc(str) + "</text>" : "";
  return sh + '<text x="' + x + '" y="' + y + '" font-family="' + fam + '" font-size="' + size + '" text-anchor="' + anchor + '" letter-spacing="' + ls + '" fill="' + fill + '">' + esc(str) + "</text>";
}

// Pixel snowflake / holly accents
function snowflake(x, y, c = "#cfe6ff") {
  let s = "";
  for (const [dx, dy] of [[0, 0], [-4, 0], [4, 0], [-8, 0], [8, 0], [0, -4], [0, 4], [0, -8], [0, 8], [-4, -4], [4, -4], [-4, 4], [4, 4]])
    s += '<rect x="' + (x + dx) + '" y="' + (y + dy) + '" width="4" height="4" fill="' + c + '"/>';
  return s;
}
function holly(x, y) {
  return '<rect x="' + x + '" y="' + (y + 4) + '" width="16" height="8" fill="#1f8f3a"/><rect x="' + (x + 4) + '" y="' + y + '" width="8" height="16" fill="#2fb34d"/>' +
    '<rect x="' + (x + 20) + '" y="' + (y + 4) + '" width="16" height="8" fill="#1f8f3a"/><rect x="' + (x + 24) + '" y="' + y + '" width="8" height="16" fill="#2fb34d"/>' +
    '<rect x="' + (x + 16) + '" y="' + (y + 4) + '" width="5" height="5" fill="#e8263a"/><rect x="' + (x + 14) + '" y="' + (y + 9) + '" width="5" height="5" fill="#ff4a5a"/>';
}

// Background panel + pixel border + snow
function backdrop(W, H, seed = 7) {
  let s = '<rect width="' + W + '" height="' + H + '" fill="' + C.navy + '"/>';
  // subtle pixel checker
  for (let y = 0; y < H; y += 16) for (let x = 0; x < W; x += 16) if (((x + y) / 16) % 2 === 0) s += '<rect x="' + x + '" y="' + y + '" width="16" height="16" fill="' + C.panel + '" opacity="0.45"/>';
  // snow specks (deterministic)
  let v = seed;
  const rnd = () => { v = (v * 1103515245 + 12345) & 0x7fffffff; return v / 0x7fffffff; };
  for (let i = 0; i < 70; i++) { const x = r2(rnd() * W / 4) * 4, y = r2(rnd() * H / 4) * 4, big = rnd() > 0.8; s += '<rect x="' + x + '" y="' + y + '" width="' + (big ? 4 : 3) + '" height="' + (big ? 4 : 3) + '" fill="#ffffff" opacity="' + (big ? 0.55 : 0.3) + '"/>'; }
  // gold pixel frame
  s += '<path d="' + stepRect(6, 6, W - 12, H - 12, 8) + '" fill="none" stroke="' + C.gold + '" stroke-width="4" shape-rendering="crispEdges"/>';
  s += '<path d="' + stepRect(14, 14, W - 28, H - 28, 6) + '" fill="none" stroke="#6b5aa8" stroke-width="2" shape-rendering="crispEdges"/>';
  return s;
}

// ------------------------------------------------------------------ SN30 Pro, front view (local coords, 560 x 440)
// Shoulder deck (L2/R2 triggers behind, L1/R1 bumpers in front), body with grips, D-pad, face diamond,
// Select / Start, two sticks.
export function controllerSVG(ox, oy, k = 1) {
  let s = '<g transform="translate(' + ox + ' ' + oy + ') scale(' + k + ')" shape-rendering="crispEdges">';
  const O = C.ink;
  // triggers L2 / R2 (top, behind)
  for (const x of [62, 410]) {
    s += '<path d="' + stepRect(x - 4, 8, 96, 44, 6) + '" fill="' + O + '"/>';
    s += '<path d="' + stepRect(x, 12, 88, 36, 5) + '" fill="#6d6688"/>';
    s += '<rect x="' + (x + 8) + '" y="16" width="72" height="6" fill="#8f88ab"/>';
  }
  // bumpers L1 / R1
  for (const x of [40, 392]) {
    s += '<path d="' + stepRect(x - 4, 40, 136, 44, 6) + '" fill="' + O + '"/>';
    s += '<path d="' + stepRect(x, 44, 128, 36, 5) + '" fill="#9a93b3"/>';
    s += '<rect x="' + (x + 8) + '" y="48" width="112" height="6" fill="#c3bdd4"/>';
  }
  // body + grips outline
  const body = "M40 72 H520 V84 H532 V300 H520 V312 H508 V330 H500 V372 H492 V408 H484 V424 H404 V408 H396 V384 H388 V366 H380 V356 H180 V366 H172 V384 H164 V408 H156 V424 H76 V408 H68 V372 H60 V330 H52 V312 H40 V300 H28 V84 H40 Z";
  s += '<path d="' + body + '" fill="' + O + '" transform="translate(0 0)" stroke="' + O + '" stroke-width="10" stroke-linejoin="miter"/>';
  s += '<path d="' + body + '" fill="' + C.body + '"/>';
  // shading
  s += '<rect x="44" y="78" width="472" height="8" fill="' + C.bodyHi + '"/>';
  s += '<rect x="60" y="356" width="120" height="60" fill="#bdb6cc" opacity="0.0"/>';
  s += '<path d="M36 292 H524 V300 H516 V310 H44 V300 H36 Z" fill="' + C.bodyLo + '"/>';
  s += '<path d="M76 414 H156 V420 H76 Z M404 414 H484 V420 H404 Z" fill="' + C.bodyLo + '"/>';
  // D-pad (SNES-style cross)
  const dx = 150, dy = 196, a = 21, L = 62;
  const cross = (cx, cy, hw, len, g) => {
    const h = hw + g, l = len + g;
    return "M" + (cx - h) + " " + (cy - l) + " H" + (cx + h) + " V" + (cy - h) + " H" + (cx + l) + " V" + (cy + h) + " H" + (cx + h) + " V" + (cy + l) + " H" + (cx - h) + " V" + (cy + h) + " H" + (cx - l) + " V" + (cy - h) + " H" + (cx - h) + " Z";
  };
  s += '<circle cx="' + dx + '" cy="' + (dy + 3) + '" r="' + (L + 12) + '" fill="#aaa3be"/>';
  s += '<path d="' + cross(dx, dy + 4, a, L, 5) + '" fill="' + O + '"/>';
  s += '<path d="' + cross(dx, dy, a, L, 5) + '" fill="' + O + '"/>';
  s += '<path d="' + cross(dx, dy, a, L, 0) + '" fill="' + C.dpad + '"/>';
  s += '<rect x="' + (dx - a + 5) + '" y="' + (dy - L + 5) + '" width="' + (2 * a - 10) + '" height="5" fill="' + C.dpadHi + '"/>';
  const ar = "#a9a2c4";
  s += '<polygon points="' + dx + ',' + (dy - L + 24) + ' ' + (dx - 9) + ',' + (dy - L + 12) + ' ' + (dx + 9) + ',' + (dy - L + 12) + '" fill="' + ar + '"/>';
  s += '<polygon points="' + dx + ',' + (dy + L - 24) + ' ' + (dx - 9) + ',' + (dy + L - 12) + ' ' + (dx + 9) + ',' + (dy + L - 12) + '" fill="' + ar + '"/>';
  s += '<polygon points="' + (dx - L + 24) + ',' + dy + ' ' + (dx - L + 12) + ',' + (dy - 9) + ' ' + (dx - L + 12) + ',' + (dy + 9) + '" fill="' + ar + '"/>';
  s += '<polygon points="' + (dx + L - 24) + ',' + dy + ' ' + (dx + L - 12) + ',' + (dy - 9) + ' ' + (dx + L - 12) + ',' + (dy + 9) + '" fill="' + ar + '"/>';
  s += '<circle cx="' + dx + '" cy="' + dy + '" r="8" fill="#3a3554"/>';
  // face buttons diamond, printed letters on Yuriy's SN30 Pro (Nintendo layout, only A/B caps swapped):
  // X top, Y left, B right, A bottom
  const fx = 412, fy = 196, off = 44, R = 21;
  const face = [["X", fx, fy - off], ["Y", fx - off, fy], ["B", fx + off, fy], ["A", fx, fy + off]];
  for (const [n, x, y] of face) {
    const [c, d] = BTN_COLOR[n];
    s += '<circle cx="' + x + '" cy="' + (y + 4) + '" r="' + (R + 4) + '" fill="' + O + '"/>';
    s += '<circle cx="' + x + '" cy="' + y + '" r="' + (R + 4) + '" fill="' + O + '"/>';
    s += '<circle cx="' + x + '" cy="' + (y + 3) + '" r="' + R + '" fill="' + d + '"/>';
    s += '<circle cx="' + x + '" cy="' + y + '" r="' + R + '" fill="' + c + '"/>';
    s += '<rect x="' + (x - 8) + '" y="' + (y - R + 5) + '" width="16" height="4" fill="#ffffff" opacity="0.45"/>';
    s += text(x, y + 9, n, { size: 30, fill: n === "Y" ? "#3a2a00" : "#ffffff", anchor: "middle", shadow: n === "Y" ? null : "rgba(0,0,0,0.45)", ls: 0 });
  }
  // Select / Start small pills
  for (const [x, lab] of [[236, "SELECT"], [324, "START"]]) {
    s += '<rect x="' + (x - 4) + '" y="140" width="56" height="22" rx="8" fill="' + O + '"/>';
    s += '<rect x="' + x + '" y="143" width="48" height="14" rx="6" fill="#5a5378"/>';
    // labels sit ABOVE their pills: below, START was crossed by the Start=Pause leader and overlapped by the blue X
    s += text(x + 24, 136, lab, { size: 11, font: "PS", fill: "#4a4468", anchor: "middle", shadow: null, ls: 0 });
  }
  // analog sticks
  for (const [x, y] of [[232, 286], [330, 286]]) {
    s += '<circle cx="' + x + '" cy="' + y + '" r="42" fill="#aaa3be"/>';
    s += '<circle cx="' + x + '" cy="' + (y + 3) + '" r="36" fill="' + O + '"/>';
    s += '<circle cx="' + x + '" cy="' + y + '" r="32" fill="#7d769a"/>';
    s += '<circle cx="' + x + '" cy="' + y + '" r="26" fill="#4b4566"/>';
    s += '<circle cx="' + x + '" cy="' + y + '" r="20" fill="#5d567c"/>';
    for (let i = -1; i <= 1; i++) { s += '<rect x="' + (x - 12) + '" y="' + (y + i * 8 - 2) + '" width="24" height="3" fill="#3d3758"/>'; }
    s += '<rect x="' + (x - 12) + '" y="' + (y - 20) + '" width="24" height="4" fill="#7a739a"/>';
  }
  // tiny logo between sticks
  s += text(281, 226, "SN30 PRO", { size: 10, font: "PS", fill: "#6e6789", anchor: "middle", shadow: null, ls: 0 });
  s += "</g>";
  return s;
}

// Shoulder labels printed on the deck (drawn after controller so they sit on top)
function shoulderText(ox, oy, k) {
  const P = (x, y) => [ox + x * k, oy + y * k];
  let s = "";
  for (const [x, lab] of [[106, "L2"], [454, "R2"]]) { const [X, Y] = P(x, 36); s += text(X, Y, lab, { size: 18 * k, font: "PS", fill: "#ffffff", anchor: "middle", shadow: "rgba(0,0,0,.5)", ls: 0 }); }
  for (const [x, lab] of [[108, "L1"], [456, "R1"]]) { const [X, Y] = P(x, 70); s += text(X, Y, lab, { size: 18 * k, font: "PS", fill: "#1d1836", anchor: "middle", shadow: null, ls: 0 }); }
  return s;
}

// Callout: orthogonal pixel polyline from label anchor to target, with a dot on the button.
function callout(points, color = C.gold) {
  const d = points.map((p, i) => (i ? "L" : "M") + p[0] + " " + p[1]).join(" ");
  const [tx, ty] = points[points.length - 1];
  return '<path d="' + d + '" fill="none" stroke="' + C.ink + '" stroke-width="8" stroke-linejoin="miter" shape-rendering="crispEdges"/>' +
    '<path d="' + d + '" fill="none" stroke="' + color + '" stroke-width="4" stroke-linejoin="miter" shape-rendering="crispEdges"/>' +
    '<rect x="' + (tx - 7) + '" y="' + (ty - 7) + '" width="14" height="14" fill="' + C.ink + '"/><rect x="' + (tx - 4) + '" y="' + (ty - 4) + '" width="8" height="8" fill="' + color + '"/>';
}

// Label chip (dark plate with gold edge)
function chip(x, y, w, h, edge = "#6b5aa8") {
  return '<path d="' + stepRect(x + 4, y + 4, w, h, 6) + '" fill="' + C.ink + '" opacity="0.7"/>' +
    '<path d="' + stepRect(x, y, w, h, 6) + '" fill="' + edge + '"/>' +
    '<path d="' + stepRect(x + 3, y + 3, w - 6, h - 6, 5) + '" fill="' + C.panel2 + '"/>';
}
function badge(x, y, n, r = 20) {
  const [c, d] = BTN_COLOR[n];
  return '<circle cx="' + x + '" cy="' + (y + 3) + '" r="' + (r + 3) + '" fill="' + C.ink + '"/><circle cx="' + x + '" cy="' + y + '" r="' + (r + 3) + '" fill="' + C.ink + '"/>' +
    '<circle cx="' + x + '" cy="' + (y + 2) + '" r="' + r + '" fill="' + d + '"/><circle cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/>' +
    text(x, y + r * 0.42, n, { size: r * 1.45, fill: n === "Y" ? "#3a2a00" : "#fff", anchor: "middle", shadow: n === "Y" ? null : "rgba(0,0,0,.45)", ls: 0 });
}
function pill(x, y, w, lab, fill = "#5a5378") {
  return '<rect x="' + (x - 3) + '" y="' + (y - 3) + '" width="' + (w + 6) + '" height="30" rx="10" fill="' + C.ink + '"/>' +
    '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="24" rx="8" fill="' + fill + '"/>' +
    text(x + w / 2, y + 18, lab, { size: 12, font: "PS", fill: "#fff", anchor: "middle", shadow: null, ls: 0 });
}
function keycap(x, y, w, lab) {
  return '<path d="' + stepRect(x, y + 3, w, 34, 4) + '" fill="#7d769a"/><path d="' + stepRect(x, y, w, 34, 4) + '" fill="' + C.ink + '"/>' +
    '<path d="' + stepRect(x + 3, y + 3, w - 6, 28, 3) + '" fill="#d9d4e6"/>' +
    text(x + w / 2, y + 25, lab, { size: 26, fill: "#1d1836", anchor: "middle", shadow: null, ls: 0 });
}

const FONTS = (base = "") => "<style>" +
  "@font-face{font-family:'Jersey 25';src:url('" + base + "jersey25.woff2') format('woff2')}" +
  "@font-face{font-family:'Jersey 20';src:url('" + base + "jersey20.woff2') format('woff2')}" +
  "@font-face{font-family:'Press Start 2P';src:url('" + base + "press-start-2p.woff2') format('woff2')}" +
  "svg{display:block;image-rendering:pixelated}</style>";

// small pixel direction arrow (dir: u d l r), centered at (cx, cy), height ~22
function arrowGlyph(cx, cy, dir, fill = "#fff") {
  const P = { u: [[0, -11], [-11, 3], [-5, 3], [-5, 11], [5, 11], [5, 3], [11, 3]],
    d: [[0, 11], [-11, -3], [-5, -3], [-5, -11], [5, -11], [5, -3], [11, -3]],
    l: [[-11, 0], [3, -11], [3, -5], [11, -5], [11, 5], [3, 5], [3, 11]],
    r: [[11, 0], [-3, -11], [-3, -5], [-11, -5], [-11, 5], [-3, 5], [-3, 11]] }[dir];
  const pts = P.map(([x, y]) => (cx + x) + "," + (cy + y)).join(" ");
  return '<polygon points="' + pts + '" fill="' + C.ink + '" stroke="' + C.ink + '" stroke-width="5" stroke-linejoin="miter"/>' +
    '<polygon points="' + pts + '" fill="' + fill + '"/>';
}

// ------------------------------------------------------------------ FIGHT diagram, 1280 x 720
export function fightSVG({ fontBase = "" } = {}) {
  const W = 1280, H = 720;
  let s = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' + FONTS(fontBase);
  s += backdrop(W, H);
  s += text(W / 2, 66, "HOW TO PLAY", { size: 60, fill: C.gold, anchor: "middle", ls: 3 });
  s += text(W / 2, 94, "8BITDO SN30 PRO  ·  FIGHT CONTROLS", { size: 16, font: "PS", fill: "#cfc6ff", anchor: "middle", ls: 1 });
  s += holly(150, 40); s += holly(1090, 40);
  s += snowflake(120, 52); s += snowflake(1160, 52);

  // controller: local 560x440 at 0.86 -> 482 x 378
  const k = 0.86, ox = 400, oy = 118;
  const P = (x, y) => [r2(ox + x * k), r2(oy + y * k)];
  s += controllerSVG(ox, oy, k);
  s += shoulderText(ox, oy, k);

  // ---- left column
  s += chip(26, 116, 326, 104);
  s += pill(42, 132, 52, "L2") + pill(104, 132, 52, "L1");
  s += text(172, 156, "SPECIAL", { size: 40, fill: C.gold });
  s += text(44, 202, "WHEN METER IS FULL", { size: 25, fill: "#cfc6ff" });
  s += chip(26, 262, 362, 200);
  s += keycap(42, 276, 100, "D-PAD");
  s += text(156, 306, "MOVE", { size: 44, fill: "#fff" });
  s += arrowGlyph(58, 348, "u") + text(82, 358, "UP = JUMP", { size: 36, fill: "#fff" });
  s += arrowGlyph(58, 392, "d") + text(82, 402, "DOWN = CROUCH", { size: 36, fill: "#fff" });
  s += arrowGlyph(48, 436, "l") + arrowGlyph(72, 436, "r") + text(92, 446, "WALK", { size: 36, fill: "#fff" });

  // ---- right column
  const RX = 948;
  s += chip(RX, 116, 312, 104);
  s += pill(RX + 16, 132, 52, "R1") + pill(RX + 78, 132, 52, "R2");
  s += text(RX + 142, 156, "SPECIAL", { size: 34, fill: C.gold });
  s += text(RX + 18, 202, "WHEN METER IS FULL", { size: 25, fill: "#cfc6ff" });
  s += chip(RX, 240, 312, 236);
  [["X", "BIG PUNCH"], ["Y", "JAB"], ["B", "BIG KICK"], ["A", "KICK"]].forEach(([n, lab], i) => {
    const cy = 278 + i * 56;
    s += badge(RX + 42, cy, n, 21);
    s += text(RX + 80, cy + 14, lab, { size: 40, fill: "#fff" });
  });

  // ---- callouts
  const l2 = P(106, 12);
  s += callout([[352, 168], [l2[0], 168], [l2[0], l2[1]]]);
  const r2t = P(454, 12);
  s += callout([[RX, 168], [r2t[0], 168], [r2t[0], r2t[1]]]);
  const dl = P(150 - 62, 196);
  s += callout([[388, 348], [dl[0] - 20, 348], [dl[0] - 20, dl[1]], [dl[0], dl[1]]]);
  const br = P(412 + 44 + 25, 196);
  s += callout([[RX, 300], [br[0] + 20, 300], [br[0] + 20, br[1]], [br[0], br[1]]]);

  // ---- sticks note (left) and Start = Pause (right)
  s += text(30, 540, "STICKS WORK", { size: 28, fill: "#cfc6ff" });
  s += text(30, 570, "LIKE THE D-PAD", { size: 28, fill: "#cfc6ff" });

  const stb = P(348, 162);   // bottom edge of the START pill
  const lane = P(304, 0)[0]; // vertical lane between SELECT and START, left of the X button
  s += chip(530, 520, 254, 56, C.gold3);
  s += pill(544, 534, 84, "START", "#4a4468");
  s += text(642, 560, "= PAUSE", { size: 40, fill: "#fff" });
  s += callout([[657, 520], [657, 500], [lane, 500], [lane, stb[1] + 14], [stb[0], stb[1] + 14], [stb[0], stb[1]]]);

  // ---- combos strip
  s += '<path d="' + stepRect(24, 616, W - 48, 84, 6) + '" fill="' + C.gold3 + '"/>';
  s += '<path d="' + stepRect(28, 620, W - 56, 76, 5) + '" fill="#2a1040"/>';
  s += text(42, 666, "COMBOS", { size: 34, fill: C.gold });
  const CY = 654;
  const dkey = (x, dir) => keycap(x, CY - 17, 38, "") + arrowGlyph(x + 19, CY, dir, "#1d1836");
  const plus = (x) => text(x + 3, CY + 11, "+", { size: 32, fill: C.gold });
  const slash = (x) => text(x + 1, CY + 10, "/", { size: 28, fill: "#cfc6ff" });
  const group = (x, dir, b1, b2, label, col) => {
    s += dkey(x, dir); x += 42; s += plus(x); x += 24;
    s += badge(x + 16, CY, b1, 16); x += 34; s += slash(x); x += 12; s += badge(x + 16, CY, b2, 16); x += 34;
    s += text(x + 6, CY + 11, "= " + label, { size: 28, fill: col });
  };
  group(196, "d", "Y", "X", "UPPERCUT", C.gold);
  group(546, "d", "A", "B", "LOW SWEEP", "#fff");
  group(900, "u", "Y", "A", "AIR ATTACK", "#fff");
  s += "</svg>";
  return s;
}

// ------------------------------------------------------------------ MENU diagram, 1280 x 440
export function menuSVG({ fontBase = "", W = 1280, H = 440 } = {}) {
  let s = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '">' + FONTS(fontBase);
  s += backdrop(W, H, 11);
  s += text(W / 2, 62, "MENU CONTROLS", { size: 56, fill: C.gold, anchor: "middle", ls: 3 });
  s += holly(200, 36); s += holly(1040, 36);
  const k = 0.62, ox = 56, oy = 80;
  const P = (x, y) => [r2(ox + x * k), r2(oy + y * k)];
  s += controllerSVG(ox, oy, k);
  s += shoulderText(ox, oy, k);

  const LX = 560, CW = 680;
  const items = [
    { y: 104, draw: (x, y) => keycap(x, y - 16, 96, "D-PAD"), lab: "MOVE", tx: 116 },
    { y: 170, draw: (x, y) => pill(x, y - 12, 84, "START", "#4a4468"), lab: "OK  /  START", tx: 104 },
    { y: 236, draw: (x, y) => badge(x + 22, y, "B", 21), lab: "BACK", tx: 64 },
    { y: 302, draw: (x, y) => badge(x + 22, y, "A", 21), lab: "OK  /  GO", tx: 64 },
  ];
  for (const it of items) {
    s += chip(LX, it.y - 28, CW, 56);
    s += it.draw(LX + 14, it.y);
    s += text(LX + 14 + it.tx + 16, it.y + 13, "= " + it.lab, { size: 42, fill: "#fff" });
  }
  // bottom note strip
  s += '<path d="' + stepRect(24, 362, W - 48, 58, 6) + '" fill="' + C.gold3 + '"/>';
  s += '<path d="' + stepRect(28, 366, W - 56, 50, 5) + '" fill="#2a1040"/>';
  s += pill(48, 379, 52, "L1") + pill(108, 379, 52, "L2") + pill(168, 379, 52, "R1") + pill(228, 379, 52, "R2");
  s += text(294, 401, "= DO NOTHING IN MENUS", { size: 34, fill: "#ff8a8a" });
  s += pill(760, 379, 80, "SELECT", "#4a4468");
  s += text(854, 401, "= BACK", { size: 34, fill: "#fff" });
  
  // callouts: each ends on its own control, none cross
  const du = P(150, 196 - 62);          // top of D-pad up arm
  const ab = P(412, 196 + 44 + 25);     // bottom of A
  const br = P(412 + 44 + 25, 196);     // right edge of B
  const stt = P(348, 140);              // top edge of START pill
  s += callout([[LX, 104], [470, 104], [470, du[1] - 14], [du[0], du[1] - 14], [du[0], du[1]]]);
  const aLane = P(0, 346)[1];
  const ar = P(412 + 25, 196 + 44);    // right edge of A
  const bl = P(0, 330)[1];              // lane below the controller body
  s += callout([[LX, 302], [530, 302], [530, bl], [ar[0] + 22, bl], [ar[0] + 22, ar[1]], [ar[0], ar[1]]]);
  s += callout([[LX, 236], [br[0] + 16, 236], [br[0] + 16, br[1]], [br[0], br[1]]]);
  // START's printed label now sits above its pill, so this leader comes in from the left onto the pill's left edge.
  const stl = P(320, 151);               // left edge of the START pill
  const gap = P(305, 0)[0];              // gap between SELECT and START
  s += callout([[LX, 170], [512, 170], [512, stt[1] - 18], [gap, stt[1] - 18], [gap, stl[1]], [stl[0], stl[1]]]);
  s += "</svg>";
  return s;
}

// Mount both diagrams into a container (later integration into the How to Play screen).
// fontBase: "/fonts/" in the game (pixel.css already declares the families; the SVG also declares them).
export function mountHowToPlayControls(container, { fontBase = "/fonts/", menu = true } = {}) {
  if (!container) return null;
  container.classList.add("htp-controls");
  container.innerHTML = '<div class="htp-fight">' + fightSVG({ fontBase }) + "</div>" + (menu ? '<div class="htp-menu">' + menuSVG({ fontBase }) + "</div>" : "");
  container.querySelector(".htp-fight svg")?.classList.add("htp-fight");
  container.querySelector(".htp-menu svg")?.classList.add("htp-menu");
  return container;
}
