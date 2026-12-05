// Animated pixel previews for menus (title screen, 1P select, VS splash).
// Uses the same duel sheets the fight renderer loads, with the compact
// hatch-pet atlas as a fallback for fighters that have no duel sheet yet.
import { preloadFightAtlas, fightAtlas, facingRows, drawFightFrame, previewHeightFactor } from "./fightAtlas.js";
import { prefetchAtlas } from "./hatch.js";

const HATCH = { cellW: 96, cellH: 104, rows: { idle: [0, 6, 8], wave: [2, 4, 8], run: [1, 8, 12], jump: [3, 5, 8], fail: [4, 8, 8] }, left: { idle: 7, run: 8, wave: 9, jump: 10, fail: 11 } };
const DUEL_FPS = { idle: 8, wave: 8, run: 12, jump: 8, fail: 9, hp: 14, hk: 14, lp: 16, lk: 16, sp: 10, hit: 10 };

const live = new Set();
let raf = 0;
function tick(now) {
  raf = 0;
  for (const p of live) p.draw(now / 1000);
  if (live.size) raf = requestAnimationFrame(tick);
}
function wake() { if (!raf && live.size) raf = requestAnimationFrame(tick); }

export async function loadPreviewArt(id) {
  if (!id) return null;
  if (await preloadFightAtlas(id)) return { kind: "duel", atlas: fightAtlas(id) };
  const img = await prefetchAtlas(id);
  return img ? { kind: "hatch", img } : null;
}

export class SpritePreview {
  /** canvas: drawing surface, scale: pixel multiplier for a duel cell. */
  constructor(canvas, { scale = 3, face = 1, row = "idle", once = false } = {}) {
    this.cv = canvas; this.ctx = canvas.getContext("2d");
    this.scale = scale; this.face = face; this.row = row; this.once = once;
    this.cv.width = Math.round(256 * scale); this.cv.height = Math.round(208 * scale);
    this.art = null; this.id = null; this.t0 = 0; this.token = 0;
  }
  async set(id, row = this.row) {
    const token = ++this.token;
    this.id = id; this.row = row;
    const art = await loadPreviewArt(id);
    if (token !== this.token) return false;
    this.art = art; this.t0 = performance.now() / 1000; this.key = null;
    this.cv.dataset.ready = art ? "1" : "0";
    this.draw(this.t0);
    return !!art;
  }
  play(row, once = false) { this.row = row; this.once = once; this.t0 = performance.now() / 1000; this.key = null; }
  start() { live.add(this); wake(); return this; }
  stop() { live.delete(this); }
  // Redraws only when the animation frame changes (8-16 fps), not every display frame.
  frameKey(now) {
    const art = this.art; if (!art) return "none";
    const elapsed = Math.max(0, now - this.t0);
    if (art.kind === "duel") {
      const rows = facingRows(art.atlas, this.face), row = rows[this.row] ? this.row : "idle";
      const n = rows[row].frames.length, i = Math.floor(elapsed * (DUEL_FPS[row] || 8));
      return row + (this.once ? Math.min(n - 1, i) : i % n);
    }
    const spec = HATCH.rows[this.row] || HATCH.rows.idle, i = Math.floor(elapsed * spec[2]);
    return this.row + (this.once ? Math.min(spec[1] - 1, i) : i % spec[1]);
  }
  draw(now) {
    const key = this.frameKey(now) + "|" + this.face;
    if (key === this.key) return;
    this.key = key;
    const c = this.ctx, { width: w, height: h } = this.cv;
    c.clearRect(0, 0, w, h);
    const art = this.art; if (!art) return;
    // Soft floor shadow drawn in-canvas (cheaper than a CSS filter on an animating canvas).
    c.save(); c.fillStyle = "rgba(0,0,0,.38)"; c.beginPath(); c.ellipse(w / 2, h - 6 * this.scale, 34 * this.scale, 6 * this.scale, 0, 0, Math.PI * 2); c.fill(); c.restore();
    const elapsed = Math.max(0, now - this.t0);
    if (art.kind === "duel") {
      const rows = facingRows(art.atlas, this.face);
      const row = rows[this.row] ? this.row : "idle";
      const n = rows[row].frames.length, fps = DUEL_FPS[row] || 8;
      let i = Math.floor(elapsed * fps);
      i = this.once ? Math.min(n - 1, i) : i % n;
      c.save(); c.translate(w / 2, h - 5 * this.scale);
      drawFightFrame(c, art.atlas, row, i, this.face, this.scale * previewHeightFactor(art.atlas));
      c.restore();
    } else {
      const spec = HATCH.rows[this.row] || HATCH.rows.idle;
      const native = art.img.naturalHeight >= 12 * HATCH.cellH;
      let [r, n, fps] = spec;
      const name = HATCH.rows[this.row] ? this.row : "idle";
      if (this.face < 0 && native && HATCH.left[name] !== undefined) r = HATCH.left[name];
      let i = Math.floor(elapsed * fps); i = this.once ? Math.min(n - 1, i) : i % n;
      const s = this.scale * 1.9, dw = HATCH.cellW * s, dh = HATCH.cellH * s;
      c.save(); c.imageSmoothingEnabled = false; c.translate(w / 2, h - 2 * this.scale);
      if (this.face < 0 && !native) c.scale(-1, 1);
      c.drawImage(art.img, i * HATCH.cellW, r * HATCH.cellH, HATCH.cellW, HATCH.cellH, -dw / 2, -dh, dw, dh);
      c.restore();
    }
  }
}
