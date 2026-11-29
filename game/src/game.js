// Host-side fight simulation + rendering (simple Street Fighter-style team brawl).
import { BY_ID, TEAMS, MOVES } from "./roster.js";
import * as fx from "./fx.js";
import { sfx } from "./audio.js";
import { POSE_META } from "./poseMeta.js";
import { fightAtlas, attackFrame, drawFightFrame, FIGHT_SCALE, FIGHT_TAG_Y } from "./fightAtlas.js";

export const W = 1920, H = 1080, GROUND = 985, LEFT = 90, RIGHT = 1830;
const CELL_W = 144, CELL_H = 156, SCALE = 1.65;
const ANIM = { idle: [0, 6, 6], runR: [1, 8, 12], runL: [2, 8, 12], wave: [3, 4, 6], jump: [4, 5, 10], sad: [5, 8, 7] };
const ROUND_TIME = 99;
const POPS = ["POW!", "BONK!", "WHAM!", "BOOF!", "ZONK!", "KAPOW!", "JINGLE!", "OOF!"];

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class Game {
  constructor(canvas, images, hooks = {}) {
    this.cv = canvas; this.ctx = canvas.getContext("2d"); this.img = images; this.hooks = hooks;
    this.fighters = []; this.ents = []; this.parts = []; this.pops = [];
    this.flakes = Array.from({ length: 90 }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(2, 6), v: rand(40, 120), s: rand(0, 6) }));
    this.time = 0; this.shake = 0; this.flash = null; this.phase = "idle"; this.timer = ROUND_TIME; this.winner = null; this.banner = null;
    this.score = [0, 0]; this.round = 0;
  }

  // players: [{pid,name,char,team}]
  startRound(players) {
    this.round++;
    this.pending = []; this.shake = 0; this.dark = 0;
    this.ents = []; this.parts = []; this.pops = []; this.flash = null; this.winner = null;
    const list = players.slice();
    for (const t of [0, 1]) if (!list.some((p) => p.team === t)) list.push({ pid: "dummy" + t, name: "Training Snowman", char: null, team: t, dummy: true });
    const byTeam = [list.filter((p) => p.team === 0), list.filter((p) => p.team === 1)];
    this.fighters = [];
    byTeam.forEach((arr, t) => arr.forEach((p, i) => {
      const n = arr.length; const span = Math.min(560, 140 * (n - 1));
      const x = t === 0 ? 330 + (n > 1 ? (i / (n - 1)) * span : 0) : W - 330 - (n > 1 ? (i / (n - 1)) * span : 0);
      this.fighters.push({
        pid: p.pid, name: p.name, char: p.char, team: t, dummy: !!p.dummy,
        x, y: GROUND, vx: 0, vy: 0, face: t === 0 ? 1 : -1, hp: p.dummy ? 120 : 100, maxHp: p.dummy ? 120 : 100,
        meter: 30, input: { l: false, r: false }, atk: null, stun: 0, ko: false, koT: 0, inv: 0, mode: null, anim: "idle", animT: Math.random(), hitStopUntil: 0, hitFlash: 0, hitT: 9, dmgDealt: 0, kos: 0, spPoseT: 0,
      });
    }));
    this.timer = ROUND_TIME; this.phase = "intro"; this.introT = 2.2; this.banner = { text: `ROUND ${this.round}`, sub: "FIGHT!", t: 0 };
  }

  get(pid) { return this.fighters.find((f) => f.pid === pid); }

  releaseInput(pid) {
    const f = this.get(pid);
    if (f) { f.input = { l: false, r: false }; f.nextAttack = null; }
  }

  setInput(pid, k) { const f = this.get(pid); if (f) f.input = { l: !!k.l, r: !!k.r }; }

  jump(pid) {
    const f = this.get(pid);
    if (!f || f.ko || this.flash || this.phase !== "fight" || f.stun > 0 || f.mode) return;
    if (f.y >= GROUND - 1) { f.vy = -1250; sfx.jump(); }
  }

  attack(pid, move) {
    const f = this.get(pid);
    if (!f || f.ko || this.flash || this.phase !== "fight" || f.stun > 0 || f.mode) return;
    if (f.atk) {
      const { m, t } = f.atk;
      if (Object.hasOwn(MOVES, move) && m.startup + m.active + m.recover - t <= 0.1) f.nextAttack = move;
      return;
    }
    if (move === "sp") { if (f.meter >= 100) this.special(f); return; }
    if (!Object.hasOwn(MOVES, move)) return;
    const m = MOVES[move];
    f.atk = { move, m, t: 0, hit: new Set() };
    sfx.whoosh();
  }

  enemies(f) { return this.fighters.filter((o) => o.team !== f.team && !o.ko); }
  nearestEnemy(f) {
    let best = null, bd = 1e9;
    for (const o of this.enemies(f)) { const d = Math.abs(o.x - f.x); if (d < bd) { bd = d; best = o; } }
    return best;
  }

  hurt(target, dmg, kbx, kbUp, stun, src, heavy, at, direction = 0) {
    if (target.ko || target.inv > 0 || this.phase !== "fight") return false;
    const dealt = Math.min(target.hp, dmg);
    target.hp -= dealt;
    target.vx = kbx; target.vy = -kbUp; target.stun = Math.max(target.stun, stun); target.atk = null; target.nextAttack = null; target.hitFlash = 0.15; target.hitT = 0;
    if (target.mode && target.mode.type !== "stocking") target.mode = null;
    target.meter = Math.min(100, target.meter + dmg * 0.9);
    if (src) { src.meter = Math.min(100, src.meter + dmg * 1.4); src.dmgDealt += dealt; }
    const px = at ? at.x : target.x, py = at ? at.y : target.y - 120;
    if (direction) {
      const until = this.time + (heavy ? 0.065 : 0.032);
      src.hitStopUntil = Math.max(src.hitStopUntil, until);
      target.hitStopUntil = Math.max(target.hitStopUntil, until);
    }
    this.parts.push({ type: "spark", x: px, y: py, t: 0, life: direction ? (heavy ? 0.19 : 0.12) : (heavy ? 0.3 : 0.2), big: heavy, direction });
    const count = direction ? (heavy ? 7 : 3) : (heavy ? 12 : 6);
    for (let i = 0; i < count; i++) {
      this.parts.push({ type: "flake", x: px, y: py, vx: direction ? direction * rand(140, 520) : rand(-500, 500),
        vy: rand(-600, 100), t: 0, life: direction ? rand(0.16, 0.34) : rand(0.4, 0.8), r: rand(6, 12), rot: rand(0, 6) });
    }
    if (heavy || dmg >= 9) { this.shake = Math.max(this.shake, heavy ? 14 : 8); this.pops.push({ text: POPS[(Math.random() * POPS.length) | 0], x: px, y: py - 60, t: 0, color: TEAMS[src ? src.team : 0].color }); }
    sfx.hit(heavy || dmg >= 9);
    this.hooks.onHit?.(target.dummy ? null : target.pid, dmg, src?.dummy ? null : src?.pid, !!heavy);
    if (target.hp <= 0) {
      target.ko = true; target.koT = 0; target.vy = -900; target.vx = Math.sign(kbx || 1) * 600; target.mode = null;
      if (src) src.kos++;
      this.pops.push({ text: "K.O.!", x: target.x, y: target.y - 260, t: 0, color: "#ffd23f", big: true });
      this.shake = 20; sfx.ko();
    }
    return true;
  }

  bodyHit(o, x, y, r) {
    const cx = clamp(x, o.x - 48, o.x + 48), cy = clamp(y, o.y - 230, o.y);
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  }

  strikeTip(f, attack) {
    const meta = fightAtlas(f.char)?.meta;
    const row = meta?.rows[attack.move], strike = meta?.strike[attack.move];
    if (!row || !strike) return null;
    const tip = row.frames[attackFrame(row.frames.length, strike, attack.m, attack.t, row.ms)]?.tip;
    return tip && { x: f.x + f.face * (tip[0] - meta.pivot[0]) * FIGHT_SCALE, y: f.y + (tip[1] - meta.pivot[1]) * FIGHT_SCALE };
  }

  normalImpact(f, target, attack, fallbackY, tip = this.strikeTip(f, attack)) {
    if (!tip) return { x: target.x - f.face * 40, y: fallbackY };
    // The extended limb also connects at close range. Allow eight stage pixels at its leading edge.
    if ((target.x - tip.x) * f.face > 48 + 8 || tip.y < target.y - 230 - 8 || tip.y > target.y + 8) return null;
    return { x: clamp(tip.x, target.x - 48, target.x + 48), y: clamp(tip.y, target.y - 230, target.y) };
  }

  spawn(e) { e.t = 0; e.hit = e.hit || new Set(); this.ents.push(e); return e; }

  // --- Specials -----------------------------------------------------------
  special(f) {
    f.meter = 0;
    this.flash = { f, char: f.char, name: f.name, t: 0, dur: 0.85 }; f.spPoseT = 2.2;
    sfx.jingle();
    this.hooks.onSpecial && this.hooks.onSpecial(f);
  }

  after(seconds, run) { this.pending.push({ remaining: seconds, run }); }

  doSpecial(f, char = f.char) {
    const id = BY_ID[char]?.specialFx || char; const face = f.face; const team = f.team;
    const target = this.nearestEnemy(f);
    const S = (o) => this.spawn(Object.assign({ team, owner: f }, o));
    switch (id) {
      case "abby": S({ kind: "lights", x: f.x + face * 40, y: f.y - 120, face, life: 1.0, len: 0, dmg: 16, kb: 300, up: 200, stun: 0.9, update: (e, dt) => { e.len = Math.min(1100, e.len + 3200 * dt); e.x = f.x + face * 40; e.y = f.y - 120; }, hits: (e, o) => { const dx = (o.x - e.x) * e.face; return dx > -20 && dx < e.len && Math.abs(o.y - 100 - e.y) < 130; } }); break;
      case "ares": {
        const tx = target ? target.x : f.x + face * 500;
        S({ kind: "fruitcake", x: tx - face * 500, y: -150, vx: face * 600, vy: 1500, r: 80, dmg: 22, kb: 500, up: 900, stun: 0.6, life: 2, rot: 0, update: (e, dt) => { e.rot += dt * 6; if (e.y > GROUND - 60) { this.boom(e.x, GROUND - 40, ["#7a4520", "#e8364a", "#22a35a", "#fff"]); e.life = 0; this.shake = 22; this.areaHit(e, e.x, 320, 22, 900, 0.6); } } });
        break;
      }
      case "bella": for (const o of this.enemies(f).filter((o) => Math.abs(o.x - f.x) < 900).slice(0, 4)) {
        S({ kind: "mistletoe", x: o.x, y: o.y - 300, target: o, life: 1.6, dmg: 0, update: (e, dt) => { e.x = e.target.x; e.y = e.target.y - 290; if (Math.random() < 0.4) this.parts.push({ type: "heart", x: e.x + rand(-60, 60), y: e.y + 40, vx: rand(-40, 40), vy: rand(-140, -60), t: 0, life: 1.2 }); } });
        this.hurt(o, 12, 0, 150, 1.6, f, false); o.vx = 0;
      } break;
      case "elizabeth": S({ kind: "eggnog", x: f.x, y: GROUND, face, vx: face * 950, life: 2.2, h: 210, dmg: 16, kb: 750, up: 500, stun: 0.6, hits: (e, o) => Math.abs(o.x - e.x) < 120 && o.y > GROUND - 260 }); break;
      case "em": if (target) {
        this.parts.push({ type: "smoke", x: f.x, y: f.y - 100, t: 0, life: 0.6 });
        f.x = clamp(target.x + target.face * -1 * 0 + (target.x > f.x ? 110 : -110), LEFT, RIGHT); f.face = target.x > f.x ? 1 : -1;
        this.parts.push({ type: "smoke", x: f.x, y: f.y - 100, t: 0, life: 0.6 });
        if (!target.ko && target.inv <= 0) { target.mode = { type: "stocking", t: 0, dur: 1.6, by: f }; target.stun = 1.7; target.vx = 0; }
      } break;
      case "esther": S({ kind: "snowman", x: f.x + face * 60, y: GROUND - 90, face, vx: face * 760, r: 90, rot: 0, life: 2.8, dmg: 18, kb: 700, up: 600, stun: 0.6, update: (e, dt) => { e.rot += face * dt * 8; } }); break;
      case "esty": {
        const ts = this.enemies(f).sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x)).slice(0, 3);
        const pts = [{ x: f.x, y: f.y - 130 }];
        ts.forEach((o, i) => { pts.push({ x: o.x, y: o.y - 110 }); this.after(i * 0.12, () => this.hurt(o, 14, Math.sign(o.x - f.x) * 300, 300, 0.7, f, true)); });
        S({ kind: "tinsel", pts, life: 0.7, dmg: 0 });
      } break;
      case "gracy": S({ kind: "gust", x: f.x + face * 80, y: f.y - 120, face, vx: face * 900, life: 1.8, r: 150, dmg: 9, kb: 1300, up: 600, stun: 0.5, rot: 0, update: (e, dt) => { e.rot += dt * 10; if (Math.random() < 0.2) this.pops.push({ text: "hee hee!", x: e.x + rand(-80, 80), y: e.y - 160, t: 0, color: "#ff7ae0", small: true }); } }); break;
      case "grandpa": f.mode = { type: "flop", t: 0 }; f.vy = -1700; f.vx = target ? clamp((target.x - f.x) * 1.1, -900, 900) : 0; f.inv = 1.2;
        this.pops.push({ text: "HO HO HO!", x: f.x, y: f.y - 300, t: 0, color: "#e8364a", big: true }); break;
      case "harper": for (let i = 0; i < 6; i++) S({ kind: "chestnut", x: f.x + face * 50, y: f.y - 140, vx: face * rand(500, 1100), vy: -rand(500, 1000), grav: 1800, r: 26, life: 2.5, dmg: 6, kb: 260, up: 200, stun: 0.3, update: (e) => { if (e.y > GROUND - 20) { this.boom(e.x, GROUND - 20, ["#ff6a1f", "#ffcf33"]); e.life = 0; } } }); break;
      case "mars": f.mode = { type: "rodeo", t: 0, dur: 0.9 }; f.inv = 1.0; f.vy = 0;
        S({ kind: "rodeoHit", owner: f, x: f.x, y: f.y - 100, life: 0.9, r: 120, dmg: 16, kb: 900, up: 700, stun: 0.6, invisible: true, update: (e) => { e.x = f.x + f.face * 60; e.y = f.y - 100; } }); break;
      case "nora": S({ kind: "fort", x: f.x + face * 40, y: GROUND, face, life: 3, dmg: 0 });
        for (let i = 0; i < 12; i++) this.after(0.15 + i * 0.11, () => { S({ kind: "snowball", x: f.x + face * rand(250, 1000), y: -60, vx: rand(-60, 60), vy: rand(900, 1300), r: 30, life: 2, dmg: 6, kb: 200, up: 150, stun: 0.3, update: (e) => { if (e.y > GROUND - 20) { this.boom(e.x, GROUND - 20, ["#fff", "#cfe8ff"]); e.life = 0; } } }); });
        break;
      case "phoebe": for (const o of this.enemies(f).filter((o) => Math.abs(o.x - f.x) < 1100).slice(0, 3)) {
        S({ kind: "tree", x: o.x, y: GROUND, life: 1.4, h: 0, delay: 0.35, dmg: 0, target: o, update: (e, dt) => { if (e.t > e.delay) { e.h = Math.min(330, e.h + dt * 2400); if (!e.done) { e.done = true; this.hurt(e.target, 15, 0, 1500, 0.9, f, true, { x: e.x, y: GROUND - 60 }); } } else if (Math.random() < 0.5) this.parts.push({ type: "flake", x: e.x + rand(-60, 60), y: GROUND - 10, vx: rand(-60, 60), vy: rand(-300, -100), t: 0, life: 0.5, r: 8, rot: 0, gold: true }); } });
      } break;
      case "remi": S({ kind: "mug", x: f.x + face * 90, y: f.y - 110, face, life: 1.4, dmg: 0, update: (e) => { e.x = f.x + face * 90; e.y = f.y - 110; } });
        for (let i = 0; i < 9; i++) this.after(0.12 + i * 0.09, () => { S({ kind: "marsh", x: f.x + face * 140, y: f.y - 150 + rand(-20, 20), vx: face * rand(1100, 1400), vy: rand(-120, 60), grav: 200, r: 24, life: 1.4, dmg: 4, kb: 380, up: 120, stun: 0.25, rot: rand(0, 3) }); });
        break;
      case "shiloh": {
        const tx = target ? target.x : f.x + face * 500;
        this.dark = 1.6;
        S({ kind: "coal", x: tx, y: -260, vx: 0, vy: 300, grav: 2600, r: 140, rot: 0, life: 3, dmg: 0, update: (e, dt) => { e.rot += dt * 2; if (e.y > GROUND - 130) { e.life = 0; this.shake = 26; this.boom(e.x, GROUND - 40, ["#24222b", "#555", "#ff6a1f"]); this.areaHit(e, e.x, 260, 24, 900, 0.7); } } });
      } break;
      case "vasily": for (let i = 0; i < 3; i++) S({ kind: "ginger", x: f.x - face * i * 110, y: GROUND, face, vx: face * 480, r: 70, life: 4, delay: i * 0.25, dmg: 9, kb: 400, up: 450, stun: 0.4, single: true, onHitSelf: (e) => { e.life = 0; this.boom(e.x, GROUND - 80, ["#b8692f", "#fff", "#e8364a"]); } }); break;
      case "yuriy": S({ kind: "scroll", x: W / 2, y: 230, life: 2.0, w: 0, dmg: 0, update: (e, dt) => { e.w = Math.min(1100, e.w + dt * 3000); } });
        this.enemies(f).forEach((o, i) => this.after(0.45 + i * 0.16, () => { this.hurt(o, 12, 0, 300, 0.9, f, true); this.parts.push({ type: "stamp", x: o.x, y: o.y - 240, t: 0, life: 1.3 }); this.parts.push({ type: "bolt", x1: W / 2 + rand(-400, 400), y1: 300, x2: o.x, y2: o.y - 120, t: 0, life: 0.35 }); }));
        break;
      default: {
        S({ kind: "present", x: f.x + face * 50, y: f.y - 150, face, vx: face * 820, vy: -620, grav: 1800, r: 38, rot: 0, life: 2.4, dmg: 14, kb: 520, up: 420, stun: 0.5,
          update: (e, dt) => { e.rot = (e.rot || 0) + dt * 8; if (e.y > GROUND - 24) { this.boom(e.x, GROUND - 20, ["#e8364a", "#22a35a", "#ffcf33", "#fff"]); e.life = 0; this.shake = 14; this.areaHit(e, e.x, 240, 14, 420, 0.5); } } });
        break;
      }
    }
  }

  areaHit(e, x, radius, dmg, up, stun) {
    for (const o of this.fighters) if (o.team !== e.team && !o.ko && Math.abs(o.x - x) < radius) this.hurt(o, dmg, Math.sign(o.x - x || 1) * 500, up, stun, e.owner, true, { x: o.x, y: o.y - 100 });
  }

  boom(x, y, colors) {
    for (let i = 0; i < 18; i++) this.parts.push({ type: "crumb", x, y, vx: rand(-700, 700), vy: rand(-900, -200), t: 0, life: rand(0.5, 1), r: rand(6, 14), c: colors[i % colors.length] });
    this.parts.push({ type: "ring", x, y, t: 0, life: 0.4 });
  }

  // --- Simulation ---------------------------------------------------------
  step(dt) {
    this.time += dt;
    for (const s of this.flakes) { s.y += s.v * dt; s.x += Math.sin(this.time + s.s) * 20 * dt; if (s.y > H) { s.y = -10; s.x = rand(0, W); } }
    this.shake = Math.max(0, this.shake - dt * 60);
    if (this.dark) this.dark = Math.max(0, this.dark - dt);
    for (const p of this.parts) { p.t += dt; if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 1600 * dt; } }
    this.parts = this.parts.filter((p) => p.t < p.life);
    for (const p of this.pops) p.t += dt;
    this.pops = this.pops.filter((p) => p.t < 0.9);
    if (this.banner) this.banner.t += dt;

    if (this.flash) {
      this.flash.t += dt;
      if (this.flash.t >= this.flash.dur) { const { f, char } = this.flash; this.flash = null; if (!f.ko) this.doSpecial(f, char); }
      return;
    }
    if (this.phase === "intro") { this.introT -= dt; this.animOnly(dt); if (this.introT <= 0) { this.phase = "fight"; this.banner = null; sfx.bell(); } return; }
    if (this.phase === "over") { this.overT -= dt; this.physics(dt, true); return; }
    if (this.phase !== "fight") { this.animOnly(dt); return; }

    this.timer -= dt;
    this.pending = this.pending.filter(event => {
      event.remaining -= dt;
      if (event.remaining > 0) return true;
      event.run();
      return false;
    });
    this.physics(dt, false);
    this.updateEnts(dt);

    // round end?
    const alive = [0, 1].map((t) => this.fighters.filter((f) => f.team === t && !f.ko).length);
    let win = null;
    if (alive[0] === 0 && alive[1] === 0) win = -1;
    else if (alive[0] === 0) win = 1; else if (alive[1] === 0) win = 0;
    else if (this.timer <= 0) {
      const hp = [0, 1].map((t) => this.teamHp(t));
      win = hp[0] === hp[1] ? -1 : hp[0] > hp[1] ? 0 : 1;
    }
    if (win !== null) this.endRound(win);
  }

  teamHp(t) { const fs = this.fighters.filter((f) => f.team === t); const max = fs.reduce((a, f) => a + f.maxHp, 0) || 1; return fs.reduce((a, f) => a + f.hp, 0) / max; }

  endRound(win) {
    this.phase = "over"; this.overT = 6; this.winner = win;
    if (win >= 0) this.score[win]++;
    this.banner = win < 0 ? { text: "DRAW!", sub: "Hot cocoa for everyone", t: 0 } : { text: `${TEAMS[win].short.toUpperCase()} WIN!`, sub: "Merry Christmas, champions!", t: 0, color: TEAMS[win].color };
    sfx.win();
    this.hooks.onRoundEnd && this.hooks.onRoundEnd(win);
  }

  animOnly(dt) { for (const f of this.fighters) f.animT += dt; }

  physics(dt, frozenInputs) {
    for (const f of this.fighters) {
      if (this.time < f.hitStopUntil) continue;
      f.animT += dt; f.hitT += dt; f.hitFlash = Math.max(0, f.hitFlash - dt); f.inv = Math.max(0, f.inv - dt); f.spPoseT = Math.max(0, (f.spPoseT || 0) - dt);
      if (!f.ko && !frozenInputs && !f.dummy) f.meter = Math.min(100, f.meter + dt * 5);
      if (f.ko) { f.koT += dt; }
      // special modes
      if (f.mode) {
        const m = f.mode; m.t += dt;
        if (m.type === "rodeo") { f.vx = f.face * 1500; f.vy = 0; if (m.t > m.dur || f.x <= LEFT || f.x >= RIGHT) { f.mode = null; f.vx = 0; } }
        else if (m.type === "flop") { if (m.t > 0.25 && f.y >= GROUND - 1) { f.mode = null; f.vx = 0; this.shake = 24; this.boom(f.x, GROUND - 20, ["#fff", "#e8364a", "#cfe8ff"]); this.areaHit({ team: f.team, owner: f }, f.x, 380, 20, 1000, 0.7); sfx.hit(true); } }
        else if (m.type === "stocking") { f.vx = 0; if (m.t > m.dur) { f.mode = null; this.hurt(f, 20, Math.sign(f.x - m.by.x || 1) * 700, 900, 0.5, m.by, true); } }
      }
      // movement
      const busy = f.ko || f.stun > 0 || f.mode || frozenInputs;
      const onGround = f.y >= GROUND - 1;
      if (!busy && !f.dummy) {
        let dir = (f.input.r ? 1 : 0) - (f.input.l ? 1 : 0);
        if (f.atk && onGround) dir = 0;
        const speed = 540;
        if (dir) { f.vx = dir * speed; if (!f.atk) f.face = dir; }
        else if (onGround) f.vx *= Math.pow(0.0005, dt);
        if (!dir && !f.atk) { const e = this.nearestEnemy(f); if (e) f.face = e.x > f.x ? 1 : -1; }
      } else if (onGround && !f.mode) {
        f.vx *= Math.pow(0.02, dt);
      }
      if (f.stun > 0) f.stun -= dt;
      if (!(f.mode && f.mode.type === "rodeo")) f.vy += 3200 * dt;
      f.x += f.vx * dt; f.y += f.vy * dt;
      if (f.y >= GROUND) { f.y = GROUND; f.vy = 0; }
      if (f.x < LEFT) { f.x = LEFT; f.vx = Math.abs(f.vx) * 0.3; }
      if (f.x > RIGHT) { f.x = RIGHT; f.vx = -Math.abs(f.vx) * 0.3; }
      // attacks
      if (f.atk && !frozenInputs) {
        const a = f.atk; a.t += dt; const m = a.m;
        if (a.t >= m.startup && a.t < m.startup + m.active) {
          const tip = this.strikeTip(f, a);
          const hy = f.y - (m.kind === "kick" ? 75 : 145);
          for (const o of this.fighters) {
            if (o.team === f.team || o.ko || a.hit.has(o.pid)) continue;
            const dx = (o.x - f.x) * f.face;
            if (dx <= -30 || (!tip && (dx >= m.range + 45 || Math.abs(o.y - 100 - hy) >= 150))) continue;
            const at = this.normalImpact(f, o, a, hy, tip);
            if (at && this.hurt(o, m.dmg, f.face * m.kb, m.up, m.heavy ? 0.45 : 0.25, f, !!m.heavy, at, f.face)) a.hit.add(o.pid);
          }
        }
        if (a.t > m.startup + m.active + m.recover) {
          f.atk = null;
          if (f.nextAttack) {
            const move = f.nextAttack;
            f.nextAttack = null;
            this.attack(f.pid, move);
          }
        }
      }
      // animation state
      if (f.ko) f.anim = "sad";
      else if (this.phase === "over" && this.winner === f.team) f.anim = "wave";
      else if (this.phase === "over") f.anim = "sad";
      else if (f.stun > 0) f.anim = "sad";
      else if (f.y < GROUND - 2) f.anim = "jump";
      else if (Math.abs(f.vx) > 60 && !f.atk) f.anim = f.vx > 0 ? "runR" : "runL";
      else f.anim = "idle";
    }
  }

  updateEnts(dt) {
    for (const e of this.ents) {
      e.t += dt;
      if (e.delay && e.t < e.delay && e.kind === "ginger") continue;
      if (e.update) e.update(e, dt);
      if (e.vx) e.x += e.vx * dt; if (e.vy) e.y += e.vy * dt; if (e.grav) e.vy += e.grav * dt;
      if (e.dmg > 0) {
        for (const o of this.fighters) {
          if (o.team === e.team || o.ko || e.hit.has(o.pid)) continue;
          const hitting = e.hits ? e.hits(e, o) : this.bodyHit(o, e.x, e.y, e.r || 60);
          if (hitting) {
            e.hit.add(o.pid);
            const dir = e.face || Math.sign(e.vx || o.x - e.x) || 1;
            this.hurt(o, e.dmg, dir * (e.kb || 300), e.up || 200, e.stun || 0.3, e.owner, e.dmg >= 9, { x: o.x, y: o.y - 110 });
            if (e.single) { e.onHitSelf && e.onHitSelf(e); break; }
            if (e.kind === "chestnut" || e.kind === "snowball" || e.kind === "marsh") { e.life = 0; break; }
          }
        }
      }
      if (e.x < -400 || e.x > W + 400) e.life = 0;
    }
    this.ents = this.ents.filter((e) => e.t < e.life);
  }

  // --- Rendering ----------------------------------------------------------
  render() {
    const c = this.ctx;
    c.save();
    if (this.shake > 0) c.translate(rand(-this.shake, this.shake), rand(-this.shake, this.shake));
    if (this.img.stage?.naturalWidth) c.drawImage(this.img.stage, -20, -20, W + 40, H + 40); else { c.fillStyle = "#1a1446"; c.fillRect(0, 0, W, H); }
    if (this.dark) { c.fillStyle = `rgba(10,5,30,${Math.min(0.65, this.dark * 0.5)})`; c.fillRect(-20, -20, W + 40, H + 40); }
    // ents behind fighters
    for (const e of this.ents) if (e.kind === "fort" || e.kind === "tree") this.drawEnt(e);
    const order = this.fighters.slice().sort((a, b) => (a.ko === b.ko ? 0 : a.ko ? -1 : 1));
    for (const f of order) this.drawFighter(f);
    for (const e of this.ents) if (e.kind !== "fort" && e.kind !== "tree") this.drawEnt(e);
    this.drawParts();
    c.restore();
    // snow on top
    c.fillStyle = "rgba(255,255,255,.85)";
    for (const s of this.flakes) { c.beginPath(); c.arc(s.x, s.y, s.r, 0, Math.PI * 2); c.fill(); }
    this.drawHud();
    if (this.flash) this.drawFlash();
    if (this.banner) this.drawBanner();
  }


  poseName(f) {
    if (f.ko || f.stun > 0) return null;
    if (f.mode && f.mode.type === "stocking") return null;
    if ((this.flash && this.flash.f === f) || (f.spPoseT > 0 && !f.atk && !(f.mode && (f.mode.type === "rodeo" || f.mode.type === "flop")))) return "special";
    if (f.mode && (f.mode.type === "rodeo" || f.mode.type === "flop")) return "special";
    if (!f.atk) return null;
    const a = f.atk, m = a.m, key = a.move;
    const start = a.t < m.startup;
    const holdHit = a.t < m.startup + m.active + m.recover * 0.55;
    if (key === "lp") return start ? "lp_wind" : holdHit ? "lp_hit" : "lp_wind";
    if (key === "hp") return start ? "hp_wind" : holdHit ? "hp_hit" : "hp_wind";
    if (key === "lk") return "lk_hit";
    if (key === "hk") return start ? "hk_wind" : "hk_hit";
    return null;
  }

  drawFighter(f) {
    const c = this.ctx;
    const [row, frames, fps] = ANIM[f.anim];
    let frame = Math.floor(f.animT * fps) % frames;
    if (f.ko) frame = Math.min(4, 3 + Math.floor(f.koT * 3));
    if (f.anim === "jump") frame = 2;
    const w = CELL_W * SCALE, h = CELL_H * SCALE;
    // shadow
    c.fillStyle = "rgba(0,0,0,.35)"; c.beginPath(); c.ellipse(f.x, GROUND + 4, 70 * (1 - (GROUND - f.y) / 1200), 14, 0, 0, Math.PI * 2); c.fill();
    if (f.mode && f.mode.type === "stocking") { fx.stocking(c, f.x, f.y - 10, 1.1, f.mode.t); this.drawTag(f, f.y - 260); return; }
    const at = f.char && fightAtlas(f.char);
    if (at) { this.drawFighterAtlas(f, at); return; }
    c.save();
    c.translate(f.x, f.y);
    const poseKey = this.poseName(f);
    const poseImg = poseKey && f.char && this.img.poses?.[f.char]?.[poseKey];
    const poseReady = poseImg && poseImg.complete && poseImg.naturalWidth;
    let lean = 0;
    if (!poseReady) {
      if (f.atk) { const a = f.atk, m = a.m; lean = a.t < m.startup ? -0.06 : a.t < m.startup + m.active ? 0.16 : 0.05; if (m.kind === "kick") lean *= -0.6; }
    }
    if (f.stun > 0 && !f.ko) lean = -0.15;
    if (f.ko) lean = -0.2;
    if (lean) c.rotate(lean * f.face);
    if (f.inv > 0 && Math.floor(this.time * 20) % 2 === 0 && !f.mode) c.globalAlpha = 0.6;
    if (f.mode && f.mode.type === "rodeo") { fx.reindeer(c, 0, 20, f.face, this.time); c.translate(-10 * f.face, -100); }
    let usedPose = false;
    if (poseReady) {
      const meta = POSE_META[f.char]?.frames?.[poseKey];
      const ax = meta?.ax ?? 210, ay = meta?.ay ?? 405;
      c.save();
      c.scale(f.face, 1);
      c.drawImage(poseImg, -ax, -ay, poseImg.naturalWidth, poseImg.naturalHeight);
      c.restore();
      usedPose = true;
    } else {
      const img = f.char && this.img.sprites[f.char];
      if (img && img.complete && img.naturalWidth) {
        c.drawImage(img, frame * CELL_W, row * CELL_H, CELL_W, CELL_H, -w / 2, -h + 8, w, h);
      } else {
        this.drawSnowmanDummy(c, f);
      }
    }
    if (f.mode && f.mode.type === "flop") fx.santaHat(c, 6, -h + 50, 0.9);
    c.restore();
    if (f.hitFlash > 0) { c.save(); c.globalAlpha = f.hitFlash * 4; c.fillStyle = "#fff"; c.beginPath(); c.ellipse(f.x, f.y - 110, 60, 100, 0, 0, Math.PI * 2); c.globalCompositeOperation = "overlay"; c.fill(); c.restore(); }
    // Mitten / boot FX layered on the fist or kicking foot during strike frames.
    if (f.atk && usedPose) {
      const a = f.atk, m = a.m;
      const key = this.poseName(f);
      const striking = key === "lp_hit" || key === "hp_hit" || key === "lk_hit" || key === "hk_hit";
      if (striking) {
        const meta = POSE_META[f.char]?.frames?.[key];
        const ax = meta?.ax ?? 210, ay = meta?.ay ?? 405;
        const tipx = meta?.tipx ?? ax + (m.kind === "kick" ? 140 : 120);
        const tipy = meta?.tipy ?? ay - (m.kind === "kick" ? 150 : 160);
        const x = f.x + f.face * (tipx - ax + 18);
        const y = f.y + (tipy - ay);
        const s = m.heavy ? 0.85 : 0.7;
        if (m.kind === "punch") fx.mitten(c, x, y, f.face, s, m.heavy);
        else fx.boot(c, x, y, f.face, s, m.heavy);
      }
    } else if (f.atk && !usedPose) {
      const a = f.atk, m = a.m;
      const prog = a.t < m.startup ? a.t / m.startup * 0.3 : a.t < m.startup + m.active ? 1 : Math.max(0, 1 - (a.t - m.startup - m.active) / m.recover);
      const reach = 40 + prog * (m.range - 30);
      const y = m.kind === "kick" ? f.y - 65 : f.y - 145;
      const s = m.heavy ? 1.35 : 1;
      if (m.kind === "punch") fx.mitten(c, f.x + f.face * reach, y, f.face, s, m.heavy);
      else fx.boot(c, f.x + f.face * reach, y, f.face, s, m.heavy);
    }
    this.drawTag(f, f.y - h + 6 - (f.mode && f.mode.type === "rodeo" ? 100 : 0));
  }


  // --- hatch-pet extended atlas path (see fightAtlas.js) -------------------
  atlasPick(f, at) {
    const rows = at.meta.rows;
    if (f.ko) return ["fail", Math.min(rows.fail.frames.length - 1, Math.floor(f.koT * 9))];
    if (this.phase === "over") return this.winner === f.team ? ["wave", Math.floor(f.animT * 8) % rows.wave.frames.length] : ["fail", Math.min(rows.fail.frames.length - 1, 3 + Math.floor(f.animT * 3))];
    if (f.stun > 0) return ["hit", f.hitT < 0.09 ? 0 : f.hitT < 0.24 ? 1 : f.stun < 0.1 ? 3 : 2];
    const special = (this.flash && this.flash.f === f) || (f.spPoseT > 0.9 && !f.atk) || (f.mode && (f.mode.type === "rodeo" || f.mode.type === "flop"));
    if (special) {
      const el = 2.2 - (f.spPoseT || 0);
      const i = f.mode ? 3 : el < 0.2 ? 0 : el < 0.45 ? 1 : el < 0.7 ? 2 : el < 1.1 ? 3 : 4;
      return ["sp", i];
    }
    if (f.atk) {
      const a = f.atk, r = rows[a.move];
      if (r) return [a.move, attackFrame(r.frames.length, at.meta.strike[a.move], a.m, a.t, r.ms)];
    }
    if (f.y < GROUND - 2) return ["jump", f.vy < -650 ? 1 : f.vy < -120 ? 2 : f.vy < 450 ? 3 : 4];
    if (Math.abs(f.vx) > 60) return [f.vx > 0 ? "runR" : "runL", Math.floor(f.animT * 12) % rows.runR.frames.length];
    return ["idle", Math.floor(f.animT * 6) % rows.idle.frames.length];
  }

  drawFighterAtlas(f, at) {
    const c = this.ctx;
    const [row, idx] = this.atlasPick(f, at);
    c.save();
    c.translate(Math.round(f.x), Math.round(f.y));
    if (f.inv > 0 && Math.floor(this.time * 20) % 2 === 0 && !f.mode) c.globalAlpha = 0.6;
    if (f.mode && f.mode.type === "rodeo") { fx.reindeer(c, 0, 20, f.face, this.time); c.translate(-10 * f.face, -100); }
    drawFightFrame(c, at, row, idx, f.face);
    if (f.mode && f.mode.type === "flop") fx.santaHat(c, 6, -200, 0.9);
    c.restore();
    if (f.hitFlash > 0) { c.save(); c.globalAlpha = f.hitFlash * 2; c.fillStyle = "#fff"; c.beginPath(); c.ellipse(f.x, f.y - 110, 55, 95, 0, 0, Math.PI * 2); c.globalCompositeOperation = "overlay"; c.fill(); c.restore(); }
    this.drawTag(f, f.y + FIGHT_TAG_Y - (f.mode && f.mode.type === "rodeo" ? 100 : 0));
  }

  drawSnowmanDummy(c, f) {
    c.fillStyle = "#f4faff"; c.strokeStyle = "#9cc3e6"; c.lineWidth = 4;
    for (const [y, r] of [[-60, 62], [-160, 46], [-238, 34]]) { c.beginPath(); c.arc(0, y, r, 0, Math.PI * 2); c.fill(); c.stroke(); }
    c.fillStyle = "#222"; c.beginPath(); c.arc(-11, -246, 5, 0, 7); c.arc(11, -246, 5, 0, 7); c.fill();
    c.fillStyle = "#ff8c1a"; c.beginPath(); c.moveTo(0, -238); c.lineTo(32 * f.face, -232); c.lineTo(0, -228); c.fill();
    c.fillStyle = TEAMS[f.team].color; c.fillRect(-40, -200, 80, 14);
    c.fillStyle = "#222"; for (const y of [-175, -150, -125]) { c.beginPath(); c.arc(0, y, 5, 0, 7); c.fill(); }
  }

  drawTag(f, y) {
    const c = this.ctx; const t = TEAMS[f.team];
    c.save(); c.font = "800 26px 'Trebuchet MS', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    const name = f.name.slice(0, 14); const tw = Math.max(110, c.measureText(name).width + 28);
    c.fillStyle = t.color; c.beginPath(); c.roundRect(f.x - tw / 2, y - 48, tw, 34, 17); c.fill();
    c.lineWidth = 3; c.strokeStyle = "#fff"; c.stroke();
    c.fillStyle = "#fff"; c.fillText(name, f.x, y - 30);
    // mini hp
    c.fillStyle = "rgba(0,0,0,.55)"; c.fillRect(f.x - 55, y - 8, 110, 12);
    c.fillStyle = f.hp > 50 ? "#4ade80" : f.hp > 25 ? "#ffd23f" : "#ff4d4d"; c.fillRect(f.x - 54, y - 7, 108 * (f.hp / f.maxHp), 10);
    if (!f.dummy) { c.fillStyle = f.meter >= 100 ? (Math.floor(this.time * 8) % 2 ? "#fff6a0" : "#ffcf33") : "#7cc8ff"; c.fillRect(f.x - 54, y + 6, 108 * (f.meter / 100), 5); }
    if (f.ko) { c.fillStyle = "#ffd23f"; c.font = "28px 'Luckiest Guy', 'Trebuchet MS', sans-serif"; c.fillText("K.O.", f.x, y - 70); }
    c.restore();
  }

  drawEnt(e) {
    const c = this.ctx; const k = e.t / e.life;
    if (e.invisible) { if (Math.random() < 0.5) this.parts.push({ type: "flake", x: e.x - (e.owner.face) * 160, y: GROUND - rand(0, 60), vx: -e.owner.face * 200, vy: -200, t: 0, life: 0.4, r: 8, rot: 0 }); return; }
    if (e.kind === "ginger" && e.delay && e.t < e.delay) return;
    switch (e.kind) {
      case "lights": fx.lightsString(c, e.x, e.y, e.len, e.face, this.time); break;
      case "fruitcake": for (let i = 0; i < 6; i++) { c.fillStyle = ["#ffef5a", "#ffb02e", "#ff6a1f", "#d92b16", "#a3120c", "#5a0b07"][i]; c.beginPath(); c.arc(e.x - e.vx * 0.03 * i, e.y - e.vy * 0.03 * i, e.r * (1 - i * 0.12), 0, 7); c.fill(); } fx.fruitcake(c, e.x, e.y, e.r, e.rot); break;
      case "mistletoe": fx.mistletoe(c, e.x, e.y, 1.3, this.time); break;
      case "eggnog": fx.eggnogWave(c, e.x, e.y, e.face, e.h, this.time); break;
      case "snowman": fx.snowmanBall(c, e.x, e.y, e.r, e.rot); break;
      case "tinsel": for (let i = 0; i < e.pts.length - 1; i++) fx.bolt(c, e.pts[i].x, e.pts[i].y, e.pts[i + 1].x, e.pts[i + 1].y, this.time, i % 2 ? "#e0e6f0" : "#ffd84d"); break;
      case "gust": {
        c.save(); c.globalAlpha = 1 - k * 0.6; c.strokeStyle = "rgba(220,240,255,.9)"; c.lineWidth = 8;
        for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(e.x, e.y, 40 + i * 30, e.rot + i, e.rot + i + 4); c.stroke(); }
        for (let i = 0; i < 5; i++) fx.bell(c, e.x + Math.cos(e.rot + i * 1.3) * 110, e.y + Math.sin(e.rot + i * 1.3) * 90, 1.2, Math.sin(this.time * 20 + i) * 0.5);
        c.restore(); break;
      }
      case "chestnut": fx.chestnut(c, e.x, e.y, e.r, this.time); break;
      case "fort": c.save(); c.globalAlpha = Math.min(1, (1 - k) * 4); fx.fort(c, e.x, e.y, e.face); c.restore(); break;
      case "snowball": fx.snowball(c, e.x, e.y, e.r); break;
      case "tree": if (e.t > e.delay) fx.xmasTree(c, e.x, e.y, e.h); break;
      case "mug": fx.mug(c, e.x, e.y, e.face); c.save(); c.globalAlpha = 0.85; c.strokeStyle = "#5a2e12"; c.lineWidth = 26; c.lineCap = "round"; c.beginPath(); c.moveTo(e.x + e.face * 40, e.y - 50); c.quadraticCurveTo(e.x + e.face * 300, e.y - 90, e.x + e.face * 700 * Math.min(1, e.t * 3), e.y - 40); c.stroke(); c.restore(); break;
      case "marsh": fx.marshmallow(c, e.x, e.y, 1.6); break;
      case "coal": fx.coal(c, e.x, e.y, e.r, e.rot); break;
      case "ginger": fx.gingerbread(c, e.x, e.y, 1.1, this.time); break;
      case "scroll": fx.scroll(c, e.x, e.y, Math.max(80, e.w), this.time); break;
      case "present": fx.present(c, e.x, e.y, e.r, e.rot || 0); break;
    }
  }

  drawParts() {
    const c = this.ctx;
    for (const p of this.parts) {
      const k = p.t / p.life;
      if (p.type === "spark") fx.hitSpark(c, p.x, p.y, k, p.big, p.direction);
      else if (p.type === "flake") { c.save(); c.globalAlpha = 1 - k; fx.snowflake(c, p.x, p.y, p.r, p.rot + p.t * 6, p.gold ? "#ffe066" : "#fff"); c.restore(); }
      else if (p.type === "crumb") { c.globalAlpha = 1 - k; c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); c.globalAlpha = 1; }
      else if (p.type === "ring") { c.save(); c.globalAlpha = 1 - k; c.strokeStyle = "#fff"; c.lineWidth = 10; c.beginPath(); c.ellipse(p.x, p.y, 40 + k * 300, 10 + k * 60, 0, 0, 7); c.stroke(); c.restore(); }
      else if (p.type === "heart") { c.save(); c.globalAlpha = 1 - k; fx.heart(c, p.x, p.y, 2); c.restore(); }
      else if (p.type === "smoke") fx.smokePuff(c, p.x, p.y, 60 + k * 60, 1 - k);
      else if (p.type === "stamp") fx.stamp(c, p.x, p.y, 1.4 - Math.min(0.4, p.t * 3), Math.min(1, (1 - k) * 3));
      else if (p.type === "bolt") fx.bolt(c, p.x1, p.y1, p.x2, p.y2, this.time, "#ffd84d");
    }
    for (const p of this.pops) {
      const k = p.t / 0.9; const s = p.big ? 1.6 : p.small ? 0.6 : 1;
      c.save(); c.translate(p.x, p.y - k * 60); c.scale(s * (k < 0.15 ? k / 0.15 : 1), s * (k < 0.15 ? k / 0.15 : 1)); c.rotate(-0.08);
      c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      c.font = "64px 'Luckiest Guy', 'Trebuchet MS', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
      c.lineWidth = 12; c.strokeStyle = "#1a0b2e"; c.strokeText(p.text, 0, 0); c.fillStyle = p.color || "#ffd23f"; c.fillText(p.text, 0, 0);
      c.restore();
    }
  }

  drawHud() {
    const c = this.ctx;
    const barW = 720, barH = 44, y = 34;
    for (const t of [0, 1]) {
      const team = TEAMS[t]; const hp = this.teamHp(t);
      const x = t === 0 ? 60 : W - 60 - barW;
      c.save();
      c.fillStyle = "rgba(15,10,40,.75)"; c.beginPath(); c.roundRect(x - 8, y - 8, barW + 16, barH + 16, 14); c.fill();
      c.fillStyle = "#3a0d12"; c.fillRect(x, y, barW, barH);
      const g = c.createLinearGradient(0, y, 0, y + barH); g.addColorStop(0, "#fff3a1"); g.addColorStop(0.5, team.color); g.addColorStop(1, team.dark);
      c.fillStyle = g; const w = barW * hp;
      if (t === 0) c.fillRect(x + barW - w, y, w, barH); else c.fillRect(x, y, w, barH);
      // candy stripes
      c.globalAlpha = 0.18; c.fillStyle = "#fff"; for (let i = 0; i < barW; i += 36) { c.beginPath(); c.moveTo(x + i, y + barH); c.lineTo(x + i + 18, y); c.lineTo(x + i + 30, y); c.lineTo(x + i + 12, y + barH); c.fill(); }
      c.globalAlpha = 1; c.strokeStyle = "#ffcf33"; c.lineWidth = 4; c.strokeRect(x, y, barW, barH);
      c.font = "30px 'Luckiest Guy', 'Trebuchet MS', sans-serif"; c.textBaseline = "top"; c.textAlign = t === 0 ? "left" : "right";
      c.lineWidth = 6; c.strokeStyle = "#1a0b2e";
      const label = `${team.name.toUpperCase()}  ${"★".repeat(this.score[t])}`;
      c.strokeText(label, t === 0 ? x : x + barW, y + barH + 14); c.fillStyle = "#fff"; c.fillText(label, t === 0 ? x : x + barW, y + barH + 14);
      c.restore();
    }
    // timer ornament
    c.save(); c.translate(W / 2, 62);
    c.fillStyle = "#ffcf33"; c.fillRect(-14, -46, 28, 16);
    c.beginPath(); c.arc(0, 8, 52, 0, 7); const g = c.createRadialGradient(-15, -10, 5, 0, 8, 52); g.addColorStop(0, "#ff8a9a"); g.addColorStop(1, "#b0102a"); c.fillStyle = g; c.fill(); c.lineWidth = 5; c.strokeStyle = "#ffcf33"; c.stroke();
    c.fillStyle = "#fff"; c.font = "50px 'Luckiest Guy', 'Trebuchet MS', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(String(Math.max(0, Math.ceil(this.timer))), 0, 10);
    c.restore();
  }

  drawFlash() {
    const c = this.ctx; const fl = this.flash; const k = fl.t / fl.dur; const f = fl.f; const t = TEAMS[f.team];
    c.save();
    c.fillStyle = `rgba(10,5,30,${0.55 * Math.min(1, k * 4)})`; c.fillRect(0, 0, W, H);
    const slide = Math.min(1, k * 4);
    const bx = f.team === 0 ? -700 + slide * 700 : W - slide * 700;
    c.fillStyle = t.color; c.beginPath(); c.moveTo(bx, 330); c.lineTo(bx + 900, 300); c.lineTo(bx + 820, 640); c.lineTo(bx - 80, 670); c.fill();
    c.globalAlpha = 0.25; c.fillStyle = "#fff"; for (let i = 0; i < 12; i++) c.fillRect(bx + i * 80, 300, 20, 380); c.globalAlpha = 1;
    const face = this.img.faces[fl.char];
    if (face?.naturalWidth) { const fx0 = bx + (f.team === 0 ? 420 : 60); c.save(); c.beginPath(); c.roundRect(fx0, 290, 300, 375, 30); c.fillStyle = "#dff0ff"; c.fill(); c.clip(); c.drawImage(face, fx0, 290, 300, 375); c.restore(); c.lineWidth = 10; c.strokeStyle = "#ffcf33"; c.beginPath(); c.roundRect(fx0, 290, 300, 375, 30); c.stroke(); }
    c.font = "70px 'Luckiest Guy', 'Trebuchet MS', sans-serif"; c.textAlign = "center"; c.lineWidth = 14; c.strokeStyle = "#1a0b2e";
    const name = BY_ID[fl.char]?.special || "SPECIAL";
    const tx = W / 2, ty = 780;
    c.strokeText(name.toUpperCase() + "!", tx, ty); c.fillStyle = "#ffe066"; c.fillText(name.toUpperCase() + "!", tx, ty);
    c.font = "800 40px 'Trebuchet MS', sans-serif"; c.lineWidth = 8; c.strokeText(fl.name, tx, ty + 70); c.fillStyle = "#fff"; c.fillText(fl.name, tx, ty + 70);
    c.restore();
  }

  drawBanner() {
    const c = this.ctx; const b = this.banner; const k = Math.min(1, b.t * 3);
    c.save(); c.translate(W / 2, H / 2 - 80); c.scale(0.6 + k * 0.4, 0.6 + k * 0.4); c.globalAlpha = k;
    c.font = "150px 'Luckiest Guy', 'Trebuchet MS', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    c.lineWidth = 22; c.strokeStyle = "#1a0b2e"; c.strokeText(b.text, 0, 0);
    const g = c.createLinearGradient(0, -70, 0, 70); g.addColorStop(0, "#fff6b0"); g.addColorStop(1, b.color || "#ffb703"); c.fillStyle = g; c.fillText(b.text, 0, 0);
    if (b.sub) { c.font = "64px 'Luckiest Guy', 'Trebuchet MS', sans-serif"; c.lineWidth = 12; c.strokeText(b.sub, 0, 120); c.fillStyle = "#fff"; c.fillText(b.sub, 0, 120); }
    c.restore();
  }

  snapshot() {
    return this.fighters.filter((f) => !f.dummy).map((f) => ({
      pid: f.pid, name: f.name, char: f.char, team: f.team, hp: Math.round(100 * f.hp / f.maxHp), meter: Math.floor(f.meter), ko: f.ko,
    }));
  }
}
