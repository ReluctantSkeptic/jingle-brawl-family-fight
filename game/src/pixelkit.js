// Arcade board kit shared by the title/menu (home.js) and ARCADE 1P (solo.js).
// Everything is authored at a fixed board resolution (960x540 landscape,
// 540x960 portrait: an exact 2x on 1080p and 4x on 4K) and scaled as one piece.
// The scale snaps to a whole number of device pixels whenever that costs little
// space (letterboxed); when it cannot (a 720p laptop is 1.333x), the board
// switches to smooth resampling (data-crisp="0") so pixels stay even instead
// of every third column doubling, and canvases render at the next whole
// multiple and let the browser downsample (a "sharp bilinear" look).
export const LAND = [960, 540], PORT = [540, 960];
export const BOARD_MAX = 1170;
export const motionOK = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
export const UI = "/img/ui/px/";
// Sprite preview canvases draw 2 canvas px per board px (= 1 screen px at 1080p),
// so fighters keep exactly the on-screen size they had on the old 640x360 board.
export const CANVAS_DENSITY = 2;
export const fitCanvas = (cv) => { cv.style.width = cv.width / CANVAS_DENSITY + "px"; cv.style.height = cv.height / CANVAS_DENSITY + "px"; };

// ------------------------------------------------------------------ board scaling
export const boardScale = { s: 2, d: 2, crisp: true, k: 1 };
const scaleListeners = new Set();
export function onBoardScale(fn) { scaleListeners.add(fn); return () => scaleListeners.delete(fn); }
export function mountBoard(board, { onChange } = {}) {
  let last = "", lastScale = "";
  function fit() {
    const vw = innerWidth, vh = innerHeight, dpr = devicePixelRatio || 1;
    const port = vh > vw * 1.08;
    // Same pixel UI, a little taller (portrait phones) or wider (landscape phones) so it fills the glass.
    const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(v)));
    const [bw, bh] = port ? [540, clamp(540 * vh / vw, 960, BOARD_MAX)] : [clamp(540 * vw / vh, 960, BOARD_MAX), 540];
    let s = Math.min(vw / bw, vh / bh), d = s * dpr;
    const di = Math.floor(d + 1e-6);
    if (di >= 1 && di / d >= 0.88) { d = di; s = d / dpr; } // whole device pixels when it costs little space
    const crisp = Math.abs(d - Math.round(d)) < 0.02 || d >= 2.5;
    Object.assign(boardScale, { s, d, crisp, k: crisp ? 1 : Math.min(3, Math.ceil(d)) });
    board.style.width = bw + "px"; board.style.height = bh + "px";
    board.style.transform = `translate(-50%,-50%) scale(${s})`;
    const orient = port ? "port" : "land";
    board.dataset.orient = orient; board.dataset.tall = bh >= 1050 ? "1" : "0"; board.dataset.crisp = crisp ? "1" : "0";
    document.documentElement.style.setProperty("--board-s", String(s));
    const key = orient + bw + "x" + bh;
    if (key !== last) { last = key; onChange?.(orient, bw, bh); }
    const sk = boardScale.k + "|" + crisp;
    if (sk !== lastScale) { lastScale = sk; for (const fn of scaleListeners) fn(boardScale); }
  }
  addEventListener("resize", fit);
  addEventListener("orientationchange", fit);
  fit();
  return { fit, get orient() { return board.dataset.orient; }, size: () => [board.offsetWidth, board.offsetHeight] };
}

// ------------------------------------------------------------------ shutter wipe
// Diagonal slats sweep across, the screen swaps underneath, then they sweep off.
let wiping = Promise.resolve();
export function wipe(board, swap, { color = "a" } = {}) {
  if (!motionOK() || !board.isConnected) { swap(); return Promise.resolve(); }
  const run = wiping.then(() => new Promise((resolve) => {
    const el = document.createElement("div");
    el.className = "px-wipe px-wipe-" + color; el.setAttribute("aria-hidden", "true");
    el.innerHTML = Array.from({ length: 7 }, (_, i) => `<i style="--i:${i}"></i>`).join("");
    board.append(el);
    requestAnimationFrame(() => el.classList.add("is-in"));
    setTimeout(() => {
      try { swap(); } catch (e) { console.error(e); }
      el.classList.add("is-out");
      setTimeout(() => { el.remove(); resolve(); }, 330);
    }, 260);
  }));
  wiping = run.catch(() => {});
  return run;
}

// ------------------------------------------------------------------ pixel snow
// One board-resolution canvas, two parallax layers of square flakes.
const snows = new Set();
let snowRaf = 0, snowLast = 0;
function snowTick(now) {
  snowRaf = 0;
  const dt = Math.min(0.05, (now - (snowLast || now)) / 1000); snowLast = now;
  for (const s of snows) { if (!s.cv.isConnected) { snows.delete(s); continue; } s.step(dt); }
  if (snows.size) snowRaf = requestAnimationFrame(snowTick);
}
export class PixelSnow {
  constructor(canvas, { count = 70, wind = 8 } = {}) {
    this.cv = canvas; this.ctx = canvas.getContext("2d"); this.count = count; this.wind = wind; this.t = 0;
    this.resize(); snows.add(this); if (!snowRaf) snowRaf = requestAnimationFrame(snowTick);
  }
  resize(w = this.cv.clientWidth || 960, h = this.cv.clientHeight || 540) {
    this.cv.width = w; this.cv.height = h; this.w = w; this.h = h;
    const n = Math.round(this.count * (w * h) / (960 * 540));
    this.flakes = Array.from({ length: n }, (_, i) => {
      // three parallax depths: far 1px specks, mid 2px flakes, near 5px plus-shaped flakes
      const near = i % 9 === 0, mid = !near && i % 3 === 0;
      return { x: Math.random() * w, y: Math.random() * h, v: near ? 60 + Math.random() * 30 : mid ? 40 + Math.random() * 24 : 16 + Math.random() * 16, s: near ? 3 : mid ? 2 : 1, p: Math.random() * 6, a: near ? 1 : mid ? 0.9 : 0.55 };
    });
  }
  step(dt) {
    if (document.hidden) return;
    this.t += dt; this.acc = (this.acc || 0) + dt;
    if (this.acc < 1 / 31) return; // 30 fps is plenty for pixel snow
    dt = this.acc; this.acc = 0;
    const c = this.ctx; c.clearRect(0, 0, this.w, this.h);
    for (const f of this.flakes) {
      f.y += f.v * dt; f.x += (Math.sin(this.t * 0.9 + f.p) * 9 + this.wind * (f.s > 1 ? 1.2 : 0.5)) * dt;
      if (f.y > this.h) { f.y = -4; f.x = Math.random() * this.w; }
      if (f.x > this.w) f.x -= this.w; else if (f.x < 0) f.x += this.w;
      const x = Math.round(f.x), y = Math.round(f.y);
      c.globalAlpha = f.a;
      if (f.s === 3) { c.fillStyle = "#cfe3ff"; c.fillRect(x - 2, y, 5, 1); c.fillRect(x, y - 2, 1, 5); c.fillStyle = "#fff"; c.fillRect(x - 1, y - 1, 3, 3); }
      else { c.fillStyle = f.s === 2 ? "#fff" : "#cfe3ff"; c.fillRect(x, y, f.s, f.s); }
    }
    c.globalAlpha = 1;
  }
  stop() { snows.delete(this); }
}

// ------------------------------------------------------------------ crisp canvas text
// Canvas text is anti-aliased; arcade text is not. Draw once offscreen, snap
// alpha to on/off, colour it in flat bands and add a hard outline + shadow.
// Each face is used only at sizes on its own pixel grid (see pixel.css).
export const FONT = { press: "'Press Start 2P', monospace", neo: "'Neo', 'Press Start 2P', monospace", j15: "'Jersey 15', monospace", j20: "'Jersey 20', monospace", j25: "'Jersey 25', monospace", jersey: "'Jersey 20', monospace" };
let fontsOk = false;
export const fontsReady = Promise.all(["16px 'Neo'", "8px 'Press Start 2P'", "27px 'Jersey 15'", "34px 'Jersey 20'", "41px 'Jersey 25'"].map((f) => document.fonts?.load(f)))
  .catch(() => {}).then(() => { fontsOk = true; textCache.clear(); });
const textCache = new Map();
export function pxText(text, { font = FONT.j20, size = 34, bands = ["#fff"], outline = "#0e061e", shadow = true, italic = false } = {}) {
  const key = [text, font, size, bands.join(), outline, shadow, italic].join("|");
  const hit = textCache.get(key); if (hit) return hit;
  const m = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  m.font = `${size}px ${font}`;
  const w = Math.ceil(m.measureText(text).width) + 8 + (italic ? Math.ceil(size * 0.25) : 0), h = Math.ceil(size * 1.25) + 6;
  const g = document.createElement("canvas"); g.width = w; g.height = h;
  const c = g.getContext("2d", { willReadFrequently: true });
  c.font = `${size}px ${font}`; c.textBaseline = "top"; c.fillStyle = "#fff";
  c.fillText(text, 3, 3);
  const img = c.getImageData(0, 0, w, h), d = img.data;
  let top = h, bottom = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (d[(y * w + x) * 4 + 3] > 110) { if (y < top) top = y; if (y > bottom) bottom = y; } }
  const on = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let sx = x;
    if (italic) sx = x - Math.round((bottom - y) * 0.22);
    on[y * w + x] = sx >= 0 && sx < w && d[(y * w + sx) * 4 + 3] > 110 ? 1 : 0;
  }
  const out = document.createElement("canvas"); out.width = w + 2; out.height = h + 2;
  const o = out.getContext("2d");
  const fill = (dx, dy, col, test) => { o.fillStyle = col; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on[y * w + x] && (!test || test(y))) o.fillRect(x + dx, y + dy, 1, 1); };
  if (shadow) fill(2, 2, "rgba(10,4,26,.85)");
  if (outline) for (const [dx, dy] of [[0, 1], [2, 1], [1, 0], [1, 2], [0, 0], [2, 0], [0, 2], [2, 2]]) fill(dx, dy, outline);
  const span = Math.max(1, bottom - top + 1);
  bands.forEach((col, i) => fill(1, 1, col, (y) => Math.min(bands.length - 1, Math.floor(((y - top) / span) * bands.length)) === i));
  if (fontsOk) textCache.set(key, out);
  return out;
}

// ------------------------------------------------------------------ sprite images
const imgs = new Map();
export function uiImage(name) {
  let im = imgs.get(name);
  if (!im) { im = new Image(); im.decoding = "async"; im.src = UI + name + ".png"; imgs.set(name, im); }
  return im;
}
export function preloadUi(names) { return Promise.allSettled(names.map((n) => uiImage(n).decode?.())); }

// ------------------------------------------------------------------ prompt glyphs
// Button prompts drawn as keycaps / authentic gamepad SVG icons (SN30 Pro style).
const PAD_SVGS = {
  A: '<svg class="px-pad-svg" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="12.5" fill="#16a34a" stroke="#081c0f" stroke-width="2"/><circle cx="14" cy="13.2" r="10.2" fill="#22c55e"/><ellipse cx="11.5" cy="8.2" rx="4.6" ry="2.2" fill="#bbf7d0" opacity="0.55"/><text x="14" y="19.5" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-weight="900" font-size="15.5" fill="#ffffff" stroke="#081c0f" stroke-width="1" paint-order="stroke">A</text></svg>',
  B: '<svg class="px-pad-svg" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="12.5" fill="#dc2626" stroke="#24080a" stroke-width="2"/><circle cx="14" cy="13.2" r="10.2" fill="#ef4444"/><ellipse cx="11.5" cy="8.2" rx="4.6" ry="2.2" fill="#fecaca" opacity="0.55"/><text x="14" y="19.5" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-weight="900" font-size="15.5" fill="#ffffff" stroke="#24080a" stroke-width="1" paint-order="stroke">B</text></svg>',
  X: '<svg class="px-pad-svg" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="12.5" fill="#2563eb" stroke="#09152e" stroke-width="2"/><circle cx="14" cy="13.2" r="10.2" fill="#3b82f6"/><ellipse cx="11.5" cy="8.2" rx="4.6" ry="2.2" fill="#bfdbfe" opacity="0.55"/><text x="14" y="19.5" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-weight="900" font-size="15.5" fill="#ffffff" stroke="#09152e" stroke-width="1" paint-order="stroke">X</text></svg>',
  Y: '<svg class="px-pad-svg" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="12.5" fill="#ca8a04" stroke="#261804" stroke-width="2"/><circle cx="14" cy="13.2" r="10.2" fill="#facc15"/><ellipse cx="11.5" cy="8.2" rx="4.6" ry="2.2" fill="#fef9c3" opacity="0.65"/><text x="14" y="19.5" text-anchor="middle" font-family="system-ui,-apple-system,sans-serif" font-weight="900" font-size="15.5" fill="#1e1304">Y</text></svg>',
  "D-PAD": '<svg class="px-pad-svg px-pad-dpad" viewBox="0 0 28 28" aria-hidden="true"><path d="M10.5 2.5h7a1.5 1.5 0 0 1 1.5 1.5v5h5a1.5 1.5 0 0 1 1.5 1.5v7a1.5 1.5 0 0 1-1.5 1.5h-5v5a1.5 1.5 0 0 1-1.5 1.5h-7A1.5 1.5 0 0 1 9 24v-5H4a1.5 1.5 0 0 1-1.5-1.5v-7A1.5 1.5 0 0 1 4 9h5V4a1.5 1.5 0 0 1 1.5-1.5Z" fill="#3f4656" stroke="#0c0a18" stroke-width="2" stroke-linejoin="round"/><path d="M11 4.5h6v5.5h5.5v6H17v5.5h-6V16H5.5v-6H11Z" fill="#525b6e"/><circle cx="14" cy="14" r="2.3" fill="#2c3240"/><path d="M14 5.5l2 2.5h-4zM14 22.5l-2-2.5h4zM5.5 14l2.5-2v4zM22.5 14l-2.5 2v-4z" fill="#cbd5e1"/></svg>',
};
import { getPadLayout, menuButtonLetters } from "./gamepad.js";
// "OK" / "BK" are action tokens: they draw whichever printed letter is Confirm / Back on the
// connected pad (Xbox layout: A / B; 8BitDo SN30 Pro Nintendo letters: B / A).
export function resolvePadLabel(label, layout) {
  const k = String(label || "").toUpperCase();
  if (k !== "OK" && k !== "BK") return label;
  const L = menuButtonLetters(layout ?? getPadLayout());
  return k === "OK" ? L.confirm : L.back;
}
export function glyph(label, kind = "key") {
  if (kind === "pad") {
    label = resolvePadLabel(label);
    const key = String(label || "").toUpperCase();
    if (PAD_SVGS[key]) return `<i class="px-pad-ico px-pad-${key.toLowerCase()}" aria-hidden="true">${PAD_SVGS[key]}</i>`;
    return `<i class="px-key px-key-pad">${label}</i>`;
  }
  return `<i class="px-key px-key-${kind}">${label}</i>`;
}
export function prompts(list) {
  return `<p class="px-prompts" aria-hidden="true">${list.map(([g, t, kind]) => `<span>${g.split(" ").map((x) => glyph(x, kind)).join("")}<b>${t}</b></span>`).join("")}</p>`;
}

// ------------------------------------------------------------------ pixel backdrop
// The painted stage art, resampled to board resolution, posterized and tinted,
// so the title and select screens sit on a real pixel background (art file untouched).
const backdrops = new Map();
export function pixelBackdrop(canvas, src = "/img/stage.webp", { w = 1020, h = 574, dark = 0.5, tint = [26, 16, 70], levels = 26 } = {}) {
  canvas.width = w; canvas.height = h;
  const key = [src, w, h, dark, tint.join(), levels].join("|");
  const paint = (data) => canvas.getContext("2d").putImageData(data, 0, 0);
  if (backdrops.has(key)) { backdrops.get(key).then((d) => d && paint(d)); return; }
  const job = new Promise((resolve) => {
    const im = new Image(); im.decoding = "async"; im.src = src;
    im.decode().then(() => {
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      const x = c.getContext("2d", { willReadFrequently: true });
      x.imageSmoothingQuality = "high";
      const r = Math.max(w / im.naturalWidth, h / im.naturalHeight), dw = im.naturalWidth * r, dh = im.naturalHeight * r;
      x.drawImage(im, (w - dw) / 2, (h - dh) * 0.7, dw, dh);
      const d = x.getImageData(0, 0, w, h), p = d.data, q = 255 / (levels - 1);
      for (let i = 0; i < p.length; i += 4) for (let k = 0; k < 3; k++) {
        const v = p[i + k] * (1 - dark) + tint[k] * dark;
        p[i + k] = Math.round(Math.round(v / q) * q);
      }
      resolve(d);
    }).catch(() => resolve(null));
  });
  backdrops.set(key, job);
  job.then((d) => d && paint(d));
}

// ------------------------------------------------------------------ string lights
// A sagging two-strand wire of glass bulbs (socket, 4-tone glass, glint, dithered
// halo) that twinkle at a low frame rate (8 fps).
export class LightString {
  constructor(canvas, { w = 960, h = 40, n = 30 } = {}) {
    this.cv = canvas; canvas.width = w; canvas.height = h; this.w = w; this.h = h; this.n = n;
    this.c = canvas.getContext("2d"); this.f = 0;
    this.timer = setInterval(() => { if (!canvas.isConnected) return clearInterval(this.timer); if (!document.hidden) this.draw(); }, 125);
    this.draw();
  }
  draw() {
    const { c, w, n } = this; c.clearRect(0, 0, w, this.h); this.f++;
    const cols = [["#ffd0d4", "#ff5a6a", "#e2283c", "#9a1028"], ["#fffbe0", "#ffe25c", "#ffb72e", "#c0641a"], ["#e0ffe4", "#6ade84", "#3ec064", "#14703a"],
      ["#d6ecff", "#62a4ff", "#3a80ee", "#16409a"], ["#ffe6c8", "#ffa24a", "#ff7a1c", "#b0400c"], ["#f6e0ff", "#d08aff", "#a65ae8", "#5a1e94"]];
    const seg = w / n, sag = 10;
    const wy = (x) => 4 + Math.round(Math.sin(((x % seg) / seg) * Math.PI) * sag);
    for (let x = 0; x < w; x++) { const y = wy(x); c.fillStyle = "#0e061e"; c.fillRect(x, y, 1, 2); c.fillStyle = "#2c5a34"; c.fillRect(x, y, 1, 1); }
    for (let i = 0; i < n; i++) {
      const x = Math.round(i * seg + seg / 2), y = wy(x) + 1;
      const on = ((i * 7 + (this.f >> 2)) % 5) !== 0;
      const [g0, g1, g2, g3] = cols[i % cols.length];
      if (on) { // dithered halo
        c.fillStyle = g1; c.globalAlpha = .35;
        for (let dy = -3; dy < 16; dy++) for (let dx = -7; dx <= 7; dx++) if (((dx + dy) & 1) === 0 && dx * dx / 49 + (dy - 6) * (dy - 6) / 100 < 1) c.fillRect(x + dx, y + dy, 1, 1);
        c.globalAlpha = 1;
      }
      c.fillStyle = "#0e061e"; c.fillRect(x - 3, y, 7, 5);
      c.fillStyle = "#3a6a40"; c.fillRect(x - 2, y + 1, 5, 3); c.fillStyle = "#6aa070"; c.fillRect(x - 2, y + 1, 5, 1);
      // glass: rounded bulb 7x10
      c.fillStyle = "#0e061e"; c.fillRect(x - 4, y + 6, 9, 7); c.fillRect(x - 3, y + 5, 7, 10); c.fillRect(x - 2, y + 15, 5, 1);
      const [a, b, d, e] = on ? [g0, g1, g2, g3] : ["#5a4a7a", "#3a2c56", "#2c2046", "#1c1434"];
      c.fillStyle = d; c.fillRect(x - 3, y + 6, 7, 7); c.fillRect(x - 2, y + 13, 5, 2);
      c.fillStyle = b; c.fillRect(x - 3, y + 6, 5, 5); c.fillRect(x - 2, y + 11, 3, 1);
      c.fillStyle = e; c.fillRect(x + 3, y + 8, 1, 5); c.fillRect(x - 1, y + 14, 3, 1);
      c.fillStyle = a; c.fillRect(x - 2, y + 7, 2, 2); c.fillStyle = on ? "#fff" : "#7a6a9a"; c.fillRect(x - 2, y + 7, 1, 1);
    }
  }
}

// ------------------------------------------------------------------ pixel sun-rays
// A slow rotating burst behind logos, drawn small at 12 fps (cheap on old TVs).
export class PixelRays {
  constructor(canvas, { size = 280, n = 18, color = "#ffd23f", alpha = 0.22, fps = 12, speed = 0.12 } = {}) {
    Object.assign(this, { cv: canvas, size, n, color, alpha, speed });
    canvas.width = canvas.height = size; this.c = canvas.getContext("2d"); this.a = 0;
    this.timer = setInterval(() => { if (!canvas.isConnected) return clearInterval(this.timer); if (!document.hidden && canvas.offsetParent) this.draw(); }, 1000 / fps);
    this.draw();
  }
  draw() {
    const { c, size: s, n } = this, r = s / 2;
    this.a += this.speed / 12;
    c.clearRect(0, 0, s, s);
    c.save(); c.translate(r, r); c.rotate(this.a); c.fillStyle = this.color;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r * 1.5, a, a + Math.PI / n * 0.7); c.closePath(); c.fill(); }
    c.restore();
    c.globalCompositeOperation = "destination-in";
    const g = c.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, `rgba(0,0,0,${this.alpha})`); g.addColorStop(0.6, `rgba(0,0,0,${this.alpha})`); g.addColorStop(0.6, `rgba(0,0,0,${this.alpha * 0.5})`); g.addColorStop(0.98, `rgba(0,0,0,${this.alpha * 0.5})`); g.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = g; c.fillRect(0, 0, s, s);
    c.globalCompositeOperation = "source-over";
  }
}
