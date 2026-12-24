// Fireside Den v2: the family living room as a chunky 480x270 pixel stage (4 screen px per art px), drawn in
// Street Fighter style layers. Everything here only READS the game (camera, fighters, shake, KO); it never
// changes the simulation, so both sides keep exactly the same space and rules.
//   yard + sky (behind the glass, slowest) -> room wall -> line-scrolled floor -> fighters -> corner presents (fastest)
// Alive details: twinkling bulbs, fire flicker + warm floor pulse, snow outside, a sleigh now and then, a toy
// train on the back edge, a sleeping cat on the bench that wakes on a KO, and the wreath, stockings and ornaments
// jiggle on heavy hits. All of it is composed on one small 480x270 canvas, then scaled up once (cheap on phones).
import { FIRESIDE as F } from "./firesideAtlas.js";

const AW = 480, AH = 270, GROUND_ART = 246, TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const RATE = { sky: 0.2, snow: 0.3, wall: 0.6, fg: 1.5 };
const SLEIGH_EVERY = 21, SLEIGH_TIME = 7, TRAIN_EVERY = 30, TRAIN_SPEED = 40;

function surface(w, h) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  const x = c.getContext("2d"); x.imageSmoothingEnabled = false; return [c, x];
}
const shade = (r, g, b, k) => "rgb(" + Math.round(r * k) + "," + Math.round(g * k) + "," + Math.round(b * k) + ")";
const tint = (r, g, b) => "rgb(" + ((r + 255) >> 1) + "," + ((g + 255) >> 1) + "," + ((b + 255) >> 1) + ")";

export class FiresideBackdrop {
  constructor() {
    this.load = null; this.V = 0; this.P = 0; this.lastTime = null;
    this.jig = 0; this.wake = 0; this.twitch = 0; this.prevShake = 0; this.koSeen = false;
  }

  prepare(url = "/img/stages/fireside-v2.webp") {
    if (this.load) return this.load;
    const entry = { decoded: false }; this.load = entry;
    const im = new Image(); im.decoding = "async"; im.src = url;
    entry.ready = im.decode().then(() => { this.setup(im); entry.decoded = true; return true; },
      () => { if (this.load === entry) this.load = null; return false; });
    return entry;
  }

  setup(im) {
    this.atlas = im;
    [this.scene, this.sc] = surface(AW, AH);
    this.bulbs = F.bulbs.map(([x, y, r, g, b], i) => ({
      x, y, base: "rgb(" + r + "," + g + "," + b + ")", dim: shade(r, g, b, 0.42), hot: tint(r, g, b),
      ph: (i * 2.39996323) % TAU, rate: TAU / [2.6, 3.4, 4.1, 5.3][i % 4],
    }));
    let s = 90127;
    const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
    this.flakes = Array.from({ length: 70 }, () => ({ x: rnd() * 560 - 40, y: rnd() * 170, v: 9 + rnd() * 12, sway: rnd() * TAU, big: rnd() < 0.18 }));
    // per-row floor rates: the back edge travels with the wall, the fighters' line is locked, the front runs ahead
    this.floorRate = [];
    for (let y = F.YF; y < AH; y++) this.floorRate.push(y <= GROUND_ART ? RATE.wall + (1 - RATE.wall) * (y - F.YF) / (GROUND_ART - F.YF) : 1 + 0.25 * (y - GROUND_ART) / (AH - GROUND_ART));
  }

  blit(name, dx, dy, ctx = this.sc) {
    const r = F.rects[name]; if (!r) return;
    ctx.drawImage(this.atlas, r[0], r[1], r[2], r[3], Math.round(dx), Math.round(dy), r[2], r[3]);
  }

  // Read-only view of the game: camera + fighter midpoint drive the parallax; shake / KO drive the reactions.
  update(game, W) {
    const t = game.time - game.stageClockStart;
    const dt = this.lastTime == null ? 0 : clamp(game.time - this.lastTime, 0, 0.1);
    this.lastTime = game.time;
    const still = game.reduceStageMotion?.();
    const live = game.fighters.filter(f => !f.ko);
    const mid = live.length ? live.reduce((a, f) => a + f.x, 0) / live.length : W / 2;
    const vt = still ? 0 : (mid - W / 2) * 0.06 / 4;
    this.V += (vt - this.V) * Math.min(1, dt * 3);
    const cam = still ? 0 : ((game.cam?.x ?? W / 2) - W / 2) / 4;
    this.P = clamp(this.V + cam, -28, 28);
    const shake = game.shake || 0;
    if (shake >= 7.5 && shake > this.prevShake + 2) { this.jig = Math.max(this.jig, Math.min(1.3, shake / 12)); this.twitch = 0.4; }
    this.prevShake = shake;
    const ko = game.fighters.some(f => f.ko);
    if (ko && !this.koSeen) { this.wake = 4.2; this.jig = 1.8; }
    if (!ko && this.koSeen) this.wake = Math.min(this.wake, 0.6);
    this.koSeen = ko;
    this.jig = Math.max(0, this.jig - dt * 1.5); this.wake = Math.max(0, this.wake - dt); this.twitch = Math.max(0, this.twitch - dt);
    return { t: still ? 0 : t, still };
  }

  shift(rate) { return Math.round(this.P * (1 - rate)); }

  compose(t, still) {
    const c = this.sc, P = F.pos;
    const sky = this.shift(RATE.sky), wall = this.shift(RATE.wall);
    // 1. yard + sky behind the glass, then snow and the sleigh (only visible through the windows)
    this.blit("sky", -F.MS + sky, 0);
    if (!still) {
      const sn = this.shift(RATE.snow);
      c.fillStyle = "#eef3ff";
      for (const f of this.flakes) {
        const y = 40 + ((f.y + f.v * t) % 175), x = ((f.x + Math.sin(t * 0.9 + f.sway) * 4 + sn) % 560 + 560) % 560 - 40;
        c.fillRect(x | 0, y | 0, f.big ? 2 : 1, 1);
      }
      const ph = (t - 4) % SLEIGH_EVERY;   // first pass 4 s in, then every 21 s
      if (t > 4 && ph < SLEIGH_TIME) {
        const r = F.rects.sleigh, x = -r[2] + (ph / SLEIGH_TIME) * (AW + r[2] * 2) + sky;
        this.blit("sleigh", x, 86 + Math.round(Math.sin(ph * 2.2) * 2));
      }
    }
    // 2. room wall (windows are holes), lights, fire, wreath, stockings, ornaments, the cat
    this.blit("wall", -F.M + wall, 0);
    if (!still) {
      const tq = Math.floor(t * 8) / 8;
      for (const b of this.bulbs) {
        const lv = Math.sin(tq * b.rate + b.ph), x = b.x + wall, y = b.y;
        if (lv > 0.72) { c.fillStyle = b.base; c.fillRect(x - 1, y, 3, 1); c.fillRect(x, y - 1, 1, 3); c.fillStyle = b.hot; c.fillRect(x, y, 1, 1); }
        else if (lv < -0.55) { c.fillStyle = b.dim; c.fillRect(x, y, 1, 1); }
      }
    }
    const fireFrame = still ? 0 : [0, 2, 1, 3, 0, 1, 3, 2][Math.floor(t * 10) % 8];
    this.blit("fire" + fireFrame, P.fire[0] + wall, P.fire[1]);
    const j = this.jig;
    this.blit("wreath", P.wreath[0] + wall + Math.round(Math.sin(t * 31) * j * 1.4), P.wreath[1] + Math.round(Math.abs(Math.sin(t * 23)) * j));
    for (let i = 0; i < 4; i++) {
      const n = "stock" + i, sw = Math.sin(t * (26 + i * 3) + i * 1.7) * j * 2.2 + (still ? 0 : Math.sin(t * 0.8 + i) * 0.4);
      this.blit(n, P[n][0] + wall + Math.round(sw), P[n][1]);
    }
    c.fillStyle = "#2a1610";
    F.orn.forEach(([x, y, len, name], i) => {
      const a = (still ? 0 : Math.sin(t * 1.3 + i) * 0.07) + Math.sin(t * 19 + i * 1.3) * j * 0.45;
      const bx = x + Math.sin(a) * len, by = y + Math.cos(a) * len;
      for (let k = 0; k < len; k += 1) c.fillRect(Math.round(x + wall + (bx - x) * k / len), Math.round(y + (by - y) * k / len), 1, 1);
      this.blit(name, bx + wall - 1, by);
    });
    this.drawCat(t, still, wall);
    // 3. floor, line-scrolled row by row (classic SF2 floor), warm firelight pulse, toy train on the back edge
    const fr = F.rects.floor;
    for (let y = F.YF; y < AH; y++)
      c.drawImage(this.atlas, fr[0], fr[1] + y - F.YF, fr[2], 1, -F.M + this.shift(this.floorRate[y - F.YF]), y, fr[2], 1);
    this.drawPulse(t, still, fireFrame, wall);
    if (!still) this.drawTrain(t);
    this.blit("low", -F.M + wall, F.YF);   // tree + presents base stays with the wall it stands against
  }

  drawCat(t, still, wall) {
    const [cx, cy] = F.cat;
    let name = "cat" + (Math.floor(t / 1.3) % 2);
    if (this.wake > 0) name = "cat3"; else if (this.twitch > 0) name = "cat2";
    const r = F.rects[name], x = cx + wall, y = cy - r[3];
    this.sc.fillStyle = "rgba(28,14,12,0.52)";
    this.sc.fillRect(Math.round(x + 2), Math.round(cy), r[2] - 4, 1);
    this.blit(name, x, y);
    if (this.wake > 3.3) this.blit("bang", x + 3, y - 7 - (Math.floor(t * 8) % 2));
    else if (!still && this.wake <= 0) {
      const z = t % 3.2;
      if (z < 2.2) this.blit("zzz", x + 14 + Math.round(z * 2), y - 3 - Math.round(z * 4));
    }
  }

  drawPulse(t, still, frame, wall) {
    const c = this.sc, lv = still ? 0.5 : [0.6, 1, 0.3, 0.8][frame];
    const cx = F.pos.fire[0] + 40 + wall, cy = F.YF + 3;
    c.save(); c.globalCompositeOperation = "lighter";
    for (let k = 0; k < 3; k++) {
      const rx = 70 - k * 22 + lv * 4, ry = 8 - k * 2;
      c.fillStyle = "rgba(255,138,44," + (0.035 + 0.03 * lv).toFixed(3) + ")";
      for (let dy = -2; dy <= ry; dy++) {
        const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (dy / (ry + 1)) ** 2)));
        c.fillRect(cx - half, cy + dy, half * 2, 1);
      }
    }
    c.restore();
  }

  drawTrain(t) {
    const ph = t % TRAIN_EVERY, eng = F.rects.eng0;
    const cars = ["car2", "car1"], total = eng[2] + 24;
    const x0 = -total - 4 + (ph - 6) * TRAIN_SPEED;
    if (x0 < -total - 4 || x0 > AW + 4) return;
    const rate = this.floorRate[F.trackY - F.YF], sh = this.shift(rate), base = F.trackY + 1;
    let x = x0 + sh;
    for (const n of cars) { const r = F.rects[n]; this.blit(n, x, base - r[3]); x += r[2] + 1; }
    const e = "eng" + (Math.floor(t * 8) % 2); this.blit(e, x, base - F.rects[e][3]);
    if (Math.floor(t * 3) % 2) { this.sc.fillStyle = "rgba(238,243,255,.8)"; this.sc.fillRect(Math.round(x + 2), base - F.rects[e][3] - 2 - (Math.floor(t * 6) % 2), 2, 1); }
  }

  draw(c, game, W, w, h) {
    if (!this.load?.decoded) return false;
    const { t, still } = this.update(game, W);
    this.compose(t, still);
    c.save(); c.imageSmoothingEnabled = false; c.drawImage(this.scene, 0, 0, AW, AH, 0, 0, w, h); c.restore();
    return true;
  }

  // Subtle warm floating fireplace dust/ember motes in foreground (multi-layer parallax, avoids HUD).
  foreground(c, w, h, t = 0, still = false) {
    if (!this.load?.decoded || still) return;
    const k = w / AW;
    const pxOff = (this.pan || 0) * 1.6 * k;
    c.save();
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 12; i++) {
      const ph = (t * (0.14 + (i % 4) * 0.035) + i * 0.31) % 1;
      const isEmber = i >= 8;
      const baseX = isEmber ? (315 + ((i * 23) % 78)) : (180 + ((i * 41) % 210));
      const mx = (baseX + Math.sin(t * (isEmber ? 2.2 : 1.3) + i * 2.1) * (isEmber ? 10 : 16)) * k + pxOff;
      const my = ((isEmber ? 218 : 210) - ph * (isEmber ? 135 : 110)) * k;
      const a = Math.sin(ph * Math.PI) * (isEmber ? 0.42 : 0.28);
      if (a <= 0.01) continue;
      c.fillStyle = isEmber ? `rgba(255,152,62,${a.toFixed(3)})` : `rgba(255,216,138,${a.toFixed(3)})`;
      c.fillRect(Math.round(mx), Math.round(my), Math.round(k), Math.round(k));
    }
    c.restore();
  }
}
