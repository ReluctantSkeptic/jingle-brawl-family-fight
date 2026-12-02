// Arcade board kit shared by the title/menu (home.js) and ARCADE 1P (solo.js).
// Everything is authored at a fixed board resolution (640x360 landscape,
// 360x640 portrait) and scaled as one piece, integer-snapped on big screens,
// so one CSS pixel inside the board is one chunky screen "pixel".
export const LAND = [640, 360], PORT = [360, 640];
export const motionOK = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;
export const UI = "/img/ui/px/";

// ------------------------------------------------------------------ board scaling
export function mountBoard(board, { onChange } = {}) {
  let last = "";
  function fit() {
    const vw = innerWidth, vh = innerHeight;
    const port = vh > vw * 1.08;
    // Same pixel UI, a little taller (portrait phones) or wider (landscape phones) so it fills the glass.
    const clamp = (v, a, b) => Math.max(a, Math.min(b, Math.round(v)));
    const [bw, bh] = port ? [360, clamp(360 * vh / vw, 640, 780)] : [clamp(360 * vw / vh, 640, 780), 360];
    let s = Math.min(vw / bw, vh / bh);
    const si = Math.floor(s);
    if (si >= 2 && si / s >= 0.86) s = si; // crisp integer scale when it costs little space
    board.style.width = bw + "px"; board.style.height = bh + "px";
    board.style.transform = `translate(-50%,-50%) scale(${s})`;
    const orient = port ? "port" : "land";
    board.dataset.orient = orient; board.dataset.tall = bh >= 700 ? "1" : "0";
    document.documentElement.style.setProperty("--board-s", String(s));
    const key = orient + bw + "x" + bh;
    if (key !== last) { last = key; onChange?.(orient, bw, bh); }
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
  resize(w = this.cv.clientWidth || 640, h = this.cv.clientHeight || 360) {
    this.cv.width = w; this.cv.height = h; this.w = w; this.h = h;
    const n = Math.round(this.count * (w * h) / (640 * 360));
    this.flakes = Array.from({ length: n }, (_, i) => {
      const near = i % 4 === 0;
      return { x: Math.random() * w, y: Math.random() * h, v: near ? 34 + Math.random() * 22 : 12 + Math.random() * 12, s: near ? 2 : 1, p: Math.random() * 6, a: near ? 1 : 0.65 };
    });
  }
  step(dt) {
    if (document.hidden) return;
    this.t += dt; this.acc = (this.acc || 0) + dt;
    if (this.acc < 1 / 31) return; // 30 fps is plenty for pixel snow
    dt = this.acc; this.acc = 0;
    const c = this.ctx; c.clearRect(0, 0, this.w, this.h);
    for (const f of this.flakes) {
      f.y += f.v * dt; f.x += (Math.sin(this.t * 0.9 + f.p) * 6 + this.wind * (f.s === 2 ? 1 : 0.4)) * dt;
      if (f.y > this.h) { f.y = -2; f.x = Math.random() * this.w; }
      if (f.x > this.w) f.x -= this.w; else if (f.x < 0) f.x += this.w;
      c.globalAlpha = f.a; c.fillStyle = f.s === 2 ? "#fff" : "#cfe3ff";
      c.fillRect(Math.round(f.x), Math.round(f.y), f.s, f.s);
    }
    c.globalAlpha = 1;
  }
  stop() { snows.delete(this); }
}

// ------------------------------------------------------------------ crisp canvas text
// Canvas text is anti-aliased; arcade text is not. Draw once offscreen, snap
// alpha to on/off, colour it in flat bands and add a hard outline + shadow.
export const FONT = { press: "'Press Start 2P', monospace", jersey: "'Jersey 10', 'Press Start 2P', monospace" };
let fontsOk = false;
export const fontsReady = Promise.all([document.fonts?.load("20px 'Jersey 10'"), document.fonts?.load("8px 'Press Start 2P'")])
  .catch(() => {}).then(() => { fontsOk = true; textCache.clear(); });
const textCache = new Map();
export function pxText(text, { font = FONT.jersey, size = 20, bands = ["#fff"], outline = "#0e061e", shadow = true, italic = false } = {}) {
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
// Button prompts drawn as keycaps / pad buttons; no explanatory sentences.
export function glyph(label, kind = "key") { return `<i class="px-key px-key-${kind}">${label}</i>`; }
export function prompts(list) {
  return `<p class="px-prompts" aria-hidden="true">${list.map(([g, t, kind]) => `<span>${g.split(" ").map((x) => glyph(x, kind)).join("")}<b>${t}</b></span>`).join("")}</p>`;
}

// ------------------------------------------------------------------ pixel backdrop
// The painted stage art, resampled to board resolution, posterized and tinted,
// so the title and select screens sit on a real pixel background (art file untouched).
const backdrops = new Map();
export function pixelBackdrop(canvas, src = "/img/stage.webp", { w = 680, h = 382, dark = 0.5, tint = [26, 16, 70], levels = 20 } = {}) {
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
// A sagging wire of chunky bulbs that twinkle at a low frame rate (8 fps).
export class LightString {
  constructor(canvas, { w = 640, h = 26, n = 22 } = {}) {
    this.cv = canvas; canvas.width = w; canvas.height = h; this.w = w; this.h = h; this.n = n;
    this.c = canvas.getContext("2d"); this.f = 0;
    this.timer = setInterval(() => { if (!canvas.isConnected) return clearInterval(this.timer); if (!document.hidden) this.draw(); }, 125);
    this.draw();
  }
  draw() {
    const { c, w, n } = this; c.clearRect(0, 0, w, this.h); this.f++;
    const cols = ["#ff3b4e", "#ffd23f", "#4fd16b", "#4aa3ff", "#ff8a1f", "#e07bff"];
    const seg = w / n;
    c.fillStyle = "#0e061e";
    for (let x = 0; x < w; x++) { const k = (x % seg) / seg; c.fillRect(x, Math.round(3 + Math.sin(k * Math.PI) * 7), 1, 1); }
    for (let i = 0; i < n; i++) {
      const x = Math.round(i * seg + seg / 2), y = 3 + 7 + 1;
      const on = ((i * 7 + (this.f >> 2)) % 5) !== 0;
      const col = cols[i % cols.length];
      c.fillStyle = "#2b2540"; c.fillRect(x - 1, y, 3, 2);
      c.fillStyle = on ? col : "#3a2c56"; c.fillRect(x - 2, y + 2, 5, 5); c.fillRect(x - 1, y + 7, 3, 1);
      if (on) { c.fillStyle = "rgba(255,255,255,.85)"; c.fillRect(x - 1, y + 3, 1, 2); c.globalAlpha = .22; c.fillStyle = col; c.fillRect(x - 4, y + 1, 9, 8); c.globalAlpha = 1; }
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
