// Pro-grade 2D pixel-art lighting, selective emissive bloom, floor light bounce,
// color-tinted arcade afterimages, and adaptive 60fps performance governor.
// Zero blur on sprites or HUD text; all fighter lighting is silhouette-masked (source-atop / destination-out).
// Optimized for Android TV WebView (NVIDIA Shield): cached rim masks, pre-rendered glow/pool sprites,
// 0.5x offscreen composite buffers, and rAF-aware adaptive governor.

import { isShieldApp } from "./inputHint.js";

const TAU = Math.PI * 2;

// Shield TV / low-end performance profile: turns off heavy lighting/bloom/afterimages/menu FX by default.
// Respects explicit overrides via window.__jbLightingQuality or localStorage.jb_lighting ("high"|"medium"|"low"|"off").
export function isPerfProfile(win = globalThis, nav = win?.navigator) {
  try {
    const ov = win?.__jbLightingQuality;
    if (ov === "off") return true;
    if (ov === "high" || ov === "medium" || ov === "low") return false;
    const saved = win?.localStorage?.getItem?.("jb_lighting");
    if (saved === "off") return true;
    if (saved === "high" || saved === "medium" || saved === "low") return false;
  } catch {}
  if (typeof window === "undefined" && win === globalThis) return false;
  if (isShieldApp(win, nav)) return true;
  const ua = String(nav?.userAgent || "");
  if (/Android/i.test(ua)) {
    const cores = Number(nav?.hardwareConcurrency || 0);
    const mem = Number(nav?.deviceMemory || 0);
    if ((cores > 0 && cores <= 4) || (mem > 0 && mem <= 3)) return true;
  }
  return false;
}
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
    // Winter Backyard: cool overcast Pacific Northwest winter daylight + warm cedar sauna glow on the left
    key: { x: 960, y: 120, rgb: [185, 215, 245], strength: 0.28, radius: 2100, flicker: 0 },
    lamps: [
      { x: 315, y: 635, rgb: [255, 178, 86], strength: 0.46, radius: 680 },
    ],
    ambient: { rgb: [175, 205, 240], alpha: 0.05 },
    pools: [
      { x: 340, y: 985, rx: 240, ry: 30, rgb: [255, 185, 95], alpha: 0.14, flicker: 0.06 },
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
    { x: 0.785, y: 0.690, r: 22, rgb: "255,155,55", a: 0.68, flicker: 1 },
    { x: 0.785, y: 0.735, r: 16, rgb: "255,220,115", a: 0.62, flicker: 1 },
    { x: 0.095, y: 0.44, r: 9, rgb: "255,215,95", a: 0.38, flicker: 0.4 },
    { x: 0.115, y: 0.56, r: 9, rgb: "255,105,115", a: 0.34, flicker: 0.4 },
    { x: 0.085, y: 0.65, r: 9, rgb: "115,235,165", a: 0.34, flicker: 0.4 },
    { x: 0.155, y: 0.31, r: 11, rgb: "145,195,255", a: 0.28, flicker: 0 },
  ],
  village: [
    // Winter Backyard warm cedar sauna LED strip & interior glass window emissives
    { x: 0.140, y: 0.540, r: 14, rgb: "255,186,88", a: 0.52, flicker: 0.10 },
    { x: 0.212, y: 0.585, r: 16, rgb: "255,175,78", a: 0.48, flicker: 0.12 },
    { x: 0.165, y: 0.610, r: 12, rgb: "255,196,105", a: 0.40, flicker: 0.08 },
  ],
  "holiday-house": [
    { x: 0.22, y: 0.46, r: 9, rgb: "255,210,110", a: 0.34, flicker: 0.25 },
    { x: 0.34, y: 0.43, r: 9, rgb: "255,115,120", a: 0.32, flicker: 0.25 },
    { x: 0.46, y: 0.41, r: 9, rgb: "120,235,165", a: 0.32, flicker: 0.25 },
    { x: 0.54, y: 0.41, r: 9, rgb: "255,220,120", a: 0.36, flicker: 0.25 },
    { x: 0.66, y: 0.43, r: 9, rgb: "120,205,255", a: 0.32, flicker: 0.25 },
    { x: 0.78, y: 0.46, r: 9, rgb: "255,210,110", a: 0.34, flicker: 0.25 },
    { x: 0.50, y: 0.52, r: 13, rgb: "255,205,118", a: 0.40, flicker: 0.15 },
  ],
};

// Pre-rendered stepped 16-bit pixel ellipse sprite cache (1 drawImage vs ~45 fillRects per pool)
const _poolSprites = new Map();
function getPoolSprite(rgb) {
  const key = `${rgb[0]},${rgb[1]},${rgb[2]}`;
  if (_poolSprites.has(key)) return _poolSprites.get(key);
  const gx = 32, gy = 6;
  const cv = makeCanvas(gx * 2 + 2, gy * 2 + 2);
  if (!cv) return null;
  const o = cv.getContext("2d");
  const cx = gx + 1, cy = gy + 1;
  const rings = [
    { f: 1.0, a: 0.30 },
    { f: 0.68, a: 0.55 },
    { f: 0.36, a: 0.90 },
  ];
  for (const r of rings) {
    const rx = Math.max(2, Math.round(gx * r.f));
    const ry = Math.max(1, Math.round(gy * r.f));
    o.fillStyle = `rgba(${key},${r.a})`;
    for (let dy = -ry; dy <= ry; dy++) {
      const ny = dy / Math.max(1, ry);
      const span = Math.floor(rx * Math.sqrt(Math.max(0, 1 - ny * ny)));
      if (span > 0) o.fillRect(cx - span, cy + dy, span * 2, 1);
    }
  }
  if (_poolSprites.size > 24) _poolSprites.clear();
  _poolSprites.set(key, cv);
  return cv;
}

// Pre-rendered radial glow stamp cache for selective bloom (zero per-frame createRadialGradient)
const _glowStamps = new Map();
function getGlowStamp(rgbStr) {
  if (_glowStamps.has(rgbStr)) return _glowStamps.get(rgbStr);
  const S = 48, R = S / 2;
  const cv = makeCanvas(S, S);
  if (!cv) return null;
  const o = cv.getContext("2d");
  const g = o.createRadialGradient(R, R, 0, R, R, R);
  g.addColorStop(0, `rgba(${rgbStr},1)`);
  g.addColorStop(0.5, `rgba(${rgbStr},0.42)`);
  g.addColorStop(1, "rgba(0,0,0,0)");
  o.fillStyle = g;
  o.fillRect(0, 0, S, S);
  if (_glowStamps.size > 32) _glowStamps.clear();
  _glowStamps.set(rgbStr, cv);
  return cv;
}

function drawSteppedPool(c, x, y, rx, ry, rgb, alpha) {
  if (alpha <= 0.008) return;
  const sp = getPoolSprite(rgb);
  const cx = Math.round(x / PX) * PX, cy = Math.round(y / 8) * 8;
  const dw = Math.max(16, Math.round((rx * 2) / PX) * PX);
  const dh = Math.max(16, Math.round((ry * 2) / 8) * 8);
  if (sp) {
    c.globalAlpha = clamp(alpha, 0, 1);
    c.imageSmoothingEnabled = false;
    c.drawImage(sp, cx - (dw >> 1), cy - (dh >> 1), dw, dh);
    return;
  }
  const P = 8;
  c.fillStyle = `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha.toFixed(3)})`;
  c.fillRect(cx - (dw >> 1), cy - (dh >> 1), dw, Math.max(P, dh));
}

export class LightingEngine {
  constructor() {
    this.rimCv = null;
    this.rimCache = new Map(); // fighterKey -> { key, cv }
    this.trailCv = null;
    this.emCv = null;
    this.blurCv = null;
    this.flashes = [];
    this.perfProfile = isPerfProfile();
    this.quality = this.perfProfile ? "off" : "high"; // "high" | "medium" | "low" | "off"
    this.emaMs = 6;        // render duration EMA (ms)
    this.emaRafMs = 16.67; // actual rAF frame interval EMA (ms)
    this.lastFrameAt = 0;
    this.slowStreak = 0;
    this.fastStreak = 0;
    this.lastRenderMs = 0;
  }

  reset() {
    this.flashes.length = 0;
    this.lastFrameAt = 0;
  }

  resolveQuality() {
    if (typeof window !== "undefined") {
      if (window.__jbLightingQuality) return window.__jbLightingQuality;
      try {
        const saved = window.localStorage?.getItem("jb_lighting");
        if (saved === "high" || saved === "medium" || saved === "low" || saved === "off") return saved;
      } catch {}
    }
    return this.quality;
  }

  isOff() {
    return this.resolveQuality() === "off";
  }

  // Called once per frame with rAF timestamp and render duration (ms).
  // Degrades quickly when real frame interval or render CPU exceeds 60fps budget; recovers with hysteresis.
  recordFrame(nowMs, renderMs) {
    this.lastRenderMs = renderMs;
    this.emaMs = this.emaMs * 0.85 + renderMs * 0.15;
    if (nowMs > 0) {
      if (this.lastFrameAt > 0) {
        const dt = nowMs - this.lastFrameAt;
        // Ignore tab-switch / pause gaps (> 150ms) and zero deltas
        if (dt > 1 && dt < 150) {
          this.emaRafMs = this.emaRafMs * 0.85 + dt * 0.15;
        }
      }
      this.lastFrameAt = nowMs;
    }
    if (typeof window !== "undefined" && window.__jbLightingQuality) return;
    if (this.quality === "off") return;
    const isSlow = this.emaRafMs > 22.0 || this.emaMs > 11.0;
    const isFast = this.emaRafMs < 17.5 && this.emaMs < 6.5;
    if (isSlow) {
      this.slowStreak++;
      this.fastStreak = 0;
      if (this.slowStreak >= 12) {
        this.slowStreak = 0;
        if (this.quality === "high") this.quality = "medium";
        else if (this.quality === "medium") this.quality = "low";
      }
    } else if (isFast) {
      this.slowStreak = Math.max(0, this.slowStreak - 1);
      this.fastStreak++;
      if (this.fastStreak >= 90) {
        this.fastStreak = 0;
        if (this.quality === "low") this.quality = "medium";
        else if (this.quality === "medium") this.quality = "high";
      }
    } else {
      this.slowStreak = Math.max(0, this.slowStreak - 1);
      this.fastStreak = 0;
    }
  }

  // Backward-compatible entry point
  recordFrameMs(ms) {
    const now = typeof performance !== "undefined" ? performance.now() : 0;
    this.recordFrame(now, ms);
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

  // Pixel-crisp silhouette-masked directional rim light + impact light bounce.
  // Uses 0.5x offscreen buffer (160x170 -> 4x fewer pixels) and per-fighter pose/light caching.
  drawFighterLighting(c, drawFrameFn, stageId, fx, fy, time, still = false, cacheTag = null) {
    const q = this.resolveQuality();
    if (q !== "high" && q !== "medium") return;
    const CW = 160, CH = 170, AX = 80, AY = 158, SCALE = 0.5;
    const L = this.sampleFighterLight(stageId, fx, fy, time, still);
    const stepPx = 5;
    const ox = Math.round(-L.lx * stepPx);
    const oy = Math.round(-L.ly * stepPx);
    // Quantize RGB to steps of 16 so tiny flicker doesn't bust the rim cache every frame
    const qr = L.rimRGB[0] & 0xf0, qg = L.rimRGB[1] & 0xf0, qb = L.rimRGB[2] & 0xf0;
    const poseKey = cacheTag ? `${cacheTag}|${ox},${oy}|${qr},${qg},${qb}` : null;

    let cv = null;
    let cacheHit = false;
    if (cacheTag) {
      const slotId = cacheTag.split("|")[0];
      let slot = this.rimCache.get(slotId);
      if (!slot) {
        if (this.rimCache.size >= 6) this.rimCache.clear();
        const fresh = makeCanvas(CW, CH);
        if (fresh) { slot = { key: null, cv: fresh }; this.rimCache.set(slotId, slot); }
      }
      if (slot) {
        cv = slot.cv;
        if (slot.key === poseKey) cacheHit = true;
        else slot.key = poseKey;
      }
    } else {
      cv = this.rimCv ||= makeCanvas(CW, CH);
    }
    if (!cv) return;

    if (!cacheHit) {
      const o = cv.getContext("2d");
      o.setTransform(1, 0, 0, 1, 0, 0);
      o.globalCompositeOperation = "source-over";
      o.globalAlpha = 1;
      o.clearRect(0, 0, CW, CH);
      o.imageSmoothingEnabled = false;
      o.scale(SCALE, SCALE);
      o.translate(AX / SCALE, AY / SCALE);
      drawFrameFn(o);

      o.globalCompositeOperation = "destination-out";
      o.translate(ox, oy);
      drawFrameFn(o);
      o.translate(-ox, -oy);

      o.globalCompositeOperation = "source-atop";
      o.fillStyle = `rgb(${qr},${qg},${qb})`;
      o.fillRect(-AX / SCALE, -AY / SCALE, CW / SCALE, CH / SCALE);
      o.globalCompositeOperation = "source-over";
      o.setTransform(1, 0, 0, 1, 0, 0);
    }

    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = L.rimAlpha;
    c.imageSmoothingEnabled = false;
    c.drawImage(cv, -AX / SCALE, -AY / SCALE, CW / SCALE, CH / SCALE);

    // 2. Brief silhouette-masked light bounce on heavy hits/specials (high quality only)
    if (L.bounce && q === "high") {
      const bcv = this.rimCv ||= makeCanvas(CW, CH);
      if (bcv) {
        const o = bcv.getContext("2d");
        o.setTransform(1, 0, 0, 1, 0, 0);
        o.globalCompositeOperation = "source-over";
        o.globalAlpha = 1;
        o.clearRect(0, 0, CW, CH);
        o.imageSmoothingEnabled = false;
        o.scale(SCALE, SCALE);
        o.translate(AX / SCALE, AY / SCALE);
        drawFrameFn(o);
        o.globalCompositeOperation = "source-atop";
        o.fillStyle = `rgb(${L.bounce.rgb[0]},${L.bounce.rgb[1]},${L.bounce.rgb[2]})`;
        o.fillRect(-AX / SCALE, -AY / SCALE, CW / SCALE, CH / SCALE);
        o.globalCompositeOperation = "source-over";
        o.setTransform(1, 0, 0, 1, 0, 0);
        c.globalAlpha = L.bounce.alpha;
        c.drawImage(bcv, -AX / SCALE, -AY / SCALE, CW / SCALE, CH / SCALE);
      }
    }
    c.restore();
  }

  // Crisp color-tinted arcade afterimage (0.5x offscreen buffer -> 4x fewer pixels)
  drawTintedAfterimage(c, drawFrameFn, tintColor, alpha) {
    if (alpha <= 0.01 || this.resolveQuality() === "off") return;
    const CW = 160, CH = 170, AX = 80, AY = 158, SCALE = 0.5;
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
    o.scale(SCALE, SCALE);
    o.translate(AX / SCALE, AY / SCALE);
    drawFrameFn(o);
    o.globalCompositeOperation = "source-atop";
    o.fillStyle = tintColor;
    o.fillRect(-AX / SCALE, -AY / SCALE, CW / SCALE, CH / SCALE);
    o.globalCompositeOperation = "source-over";
    o.setTransform(1, 0, 0, 1, 0, 0);
    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = alpha;
    c.imageSmoothingEnabled = false;
    c.drawImage(cv, -AX / SCALE, -AY / SCALE, CW / SCALE, CH / SCALE);
    c.restore();
  }

  // Selective bloom ONLY on bright emissives (high quality only; pre-rendered radial stamps -> zero per-frame gradients).
  drawSelectiveBloom(c, game, W, H, still = false) {
    if (this.resolveQuality() !== "high") return;
    const BW = 160, BH = 90;
    const blurCv = this.blurCv ||= makeCanvas(BW, BH);
    if (!blurCv) return;
    const bc = blurCv.getContext("2d");
    const sx = BW / W, sy = BH / H;
    const t = still ? 0 : (game.time - game.stageClockStart);

    bc.setTransform(1, 0, 0, 1, 0, 0);
    bc.clearRect(0, 0, BW, BH);
    bc.globalCompositeOperation = "lighter";
    bc.imageSmoothingEnabled = true;

    const spot = (x, y, r, rgbStr, alpha) => {
      if (alpha <= 0.01) return;
      const sp = getGlowStamp(rgbStr);
      if (!sp) return;
      bc.globalAlpha = clamp(alpha, 0, 1);
      const d = r * 2;
      bc.drawImage(sp, x - r, y - r, d, d);
    };

    // 1. Stage emissives (lamps, fireplace, fairy lights, sauna)
    const ems = STAGE_EMISSIVES[game.stageId] || STAGE_EMISSIVES["holiday-house"];
    for (let i = 0; i < ems.length; i++) {
      const e = ems[i];
      const pulse = still || !e.flicker ? 1 : 0.85 + 0.15 * Math.sin(t * (3.2 + (i % 4) * 1.1) + i * 1.7);
      spot(e.x * BW, e.y * BH, e.r * 0.55 * pulse, e.rgb, e.a);
    }

    // 2. Combat emissives: active hitsparks, fire, and special projectiles
    for (let i = 0; i < game.parts.length; i++) {
      const p = game.parts[i];
      const k = clamp(p.t / Math.max(0.01, p.life), 0, 1);
      if (p.type === "pburst") {
        const a = (1 - k) * (p.big ? 0.85 : 0.60);
        spot(p.x * sx, p.y * sy, (p.big ? 12 : 8) * (0.7 + 0.5 * k), p.block ? "125,228,255" : "255,215,105", a);
      } else if (p.type === "flame" || p.type === "fring" || p.type === "slash") {
        spot(p.x * sx, p.y * sy, 8, "255,148,52", (1 - k) * 0.55);
      }
    }

    for (let i = 0; i < game.ents.length; i++) {
      const e = game.ents[i];
      if (!e || e.dead) continue;
      if (e.kind === "bolt" || e.kind === "star" || e.kind === "ornament" || e.kind === "fire" || e.kind === "heart" || e.kind === "chordfx" || e.kind === "laser") {
        spot(e.x * sx, e.y * sy, 9, "255,225,135", 0.48);
      }
    }

    for (const fl of this.flashes) {
      const k = 1 - clamp(fl.t / fl.dur, 0, 1);
      const a = k * k * 0.72 * fl.intensity;
      const rgbStr = `${fl.rgb[0] & 0xf0},${fl.rgb[1] & 0xf0},${fl.rgb[2] & 0xf0}`;
      spot(fl.x * sx, fl.y * sy, fl.radius * sx * 0.48, rgbStr, a);
    }

    bc.globalAlpha = 1;
    c.save();
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = 0.52;
    c.imageSmoothingEnabled = true;
    c.drawImage(blurCv, 0, 0, W, H);
    c.restore();
  }
}
