// Winter Village living 16-bit backdrop: subtle horizontal parallax, stepped 16-bit pixel glow halos
// on streetlamps/lanterns/windows/moon, twinkling tree-star & ornament pixel glints, gentle pixel chimney
// smoke wisps, and 3-depth pixel-grid snow matching the 4px art grid on top of /img/stage.webp.
// Read-only with respect to gameplay simulation; honors reduced motion cleanly.

const TAU = Math.PI * 2;
const PX = 4; // 4 screen px per art pixel (matches Fireside Den 480x270 grid at 1920x1080)
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Normalized landmark coordinates on upgraded 1920x1080 stage.webp
const LAMPS = [
  { x: 0.184, y: 0.525, r: 84, ph: 0.3 },
  { x: 0.827, y: 0.505, r: 96, ph: 1.9 },
];

const LANTERNS = [
  { x: 0.382, y: 0.703, r: 40, ph: 0.5 },
  { x: 0.409, y: 0.728, r: 38, ph: 1.4 },
  { x: 0.449, y: 0.728, r: 40, ph: 2.3 },
  { x: 0.594, y: 0.728, r: 38, ph: 3.1 },
  { x: 0.624, y: 0.706, r: 40, ph: 4.0 },
];

const WINDOWS = [
  { x: 0.084, y: 0.453, r: 52, ph: 0.2 },
  { x: 0.042, y: 0.618, r: 48, ph: 1.5 },
  { x: 0.720, y: 0.570, r: 44, ph: 2.7 },
  { x: 0.938, y: 0.455, r: 56, ph: 3.6 },
  { x: 0.910, y: 0.628, r: 46, ph: 4.4 },
  { x: 0.971, y: 0.628, r: 46, ph: 5.1 },
];

const CHIMNEYS = [
  { x: 0.056, y: 0.215, ph: 0.0 },
  { x: 0.752, y: 0.432, ph: 2.1 },
  { x: 0.974, y: 0.245, ph: 4.2 },
];

const BULB_COLORS = ["#fff6b0", "#ff5c6c", "#68f08a", "#ffd23f", "#8ad8ff"];

// Crisp 16-bit stepped concentric pixel-grid glow (zero smooth radial gradients)
function drawPixelGlow(c, x, y, r, rgb, alpha) {
  const cx = Math.round(x / PX) * PX, cy = Math.round(y / PX) * PX;
  const rings = [
    { frac: 1.0, a: alpha * 0.28 },
    { frac: 0.66, a: alpha * 0.48 },
    { frac: 0.34, a: alpha * 0.85 },
  ];
  for (const ring of rings) {
    const gr = Math.max(1, Math.round((r * ring.frac) / PX));
    c.fillStyle = `rgba(${rgb},${ring.a.toFixed(3)})`;
    for (let dy = -gr; dy <= gr; dy++) {
      const span = Math.floor(Math.sqrt(Math.max(0, gr * gr - dy * dy)));
      if (span <= 0) continue;
      c.fillRect(cx - span * PX, cy + dy * PX, span * 2 * PX, PX);
    }
  }
}

export class VillageBackdrop {
  constructor() {
    this.pan = 0;
    this.lastT = null;
    let s = 20261223;
    const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
    // Seeded twinkling ornament glints inside the lowered center Christmas tree triangle
    this.bulbs = [];
    for (let i = 0; i < 24; i++) {
      const u = 0.08 + rnd() * 0.88;
      const halfW = 0.015 + u * 0.105;
      const x = 0.500 + (rnd() * 2 - 1) * halfW;
      const y = 0.275 + u * 0.415;
      this.bulbs.push({
        x, y,
        col: BULB_COLORS[i % BULB_COLORS.length],
        ph: rnd() * TAU,
        rate: 1.8 + rnd() * 2.4,
      });
    }
    // 3-depth crisp pixel-grid snow (quantized to 4px art grid)
    this.flakes = Array.from({ length: 80 }, (_, i) => {
      const layer = i < 32 ? 0 : i < 64 ? 1 : 2;
      return {
        x: rnd(),
        y: rnd(),
        layer,
        sz: layer === 2 ? 8 : 4,
        v: layer === 0 ? 0.045 + rnd() * 0.025 : layer === 1 ? 0.075 + rnd() * 0.04 : 0.115 + rnd() * 0.055,
        sway: rnd() * TAU,
        amp: layer === 0 ? 0.008 : layer === 1 ? 0.014 : 0.022,
        a: layer === 0 ? 0.48 : layer === 1 ? 0.74 : 0.88,
      };
    });
  }

  draw(c, img, game, W, H, still = false) {
    if (!img?.naturalWidth) {
      c.fillStyle = "#1a1446";
      c.fillRect(-20, -20, W + 40, H + 40);
      return;
    }
    const t = still ? 0 : (game.time - game.stageClockStart);
    const dt = this.lastT == null ? 0 : clamp(game.time - this.lastT, 0, 0.1);
    this.lastT = game.time;

    const live = game.fighters?.filter((f) => !f.ko) || [];
    const mid = live.length ? live.reduce((a, f) => a + f.x, 0) / live.length : W / 2;
    const targetPan = still ? 0 : clamp(((mid - W / 2) / (W / 2)) * -18, -18, 18);
    this.pan += (targetPan - this.pan) * Math.min(1, dt * 3.5);
    const ox = Math.round(this.pan / PX) * PX;

    const pad = 28;
    const dw = W + pad * 2, dh = H + pad * 2;
    c.drawImage(img, -pad + ox, -pad, dw, dh);
    if (still) return;

    const sx = (nx) => -pad + ox + nx * dw;
    const sy = (ny) => -pad + ny * dh;

    // 1. Stepped 16-bit pixel glow halos (moon, lamps, lanterns, windows, lowered tree star)
    c.save();
    c.globalCompositeOperation = "lighter";

    // Refined pixel moon halo (below P2 HUD)
    const mx = sx(0.775), my = sy(0.274), mp = 0.09 + 0.03 * Math.sin(t * 0.9);
    drawPixelGlow(c, mx, my, 92, "205,218,255", mp);

    // Streetlamps
    for (const lp of LAMPS) {
      const pulse = 0.20 + 0.06 * Math.sin(t * 3.2 + lp.ph) + 0.02 * Math.sin(t * 9.5 + lp.ph);
      drawPixelGlow(c, sx(lp.x), sy(lp.y), lp.r, "255,198,92", pulse);
    }

    // Tree-base lanterns
    for (const lt of LANTERNS) {
      const pulse = 0.16 + 0.05 * Math.sin(t * 4.4 + lt.ph);
      drawPixelGlow(c, sx(lt.x), sy(lt.y), lt.r, "255,204,96", pulse);
    }

    // Cottage windows subtle hearth pulse
    for (const w of WINDOWS) {
      const pulse = 0.08 + 0.035 * Math.sin(t * 2.4 + w.ph);
      drawPixelGlow(c, sx(w.x), sy(w.y), w.r, "255,186,84", pulse);
    }

    // Lowered center Christmas tree star topper pulsing 4-point pixel glint (clear of 98 timer!)
    const stx = Math.round(sx(0.500) / PX) * PX, sty = Math.round(sy(0.242) / PX) * PX;
    const stP = 0.65 + 0.35 * Math.sin(t * 3.6);
    drawPixelGlow(c, stx, sty, 48, "255,238,140", 0.26 * stP);
    const arm = Math.round((12 + 8 * stP) / PX) * PX;
    c.fillStyle = `rgba(255,252,220,${(0.76 * stP).toFixed(3)})`;
    c.fillRect(stx - arm, sty - 2, arm * 2, 4);
    c.fillRect(stx - 2, sty - arm, 4, arm * 2);

    // Crisp 16-bit twinkling ornament pixel crosses (quantized 8Hz)
    const tq = Math.floor(t * 8) / 8;
    for (const b of this.bulbs) {
      const lv = Math.sin(tq * b.rate + b.ph);
      if (lv > 0.68) {
        const bx = Math.round(sx(b.x) / PX) * PX, by = Math.round(sy(b.y) / PX) * PX;
        c.fillStyle = b.col;
        c.globalAlpha = 0.78;
        c.fillRect(bx - 4, by, 12, 4);
        c.fillRect(bx, by - 4, 4, 12);
        c.fillStyle = "#ffffff";
        c.globalAlpha = 0.95;
        c.fillRect(bx, by, 4, 4);
      }
    }
    c.restore();

    // 2. Gentle pixel chimney smoke puffs drifting up-right (4px-snapped)
    c.save();
    for (const ch of CHIMNEYS) {
      const bx = sx(ch.x), by = sy(ch.y);
      for (let k = 0; k < 4; k++) {
        const u = ((t * 0.28 + ch.ph + k * 0.25) % 1);
        const px = Math.round((bx + u * 34 + Math.sin(u * 5 + ch.ph) * 6) / PX) * PX;
        const py = Math.round((by - u * 78) / PX) * PX;
        const sz = Math.round((8 + u * 16) / PX) * PX;
        c.fillStyle = `rgba(210,224,248,${((1 - u) * 0.22).toFixed(3)})`;
        c.fillRect(px - (sz >> 1), py - (sz >> 1), sz, sz);
      }
    }
    c.restore();

    // 3. Far & mid pixel-square snow behind fighters (4px-snapped)
    c.save();
    for (const f of this.flakes) {
      if (f.layer === 2) continue;
      const ny = (f.y + f.v * t) % 1;
      const nx = (((f.x + Math.sin(t * 0.8 + f.sway) * f.amp + ox * (f.layer === 0 ? 0.0002 : 0.0004)) % 1) + 1) % 1;
      c.fillStyle = f.layer === 0 ? `rgba(214,228,255,${f.a})` : `rgba(242,248,255,${f.a})`;
      c.fillRect(Math.round((nx * W) / PX) * PX, Math.round((ny * H) / PX) * PX, f.sz, f.sz);
    }
    c.restore();
  }

  foreground(c, game, W, H, still = false) {
    if (still) return;
    const t = game.time - game.stageClockStart;
    c.save();
    for (const f of this.flakes) {
      if (f.layer !== 2) continue;
      const ny = (f.y + f.v * t) % 1;
      const nx = (((f.x + Math.sin(t * 1.1 + f.sway) * f.amp + (this.pan || 0) * 0.0014) % 1) + 1) % 1;
      c.fillStyle = `rgba(255,255,255,${f.a})`;
      c.fillRect(Math.round((nx * W) / PX) * PX, Math.round((ny * H) / PX) * PX, f.sz, f.sz);
    }
    c.restore();
  }
}
