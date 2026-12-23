// Small pixel-art hit bursts and dust puffs (Dec 4, replaces the vector star/spark impacts).
// Frames are rasterized once on a tiny grid (dark 2 px outline like the sprites, flat 3-tone fill) and drawn at about the
// sprites' own on-stage pixel density (ART_PX stage px per art pixel) with the same high-quality smoothing the fighters use.
// A burst can be stretched along the hit (up to MAX_COVER x wide, only sqrt of that tall) so it spans the gap between a short
// drawn limb and the target's body without turning into a big star.

export const ART_PX = 1.4;            // ~ an adult sprite's stage scale (1.25 x height 1.04-1.11)
export const MAX_COVER = 4;          // horizontal stretch cap (a kid's short drawn jab at full gameplay range)
export const BURST_FRAMES = 5, PUFF_FRAMES = 4;
const PAL = [null, "#1c1020", "#ff8a24", "#ffd84a", "#fff8e0", "#ffffff", "#d6e2f6", "#9fb1d4"];
const PAL_BLOCK = [null, "#10203a", "#3f8fe0", "#9fe3ff", "#e8f8ff", "#ffffff", "#d6e2f6", "#9fb1d4"];   // polish r2: a guarded hit sparks cool blue
const cache = new Map();

/** palette-index grid for burst frame k (0..BURST_FRAMES-1); n x n, values index PAL (0 = empty). Pure, testable. */
export function burstGrid(k, big = false) {
  const n = big ? 33 : 25, c = (n - 1) / 2, spikes = big ? 8 : 6;
  const r = [0.45, 0.85, 1, 0.92, 0.75][k] * (c - 2), hollow = [0, 0, 0.28, 0.58, 0.82][k] * r;
  const g = Array.from({ length: n }, () => new Array(n).fill(0));
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = x - c, dy = y - c, d = Math.hypot(dx, dy), th = Math.atan2(dy, dx);
    const R = r * (0.42 + 0.58 * Math.pow(Math.abs(Math.cos((spikes / 2) * th)), 3));
    if (d > R || d < hollow) continue;
    if (k === 4 && ((x * 7 + y * 13) % 5)) continue;               // last frame: breaks up into sparkles
    const q = d / Math.max(1, R);
    g[y][x] = q < 0.38 ? 5 : q < 0.66 ? 3 : 2;
  }
  return outline(g, 1);
}

/** dust puff frame k: three soft blobs that swell and thin out. */
export function puffGrid(k) {
  const n = 17, g = Array.from({ length: n }, () => new Array(n).fill(0)), grow = [0.55, 0.8, 1, 1][k];
  const blobs = [[8, 10, 4.2], [5, 9, 3.2], [11.5, 9.5, 3.4], [8, 6.8, 3]];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    for (const [bx, by, br] of blobs) {
      const d = Math.hypot(x - bx, y - by); if (d > br * grow) continue;
      if (k === 3 && (x + y) % 2) break;                             // last frame dithers away
      g[y][x] = y > by + br * grow * 0.35 ? 6 : d < br * grow * 0.55 ? 5 : 6; break;
    }
  }
  return outline(g, 1, 7);
}

function outline(g, width, color = 1) {
  const n = g.length;
  for (let w = 0; w < width; w++) {
    const src = g.map((row) => row.slice());
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (src[y][x]) continue;
      if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ox, oy]) => src[y + oy]?.[x + ox] > 1 || (w && src[y + oy]?.[x + ox] === color))) g[y][x] = color;
    }
  }
  return g;
}

function frameCanvas(key, make, pal = PAL) {
  let cv = cache.get(key);
  if (cv) return cv;
  const g = make(), n = g.length;
  cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(n, n) : Object.assign(document.createElement("canvas"), { width: n, height: n });
  const c = cv.getContext("2d");
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (g[y][x]) { c.fillStyle = pal[g[y][x]]; c.fillRect(x, y, 1, 1); }
  cache.set(key, cv); return cv;
}

const baseRadius = (big) => ((big ? 33 : 25) / 2) * ART_PX * 0.8;   // drawn radius of the visible star (grid has a margin)
/** horizontal stage-px radius a burst is drawn at, stretched to cover a drawn gap (cover = half-gap in stage px). */
export function burstRadius(big, cover = 0) {
  const base = baseRadius(big);
  return base * Math.min(MAX_COVER, Math.max(1, cover / base));
}

function blit(ctx, cv, x, y, w, h = w, alpha = 1) {
  ctx.save(); ctx.globalAlpha *= alpha; ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
  ctx.drawImage(cv, Math.round(x - w / 2), Math.round(y - h / 2), Math.round(w), Math.round(h)); ctx.restore();
}

/** impact burst at (x, y); t 0..1 over its life; dir = which way the hit travels (the burst leans that way a little). */
export function burst(ctx, x, y, t, big = false, dir = 1, cover = 0, block = false) {
  const k = Math.min(BURST_FRAMES - 1, Math.floor(t * BURST_FRAMES)), n = big ? 33 : 25;
  const sx = burstRadius(big, cover) / baseRadius(big);
  blit(ctx, frameCanvas(`b${block ? "g" : ""}${big ? 1 : 0}${k}`, () => burstGrid(k, big), block ? PAL_BLOCK : PAL), x + dir * k * 1.5, y, n * ART_PX * sx, n * ART_PX * Math.sqrt(sx));
}

/** pixel dust puff (landings, crashes, wall bounces, skids); scale 1 ~ 24 stage px across. */
export function puff(ctx, x, y, t, scale = 1) {
  const k = Math.min(PUFF_FRAMES - 1, Math.floor(t * PUFF_FRAMES));
  const size = 17 * ART_PX * scale;
  blit(ctx, frameCanvas(`p${k}`, () => puffGrid(k)), x, y - 4 * scale, size, size, t > 0.75 ? (1 - t) / 0.25 : 1);
}
