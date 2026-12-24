// Chunky 16-bit Capcom/SNK-weight pixel-art hitsparks, blocksparks, and stage-aware dust puffs.
// Rasterized once on a crisp pixel grid (dark outline, flat multi-tone arcade fill) and blitted with
// imageSmoothingEnabled = false at integer-snapped coordinates so every spark matches the fighters' 16-bit art grid.

export const ART_PX = 2.6;           // chunky 16-bit stage px per art pixel (~44-76px at 720p on normal/heavy hits)
export const MAX_COVER = 3.2;        // horizontal stretch cap to span limb-to-body gap cleanly
export const BURST_FRAMES = 5, PUFF_FRAMES = 4;

// 0=empty, 1=outline, 2=crimson tip, 3=orange mid, 4=gold body, 5=white core
const PAL = [null, "#1c1020", "#e63b2e", "#ff8a24", "#ffd84a", "#ffffff"];
// Blockspark palette: crisp arcade cyan-white shield/cross flash
const PAL_BLOCK = [null, "#101c38", "#2d7be8", "#6ec8ff", "#c4f0ff", "#ffffff"];
// Dust puff palettes: snow (outdoor stages) vs warm floor dust (Fireside Den)
const PAL_SNOW = [null, "#4a668c", "#9ec0e6", "#d8ecff", "#ffffff", "#ffffff"];
const PAL_WARM = [null, "#5a402e", "#b89672", "#e5cba8", "#fff3e0", "#ffffff"];

const cache = new Map();

/** palette-index grid for hit burst frame k (0..BURST_FRAMES-1); n x n, values index PAL (0 = empty). Pure, testable. */
export function burstGrid(k, big = false) {
  const n = big ? 33 : 25, c = (n - 1) / 2, spikes = big ? 10 : 8;
  const r = [0.56, 0.94, 1.0, 0.92, 0.78][k] * (c - 2);
  const hollow = [0, 0, 0.24, 0.56, 0.80][k] * r;
  const g = Array.from({ length: n }, () => new Array(n).fill(0));
  const rot = k * 0.14;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = x - c, dy = y - c, d = Math.hypot(dx, dy), th = Math.atan2(dy, dx) + rot;
    // Alternating long primary spikes & shorter secondary spikes for classic SNK/Capcom starburst silhouette
    const wave = Math.abs(Math.cos((spikes / 2) * th));
    const R = r * (0.36 + 0.64 * Math.pow(wave, 2.4));
    if (d > R || d < hollow) continue;
    if (k === 4 && ((x * 7 + y * 13) % 4)) continue; // final frame shatters into crisp pixel sparks
    const q = d / Math.max(1, R);
    if (k === 0) g[y][x] = q < 0.62 ? 5 : 4;
    else if (k === 1) g[y][x] = q < 0.44 ? 5 : q < 0.72 ? 4 : q < 0.88 ? 3 : 2;
    else g[y][x] = q < 0.30 ? 5 : q < 0.58 ? 4 : q < 0.80 ? 3 : 2;
  }
  // Radiating detached pixel sparks on frames 1..3 for extra punch
  if (k >= 1 && k <= 3) {
    const dist = (0.72 + k * 0.11) * (c - 1.5);
    for (let i = 0; i < (big ? 8 : 6); i++) {
      const a = (i / (big ? 8 : 6)) * Math.PI * 2 + 0.35 + k * 0.12;
      const sx = Math.round(c + Math.cos(a) * dist), sy = Math.round(c + Math.sin(a) * dist);
      if (sx > 0 && sx < n - 1 && sy > 0 && sy < n - 1) g[sy][sx] = k === 1 ? 5 : 4;
    }
  }
  return outline(g, 1, 1);
}

/** crisp cyan-white arcade blockspark: expanding diamond ring + cardinal flash cross */
export function blockGrid(k, big = false) {
  const n = big ? 31 : 25, c = (n - 1) / 2;
  const g = Array.from({ length: n }, () => new Array(n).fill(0));
  const outer = [0.46, 0.74, 0.92, 0.98, 0.96][k] * (c - 2);
  const inner = [0, 0.24, 0.54, 0.74, 0.86][k] * (c - 2);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = Math.abs(x - c), dy = Math.abs(y - c);
    const md = dx + dy * 0.85; // crisp arcade diamond
    const onCross = (dx <= 1 && dy <= outer * 1.15) || (dy <= 1 && dx <= outer * 1.15);
    if (md <= outer && md >= inner) {
      if (k === 4 && ((x + y) % 2)) continue;
      const q = (md - inner) / Math.max(1, outer - inner);
      g[y][x] = q > 0.65 ? 5 : q > 0.32 ? 4 : 3;
    } else if (k <= 2 && onCross) {
      g[y][x] = (dx <= 1 && dy <= 1) ? 5 : 4;
    }
  }
  return outline(g, 1, 1);
}

/** dust puff frame k: crisp 16-bit billowing pixel clouds that swell and dither away. */
export function puffGrid(k) {
  const n = 17, g = Array.from({ length: n }, () => new Array(n).fill(0)), grow = [0.58, 0.84, 1.0, 1.0][k];
  const blobs = [[8, 10, 4.3], [4.8, 9.2, 3.3], [11.6, 9.4, 3.5], [8, 6.6, 3.2]];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    for (const [bx, by, br] of blobs) {
      const d = Math.hypot(x - bx, y - by);
      if (d > br * grow) continue;
      if (k === 3 && (x + y) % 2) break; // classic 16-bit checkerboard fade-out
      g[y][x] = y > by + br * grow * 0.32 ? 2 : d < br * grow * 0.56 ? 4 : 3;
      break;
    }
  }
  return outline(g, 1, 1);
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

const baseRadius = (big) => ((big ? 33 : 25) / 2) * ART_PX * 0.8;
/** horizontal stage-px radius a burst is drawn at, stretched to cover a drawn gap (cover = half-gap in stage px). */
export function burstRadius(big, cover = 0) {
  const base = baseRadius(big);
  return base * Math.min(MAX_COVER, Math.max(1, cover / base));
}

function blit(ctx, cv, x, y, w, h = w, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.imageSmoothingEnabled = false;
  const rw = Math.max(1, Math.round(w)), rh = Math.max(1, Math.round(h));
  ctx.drawImage(cv, Math.round(x - rw / 2), Math.round(y - rh / 2), rw, rh);
  ctx.restore();
}

/** impact burst at (x, y); t 0..1 over its life; dir = which way the hit travels. */
export function burst(ctx, x, y, t, big = false, dir = 1, cover = 0, block = false) {
  const k = Math.min(BURST_FRAMES - 1, Math.floor(t * BURST_FRAMES));
  const n = block ? (big ? 31 : 25) : (big ? 33 : 25);
  const sx = burstRadius(big, cover) / baseRadius(big);
  const cv = block
    ? frameCanvas(`blk${big ? 1 : 0}${k}`, () => blockGrid(k, big), PAL_BLOCK)
    : frameCanvas(`b${big ? 1 : 0}${k}`, () => burstGrid(k, big), PAL);
  blit(ctx, cv, x + dir * k * 2, y, n * ART_PX * sx, n * ART_PX * Math.sqrt(sx));
}

/** pixel dust puff (landings, crashes, wall bounces, skids); tone = "snow" | "warm". */
export function puff(ctx, x, y, t, scale = 1, tone = "snow") {
  const k = Math.min(PUFF_FRAMES - 1, Math.floor(t * PUFF_FRAMES));
  const size = 17 * (ART_PX * 0.85) * scale;
  const pal = tone === "warm" ? PAL_WARM : PAL_SNOW;
  blit(ctx, frameCanvas(`p_${tone}_${k}`, () => puffGrid(k), pal), x, y - 5 * scale, size, size, t > 0.75 ? (1 - t) / 0.25 : 1);
}
