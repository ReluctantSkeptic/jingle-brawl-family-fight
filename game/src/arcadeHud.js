import { isPerfProfile } from "./lightingFx.js";
// Pixel HUD + fight callouts for ARCADE 1P, drawn at board resolution on one
// canvas over the arena (960x540 landscape; 540x400 band+view in portrait).
// At fractional board scales the canvas renders at k x board px (whole
// multiples, nearest-neighbour) and the browser downsamples it, matching the
// rest of the board's "sharp bilinear" look.
// SF Alpha / III style: center-anchored lifebars with a red damage drain, KO
// badge, big timer, round stars, segmented super meter, combo counter, and
// ROUND / FIGHT / K.O. / PERFECT / YOU WIN words that slam in and out.
import { pxText, uiImage, FONT, motionOK, boardScale } from "./pixelkit.js";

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
    // Fighters drawn on the two lifebars; null = callouts and combos only (3-4 player team HUD lives in the arena).
    this.pair = ["human", "cpu"];
    this.calls = []; this.combos = [null, null]; this.t = 0; this.lastHp = [1, 1]; this.hitT = [9, 9];
    for (const n of ["w_fight", "w_ko", "w_perfect", "w_time", "w_draw", "w_youwin", "w_youlose", "w_final", "w_round1", "w_round2", "w_round3", "w_round4", "w_round5"]) uiImage(n);
    this.layout("land");
  }
  layout(orient) {
    const land = orient !== "port";
    this.orient = land ? "land" : "port";
    this.m = land
      ? { W: 960, H: 540, pw: 45, top: 10, barH: 20, nameF: FONT.j15, name: 27, timerF: FONT.j25, timer: 82, vy: 0, vh: 540, meterY: 514, meterW: 174, comboN: 82, comboH: 34, comboY: 138, callF: 82 }
      : { W: 540, H: 400, pw: 36, top: 9, barH: 16, nameF: FONT.j15, name: 27, timerF: FONT.j25, timer: 41, vy: 96, vh: 304, meterY: 80, meterW: 150, comboN: 68, comboH: 27, comboY: 40, callF: 68 };
    this.resize(boardScale.k);
  }
  resize(k = 1) {
    this.k = isPerfProfile() ? 1 : Math.max(1, Math.min(3, Math.round(k) || 1));
    this.cv.width = this.m.W * this.k; this.cv.height = this.m.H * this.k;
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
    const big = { font: FONT.j25, size: this.m.callF };
    if (!img || !img.complete || !img.naturalWidth) img = pxText(text.toUpperCase(), { ...big, bands: GOLD, outline: "#0e061e" });
    const call = { kind, img, t: 0, dur: ms / 1000, style: STYLE[kind] || "slam", tint: null, sub: kind === "dko" ? pxText("DOUBLE", { font: FONT.j20, size: 34, bands: WHITE }) : null };
    if (kind === "rwin" || kind === "rlose") call.img = pxText(text.toUpperCase(), { ...big, bands: kind === "rwin" ? GOLD : WHITE });
    if (call.style === "slam" && img instanceof HTMLImageElement && motionOK()) call.tint = [tinted(img, "rgba(255,40,80,.9)"), tinted(img, "rgba(60,220,255,.9)")];
    this.calls = this.calls.filter((c) => c.style !== call.style || c.kind === kind);
    this.calls.push(call);
  }
  clearCalls() { this.calls = []; }

  // ------------------------------------------------------------------ draw
  draw(game, dt) {
    this.t += dt;
    const { c } = this, m = this.m;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, this.cv.width, this.cv.height);
    c.setTransform(this.k, 0, 0, this.k, 0, 0);
    c.imageSmoothingEnabled = false;
    if (m.vy) this.band();
    const [a, b] = this.pair || [];
    const me = a && game.get(a), cpu = b && game.get(b);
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
    c.fillStyle = "#1a1244"; for (let y = 1; y < m.vy - 4; y += 3) c.fillRect(0, y, m.W, 1);
    c.fillStyle = "#2a1b5e"; c.fillRect(0, m.vy - 4, m.W, 2);
    c.fillStyle = "#ffd23f"; c.fillRect(0, m.vy - 2, m.W, 1);
    c.fillStyle = "#0e061e"; c.fillRect(0, m.vy - 1, m.W, 1);
  }
  side(s, f, game) {
    const { c } = this, m = this.m, mirror = s === 1;
    const X = (x, w = 0) => (mirror ? m.W - x - w : x);
    const pw = m.pw, top = m.top;
    // portrait: black keyline, team-colour bevel, dark well
    c.fillStyle = "#0e061e"; c.fillRect(X(6, pw + 6), top - 3, pw + 6, pw + 6);
    c.fillStyle = s ? "#9cc8ff" : "#ffb0b8"; c.fillRect(X(7, pw + 4), top - 2, pw + 4, pw + 4);
    c.fillStyle = s ? "#2a6ad8" : "#c01830"; c.fillRect(X(8, pw + 2), top - 1, pw + 2, pw + 2);
    c.fillStyle = s ? "#133a8a" : "#7a0a20"; c.fillRect(X(9, pw), top, pw, pw);
    const face = this.faces[s], fx = X(9, pw);
    if (face.complete && face.naturalWidth) {
      c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
      const sw = face.naturalWidth, sh = face.naturalHeight * 0.78;
      c.beginPath(); c.rect(fx, top, pw, pw); c.clip();
      if (mirror) { c.translate(fx + pw, top); c.scale(-1, 1); c.drawImage(face, 0, 0, sw, sh, 0, 0, pw, pw); }
      else c.drawImage(face, 0, 0, sw, sh, fx, top, pw, pw);
      c.restore();
      if (f.hitFlash > 0.06) { c.fillStyle = "rgba(255,255,255,.6)"; c.fillRect(fx, top, pw, pw); }
    }
    // lifebar: anchored to the centre (slanted inner end), drains toward the portrait
    const x0 = 16 + pw + 4, x1 = m.W / 2 - 26, w = x1 - x0, h = m.barH, y = top;
    const hp = Math.max(0, f.hp / f.maxHp), lag = Math.max(hp, game.hpLag[s]);
    if (hp < this.lastHp[s] - 0.001) this.hitT[s] = 0; else this.hitT[s] += 1 / 60;
    this.lastHp[s] = hp;
    const sl = (r) => Math.floor((h - 1 - r) / 2); // slant: inner end leans like SF Alpha bars
    const row = (r, from, to, col) => { const e = x1 - sl(r); const a0 = Math.max(x0, e - to), len = e - from - a0; if (len > 0) { c.fillStyle = col; c.fillRect(X(a0, len), y + r, len, 1); } };
    // frame: keyline, gold bevel (light top / dark bottom), rivets at the outer end
    for (let r = -3; r < h + 3; r++) { const e = x1 - sl(Math.max(0, Math.min(h - 1, r))) + 3; c.fillStyle = "#0e061e"; c.fillRect(X(x0 - 3, e - x0 + 3), y + r, e - x0 + 3, 1); }
    for (let r = -2; r < h + 2; r++) {
      const e = x1 - sl(Math.max(0, Math.min(h - 1, r))) + 2;
      c.fillStyle = r < 0 ? "#fff1a8" : r >= h ? "#a8501a" : r < h / 2 ? "#ffd23f" : "#e49a2a";
      c.fillRect(X(x0 - 2, e - x0 + 2), y + r, e - x0 + 2, 1);
    }
    for (let r = 0; r < h; r++) { row(r, 0, w + 2, "#0e061e"); }
    for (let r = 0; r < h; r++) row(r, 0, w, r < h - 3 ? (r % 2 ? "#3a0614" : "#42081a") : "#24030c");
    const lw = Math.round(w * lag), hw = Math.round(w * hp);
    // damage chunk: white for a blink, then red while it drains
    const hitCol = this.hitT[s] < 0.07;
    for (let r = 0; r < h; r++) row(r, 0, lw, hitCol ? "#ffffff" : r === 0 ? "#ff9a9a" : r < h / 2 ? "#ff4050" : "#d02030");
    const low = hp > 0 && hp < 0.25, blink = low && Math.floor(this.t * 7) % 2 === 0;
    const bands = blink ? ["#fff0d8", "#ffc080", "#ff9a3a", "#ff7a22", "#ff6a1a", "#f2501a", "#e2401a", "#c8301a", "#b02010"]
      : ["#ffffe8", "#fffbb0", "#fff07a", "#ffe24a", "#ffd23f", "#f8c22c", "#f2b41c", "#e4a01a", "#c8801a"];
    for (let r = 0; r < h; r++) row(r, 0, hw, bands[Math.min(bands.length - 1, Math.floor((r / h) * bands.length))]);
    if (hw > 4) { c.fillStyle = "rgba(255,255,255,.55)"; c.fillRect(X(x1 - hw + 2, Math.max(0, hw - 6)), y + 2, Math.max(0, hw - 6), 1); }
    c.fillStyle = "rgba(120,60,0,.4)";
    for (let k = 16; k < hw; k += 16) c.fillRect(X(x1 - sl(h - 1) - k, 1), y + 3, 1, h - 5);
    c.fillStyle = "#fff1a8"; for (const ry of [y - 2, y + h + 1]) c.fillRect(X(x0 - 2, 1), ry, 1, 1);
    // name plate + round stars
    const nm = pxText(this.names[s], { size: m.name, font: m.nameF, bands: WHITE });
    c.drawImage(nm, Math.round(X(x0 - 3, nm.width)), y + h + 3);
    const wins = game.score[s];
    for (let i = 0; !this.hideStars && i < 2; i++) this.star(Math.round(mirror ? m.W / 2 + 36 + i * 16 : m.W / 2 - 48 - i * 16), y + h + 8, i < wins);
  }
  star(x, y, on) {
    const { c } = this;
    const px = [[3, 0], [2, 1], [3, 1], [4, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [2, 4], [3, 4], [4, 4], [1, 5], [2, 5], [4, 5], [5, 5], [0, 6], [6, 6]];
    c.fillStyle = "#0e061e"; for (const [a, b] of px) c.fillRect(x + a * 1.5 - 1, y + b * 1.5 - 1, 3.5, 3.5);
    const glint = on && Math.floor(this.t * 4) % 4 === 0;
    for (const [a, b] of px) { c.fillStyle = on ? (b < 3 ? (glint ? "#ffffff" : "#fff488") : "#ffae2a") : (b < 3 ? "#8b82b8" : "#564c82"); c.fillRect(x + a * 1.5, y + b * 1.5, 1.5, 1.5); }
  }
  center(game, me, cpu) {
    const { c } = this, m = this.m, cx = m.W / 2, y = m.top - 3;
    const danger = (me.hp / me.maxHp < 0.25 || cpu.hp / cpu.maxHp < 0.25) && Math.floor(this.t * 6) % 2 === 0;
    // KO badge: keyline, bevelled plate
    const bw = 44, bh = m.barH + 6;
    c.fillStyle = "#0e061e"; c.fillRect(cx - bw / 2 - 2, y - 2, bw + 4, bh + 4);
    c.fillStyle = danger ? "#ffd23f" : "#e2283c"; c.fillRect(cx - bw / 2, y, bw, bh);
    c.fillStyle = danger ? "#fffbe0" : "#ff8a8a"; c.fillRect(cx - bw / 2, y, bw, 2); c.fillRect(cx - bw / 2, y, 1, bh);
    c.fillStyle = danger ? "#c0641a" : "#7a0a20"; c.fillRect(cx - bw / 2, y + bh - 2, bw, 2); c.fillRect(cx + bw / 2 - 1, y, 1, bh);
    const ko = pxText("KO", { font: FONT.neo, size: 16, bands: [danger ? "#7a0a20" : "#ffffff"], outline: danger ? null : "#5a0618", shadow: false });
    c.drawImage(ko, Math.round(cx - ko.width / 2), Math.round(y + (bh - ko.height) / 2) + 1);
    // timer
    const t = Math.max(0, Math.ceil(game.timer));
    const tt = pxText(String(t).padStart(2, "0"), { font: m.timerF, size: m.timer, bands: t <= 10 ? RED : GOLD });
    c.drawImage(tt, Math.round(cx - tt.width / 2), y + bh + 1);
  }
  meter(s, f) {
    const { c } = this, m = this.m, mirror = s === 1;
    const w = m.meterW, h = 9, y = m.meterY, x = mirror ? m.W - 16 - w : 16;
    const v = Math.max(0, Math.min(1, f.meter / 100)), full = v >= 1;
    const fw = Math.round(w * v), flash = full && Math.floor(this.t * 8) % 2 === 0;
    c.fillStyle = "#0e061e"; c.fillRect(x - 3, y - 3, w + 6, h + 6);
    c.fillStyle = full ? (flash ? "#fffbe0" : "#ffd23f") : "#c8c4ff"; c.fillRect(x - 2, y - 2, w + 4, 1);
    c.fillStyle = full ? "#c87818" : "#8a86c8"; c.fillRect(x - 2, y - 1, w + 4, h + 2);
    c.fillStyle = full ? "#7a420c" : "#4a4688"; c.fillRect(x - 2, y + h + 1, w + 4, 1);
    c.fillStyle = "#0b0820"; c.fillRect(x, y, w, h);
    const cols = full ? (flash ? ["#ffffff", "#fffbd0", "#fff07a", "#ffd23f", "#ffae2a"] : ["#fffbd0", "#fff07a", "#ffae2a", "#f08a22", "#e4641c"]) : ["#e0f4ff", "#b0e0ff", "#6ab8ff", "#4aa3ff", "#2a6ad8"];
    for (let r = 0; r < h; r++) { c.fillStyle = cols[Math.min(4, Math.floor((r / h) * 5))]; c.fillRect(mirror ? x + w - fw : x, y + r, fw, 1); }
    if (fw > 2 && motionOK()) { const gx = (this.t * 140) % (w + 40) - 20; if (gx > 0 && gx < fw) { c.fillStyle = "rgba(255,255,255,.7)"; c.fillRect(mirror ? x + w - gx : x + gx, y + 1, 2, h - 2); } }
    c.fillStyle = "#0e061e"; for (const k of [1 / 3, 2 / 3]) c.fillRect(Math.round(x + w * k), y, 1, h);
    // Crisp high-contrast SP / MAX pill badge (legible over snow, wood, or dark stone)
    const lab = pxText(full ? "MAX" : "SP", { font: FONT.j15, size: 18, bands: full ? (flash ? WHITE : GOLD) : ["#ffffff", "#d8ecff", "#9fd0ff"], shadow: false });
    const bx = mirror ? x - lab.width - 10 : x + w + 5, by = y - 3, bw = lab.width + 6, bh = h + 6;
    c.fillStyle = "#0e061e"; c.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    c.fillStyle = full ? (flash ? "#ffd23f" : "#c87818") : "#6e68a8"; c.fillRect(bx, by, bw, bh);
    c.fillStyle = "#120c28"; c.fillRect(bx + 1, by + 1, bw - 2, bh - 2);
    c.drawImage(lab, Math.round(bx + 3), Math.round(by + (bh - lab.height) / 2));
  }
  drawCombos(dt) {
    const { c } = this, m = this.m;
    for (let s = 0; s < 2; s++) {
      const k = this.combos[s]; if (!k) continue;
      k.t += dt; if (k.t > 1.4) { this.combos[s] = null; continue; }
      const num = pxText(String(k.n), { font: m.comboN === 82 ? FONT.j25 : FONT.j20, size: m.comboN, bands: GOLD });
      const hits = pxText("HITS", { font: m.comboH === 34 ? FONT.j20 : FONT.j15, size: m.comboH, bands: WHITE });
      const pr = k.praise ? pxText(k.praise, { font: FONT.neo, size: 16, bands: [s ? "#b0d6ff" : "#ffb0b8"] }) : null;
      const slide = Math.max(0, 1 - k.t / 0.12), pop = k.t < 0.1 ? 1.35 - k.t * 3.5 : 1;
      const fade = k.t > 1.15 ? 1 - (k.t - 1.15) / 0.25 : 1;
      const y = m.vy + m.comboY, wTot = num.width + hits.width;
      const x = s === 0 ? 12 - slide * 120 : m.W - 12 - wTot + slide * 120;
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
      const fit = Math.min(1, (m.W - 24) / iw), left = k.dur - k.t;
      let sx = fit, sy = fit, x = cx, y = cy, a = 1, chroma = 0;
      if (k.style === "slam") {
        const t = k.t;
        const s = t < 0.1 ? 3 - (t / 0.1) * 2.15 : t < 0.16 ? 0.85 + ((t - 0.1) / 0.06) * 0.25 : t < 0.22 ? 1.1 - ((t - 0.16) / 0.06) * 0.1 : 1;
        const squash = t > 0.1 && t < 0.16 ? 1.12 : 1;
        sx = fit * s * squash; sy = fit * s / squash;
        chroma = t < 0.32 ? 1 - t / 0.32 : 0;
        if (t > 0.1 && t < 0.3) { x += Math.round(Math.sin(t * 90) * 4); y += Math.round(Math.cos(t * 70) * 3); }
        if (left < 0.14) { const e = 1 - left / 0.14; sx *= 1 + e * 0.25; sy *= 1 + e * 0.25; a = 1 - e; }
      } else if (k.style === "slide") {
        const t = Math.min(1, k.t / 0.16), e = 1 - Math.pow(1 - t, 3);
        x = cx + (1 - e) * m.W; sx = fit * (1 + (1 - e) * 0.8);
        if (left < 0.16) { const o = 1 - left / 0.16; x = cx - o * o * m.W; sx = fit * (1 + o * 0.8); }
      } else {
        const t = Math.min(1, k.t / 0.3);
        const back = 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);
        y = cy - 135 * (1 - back);
        if (left < 0.2) a = left / 0.2;
      }
      const dw = iw * sx, dh = ih * sy;
      c.save(); c.globalAlpha = Math.max(0, a);
      if (chroma && k.tint) {
        c.globalAlpha = chroma * 0.85;
        c.drawImage(k.tint[0], Math.round(x - dw / 2 - 8 * chroma - 3), Math.round(y - dh / 2), dw, dh);
        c.drawImage(k.tint[1], Math.round(x - dw / 2 + 8 * chroma + 3), Math.round(y - dh / 2), dw, dh);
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
      c.fillStyle = "#fffbe0"; c.fillRect(px - 3, py, 7, 1); c.fillRect(px, py - 3, 1, 7);
      c.fillStyle = "#ffd23f"; c.fillRect(px - 1, py - 1, 3, 3); c.fillStyle = "#ffffff"; c.fillRect(px, py, 1, 1);
    }
  }
}
