// Pro-grade 2D pixel-art lighting, selective emissive bloom, floor light bounce,
// color-tinted arcade afterimages, and adaptive 60fps performance governor.
// Zero blur on sprites or HUD text; all fighter lighting is silhouette-masked (source-atop / destination-out).

const TAU = Math.PI * 2;
const PX = 4; // 16-bit art pixel grid at 1920x1080
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const quantize = (v, steps = 4) => Math.round(clamp(v, 0, 1) * steps) / steps;

function makeCanvas(w, h) {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  if (typeof document !== "undefined") {
    const cv = document.createElement("canvas");
    cv.width = w; cv.height = h;
    return cv;
  }
  return null;
}

// Per-stage light rigs in 1920x1080 world coordinates
export const STAGE_RIGS = {
  fireside: {
    key: { x: 1520, y: 700, rgb: [255, 168, 72], strength: 0.44, radius: 1350, flicker: 0.14 },
    fill: { x: 240, y: 400, rgb: [110, 170, 255], strength: 0.22, radius: 1050, flicker: 0 },
    ambient: { rgb: [255, 185, 115], alpha: 0.08 },
    pools: [
      { x: 1470, y: 985, rx: 320, ry: 42, rgb: [255, 154, 58], alpha: 0.20, flicker: 0.16 },
    ],
  },
  village: {
    key: { x: 1540, y: 190, rgb: [128, 192, 255], strength: 0.34, radius: 1950, flicker: 0 },
    lamps: [
      { x: 353, y: 567, rgb: [255, 208, 112], strength: 0.42, radius: 460 },
      { x: 1588, y: 545, rgb: [255, 208, 112], strength: 0.42, radius: 480 },
    ],
    ambient: { rgb: [115, 165, 255], alpha: 0.06 },
    pools: [
      { x: 353, y: 985, rx: 190, ry: 28, rgb: [255, 205, 110], alpha: 0.15, flicker: 0.05 },
      { x: 1588, y: 985, rx: 200, ry: 28, rgb: [255, 205, 110], alpha: 0.15, flicker: 0.05 },
    ],
  },
  "holiday-house": {
    key: { x: 960, y: 140, rgb: [165, 215, 255], strength: 0.30, radius: 1900, flicker: 0 },
    lamps: [
      { x: 960, y: 540, rgb: [255, 212, 128], strength: 0.26, radius: 720 },
    ],
    ambient: { rgb: [155, 200, 255], alpha: 0.05 },
    pools: [
      { x: 960, y: 985, rx: 260, ry: 26, rgb: [255, 214, 132], alpha: 0.10, flicker: 0.04 },
    ],
  },
};

// Stage emissive points for selective bloom (normalized 0..1)
const STAGE_EMISSIVES = {
  fireside: [
    { x: 0.785, y: 0.690, r: 22, col: "rgba(255,155,55,0.68)", flicker: 1 },
    { x: 0.785, y: 0.735, r: 16, col: "rgba(255,220,115,0.62)", flicker: 1 },
    { x: 0.095, y: 0.44, r: 9, col: "rgba(255,215,95,0.38)", flicker: 0.4 },
    { x: 0.115, y: 0.56, r: 9, col: "rgba(255,105,115,0.34)", flicker: 0.4 },
    { x: 0.085, y: 0.65, r: 9, col: "rgba(115,235,165,0.34)", flicker: 0.4 },
    { x: 0.155, y: 0.31, r: 11, col: "rgba(145,195,255,0.28)", flicker: 0 },
  ],
  village: [
    { x: 0.184, y: 0.525, r: 15, col: "rgba(255,215,120,0.62)", flicker: 0.18 },
    { x: 0.827, y: 0.505, r: 16, col: "rgba(255,215,120,0.64)", flicker: 0.18 },
    { x: 0.500, y: 0.258, r: 13, col: "rgba(255,238,140,0.60)", flicker: 0.35 },
    { x: 0.382, y: 0.703, r: 7, col: "rgba(255,200,105,0.42)", flicker: 0.2 },
    { x: 0.449, y: 0.728, r: 7, col: "rgba(255,200,105,0.42)", flicker: 0.2 },
    { x: 0.594, y: 0.728, r: 7, col: "rgba(255,200,105,0.42)", flicker: 0.2 },
    { x: 0.624, y: 0.706, r: 7, col: "rgba(255,200,105,0.42)", flicker: 0.2 },
    { x: 0.084, y: 0.453, r: 9, col: "rgba(255,192,98,0.34)", flicker: 0.1 },
    { x: 0.938, y: 0.455, r: 10, col: "rgba(255,192,98,0.36)", flicker: 0.1 },
    { x: 0.835, y: 0.185, r: 13, col: "rgba(180,220,255,0.32)", flicker: 0 },
  ],
  "holiday-house": [
    { x: 0.22, y: 0.46, r: 9, col: "rgba(255,210,110,0.34)", flicker: 0.25 },
    { x: 0.34, y: 0.43, r: 9, col: "rgba(255,115,120,0.32)", flicker: 0.25 },
    { x: 0.46, y: 0.41, r: 9, col: "rgba(120,235,165,0.32)", flicker: 0.25 },
    { x: 0.54, y: 0.41, r: 9, col: "rgba(255,220,120,0.36)", flicker: 0.25 },
    { x: 0.66, y: 0.43, r: 9, col: "rgba(120,205,255,0.32)", flicker: 0.25 },
    { x: 0.78, y: 0.46, r: 9, col: "rgba(255,210,110,0.34)", flicker: 0.25 },
    { x: 0.50, y: 0.52, r: 13, col: "rgba(255,205,118,0.40)", flicker: 0.15 },
  ],
};

function drawSteppedPool(c, x, y, rx, ry, rgb, alpha) {
  if (alpha <= 0.008) return;
  const P = 8; // 8px vertical step on wide floor pools (half the fillRects, same crisp pixel-grid aesthetic)
  const cx = Math.round(x / PX) * PX, cy = Math.round(y / P) * P;
  const rings = [
    { f: 1.0, a: alpha * 0.30 },
    { f: 0.68, a: alpha * 0.55 },
    { f: 0.36, a: alpha * 0.90 },
  ];
  for (const r of rings) {
    const gx = Math.max(2, Math.round((rx * r.f) / PX));
    const gy = Math.max(1, Math.round((ry * r.f) / P));
    c.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${r.a.toFixed(3)})`;
    for (let dy = -gy; dy <= gy; dy++) {
      const ny = dy / Math.max(1, gy);
      const span = Math.floor(gx * Math.sqrt(Math.max(0, 1 - ny * ny)));
      if (span > 0) c.fillRect(cx - span * PX, cy + dy * P, span * 2 * PX, P);
    }
  }
}

export class LightingEngine {
  constructor() {
    this.rimCv = null;
    this.trailCv = null;
    this.emCv = null;
    this.blurCv = null;
    this.flashes = [];
    this.quality = "high"; // "high" | "medium" | "low"
    this.emaMs = 4;
    this.slowStreak = 0;
    this.lastRenderMs = 0;
  }

  reset() {
    this.flashes.length = 0;
  }

  resolveQuality() {
    if (typeof window !== "undefined") {
      if (window.__jbLightingQuality) return window.__jbLightingQuality;
      try {
        const saved = window.localStorage?.getItem("jb_lighting");
        if (saved === "high" || saved === "medium" || saved === "low") return saved;
      } catch {}
    }
    return this.quality;
  }

  // Called once per frame with render duration in ms; auto-degrades gently on weak devices
  recordFrameMs(ms) {
    this.lastRenderMs = ms;
    this.emaMs = this.emaMs * 0.92 + ms * 0.08;
    if (typeof window !== "undefined" && window.__jbLightingQuality) return;
    if (this.emaMs > 14.5) {
      this.slowStreak++;
      if (this.slowStreak >= 30) {
        this.slowStreak = 0;
        if (this.quality === "high") this.quality = "medium";
        else if (this.quality === "medium") this.quality = "low";
      }
    } else {
      this.slowStreak = Math.max(0, this.slowStreak - 1);
    }
  }

  addFlash(x, y, rgb = [255, 224, 130], radius = 360, dur = 0.22, intensity = 0.9) {
    if (this.flashes.length >= 6) this.flashes.shift();
    this.flashes.push({ x, y, rgb, radius, t: 0, dur, intensity });
  }

  update(dt) {
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const fl = this.flashes[i];
      fl.t += dt;
      if (fl.t >= fl.dur) this.flashes.splice(i, 1);
    }
  }

  // Stepped 16-bit pixel floor light pools (stage lamps/hearth + combat impact bounce)
  drawFloorBounce(c, stageId, groundY, time, still = false) {
    if (this.resolveQuality() === "off") return;
    const rig = STAGE_RIGS[stageId] || STAGE_RIGS["holiday-house"];
    c.save();
    c.globalCompositeOperation = "lighter";
    if (rig.pools) {
      for (const p of rig.pools) {
        const flick = still || !p.flicker ? 1 : 1 + p.flicker * (0.6 * Math.sin(time * 7.3 + p.x * 0.01) + 0.4 * Math.sin(time * 13.7));
        drawSteppedPool(c, p.x, groundY - 4, p.rx, p.ry, p.rgb, p.alpha * flick);
      }
    }
    for (const fl of this.flashes) {
      const k = 1 - clamp(fl.t / fl.dur, 0, 1);
      const q = quantize(k * k, 4);
      if (q <= 0) continue;
      const rx = fl.radius * (0.55 + 0.35 * (1 - k));
      drawSteppedPool(c, fl.x, groundY - 2, rx, Math.max(24, rx * 0.14), fl.rgb, 0.30 * fl.intensity * q);
    }
    c.restore();
  }

  // Compute dominant directional rim vector + color + ambient bounce for a fighter at (fx, fy)
  sampleFighterLight(stageId, fx, fy, time, still = false) {
    const rig = STAGE_RIGS[stageId] || STAGE_RIGS["holiday-house"];
    let r = 0, g = 0, b = 0, dx = 0, dy = 0, wSum = 0;

    const addSource = (sx, sy, rgb, strength, radius, flicker = 0) => {
      const vx = sx - fx, vy = sy - (fy - 110);
      const dist = Math.hypot(vx, vy) || 1;
      const att = clamp(1 - dist / radius, 0.08, 1);
      const fl = still || !flicker ? 1 : 1 + flicker * (0.65 * Math.sin(time * 8.1 + sx * 0.01) + 0.35 * Math.sin(time * 15.3));
      const w = strength * att * fl;
      if (w <= 0.01) return;
      r += rgb[0] * w; g += rgb[1] * w; b += rgb[2] * w;
      dx += (vx / dist) * w; dy += (vy / dist) * w;
      wSum += w;
    };

    if (rig.key) addSource(rig.key.x, rig.key.y, rig.key.rgb, rig.key.strength, rig.key.radius, rig.key.flicker);
    if (rig.fill) addSource(rig.fill.x, rig.fill.y, rig.fill.rgb, rig.fill.strength, rig.fill.radius, rig.fill.flicker);
    if (rig.lamps) {
      for (const lp of rig.lamps) addSource(lp.x, lp.y, lp.rgb, lp.strength, lp.radius, 0.05);
    }

    let bounceR = 0, bounceG = 0, bounceB = 0, bounceA = 0;
    for (const fl of this.flashes) {
      const k = 1 - clamp(fl.t / fl.dur, 0, 1);
      const dist = Math.hypot(fl.x - fx, fl.y - (fy - 110));
      const att = clamp(1 - dist / (fl.radius * 1.4), 0, 1);
      const w = k * k * att * fl.intensity;
      if (w <= 0.02) continue;
      addSource(fl.x, fl.y, fl.rgb, w * 0.85, fl.radius * 1.5, 0);
      bounceR += fl.rgb[0] * w; bounceG += fl.rgb[1] * w; bounceB += fl.rgb[2] * w;
      bounceA += w;
    }

    const rimRGB = wSum > 0 ? [Math.min(255, Math.round(r / wSum)), Math.min(255, Math.round(g / wSum)), Math.min(255, Math.round(b / wSum))] : [255, 240, 200];
    const dirLen = Math.hypot(dx, dy) || 1;
    const rimAlpha = quantize(clamp(wSum * 0.82, 0.14, 0.44), 4);
    const bounce = bounceA > 0.04 ? {
      rgb: [Math.min(255, Math.round(bounceR / bounceA)), Math.min(255, Math.round(bounceG / bounceA)), Math.min(255, Math.round(bounceB / bounceA))],
      alpha: quantize(clamp(bounceA * 0.30, 0.08, 0.28), 3),
    } : null;

    return {
      lx: dx / dirLen,
      ly: dy / dirLen,
      rimRGB,
      rimAlpha,
      ambient: rig.ambient,
      bounce,
    };
  }

  // Pixel-crisp silhouette-masked directional rim light + subtle stage ambient + impact light bounce.
  // Called inside drawAtlasFighter's transformed local coordinate system (origin at fighter feet).
  drawFighterLighting(c, drawFrameFn, stageId, fx, fy, time, still = false) {
    if (this.resolveQuality() !== "high") return;
    const CW = 320, CH = 340, AX = 160, AY = 316;
    const cv = this.rimCv ||= makeCanvas(CW, CH);
    if (!cv) return;
    const o = cv.getContext("2d");
    const L = this.sampleFighterLight(stageId, fx, fy, time, still);

    // 1. Directional pixel-crisp rim mask: silhouette minus offset silhouette -> strictly inside sprite edge
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.globalCompositeOperation = "source-over";
    o.globalAlpha = 1;
    o.clearRect(0, 0, CW, CH);
    o.imageSmoothingEnabled = false;
    o.translate(AX, AY);
    drawFrameFn(o);

    const stepPx = 5;
    const ox = Math.round(-L.lx * stepPx);
    const oy = Math.round(-L.ly * stepPx);
    o.globalCompositeOperation = "destination-out";
    o.translate(ox, oy);
    drawFrameFn(o);
    o.translate(-ox, -oy);

    o.globalCompositeOperation = "source-atop";
    o.fillStyle = `rgb(${L.rimRGB[0]},${L.rimRGB[1]},${L.rimRGB[2]})`;
    o.fillRect(-AX, -AY, CW, CH);
    o.globalCompositeOperation = "source-over";
    o.setTransform(1, 0, 0, 1, 0, 0);

    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = L.rimAlpha;
    c.imageSmoothingEnabled = false;
    c.drawImage(cv, -AX, -AY);

    // 2. Brief silhouette-masked light bounce on heavy hits/specials
    if (L.bounce) {
      o.setTransform(1, 0, 0, 1, 0, 0);
      o.globalCompositeOperation = "source-over";
      o.clearRect(0, 0, CW, CH);
      o.translate(AX, AY);
      drawFrameFn(o);
      o.globalCompositeOperation = "source-atop";
      o.fillStyle = `rgb(${L.bounce.rgb[0]},${L.bounce.rgb[1]},${L.bounce.rgb[2]})`;
      o.fillRect(-AX, -AY, CW, CH);
      o.globalCompositeOperation = "source-over";
      o.setTransform(1, 0, 0, 1, 0, 0);
      c.globalAlpha = L.bounce.alpha;
      c.drawImage(cv, -AX, -AY);
    }
    c.restore();
  }

  // Crisp color-tinted arcade afterimage (Marvel vs. Capcom / SF Alpha style, zero blur)
  drawTintedAfterimage(c, drawFrameFn, tintColor, alpha) {
    if (alpha <= 0.01 || this.resolveQuality() === "off") return;
    const CW = 320, CH = 340, AX = 160, AY = 316;
    const cv = this.trailCv ||= makeCanvas(CW, CH);
    if (!cv) {
      c.save(); c.globalAlpha = alpha; drawFrameFn(c); c.restore();
      return;
    }
    const o = cv.getContext("2d");
    o.setTransform(1, 0, 0, 1, 0, 0);
    o.globalCompositeOperation = "source-over";
    o.globalAlpha = 1;
    o.clearRect(0, 0, CW, CH);
    o.imageSmoothingEnabled = false;
    o.translate(AX, AY);
    drawFrameFn(o);
    o.globalCompositeOperation = "source-atop";
    o.fillStyle = tintColor;
    o.fillRect(-AX, -AY, CW, CH);
    o.globalCompositeOperation = "source-over";
    o.setTransform(1, 0, 0, 1, 0, 0);
    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = alpha;
    c.imageSmoothingEnabled = false;
    c.drawImage(cv, -AX, -AY);
    c.restore();
  }

  // Selective bloom ONLY on bright emissives (2-pass downscaled 320x180 -> 160x90 -> lighter).
  // Never blurs sprites or HUD text; ultra-fast on Android TV WebView.
  drawSelectiveBloom(c, game, W, H, still = false) {
    const q = this.resolveQuality();
    if (q === "low" || q === "off") return;
    const EW = 320, EH = 180, BW = 160, BH = 90;
    const emCv = this.emCv ||= makeCanvas(EW, EH);
    const blurCv = this.blurCv ||= makeCanvas(BW, BH);
    if (!emCv || !blurCv) return;
    const ec = emCv.getContext("2d");
    const bc = blurCv.getContext("2d");
    const sx = EW / W, sy = EH / H;
    const t = still ? 0 : (game.time - game.stageClockStart);

    ec.setTransform(1, 0, 0, 1, 0, 0);
    ec.clearRect(0, 0, EW, EH);
    ec.globalCompositeOperation = "lighter";

    const spot = (x, y, r, col) => {
      const g = ec.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, col);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ec.fillStyle = g;
      ec.beginPath();
      ec.arc(x, y, r, 0, TAU);
      ec.fill();
    };

    // 1. Stage emissives (lamps, fireplace, fairy lights, tree star)
    const ems = STAGE_EMISSIVES[game.stageId] || STAGE_EMISSIVES["holiday-house"];
    for (let i = 0; i < ems.length; i++) {
      const e = ems[i];
      const pulse = still || !e.flicker ? 1 : 0.85 + 0.15 * Math.sin(t * (3.2 + (i % 4) * 1.1) + i * 1.7);
      spot(e.x * EW, e.y * EH, e.r * pulse, e.col);
    }

    // 2. Combat emissives: active hitsparks, fire, and special projectiles
    for (let i = 0; i < game.parts.length; i++) {
      const p = game.parts[i];
      const k = clamp(p.t / Math.max(0.01, p.life), 0, 1);
      if (p.type === "pburst") {
        const a = (1 - k) * (p.big ? 0.85 : 0.60);
        const col = p.block ? `rgba(125,228,255,${a.toFixed(3)})` : `rgba(255,215,105,${a.toFixed(3)})`;
        spot(p.x * sx, p.y * sy, (p.big ? 22 : 14) * (0.7 + 0.5 * k), col);
      } else if (p.type === "flame" || p.type === "fring" || p.type === "slash") {
        const a = (1 - k) * 0.55;
        spot(p.x * sx, p.y * sy, 14, `rgba(255,148,52,${a.toFixed(3)})`);
      }
    }

    for (let i = 0; i < game.ents.length; i++) {
      const e = game.ents[i];
      if (!e || e.dead) continue;
      if (e.kind === "bolt" || e.kind === "star" || e.kind === "ornament" || e.kind === "fire" || e.kind === "heart" || e.kind === "chordfx" || e.kind === "laser") {
        spot(e.x * sx, e.y * sy, 16, "rgba(255,225,135,0.48)");
      }
    }

    for (const fl of this.flashes) {
      const k = 1 - clamp(fl.t / fl.dur, 0, 1);
      const a = k * k * 0.72 * fl.intensity;
      spot(fl.x * sx, fl.y * sy, fl.radius * sx * 0.45, `rgba(${fl.rgb[0]},${fl.rgb[1]},${fl.rgb[2]},${a.toFixed(3)})`);
    }

    // 3. Soft 2-pass downsample bloom (zero ctx.filter overhead on Shield WebView)
    bc.setTransform(1, 0, 0, 1, 0, 0);
    bc.clearRect(0, 0, BW, BH);
    bc.imageSmoothingEnabled = true;
    bc.drawImage(emCv, 0, 0, BW, BH);

    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = 0.52;
    c.imageSmoothingEnabled = true;
    c.drawImage(blurCv, 0, 0, W, H);
    c.restore();
  }
}
