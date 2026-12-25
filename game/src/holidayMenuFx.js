// 16-bit SNES Holiday Menu FX Engine — lightweight dual-canvas pixel art magic.
// Runs at crisp virtual 480x270 (exact 1:2 of the 960x540 arcade board) with
// image-rendering: pixelated. Automatically pauses during active fights so
// combat stays 100% locked at 60 FPS with zero overhead.

import { motionOK } from "./pixelkit.js";
import { isPerfProfile } from "./lightingFx.js";

const VW = 480;
const VH = 270;

const PAL = {
  r: "#e62e3d", R: "#ff5c6c", d: "#8f1624",
  g: "#26b858", G: "#68f08a", e: "#146e34",
  y: "#ffd23f", Y: "#fff6b0", o: "#e68a1e",
  w: "#ffffff", i: "#cfe4ff", s: "#8da9d4",
  b: "#8c5228", B: "#b8733d", t: "#543016",
  k: "#141024", p: "#ff99b8", f: "#ffd1a9",
  c: "#38bdf8", C: "#b3ecff", v: "#b478ff",
};

const SPR_SLEIGH = [
  "........rrr...........",
  ".......rwwwr..........",
  ".......rfffr..g.y.....",
  "......wwwww..ggryy....",
  ".....rwwwww.bggrybb...",
  "....rrrrrrrbbbbbbbbb..",
  "..yyrrrrrrrrrrrrrrrr..",
  ".yrrrrrrrrrrrrrrrrrry.",
  "..rrrrrrrrrrrrrrrrry..",
  "...dddddddddddddddy...",
  "..y...y.......y..y....",
  ".yyyyyyyyyyyyyyyyy....",
  "y................yy...",
];

const SPR_REINDEER_A = [
  "........t.t..",
  ".........t...",
  "........bbb..",
  ".......bbbbk.",
  "..b...bbbbb..",
  ".bbbbbbbb....",
  ".bbbbbbb.....",
  "..bbiiib.....",
  ".b.....b.....",
  "b.......b....",
  ".............",
];

const SPR_REINDEER_B = [
  "........t.t..",
  ".........t...",
  "........bbb..",
  ".......bbbbk.",
  "..b...bbbbb..",
  ".bbbbbbbb....",
  ".bbbbbbb.....",
  "..bbiiib.....",
  "...b..b......",
  "..b....b.....",
  ".............",
];

const SPR_PRESENT_1 = [
  "..y.y..",
  ".ryyyr.",
  "rrryrrr",
  "yyyyyyy",
  "rrryrrr",
  "rrryrrr",
  ".ddddd.",
];

const SPR_PRESENT_2 = [
  "..r.r..",
  ".grrrg.",
  "gggrggg",
  "rrrrrrr",
  "gggrggg",
  "gggrggg",
  ".eeeee.",
];

const SPR_PRESENT_3 = [
  "..y.y..",
  ".cyyyc.",
  "cccyccc",
  "yyyyyyy",
  "cccyccc",
  "cccyccc",
  ".sssss.",
];

const SPR_CANDY_CANE = [
  "..rr..",
  ".rwwr.",
  "rw..rw",
  "r...wr",
  "....rw",
  "....wr",
  "....rw",
  "....wr",
  "....rr",
];

const SPR_HOLLY = [
  "..g...g..",
  ".ggg.ggg.",
  "gggrrrggg",
  ".ggrRrgg.",
  "..grrrg..",
  "...ggg...",
];

const SPR_STAR = [
  "...y...",
  "...Y...",
  "..yYy..",
  "yYwwwYy",
  "..yYy..",
  "...Y...",
  "...y...",
];

// Corner Cameo 1: Pixel Snowman (tips hat on frame B!)
const SPR_SNOWMAN_A = [
  ".....kkkkkk.....",
  ".....kkkkkk.....",
  ".....rrrrrr.....",
  "...kkkkkkkkkk...",
  ".....wwwwww.....",
  "....wwkwwkww....",
  "....wwwwwooo....",
  "....iwwwwwwi....",
  "....rrrrrrrr....",
  "...wwrrrrrrww...",
  "..twwwkwwrrwwt..",
  ".t.wwwwwwrwww.t.",
  "...wwwkwwwwww...",
  "...iwwwwwwwwi...",
  "....iwwwwwwi....",
];

const SPR_SNOWMAN_B = [
  ".......kkkkkk...",
  ".......kkkkkk...",
  ".......rrrrrr...",
  ".....kkkkkkkkkk.",
  ".....wwwwww.....",
  "....wwkwwkww....",
  "....wwwwwooo....",
  "....iwwwwwwi....",
  "....rrrrrrrr....",
  "...wwrrrrrrww.t.",
  "..twwwkwwrrwwt..",
  ".t.wwwwwwrwww...",
  "...wwwkwwwwww...",
  "...iwwwwwwwwi...",
  "....iwwwwwwi....",
];

// Corner Cameo 2: Peeking Pixel Elf (waves on frame B!)
const SPR_ELF_A = [
  ".......y........",
  "......ggg.......",
  ".....ggggg......",
  "....ggggggg.....",
  "...rrrrrrrrr....",
  "..ffwwwwwwwff...",
  "...ffkfffkff....",
  "...fpfffffpf....",
  "....ffrrrff.....",
  "....ggggggg.....",
  "...gggyygggg....",
  "..wgggyyggggw...",
  "...ggggggggg....",
];

const SPR_ELF_B = [
  "........y.......",
  "......ggg.......",
  ".....ggggg......",
  "....ggggggg.....",
  "...rrrrrrrrr....",
  "..ffwwwwwwwff...",
  "...ffkfffkff.w..",
  "...fpfffffpfw...",
  "....ffrrrffg....",
  "....ggggggg.....",
  "...gggyygggg....",
  "..wgggyyggg.....",
  "...ggggggggg....",
];

// Corner Cameo 3: Pixel Gingerbread Man (waves on frame B!)
const SPR_GINGER_A = [
  ".....bbbbb......",
  "....bbbbbbb.....",
  "....bwbbbwbb....",
  "....bbkbbkbb....",
  "....bbrrrbbb....",
  ".....bbbbb......",
  "..wbbbbbbbbbw...",
  ".bbbbbrrrbbbbb..",
  "..bbbbggbbbbb...",
  "....bbbrbbb.....",
  "....bbbgbbb.....",
  "...bbbb.bbbb....",
  "..wwbb...bbww...",
];

const SPR_GINGER_B = [
  ".....bbbbb......",
  "....bbbbbbb.....",
  "....bwbbbwbb..w.",
  "....bbkbbkbb.bb.",
  "....bbrrrbbbb...",
  ".....bbbbbbb....",
  ".wbbbbbbbbbb....",
  "..bbbbbrrrbbb...",
  "....bbbggbbb....",
  "....bbbrbbb.....",
  "....bbbgbbb.....",
  "...bbbb.bbbb....",
  "..wwbb...bbww...",
];

function drawSprite(ctx, grid, x, y, scale = 1, flipX = false, alpha = 1) {
  const prevAlpha = ctx.globalAlpha;
  if (alpha < 1) ctx.globalAlpha = prevAlpha * alpha;
  const rows = grid.length;
  const cols = grid[0].length;
  const rx = Math.round(x);
  const ry = Math.round(y);
  for (let r = 0; r < rows; r++) {
    const line = grid[r];
    for (let c = 0; c < cols; c++) {
      const ch = line[c];
      if (ch === ".") continue;
      const color = PAL[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      const dx = flipX ? (cols - 1 - c) : c;
      ctx.fillRect(rx + dx * scale, ry + r * scale, scale, scale);
    }
  }
  if (alpha < 1) ctx.globalAlpha = prevAlpha;
}

// 1px dark silhouette behind a small sprite (drawn at 4 offsets) for contrast
function drawSpriteOutline(ctx, grid, x, y, flipX = false) {
  const rows = grid.length;
  const cols = grid[0].length;
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.fillStyle = "rgba(4, 7, 23, 0.7)";
  for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    for (let r = 0; r < rows; r++) {
      const line = grid[r];
      for (let c = 0; c < cols; c++) {
        if (line[c] === "." || !PAL[line[c]]) continue;
        const dx = flipX ? (cols - 1 - c) : c;
        ctx.fillRect(rx + dx + ox, ry + r + oy, 1, 1);
      }
    }
  }
}

const BULB_COLORS = [
  { fill: "#ff4757", glow: "rgba(255, 71, 87, 0.45)" },
  { fill: "#ffd23f", glow: "rgba(255, 210, 63, 0.45)" },
  { fill: "#3ef27a", glow: "rgba(62, 242, 122, 0.42)" },
  { fill: "#38bdf8", glow: "rgba(56, 189, 248, 0.44)" },
  { fill: "#d977ff", glow: "rgba(217, 119, 255, 0.42)" },
];

const FALLING_SPRITES = [
  SPR_PRESENT_1,
  SPR_CANDY_CANE,
  SPR_PRESENT_2,
  SPR_HOLLY,
  SPR_STAR,
  SPR_PRESENT_3,
];

const CAMEOS = [
  { a: SPR_SNOWMAN_A, b: SPR_SNOWMAN_B, scale: 2 },
  { a: SPR_ELF_A, b: SPR_ELF_B, scale: 2 },
  { a: SPR_GINGER_A, b: SPR_GINGER_B, scale: 2 },
];

export function mountHolidayMenuFx(board, options = {}) {
  if (typeof document === "undefined" || !board || isPerfProfile()) {
    return { emitSparkle() {}, emitSnowPuff() {}, triggerSleigh() {}, triggerCameo() {}, destroy() {} };
  }

  const {
    isActive = () => true,
    showGarland = false,
    showTopHalos = true,
    hearthGlow = true,
    cameoEnabled = true,
    safeMarginX = 52,
    cameoSide = "auto",
    cameoX = null,
    cameoSink = 2,
    sleighYMin = 24,
    sleighYRange = 22,
  } = options;

  const bgCv = document.createElement("canvas");
  bgCv.className = "jb-holiday-fx jb-holiday-fx-bg";
  bgCv.width = VW;
  bgCv.height = VH;
  bgCv.setAttribute("aria-hidden", "true");

  const fgCv = document.createElement("canvas");
  fgCv.className = "jb-holiday-fx jb-holiday-fx-fg";
  fgCv.width = VW;
  fgCv.height = VH;
  fgCv.setAttribute("aria-hidden", "true");

  board.append(bgCv, fgCv);

  const bg = bgCv.getContext("2d");
  const fg = fgCv.getContext("2d");
  if (!bg || !fg) {
    return { emitSparkle() {}, emitSnowPuff() {}, triggerSleigh() {}, triggerCameo() {}, destroy() {} };
  }
  bg.imageSmoothingEnabled = false;
  fg.imageSmoothingEnabled = false;

  // 3-layer parallax pixel snow
  const flakes = Array.from({ length: 78 }, (_, idx) => {
    const layer = idx % 3;
    return {
      x: Math.random() * VW,
      y: Math.random() * VH,
      layer,
      speedY: layer === 0 ? 9 + Math.random() * 6 : layer === 1 ? 17 + Math.random() * 9 : 26 + Math.random() * 12,
      swayAmp: layer === 0 ? 4 : layer === 1 ? 8 : 13,
      swayFreq: 0.6 + Math.random() * 0.9,
      phase: Math.random() * Math.PI * 2,
      size: layer === 0 ? 1 : layer === 1 ? 2 : (idx % 6 === 2 ? 3 : 2),
      alpha: layer === 0 ? 0.44 : layer === 1 ? 0.74 : 0.94,
    };
  });

  // Twinkling upper sky stars
  const stars = Array.from({ length: 30 }, (_, idx) => ({
    x: 8 + ((idx * 53 + Math.floor(Math.random() * 19)) % (VW - 16)),
    y: 12 + ((idx * 17 + Math.floor(Math.random() * 13)) % 76),
    phase: Math.random() * Math.PI * 2,
    speed: 1.5 + Math.random() * 2.5,
    big: idx % 5 === 0,
  }));

  // Random drifting holiday surprises along outer margins (never over menu text)
  function spawnEdgeItem(slot, initial = false) {
    const leftSide = slot % 2 === 0;
    const x = leftSide
      ? 5 + Math.random() * Math.max(12, safeMarginX - 18)
      : VW - safeMarginX + 6 + Math.random() * Math.max(12, safeMarginX - 18);
    return {
      x,
      baseX: x,
      y: initial ? 26 + Math.random() * (VH - 52) : -14 - Math.random() * 38,
      vy: 11 + Math.random() * 9,
      sway: 3 + Math.random() * 4,
      phase: Math.random() * Math.PI * 2,
      sprite: FALLING_SPRITES[(slot + Math.floor(Math.random() * FALLING_SPRITES.length)) % FALLING_SPRITES.length],
      flip: Math.random() < 0.5,
      alpha: 1,
    };
  }
  const edgeItems = Array.from({ length: 6 }, (_, i) => spawnEdgeItem(i, true));

  // Santa's Sleigh & Reindeer Flyby
  const sleigh = {
    active: false,
    x: -90,
    y: sleighYMin + 8,
    dir: 1,
    speed: 62,
    phase: 0,
    nextAt: 0.6,
  };
  const stardust = [];

  function triggerSleigh(forceDir = null) {
    const dir = forceDir ?? (Math.random() < 0.68 ? 1 : -1);
    sleigh.active = true;
    sleigh.dir = dir;
    sleigh.x = dir === 1 ? -76 : VW + 76;
    sleigh.y = sleighYMin + Math.random() * sleighYRange;
    sleigh.speed = 58 + Math.random() * 14;
    sleigh.phase = Math.random() * Math.PI * 2;
  }

  // Shooting star
  const meteor = {
    active: false,
    x: 0, y: 0, vx: 0, vy: 0,
    life: 0, maxLife: 0.65,
    nextAt: 2.2,
  };

  function spawnMeteor() {
    const dir = Math.random() < 0.5 ? 1 : -1;
    meteor.active = true;
    meteor.x = dir === 1 ? 40 + Math.random() * 180 : 260 + Math.random() * 180;
    meteor.y = 14 + Math.random() * 24;
    meteor.vx = dir * (175 + Math.random() * 65);
    meteor.vy = 46 + Math.random() * 32;
    meteor.life = 0;
    meteor.maxLife = 0.55 + Math.random() * 0.25;
  }

  // Corner Holiday Cameos
  const cameo = {
    active: false,
    kind: 0,
    x: VW - 40,
    timer: 0,
    duration: 4.5,
    nextAt: 2.4,
    flip: false,
  };

  function triggerCameo(kindIdx = null) {
    if (!cameoEnabled) return;
    cameo.active = true;
    cameo.kind = kindIdx != null ? (kindIdx % CAMEOS.length) : Math.floor(Math.random() * CAMEOS.length);
    const side = cameoSide === "left" ? "left" : cameoSide === "right" ? "right" : (Math.random() < 0.45 ? "left" : "right");
    cameo.x = cameoX != null ? cameoX : (side === "left" ? 8 : VW - 40);
    cameo.flip = side === "right";
    cameo.timer = 0;
    cameo.duration = 4.2 + Math.random() * 1.0;
  }

  // Interactive sparkles & snow puffs
  const particles = [];

  function emitSparkle(boardX, boardY, color = "#ffd23f", count = 12) {
    if (!motionOK()) return;
    const vx = (boardX / 960) * VW;
    const vy = (boardY / 540) * VH;
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = 26 + Math.random() * 52;
      particles.push({
        x: vx + (Math.random() - 0.5) * 6,
        y: vy + (Math.random() - 0.5) * 4,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 10,
        life: 0,
        maxLife: 0.55 + Math.random() * 0.3,
        color: i % 3 === 0 ? "#ffffff" : i % 3 === 1 ? color : "#bff2ff",
        kind: i % 3 === 0 ? "star" : i % 3 === 1 ? "cross" : "dot2",
      });
    }
  }

  function emitSnowPuff(boardX, boardY) {
    if (!motionOK()) return;
    const vx = (boardX / 960) * VW;
    const vy = (boardY / 540) * VH;
    for (let i = 0; i < 14; i++) {
      const spread = (Math.random() - 0.5) * 28;
      particles.push({
        x: vx + spread,
        y: vy + (Math.random() - 0.5) * 4,
        vx: spread * 1.8 + (Math.random() - 0.5) * 18,
        vy: -(16 + Math.random() * 26),
        life: 0,
        maxLife: 0.45 + Math.random() * 0.3,
        color: i % 3 === 0 ? "#b3ecff" : "#ffffff",
        kind: i % 3 === 0 ? "dot2" : "dot",
      });
    }
  }

  function drawAurora(t) {
    for (let x = 0; x < VW; x += 4) {
      const wave1 = Math.sin(x * 0.017 + t * 0.65) * 10 + Math.cos(x * 0.009 - t * 0.4) * 6;
      const wave2 = Math.sin(x * 0.025 - t * 0.52 + 1.4) * 8;
      const topY = Math.round(12 + wave1 * 0.45);
      const h1 = Math.round(24 + Math.sin(x * 0.03 + t * 0.9) * 10);
      const h2 = Math.round(16 + Math.cos(x * 0.022 - t * 0.7) * 7);
      const pulse = 0.19 + 0.09 * Math.sin(x * 0.014 + t * 1.1);
      bg.fillStyle = "rgba(56, 245, 168, " + pulse.toFixed(3) + ")";
      bg.fillRect(x, topY, 4, h1);
      bg.fillStyle = "rgba(56, 217, 255, " + (pulse * 0.85).toFixed(3) + ")";
      bg.fillRect(x, topY + 6 + Math.round(wave2 * 0.35), 4, h2);
      if ((x / 4) % 3 === 0) {
        bg.fillStyle = "rgba(176, 120, 255, " + (pulse * 0.7).toFixed(3) + ")";
        bg.fillRect(x, topY + h1 - 4, 4, 10);
      }
    }
  }

  function drawHearthGlow(t) {
    if (!hearthGlow) return;
    const pulse = 0.12 + 0.035 * Math.sin(t * 2.3) + 0.015 * Math.sin(t * 5.7);
    const grad = bg.createRadialGradient(VW * 0.76, VH + 18, 10, VW * 0.76, VH - 6, 155);
    grad.addColorStop(0, "rgba(255, 178, 62, " + (pulse * 1.4).toFixed(3) + ")");
    grad.addColorStop(0.5, "rgba(255, 118, 48, " + (pulse * 0.58).toFixed(3) + ")");
    grad.addColorStop(1, "rgba(255, 100, 30, 0)");
    bg.fillStyle = grad;
    bg.fillRect(VW * 0.32, VH - 115, VW * 0.68, 115);
  }

  function drawTopGarland(t) {
    if (showGarland) {
      const step = 20;
      const phase = Math.floor(t * 3.2);
      for (let x = 0; x < VW; x += 2) {
        const sag = Math.round(Math.sin((x % step) / step * Math.PI) * 3);
        fg.fillStyle = "#165c2e";
        fg.fillRect(x, 2 + sag, 2, 2);
        if (x % 6 === 0) {
          fg.fillStyle = "#269e4d";
          fg.fillRect(x, 3 + sag, 2, 2);
        }
      }
      for (let i = 0; i < Math.floor(VW / step); i++) {
        const bx = i * step + 10;
        const lit = (i + phase) % 2 === 0;
        const b = BULB_COLORS[i % BULB_COLORS.length];
        fg.fillStyle = "#2a3558";
        fg.fillRect(bx - 1, 4, 3, 2);
        if (lit) {
          fg.fillStyle = b.glow;
          fg.fillRect(bx - 3, 5, 7, 7);
        }
        fg.fillStyle = lit ? b.fill : "#3a4566";
        fg.fillRect(bx - 1, 6, 3, 4);
        if (lit) {
          fg.fillStyle = "#ffffff";
          fg.fillRect(bx, 7, 1, 1);
        }
      }
    } else if (showTopHalos) {
      const phase = Math.floor(t * 3.5);
      for (let i = 0; i < 12; i++) {
        if ((i + phase) % 3 !== 0) continue;
        const bx = 20 + i * 40;
        const b = BULB_COLORS[i % BULB_COLORS.length];
        fg.fillStyle = b.glow;
        fg.fillRect(bx - 2, 7, 5, 5);
        fg.fillStyle = "#fff9d6";
        fg.fillRect(bx, 9, 1, 1);
      }
    }
  }

  function drawSleigh(t, dt) {
    if (!sleigh.active) {
      if (t >= sleigh.nextAt) {
        triggerSleigh();
        sleigh.nextAt = t + 10 + Math.random() * 4;
      }
      return;
    }
    sleigh.x += sleigh.dir * sleigh.speed * dt;
    const bob = Math.sin(t * 3.6 + sleigh.phase) * 3.5;
    const sy = Math.round(sleigh.y + bob);
    const sx = Math.round(sleigh.x);
    const flip = sleigh.dir === -1;

    if (Math.random() < 0.78) {
      stardust.push({
        x: sx + (flip ? 22 : -2) + (Math.random() - 0.5) * 4,
        y: sy + 9 + (Math.random() - 0.5) * 5,
        vx: -sleigh.dir * (6 + Math.random() * 10),
        vy: 4 + Math.random() * 8,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.55,
        color: Math.random() < 0.65 ? "#ffd23f" : Math.random() < 0.5 ? "#fff6b0" : "#8be9ff",
      });
    }

    const gallop = Math.floor(t * 5.5) % 2 === 0;
    const deerSpr = gallop ? SPR_REINDEER_A : SPR_REINDEER_B;
    const d1x = sx + (flip ? -19 : 25);
    const d2x = sx + (flip ? -36 : 42);
    const d1y = sy + 2 + (gallop ? -1 : 1);
    const d2y = sy + 1 + (gallop ? 1 : -1);

    bg.fillStyle = "rgba(255, 210, 63, 0.82)";
    const rStart = flip ? sx : sx + 20;
    const rEnd = d2x + 6;
    bg.fillRect(Math.round(Math.min(rStart, rEnd)), sy + 6, Math.abs(Math.round(rEnd - rStart)), 1);

    const edgeFade = Math.max(0, Math.min(1, Math.min((sx + 10) / 36, (VW - 48 - sx) / 36)));
    drawSprite(bg, SPR_SLEIGH, sx, sy, 1, flip, 0.98 * edgeFade);
    drawSprite(bg, deerSpr, d1x, d1y, 1, flip, 0.98 * edgeFade);
    drawSprite(bg, deerSpr, d2x, d2y, 1, flip, edgeFade);

    // Rudolph's glowing pulsing red nose
    const noseX = flip ? d2x : d2x + 12;
    const noseY = d2y + 3;
    const nosePulse = 0.5 + 0.5 * Math.sin(t * 14);
    bg.fillStyle = "rgba(255, 45, 70, " + (0.3 + nosePulse * 0.38).toFixed(2) + ")";
    bg.fillRect(noseX - 2, noseY - 2, 5, 5);
    bg.fillStyle = "#ff2944";
    bg.fillRect(noseX, noseY, 2, 2);
    bg.fillStyle = "#ffd6dc";
    bg.fillRect(noseX, noseY, 1, 1);

    if ((sleigh.dir === 1 && sleigh.x > VW + 36) || (sleigh.dir === -1 && sleigh.x < -86)) {
      sleigh.active = false;
      sleigh.nextAt = t + 8 + Math.random() * 5;
    }
  }

  function drawCameo(t, dt) {
    if (!cameoEnabled) return;
    if (!cameo.active) {
      if (t >= cameo.nextAt) {
        triggerCameo();
        cameo.nextAt = t + 10 + Math.random() * 5;
      }
      return;
    }
    cameo.timer += dt;
    const spec = CAMEOS[cameo.kind];
    const h = spec.a.length * spec.scale;
    let rise = 1;
    if (cameo.timer < 0.55) {
      const p = cameo.timer / 0.55;
      rise = 1 - Math.pow(1 - p, 3);
    } else if (cameo.timer > cameo.duration - 0.55) {
      const p = Math.max(0, (cameo.duration - cameo.timer) / 0.55);
      rise = p * p;
    }
    const visibleH = Math.round(h * rise);
    const y = Math.round(VH - visibleH - 10);
    const frameB = Math.floor(t * 3.2) % 2 === 1;
    drawSprite(fg, frameB ? spec.b : spec.a, cameo.x, y, spec.scale, cameo.flip, 0.96);

    if (rise > 0.85 && Math.random() < 0.09) {
      particles.push({
        x: cameo.x + 8 + Math.random() * 16,
        y: y + 2 + Math.random() * 8,
        vx: (Math.random() - 0.5) * 10,
        vy: -(8 + Math.random() * 10),
        life: 0,
        maxLife: 0.45,
        color: Math.random() < 0.5 ? "#ffd23f" : "#ffffff",
        kind: "dot",
      });
    }
    if (cameo.timer >= cameo.duration) {
      cameo.active = false;
      cameo.nextAt = t + 9 + Math.random() * 6;
    }
  }

  let rafId = 0;
  let lastTs = 0;
  let elapsed = 0;
  let destroyed = false;

  function frame(ts) {
    if (destroyed) return;
    rafId = requestAnimationFrame(frame);

    const active = Boolean(board.isConnected && isActive());
    if (!active) {
      if (bgCv.style.display !== "none") {
        bgCv.style.display = "none";
        fgCv.style.display = "none";
        bg.clearRect(0, 0, VW, VH);
        fg.clearRect(0, 0, VW, VH);
      }
      lastTs = ts;
      return;
    }
    if (bgCv.style.display === "none") {
      bgCv.style.display = "";
      fgCv.style.display = "";
    }

    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    if (!motionOK()) {
      bg.clearRect(0, 0, VW, VH);
      fg.clearRect(0, 0, VW, VH);
      drawTopGarland(0);
      return;
    }

    elapsed += dt;
    bg.clearRect(0, 0, VW, VH);
    fg.clearRect(0, 0, VW, VH);

    drawAurora(elapsed);
    drawHearthGlow(elapsed);

    // Twinkling stars
    for (const st of stars) {
      const a = 0.24 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * st.speed + st.phase));
      bg.fillStyle = st.big ? "rgba(255, 246, 176, " + a.toFixed(2) + ")" : "rgba(205, 232, 255, " + a.toFixed(2) + ")";
      bg.fillRect(st.x, st.y, 1, 1);
      if (st.big && a > 0.68) {
        bg.fillStyle = "rgba(255, 246, 176, " + (a * 0.48).toFixed(2) + ")";
        bg.fillRect(st.x - 1, st.y, 3, 1);
        bg.fillRect(st.x, st.y - 1, 1, 3);
      }
    }

    // Shooting star
    if (!meteor.active && elapsed >= meteor.nextAt) {
      spawnMeteor();
      meteor.nextAt = elapsed + 5.5 + Math.random() * 6.5;
    } else if (meteor.active) {
      meteor.life += dt;
      meteor.x += meteor.vx * dt;
      meteor.y += meteor.vy * dt;
      const a = Math.max(0, 1 - meteor.life / meteor.maxLife);
      for (let k = 0; k < 6; k++) {
        const tx = Math.round(meteor.x - meteor.vx * 0.014 * k);
        const ty = Math.round(meteor.y - meteor.vy * 0.014 * k);
        bg.fillStyle = k === 0 ? "rgba(255,255,255," + a.toFixed(2) + ")" : "rgba(255, 224, 110, " + (a * (1 - k / 6)).toFixed(2) + ")";
        bg.fillRect(tx, ty, k === 0 ? 2 : 1, k === 0 ? 2 : 1);
      }
      if (meteor.life >= meteor.maxLife) meteor.active = false;
    }

    // Santa sleigh + stardust trail
    drawSleigh(elapsed, dt);
    for (let i = stardust.length - 1; i >= 0; i--) {
      const p = stardust[i];
      p.life += dt;
      if (p.life >= p.maxLife) { stardust.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const a = 1 - p.life / p.maxLife;
      bg.globalAlpha = a * (Math.floor(p.life * 16) % 2 === 0 ? 1 : 0.55);
      bg.fillStyle = p.color;
      bg.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
    }
    bg.globalAlpha = 1;

    // Drifting outer-edge holiday surprises
    for (let i = 0; i < edgeItems.length; i++) {
      const it = edgeItems[i];
      it.y += it.vy * dt;
      it.x = it.baseX + Math.sin(elapsed * 1.1 + it.phase) * it.sway;
      drawSpriteOutline(bg, it.sprite, it.x, it.y, it.flip);
      drawSprite(bg, it.sprite, it.x, it.y, 1, it.flip, it.alpha);
      if (it.y > VH + 14) edgeItems[i] = spawnEdgeItem(i, false);
    }

    // 3-layer parallax pixel snow
    const wind = Math.sin(elapsed * 0.45) * 6;
    for (const f of flakes) {
      f.y += f.speedY * dt;
      f.x += (wind * (0.4 + f.layer * 0.35) + Math.cos(elapsed * f.swayFreq + f.phase) * f.swayAmp) * dt;
      if (f.y > VH + 4) { f.y = -4; f.x = Math.random() * VW; }
      if (f.x < -4) f.x = VW + 3;
      if (f.x > VW + 4) f.x = -3;
      const fx = Math.round(f.x);
      const fy = Math.round(f.y);
      bg.fillStyle = f.layer === 0
        ? "rgba(190, 220, 255, " + f.alpha + ")"
        : f.layer === 1
          ? "rgba(232, 244, 255, " + f.alpha + ")"
          : "rgba(255, 255, 255, " + f.alpha + ")";
      if (f.size === 3) {
        bg.fillRect(fx, fy - 1, 1, 3);
        bg.fillRect(fx - 1, fy, 3, 1);
      } else {
        bg.fillRect(fx, fy, f.size, f.size);
      }
    }

    // Foreground: garland / halos, peeking corner cameo, interactive sparkles
    drawTopGarland(elapsed);
    drawCameo(elapsed, dt);

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) { particles.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 45 * dt;
      const a = 1 - p.life / p.maxLife;
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      fg.globalAlpha = a;
      fg.fillStyle = p.color;
      if (p.kind === "star") {
        fg.fillRect(px - 2, py, 5, 1);
        fg.fillRect(px, py - 2, 1, 5);
        fg.fillStyle = "#ffffff";
        fg.fillRect(px, py, 1, 1);
      } else if (p.kind === "cross") {
        fg.fillRect(px - 1, py, 3, 1);
        fg.fillRect(px, py - 1, 1, 3);
      } else if (p.kind === "dot2") {
        fg.fillRect(px, py, 2, 2);
      } else {
        fg.fillRect(px, py, 1, 1);
      }
    }
    fg.globalAlpha = 1;
  }

  rafId = requestAnimationFrame(frame);

  return {
    emitSparkle,
    emitSnowPuff,
    triggerSleigh,
    triggerCameo,
    destroy() {
      destroyed = true;
      cancelAnimationFrame(rafId);
      bgCv.remove();
      fgCv.remove();
    },
  };
}
