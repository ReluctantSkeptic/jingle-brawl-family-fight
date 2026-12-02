// Pixel HUD + fight callouts for ARCADE 1P, drawn at board resolution on one
// canvas over the arena (640x360 landscape; 360x267 band+view in portrait).
// SF Alpha / III style: center-anchored lifebars with a red damage drain, KO
// badge, big timer, round stars, segmented super meter, combo counter, and
// ROUND / FIGHT / K.O. / PERFECT / YOU WIN words that slam in and out.
import { pxText, uiImage, FONT, motionOK } from "./pixelkit.js";

const GOLD = ["#fffbe0", "#ffe25c", "#ffd23f", "#ffae2a", "#e4641c"];
const RED = ["#ffd6d6", "#ff6a6a", "#e2283c", "#b01c2a"];
const WHITE = ["#ffffff", "#e8eeff", "#c8d2f0"];
const STYLE = { round: "slide", final: "slide", fight: "slam", ko: "slam", dko: "slam", perfect: "drop", time: "drop", draw: "drop", win: "slam", lose: "drop", rwin: "slide", rlose: "slide" };
const IMG = { fight: "w_fight", ko: "w_ko", dko: "w_ko", perfect: "w_perfect", time: "w_time", draw: "w_draw", win: "w_youwin", lose: "w_youlose", final: "w_final" };

function tinted(img, color) {
  const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0); x.globalCompositeOperation = "source-in"; x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
  return c;
}

export class ArcadeHud {
  constructor(canvas) {
    this.cv = canvas; this.c = canvas.getContext("2d");
    this.faces = [new Image(), new Image()]; this.names = ["", ""];
    this.calls = []; this.combos = [null, null]; this.t = 0; this.lastHp = [1, 1]; this.hitT = [9, 9];
    for (const n of ["w_fight", "w_ko", "w_perfect", "w_time", "w_draw", "w_youwin", "w_youlose", "w_final", "w_round1", "w_round2", "w_round3", "w_round4", "w_round5"]) uiImage(n);
    this.layout("land");
  }
  layout(orient) {
    const land = orient !== "port";
    this.m = land
      ? { W: 640, H: 360, pw: 30, top: 7, barH: 13, name: 20, timer: 42, vy: 0, vh: 360, meterY: 344, meterW: 116 }
      : { W: 360, H: 267, pw: 24, top: 6, barH: 11, name: 16, timer: 30, vy: 64, vh: 203, meterY: 51, meterW: 96 };
    this.cv.width = this.m.W; this.cv.height = this.m.H;
    this.cv.style.width = this.m.W + "px"; this.cv.style.height = this.m.H + "px";
  }
  setFighters(p, c, faceUrl) {
    this.names = [p.name.toUpperCase(), c.name.toUpperCase()];
    this.faces[0].src = faceUrl(p.id); this.faces[1].src = faceUrl(c.id);
    this.lastHp = [1, 1]; this.hitT = [9, 9];
  }
  reset() { this.calls = []; this.combos = [null, null]; }
  combo(side, n) {
    const praise = n >= 5 ? "AWESOME!" : n === 4 ? "GREAT!" : n === 3 ? "NICE!" : "";
    this.combos[side] = { n, praise, t: 0 };
  }
  callout(kind, { text = "", ms = 1400, n = 1 } = {}) {
    let img = null, name = IMG[kind];
    if (kind === "round") name = `w_round${Math.min(5, Math.max(1, n))}`;
    if (name) img = uiImage(name);
    if (!img || !img.complete || !img.naturalWidth) img = pxText(text.toUpperCase(), { size: 44, bands: GOLD, outline: "#0e061e" });
    const call = { kind, img, t: 0, dur: ms / 1000, style: STYLE[kind] || "slam", tint: null, sub: kind === "dko" ? pxText("DOUBLE", { size: 28, bands: WHITE }) : null };
    if (kind === "rwin" || kind === "rlose") call.img = pxText(text.toUpperCase(), { size: 44, bands: kind === "rwin" ? GOLD : WHITE });
    if (call.style === "slam" && img instanceof HTMLImageElement && motionOK()) call.tint = [tinted(img, "rgba(255,40,80,.9)"), tinted(img, "rgba(60,220,255,.9)")];
    this.calls = this.calls.filter((c) => c.style !== call.style || c.kind === kind);
    this.calls.push(call);
  }
  clearCalls() { this.calls = []; }

  // ------------------------------------------------------------------ draw
  draw(game, dt) {
    this.t += dt;
    const { c } = this, m = this.m;
    c.clearRect(0, 0, m.W, m.H);
    c.imageSmoothingEnabled = false;
    if (m.vy) this.band();
    const me = game.get("human"), cpu = game.get("cpu");
    if (me && cpu) {
      this.side(0, me, game);
      this.side(1, cpu, game);
      this.center(game, me, cpu);
      this.meter(0, me); this.meter(1, cpu);
    }
    this.drawCombos(dt);
    this.drawCalls(dt);
  }
  band() {
    const { c } = this, m = this.m;
    c.fillStyle = "#120c34"; c.fillRect(0, 0, m.W, m.vy);
    c.fillStyle = "#2a1b5e"; c.fillRect(0, m.vy - 3, m.W, 1);
    c.fillStyle = "#ffd23f"; c.fillRect(0, m.vy - 2, m.W, 1);
    c.fillStyle = "#0e061e"; c.fillRect(0, m.vy - 1, m.W, 1);
  }
  side(s, f, game) {
    const { c } = this, m = this.m, mirror = s === 1;
    const X = (x, w = 0) => (mirror ? m.W - x - w : x);
    const pw = m.pw, top = m.top;
    // portrait
    c.fillStyle = "#0e061e"; c.fillRect(X(4, pw + 4), top - 2, pw + 4, pw + 4);
    c.fillStyle = s ? "#4f9cff" : "#ff5a6a"; c.fillRect(X(5, pw + 2), top - 1, pw + 2, pw + 2);
    c.fillStyle = s ? "#133a8a" : "#7a0a20"; c.fillRect(X(6, pw), top, pw, pw);
    const face = this.faces[s];
    if (face.complete && face.naturalWidth) {
      c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "medium";
      const sw = face.naturalWidth, sh = face.naturalHeight * 0.78;
      c.beginPath(); c.rect(X(6, pw), top, pw, pw); c.clip();
      if (mirror) { c.translate(X(6, pw) + pw, top); c.scale(-1, 1); c.drawImage(face, 0, 0, sw, sh, 0, 0, pw, pw); }
      else c.drawImage(face, 0, 0, sw, sh, X(6, pw), top, pw, pw);
      c.restore();
      if (f.hitFlash > 0.06) { c.fillStyle = "rgba(255,255,255,.6)"; c.fillRect(X(6, pw), top, pw, pw); }
    }
    // lifebar (anchored to the centre, drains toward the portrait)
    const x0 = 10 + pw + 2, x1 = m.W / 2 - 18, w = x1 - x0, h = m.barH, y = top;
    const hp = Math.max(0, f.hp / f.maxHp), lag = Math.max(hp, game.hpLag[s]);
    if (hp < this.lastHp[s] - 0.001) this.hitT[s] = 0; else this.hitT[s] += 1 / 60;
    this.lastHp[s] = hp;
    c.fillStyle = "#0e061e"; c.fillRect(X(x0 - 2, w + 4), y - 2, w + 4, h + 4);
    c.fillStyle = "#fff1a8"; c.fillRect(X(x0 - 1, w + 2), y - 1, w + 2, 1);
    c.fillStyle = "#c0641a"; c.fillRect(X(x0 - 1, w + 2), y + h, w + 2, 1);
    c.fillStyle = "#ffd23f"; c.fillRect(X(x0 - 1, 1), y, 1, h); c.fillRect(X(x1, 1), y, 1, h);
    c.fillStyle = "#3a0614"; c.fillRect(X(x0, w), y, w, h);
    c.fillStyle = "#24030c"; c.fillRect(X(x0, w), y + h - 2, w, 2);
    const lw = Math.round(w * lag), hw = Math.round(w * hp);
    // damage chunk: white for a blink, then red while it drains
    c.fillStyle = this.hitT[s] < 0.07 ? "#ffffff" : "#ff3040";
    c.fillRect(X(x1 - lw, lw), y, lw, h);
    c.fillStyle = "#ff8a8a"; c.fillRect(X(x1 - lw, lw), y, lw, 1);
    const low = hp > 0 && hp < 0.25, blink = low && Math.floor(this.t * 7) % 2 === 0;
    const bands = blink ? ["#ffe0c0", "#ff9a3a", "#ff6a1a", "#e2401a", "#b02010"] : ["#fffbd0", "#fff07a", "#ffd23f", "#f2b41c", "#d8901a"];
    for (let r = 0; r < h; r++) { c.fillStyle = bands[Math.min(bands.length - 1, Math.floor((r / h) * bands.length))]; c.fillRect(X(x1 - hw, hw), y + r, hw, 1); }
    c.fillStyle = "rgba(120,60,0,.35)";
    for (let k = 12; k < hw; k += 12) c.fillRect(X(x1 - k, 1), y + 2, 1, h - 3);
    // name + round stars
    const nm = pxText(this.names[s], { size: m.name, bands: WHITE, font: FONT.jersey });
    c.drawImage(nm, Math.round(X(x0 - 2, nm.width)), y + h + 1);
    const wins = game.score[s];
    for (let i = 0; i < 2; i++) this.star(Math.round(mirror ? m.W / 2 + 22 + i * 11 : m.W / 2 - 30 - i * 11), y + h + 5, i < wins);
  }
  star(x, y, on) {
    const { c } = this;
    const px = [[3, 0], [2, 1], [3, 1], [4, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [2, 4], [3, 4], [4, 4], [1, 5], [2, 5], [4, 5], [5, 5], [0, 6], [6, 6]];
    c.fillStyle = "#0e061e"; for (const [a, b] of px) c.fillRect(x + a - 1, y + b, 3, 2);
    c.fillStyle = on ? (Math.floor(this.t * 4) % 4 ? "#ffd23f" : "#fffbe0") : "#3a2c56";
    for (const [a, b] of px) c.fillRect(x + a, y + b, 1, 1);
  }
  center(game, me, cpu) {
    const { c } = this, m = this.m, cx = m.W / 2, y = m.top - 2;
    const danger = (me.hp / me.maxHp < 0.25 || cpu.hp / cpu.maxHp < 0.25) && Math.floor(this.t * 6) % 2 === 0;
    // KO badge
    const bw = 30, bh = m.barH + 4;
    c.fillStyle = "#0e061e"; c.fillRect(cx - bw / 2 - 1, y - 1, bw + 2, bh + 2);
    c.fillStyle = danger ? "#ffd23f" : "#e2283c"; c.fillRect(cx - bw / 2, y, bw, bh);
    c.fillStyle = danger ? "#fffbe0" : "#ff8a8a"; c.fillRect(cx - bw / 2, y, bw, 1);
    c.fillStyle = danger ? "#c0641a" : "#7a0a20"; c.fillRect(cx - bw / 2, y + bh - 1, bw, 1);
    const ko = pxText("KO", { font: FONT.press, size: 8, bands: [danger ? "#7a0a20" : "#ffffff"], outline: danger ? null : "#5a0618", shadow: false });
    c.drawImage(ko, Math.round(cx - ko.width / 2), Math.round(y + (bh - ko.height) / 2) + 1);
    // timer
    const t = Math.max(0, Math.ceil(game.timer));
    const tt = pxText(String(t).padStart(2, "0"), { size: m.timer, bands: t <= 10 ? RED : GOLD });
    c.drawImage(tt, Math.round(cx - tt.width / 2), y + bh + 1);
  }
  meter(s, f) {
    const { c } = this, m = this.m, mirror = s === 1;
    const w = m.meterW, h = 6, y = m.meterY, x = mirror ? m.W - 10 - w : 10;
    const v = Math.max(0, Math.min(1, f.meter / 100)), full = v >= 1;
    c.fillStyle = "#0e061e"; c.fillRect(x - 2, y - 2, w + 4, h + 4);
    c.fillStyle = "#8a86c8"; c.fillRect(x - 1, y - 1, w + 2, h + 2);
    c.fillStyle = "#0b0820"; c.fillRect(x, y, w, h);
    const fw = Math.round(w * v), flash = full && Math.floor(this.t * 8) % 2 === 0;
    const cols = full ? (flash ? ["#ffffff", "#fff07a", "#ffd23f"] : ["#fff07a", "#ffae2a", "#e4641c"]) : ["#b0e0ff", "#4aa3ff", "#2a6ad8"];
    for (let r = 0; r < h; r++) { c.fillStyle = cols[Math.min(2, Math.floor((r / h) * 3))]; c.fillRect(mirror ? x + w - fw : x, y + r, fw, 1); }
    c.fillStyle = "#0e061e"; for (const k of [1 / 3, 2 / 3]) c.fillRect(Math.round(x + w * k), y, 1, h);
    const lab = pxText(full ? "MAX" : "SP", { font: FONT.press, size: 8, bands: [full ? (flash ? "#ffffff" : "#ffd23f") : "#cfe3ff"] });
    c.drawImage(lab, mirror ? x - lab.width - 1 : x + w + 2, y - 3);
  }
  drawCombos(dt) {
    const { c } = this, m = this.m;
    for (let s = 0; s < 2; s++) {
      const k = this.combos[s]; if (!k) continue;
      k.t += dt; if (k.t > 1.4) { this.combos[s] = null; continue; }
      const num = pxText(String(k.n), { size: m.W > 400 ? 56 : 38, bands: GOLD });
      const hits = pxText("HITS", { size: m.W > 400 ? 24 : 18, bands: WHITE });
      const pr = k.praise ? pxText(k.praise, { font: FONT.press, size: 8, bands: [s ? "#b0d6ff" : "#ffb0b8"] }) : null;
      const slide = Math.max(0, 1 - k.t / 0.12), pop = k.t < 0.1 ? 1.35 - k.t * 3.5 : 1;
      const fade = k.t > 1.15 ? 1 - (k.t - 1.15) / 0.25 : 1;
      const y = m.vy + (m.W > 400 ? 92 : 36), wTot = num.width + hits.width;
      const x = s === 0 ? 8 - slide * 80 : m.W - 8 - wTot + slide * 80;
      c.save(); c.globalAlpha = Math.max(0, fade);
      c.translate(Math.round(x + num.width / 2), Math.round(y + num.height / 2)); c.scale(pop, pop);
      c.drawImage(num, -num.width / 2, -num.height / 2); c.restore();
      c.save(); c.globalAlpha = Math.max(0, fade);
      c.drawImage(hits, Math.round(x + num.width - 4), Math.round(y + num.height - hits.height - 6));
      if (pr) c.drawImage(pr, Math.round(s === 0 ? x + 2 : x + wTot - pr.width - 2), Math.round(y + num.height + 1));
      c.restore();
    }
  }
  drawCalls(dt) {
    const { c } = this, m = this.m, cx = m.W / 2, cy = m.vy + m.vh * 0.44;
    for (const k of this.calls) k.t += dt;
    this.calls = this.calls.filter((k) => k.t < k.dur);
    for (const k of this.calls) {
      const img = k.img, iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
      if (!iw) continue;
      const fit = Math.min(1, (m.W - 16) / iw), left = k.dur - k.t;
      let sx = fit, sy = fit, x = cx, y = cy, a = 1, chroma = 0;
      if (k.style === "slam") {
        const t = k.t;
        const s = t < 0.1 ? 3 - (t / 0.1) * 2.15 : t < 0.16 ? 0.85 + ((t - 0.1) / 0.06) * 0.25 : t < 0.22 ? 1.1 - ((t - 0.16) / 0.06) * 0.1 : 1;
        const squash = t > 0.1 && t < 0.16 ? 1.12 : 1;
        sx = fit * s * squash; sy = fit * s / squash;
        chroma = t < 0.32 ? 1 - t / 0.32 : 0;
        if (t > 0.1 && t < 0.3) { x += Math.round(Math.sin(t * 90) * 3); y += Math.round(Math.cos(t * 70) * 2); }
        if (left < 0.14) { const e = 1 - left / 0.14; sx *= 1 + e * 0.25; sy *= 1 + e * 0.25; a = 1 - e; }
      } else if (k.style === "slide") {
        const t = Math.min(1, k.t / 0.16), e = 1 - Math.pow(1 - t, 3);
        x = cx + (1 - e) * m.W; sx = fit * (1 + (1 - e) * 0.8);
        if (left < 0.16) { const o = 1 - left / 0.16; x = cx - o * o * m.W; sx = fit * (1 + o * 0.8); }
      } else {
        const t = Math.min(1, k.t / 0.3);
        const back = 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);
        y = cy - 90 * (1 - back);
        if (left < 0.2) a = left / 0.2;
      }
      const dw = iw * sx, dh = ih * sy;
      c.save(); c.globalAlpha = Math.max(0, a);
      if (chroma && k.tint) {
        c.globalAlpha = chroma * 0.85;
        c.drawImage(k.tint[0], Math.round(x - dw / 2 - 5 * chroma - 2), Math.round(y - dh / 2), dw, dh);
        c.drawImage(k.tint[1], Math.round(x - dw / 2 + 5 * chroma + 2), Math.round(y - dh / 2), dw, dh);
        c.globalAlpha = Math.max(0, a);
      }
      c.drawImage(img, Math.round(x - dw / 2), Math.round(y - dh / 2), Math.round(dw), Math.round(dh));
      if (k.sub) c.drawImage(k.sub, Math.round(x - k.sub.width / 2), Math.round(y - dh / 2 - k.sub.height + 4));
      if (k.kind === "win" && k.t > 0.25) this.sparkles(x, y, dw, dh, k.t);
      c.restore();
    }
  }
  sparkles(x, y, w, h, t) {
    const { c } = this;
    for (let i = 0; i < 8; i++) {
      const a = i * 0.785 + t * 0.8, r = 0.55 + 0.1 * Math.sin(t * 3 + i);
      const px = Math.round(x + Math.cos(a) * w * r), py = Math.round(y + Math.sin(a) * h * (r + 0.25));
      const on = Math.floor(t * 10 + i) % 3;
      if (!on) continue;
      c.fillStyle = "#fffbe0"; c.fillRect(px - 2, py, 5, 1); c.fillRect(px, py - 2, 1, 5);
      c.fillStyle = "#ffd23f"; c.fillRect(px, py, 1, 1);
    }
  }
}
