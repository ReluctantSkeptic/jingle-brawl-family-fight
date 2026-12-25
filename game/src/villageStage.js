// Winter Backyard living 16-bit backdrop: subtle horizontal parallax, stepped 16-bit warm sauna glow,
// gentle sauna pipe steam wisps, and 3-depth pixel-grid snow matching the 4px art grid on top of
// /img/stages/winter-backyard.webp. Read-only with respect to gameplay simulation; honors reduced motion.

const TAU = Math.PI * 2;
const PX = 4; // 4 screen px per art pixel at 1920x1080
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Normalized landmark coordinates on 1920x1080 winter-backyard.webp
const SAUNA_GLOWS = [
  { x: 0.140, y: 0.540, r: 86, ph: 0.4 },  // recessed cedar porch LED strip
  { x: 0.212, y: 0.585, r: 92, ph: 1.7 },  // warm glowing glass sauna window
];

const SAUNA_PIPES = [
  { x: 0.125, y: 0.365, ph: 0.0 },
  { x: 0.228, y: 0.365, ph: 2.3 },
];

// Pre-rendered crisp 16-bit stepped concentric pixel-grid glow sprite (2 drawImages vs ~280 fillRects/frame)
let _saunaGlowSprite = null;
function getSaunaGlowSprite() {
  if (_saunaGlowSprite) return _saunaGlowSprite;
  const gr = 23, S = gr * 2 + 2, cx = gr + 1, cy = gr + 1;
  const cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(S, S)
    : (typeof document !== "undefined" ? Object.assign(document.createElement("canvas"), { width: S, height: S }) : null);
  if (!cv) return null;
  const o = cv.getContext("2d");
  const rings = [
    { frac: 1.0, a: 0.26 },
    { frac: 0.66, a: 0.46 },
    { frac: 0.34, a: 0.82 },
  ];
  for (const ring of rings) {
    const rr = Math.max(1, Math.round(gr * ring.frac));
    o.fillStyle = `rgba(255,178,76,${ring.a})`;
    for (let dy = -rr; dy <= rr; dy++) {
      const span = Math.floor(Math.sqrt(Math.max(0, rr * rr - dy * dy)));
      if (span > 0) o.fillRect(cx - span, cy + dy, span * 2, 1);
    }
  }
  _saunaGlowSprite = cv;
  return cv;
}
function drawPixelGlow(c, x, y, r, _rgb, alpha) {
  const sp = getSaunaGlowSprite();
  const cx = Math.round(x / PX) * PX, cy = Math.round(y / PX) * PX;
  const d = Math.max(PX * 4, Math.round((r * 2) / PX) * PX);
  if (sp) {
    c.globalAlpha = clamp(alpha, 0, 1);
    c.imageSmoothingEnabled = false;
    c.drawImage(sp, cx - (d >> 1), cy - (d >> 1), d, d);
  }
}

export class VillageBackdrop {
  constructor() {
    this.pan = 0;
    this.lastT = null;
    let s = 20261224;
    const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
    // 3-depth crisp pixel-grid snow (quantized to 4px art grid)
    this.flakes = Array.from({ length: 76 }, (_, i) => {
      const layer = i < 30 ? 0 : i < 60 ? 1 : 2;
      return {
        x: rnd(),
        y: rnd(),
        layer,
        sz: layer === 2 ? 8 : 4,
        v: layer === 0 ? 0.042 + rnd() * 0.022 : layer === 1 ? 0.070 + rnd() * 0.036 : 0.110 + rnd() * 0.050,
        sway: rnd() * TAU,
        amp: layer === 0 ? 0.008 : layer === 1 ? 0.014 : 0.020,
        a: layer === 0 ? 0.42 : layer === 1 ? 0.70 : 0.86,
      };
    });
  }

  draw(c, img, game, W, H, still = false) {
    if (!img?.naturalWidth) {
      c.fillStyle = "#c8d6e6";
      c.fillRect(-20, -20, W + 40, H + 40);
      return;
    }
    const t = still ? 0 : (game.time - game.stageClockStart);
    const dt = this.lastT == null ? 0 : clamp(game.time - this.lastT, 0, 0.1);
    this.lastT = game.time;

    const live = game.fighters?.filter((f) => !f.ko) || [];
    const mid = live.length ? live.reduce((a, f) => a + f.x, 0) / live.length : W / 2;
    const targetPan = 0;   // Winter Backyard: art locked (no parallax pan) so the planter-wall collision matches the drawing exactly
    this.pan += (targetPan - this.pan) * Math.min(1, dt * 3.5);
    const ox = Math.round(this.pan / PX) * PX;

    const pad = 16;
    const dw = W + pad * 2, dh = H + pad * 2;
    c.save();
    c.imageSmoothingEnabled = false;
    c.drawImage(img, -pad + ox, -pad, dw, dh);
    c.restore();
    if (still) return;

    const sx = (nx) => -pad + ox + nx * dw;
    const sy = (ny) => -pad + ny * dh;

    const perfOff = !!game?.lighting?.isOff?.();
    // 1. Stepped 16-bit warm sauna interior & LED glow halos
    if (!perfOff) {
    c.save();
    c.globalCompositeOperation = "lighter";
    for (const g of SAUNA_GLOWS) {
      const pulse = 0.13 + 0.04 * Math.sin(t * 2.6 + g.ph) + 0.015 * Math.sin(t * 7.2 + g.ph);
      drawPixelGlow(c, sx(g.x), sy(g.y), g.r, "255,178,76", pulse);
    }
    c.restore();
    }

    // 2. Gentle pixel steam puffs rising from the two sauna rooftop pipes (4px-snapped)
    c.save();
    for (const ch of SAUNA_PIPES) {
      const bx = sx(ch.x), by = sy(ch.y);
      for (let k = 0; k < 4; k++) {
        const u = ((t * 0.26 + ch.ph + k * 0.25) % 1);
        const px = Math.round((bx + u * 26 + Math.sin(u * 5.2 + ch.ph) * 6) / PX) * PX;
        const py = Math.round((by - u * 68) / PX) * PX;
        const sz = Math.round((8 + u * 14) / PX) * PX;
        c.fillStyle = `rgba(232,240,250,${((1 - u) * 0.24).toFixed(3)})`;
        c.fillRect(px - (sz >> 1), py - (sz >> 1), sz, sz);
      }
    }
    c.restore();

    // 3. Far & mid pixel-square snow behind fighters (4px-snapped)
    c.save();
    const lowQ = game.lighting?.resolveQuality?.() === "low";
    for (let i = 0; i < this.flakes.length; i++) {
      if (lowQ && (i & 1)) continue;
      const f = this.flakes[i];
      if (f.layer === 2) continue;
      const ny = (f.y + f.v * t) % 1;
      const nx = (((f.x + Math.sin(t * 0.8 + f.sway) * f.amp + ox * (f.layer === 0 ? 0.0002 : 0.0004)) % 1) + 1) % 1;
      c.fillStyle = f.layer === 0 ? `rgba(220,234,250,${f.a})` : `rgba(248,252,255,${f.a})`;
      c.fillRect(Math.round((nx * W) / PX) * PX, Math.round((ny * H) / PX) * PX, f.sz, f.sz);
    }
    c.restore();
  }

  foreground(c, game, W, H, still = false) {
    if (still) return;
    const t = game.time - game.stageClockStart;
    c.save();
    const lowQ = game.lighting?.resolveQuality?.() === "low";
    for (let i = 0; i < this.flakes.length; i++) {
      if (lowQ && (i & 1)) continue;
      const f = this.flakes[i];
      if (f.layer !== 2) continue;
      const ny = (f.y + f.v * t) % 1;
      const nx = (((f.x + Math.sin(t * 1.1 + f.sway) * f.amp + (this.pan || 0) * 0.0014) % 1) + 1) % 1;
      // Keep the top HUD strip completely clear of foreground snow
      if (ny < 0.14) continue;
      c.fillStyle = `rgba(255,255,255,${f.a})`;
      c.fillRect(Math.round((nx * W) / PX) * PX, Math.round((ny * H) / PX) * PX, f.sz, f.sz);
    }
    c.restore();
  }
}
