// Host-side fight simulation + rendering (simple Street Fighter-style team brawl).
import { BY_ID, TEAMS, MOVES } from "./roster.js";
import * as fx from "./fx.js";
import { sfx as liveSfx, playMusic } from "./audio.js";
// The attract demo plays under the title theme, so it stays quiet.
const quietSfx = new Proxy({}, { get: () => () => {} });
import { fightAtlas, facingRows, attackFrame, drawFightFrame, rankScale, tipOffset, drawnTipOffset, bodyExtent, fighterScale, fxSheet, drawFxFrame, FIGHT_SCALE, FIGHT_TAG_Y } from "./fightAtlas.js";
import * as pfx from "./pixelFx.js";

import { HouseBackdrop } from "./stages.js";

export const W = 1920, H = 1080, GROUND = 985, LEFT = 90, RIGHT = 1830;
const CELL_W = 96, CELL_H = 104, SCALE = FIGHT_SCALE * 2;
const ANIM = { idle: [0, 6, 6], runR: [1, 8, 12], runL: [1, 8, 12], wave: [2, 4, 6], jump: [3, 5, 10], sad: [4, 8, 7] };
const ROUND_TIME = 99;
const ROUND_INTRO = 2.2;
const SPECIAL_RELEASE = 0.54;
// Guaranteed special damage on the locked target (Dec 5, t136u): each special's designed single-target damage. Multi-piece
// specials (chestnuts, snowballs, marshmallows) guarantee about two pieces' worth; more pieces landing still add.
// Projectile and rush specials use their roster config dmg (laptop 16, venik 16, log 16).
export const SPECIAL_HIT = { abby: 16, ares: 22, bella: 12, elizabeth: 16, em: 20, esther: 18, esty: 14, gracy: 9, grandpa: 20, harper: 12,
  mars: 16, nora: 12, phoebe: 15, remi: 12, shiloh: 24, yuriy: 12, present: 14 };
const SPECIAL_CAST = 0.5;   // wind-up before the special lands; only the caster is held (no global freeze)
const axis = (input) => Number(input.r) - Number(input.l);
// The jump row is planted → lift → tuck → unfold → planted. The world
// supplies vertical travel; only show the planted cels close to the floor.
function jumpCel(f) {
  if (GROUND - f.y <= 48) return f.vy < 0 ? 0 : 4;
  return f.vy < -320 ? 1 : f.vy > 320 ? 3 : 2;
}
// Accessible fighting-game feel. Normals that connect can be chained into a
// equal-or-stronger normal with generous timing (Jab -> Kick -> Big Kick). Combo
// damage scales down and a string ends after COMBO_CAP normal hits, so mashing
// is fun but never an infinite. Specials keep their authored damage.
export const CHAIN = { lp: ["lp", "lk", "hp", "hk"], lk: ["lk", "hp", "hk"], hp: ["hk"], hk: [] };
export const COMBO_CAP = 5;
export const COMBO_SCALE = [1, 1, 0.8, 0.65, 0.55];
export const HIT_STOP = { light: 0.05, heavy: 0.085, finish: 0.13 };
const CHAIN_BUFFER = 0.4;
const PRAISE = ["", "", "", "NICE!", "GREAT!", "AWESOME!"];
const POPS = ["POW!", "BONK!", "WHAM!", "BOOF!", "ZONK!", "KAPOW!", "JINGLE!", "OOF!"];

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Body spacing (see NOTES-overlap.md). Grounded fighters keep their centres at least
// pairGap() apart: the drawn guard fists touching, at most 2 * BODY_HALF = 108 px. The shortest authored
// normal (light kick, ~113 px with normalImpact's 56 px allowance) still reaches; a test
// enforces that for every sheet.
export const BODY_HALF = 54;
const PUSH_SPEED = 1500;   // max separation per second, so a landing on top eases apart instead of snapping
const PUSH_AIR = 60;       // a fighter higher than this above the floor passes over the other
// Drawn bodies touch: a grounded pair rests at the sum of their DRAWN guard extents (front of the guard fists,
// index.json body), never further apart than 2 * BODY_HALF and never closer than MIN_PAIR. Every normal's gameplay
// reach is longer than 2 * BODY_HALF, so resting closer never changes who can hit whom (tests/hit-fairness.test.js).
export const MIN_PAIR = 60;
export function pairGap(a, b) {
  const ga = bodyExtent(fightAtlas(a.char)).guard, gb = bodyExtent(fightAtlas(b.char)).guard;
  return clamp(ga + gb, MIN_PAIR, 2 * BODY_HALF);
}
const CRASH_VY = 650;      // landing faster than this kicks up a pixel dust puff

const LEAVES = ["#2f7d2a", "#5cae38", "#9bd155", "#7a5430"];   // Vasily's venik leaf burst
export class Game {
  constructor(canvas, images, hooks = {}) {
    this.cv = canvas; this.ctx = canvas.getContext("2d"); this.img = images; this.hooks = hooks;
    this.sfx = hooks.demo ? quietSfx : liveSfx;
    this.fighters = []; this.ents = []; this.parts = []; this.pops = []; this.spRecs = []; this.spCtx = null;
    this.flakes = Array.from({ length: 90 }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(2, 6), v: rand(40, 120), s: rand(0, 6) }));
    this.stageId = "village"; this.stageClockStart = 0; this.houseBackdrop = new HouseBackdrop();
    this.reduceStageMotion = () => false;
    this.time = 0; this.shake = 0; this.casts = []; this.phase = "idle"; this.timer = ROUND_TIME; this.winner = null;
    this.score = [0, 0]; this.round = 0; this.actSeq = 0;
    this.hpLag = [1, 1]; this.hpLagHold = [0, 0]; this.combos = []; this.whiteout = 0;
    // Game feel: a camera that tracks and zooms a little, KO slow motion, impact frames.
    this.cam = { x: W / 2, z: 1 }; this.slowmo = 0; this.impact = 0; this.koFocus = null; this.camera = true;
  }

  // players: [{pid,name,char,team}]
  startRound(players) {
    this.round++;
    this.pending = []; this.shake = 0; this.dark = 0; this.spRecs = []; this.spCtx = null;
    this.ents = []; this.parts = []; this.pops = []; this.casts = []; this.winner = null;
    this.hpLag = [1, 1]; this.hpLagHold = [0, 0]; this.combos = []; this.whiteout = 0;
    this.slowmo = 0; this.impact = 0; this.koFocus = null; this.cam = { x: W / 2, z: 1 };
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
        meter: 30, actT: 0, input: { l: false, r: false }, atk: null, chainN: 0, chainBuffer: null, chainQueue: null, combo: null, bestCombo: 0, stun: 0, ko: false, koT: 0, inv: 0, mode: null, anim: "idle", animT: Math.random(), hitStopUntil: 0, hitFlash: 0, hitT: 9, dmgDealt: 0, kos: 0, spPoseT: 0,
      });
    }));
    this.finishReason = null;
    this.timer = this.hooks.demo ? 12 : ROUND_TIME; this.phase = "intro"; this.introT = ROUND_INTRO; this.lastTick = null;
    this.sfx.round(); if (!this.hooks.demo) playMusic("fight");
  }

  get(pid) { return this.fighters.find((f) => f.pid === pid); }

  releaseInput(pid) {
    const f = this.get(pid);
    if (f) { f.input = { l: false, r: false }; f.nextAttack = null; f.chainBuffer = null; f.chainQueue = null; }
  }

  setInput(pid, k) {
    const f = this.get(pid); if (!f) return;
    const was = axis(f.input);
    f.input = { l: !!k.l, r: !!k.r };
    if (axis(f.input) && axis(f.input) !== was) this.acted(f);
    // The phone can deliver turn and attack between two host simulation ticks.
    // Record the requested facing immediately, but never turn an ongoing action.
    const dir = k.aim === -1 || k.aim === 1 ? k.aim : axis(f.input);
    if (dir && this.phase === "fight" && !f.cast && !this.recovering(f) && !f.atk && !f.mode && !f.ko && f.stun <= 0) {
      this.aim(f, dir);
      f.spPoseT = 0;
    }
  }

  // Draw order: whoever moved, jumped, attacked or landed a hit most recently draws on top.
  acted(f) { f.actT = ++this.actSeq; }
  drawOrder() {
    // KO'd bodies lie underneath; otherwise oldest action first, newest last (on top).
    // Array.prototype.sort is stable, so untouched fighters keep their roster order.
    return this.fighters.slice().sort((a, b) => a.ko !== b.ko ? (a.ko ? -1 : 1) : (a.actT || 0) - (b.actT || 0));
  }

  aim(f, dir) {
    f.face = dir;
    // A tapped direction sticks through neutral instead of snapping back as soon
    // as the thumb lifts. Resume idle auto-facing when a rival crosses the fighter.
    const target = this.nearestEnemy(f);
    f.aimSide = target ? Math.sign(target.x - f.x) : 0;
  }

  jump(pid) {
    const f = this.get(pid);
    if (!f || f.ko || f.cast || this.recovering(f) || this.phase !== "fight" || f.stun > 0 || f.mode) return;
    if (f.y >= GROUND - 1) { f.spPoseT = 0; f.vy = -1250; this.acted(f); this.sfx.jump(); }
  }

  // Hold the body actually available on the first cel, including the no-art dummy.
  // A late download or an in-round controller handoff takes effect between moves.
  captureArt(f) {
    const fallback = this.img.sprites?.[f.char];
    return { name: f.name, atlas: fightAtlas(f.char) || null,
      fallback: fallback?.complete && fallback.naturalWidth ? fallback : null };
  }

  attack(pid, move, queuedFace = 0, chained = false) {
    const f = this.get(pid);
    if (!f || f.ko || f.cast || this.recovering(f) || this.phase !== "fight" || f.stun > 0 || f.mode) return;
    if (f.atk) {
      const { m, t } = f.atk;
      if (!Object.hasOwn(MOVES, move)) return;
      if (m.startup + m.active + m.recover - t <= 0.1) {
        f.nextAttack = { move, face: axis(f.input) || f.face };
      } else {
        // Early presses are held briefly and only spent if this move connects.
        // While mashing, a press that cannot follow this move never replaces one that can.
        // A press made while one is already waiting becomes the next link instead.
        const press = { move, face: axis(f.input) || f.face, at: this.time };
        const route = CHAIN[f.atk.move] || [];
        if (!f.chainBuffer || !route.includes(f.chainBuffer.move)) f.chainBuffer = press;
        else if (f.chainBuffer.move !== move) f.chainQueue = press;
      }
      return;
    }
    if (move === "sp" ? f.meter < 100 || this.projectileLive(f) : !Object.hasOwn(MOVES, move)) return;
    const dir = queuedFace || axis(f.input);
    if (dir) this.aim(f, dir);
    this.acted(f);
    if (move === "sp") { this.special(f); return; }
    const m = MOVES[move];
    f.spPoseT = 0;
    // If a missing/slow sheet arrives during this move, switch only after recovery:
    // the visible startup, strike envelope and recovery must use one set of art.
    f.atk = { move, m, t: 0, hit: new Set(), ...this.captureArt(f) };
    f.chainN = chained ? f.chainN + 1 : 1; f.chainBuffer = null; f.chainQueue = null;
    this.sfx.whoosh();
  }

  enemies(f) { return this.fighters.filter((o) => o.team !== f.team && !o.ko); }
  nearestEnemy(f) {
    let best = null, bd = 1e9;
    for (const o of this.fighters) {
      if (o.team === f.team || o.ko) continue;
      const d = Math.abs(o.x - f.x); if (d < bd) { bd = d; best = o; }
    }
    return best;
  }

  hurt(target, dmg, kbx, kbUp, stun, src, heavy, at, direction = 0) {
    if (target.ko || target.inv > 0 || this.phase !== "fight") return false;
    // A hit landing while the target is still reeling from the same team extends the combo.
    const team = src ? src.team : -1;
    const combo = target.combo && target.combo.team === team && (target.stun > 0 || target.y < GROUND - 2) ? target.combo : { team, n: 0, normals: 0, dmg: 0, by: src };
    combo.n++; if (direction) combo.normals++;
    if (direction && combo.normals > 1) dmg = Math.max(1, Math.round(dmg * COMBO_SCALE[Math.min(COMBO_SCALE.length - 1, combo.normals - 1)]));
    const capped = !!direction && combo.normals >= COMBO_CAP;
    if (capped) { kbx *= 1.5; kbUp = Math.max(kbUp, 520); stun = Math.max(stun, 0.5); }
    const dealt = Math.min(target.hp, dmg);
    target.hp -= dealt;
    target.vx = kbx; target.vy = -kbUp; target.stun = Math.max(target.stun, stun); target.atk = null; target.nextAttack = null; target.chainBuffer = null; target.chainQueue = null; target.spPoseT = 0; target.hitFlash = 0.15; target.hitT = 0;
    combo.dmg += dealt; target.combo = combo;
    // The string ends here: a short invulnerability lets the target get back in.
    if (capped) target.inv = Math.max(target.inv, 0.75);
    if (target.mode && target.mode.type !== "stocking") target.mode = null;
    target.meter = Math.min(100, target.meter + dmg * 0.9);
    if (src) { src.meter = Math.min(100, src.meter + dmg * 1.4); src.dmgDealt += dealt; this.acted(src); }
    // Effects sit on the DRAWN body: never above the visible head of a short fighter (the hurtbox itself stays 230 tall for everyone).
    const vis = bodyExtent(fightAtlas(target.char));
    const px = at ? at.x : target.x, py = clamp(at ? at.y : target.y - 120, target.y - vis.h * 0.9, target.y - 12);
    if (direction) {
      const until = this.time + (capped || target.hp <= 0 ? HIT_STOP.finish : heavy ? HIT_STOP.heavy : HIT_STOP.light);
      src.hitStopUntil = Math.max(src.hitStopUntil, until);
      target.hitStopUntil = Math.max(target.hitStopUntil, until);
    }
    const finisher = capped || target.hp <= 0;
    // Small pixel burst, stretched just enough to span any gap between the drawn limb and the drawn body (at.cover).
    this.parts.push({ type: "pburst", x: px, y: py, t: 0, life: heavy || finisher ? 0.22 : 0.15, big: heavy || finisher, dir: direction || Math.sign(kbx) || 1, cover: at?.cover || 0 });
    if (heavy || finisher) this.impact = Math.max(this.impact, finisher ? 0.08 : 0.05);
    const count = direction ? (heavy ? 3 : 1) : (heavy ? 6 : 3);
    for (let i = 0; i < count; i++) {
      this.parts.push({ type: "flake", x: px, y: py, vx: direction ? direction * rand(140, 420) : rand(-400, 400),
        vy: rand(-500, 60), t: 0, life: direction ? rand(0.14, 0.28) : rand(0.3, 0.6), r: rand(4, 8), rot: rand(0, 6) });
    }
    if (combo.n >= 2) {
      if (src && combo.n > (src.bestCombo || 0)) src.bestCombo = combo.n;
      const shown = this.combos.find((c) => c.target === target);
      const entry = { target, team, n: combo.n, dmg: combo.dmg, t: 0, praise: PRAISE[Math.min(PRAISE.length - 1, combo.n)] || "" };
      if (shown) Object.assign(shown, entry); else this.combos.push(entry);
      this.sfx.combo(combo.n);
      this.hooks.onCombo?.(src?.dummy ? null : src?.pid, combo.n, combo.dmg, target.dummy ? null : target.pid);
      if (combo.n >= 3) this.shake = Math.max(this.shake, 5 + combo.n);
    }
    if (capped) this.parts.push({ type: "pburst", x: px, y: py, t: 0, life: 0.3, big: true, dir: direction || 1, cover: (at?.cover || 0) + 20 });
    if (heavy || dmg >= 9) { this.shake = Math.max(this.shake, heavy ? 14 : 8); this.pops.push({ text: POPS[(Math.random() * POPS.length) | 0], x: px, y: py - 60, t: 0, color: TEAMS[src ? src.team : 0].color }); }
    this.sfx.hit(heavy || dmg >= 9, dmg);
    this.hooks.onHit?.(target.dummy ? null : target.pid, dmg, src?.dummy ? null : src?.pid, !!heavy);
    if (target.hp <= 0) {
      target.ko = true; target.koT = 0; target.vy = -900; target.vx = Math.sign(kbx || 1) * 600; target.mode = null;
      if (src) src.kos++;
      this.pops.push({ text: "K.O.!", x: target.x, y: target.y - 260, t: 0, color: "#ffd23f", big: true });
      this.shake = 20; this.whiteout = 0.22; this.sfx.ko();
      if (!this.reduceStageMotion()) { this.slowmo = 0.95; this.koFocus = { x: target.x, y: target.y - 120 }; }
    }
    if (this.spCtx && target === this.spCtx.target) this.spCtx.dealt += dealt;
    return true;
  }

  bodyHit(o, x, y, r) {
    const cx = clamp(x, o.x - 48, o.x + 48), cy = clamp(y, o.y - 230, o.y);
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
  }

  strikeTip(f, attack) {
    const atlas = attack.atlas; if (!atlas) return null;
    const meta = atlas.meta, row = facingRows(atlas, f.face)[attack.move], strike = meta.strike[attack.move];
    if (!row || !strike) return null;
    const tip = row.frames[attackFrame(row.frames.length, strike, attack.m, attack.t, row.ms)]?.tip;
    if (!tip) return null;
    const o = tipOffset(atlas, f.face, attack.move, tip), d = drawnTipOffset(atlas, tip);
    return { x: f.x + o.x, y: f.y + o.y, drawX: f.x + d.x, drawY: f.y + d.y };
  }

  normalImpact(f, target, attack, fallbackY, tip = this.strikeTip(f, attack)) {
    if (!tip) return { x: target.x - f.face * 40, y: fallbackY };
    // The extended limb also connects at close range. Allow eight stage pixels at its leading edge.
    // Hit/miss is decided only by the gameplay tip against the size-blind hurtbox above.
    if ((target.x - tip.x) * f.face > 48 + 8 || tip.y < target.y - 230 - 8 || tip.y > target.y + 8) return null;
    return this.contactPoint(f, target, tip);
  }

  // Where a connected normal is SHOWN: on the drawn fist/foot if it reaches the target's drawn body, otherwise halfway
  // between the two with `cover` = half the gap, so the pixel burst bridges it. Visual only; never decides a hit.
  contactPoint(f, target, tip) {
    const fx = tip.drawX ?? tip.x, fy = tip.drawY ?? tip.y, vis = bodyExtent(fightAtlas(target.char));
    const edge = target.x - f.face * vis.chest, gap = (edge - fx) * f.face;
    const x = gap > 0 ? (fx + edge) / 2 : f.face > 0 ? Math.min(fx, target.x) : Math.max(fx, target.x);
    return { x, y: clamp(fy, target.y - vis.h * 0.9, target.y - 12), cover: gap > 0 ? gap / 2 + 6 : 0 };
  }

  spawn(e) { e.t = 0; e.hit = e.hit || new Set(); if (e.sp === undefined && this.spCtx) e.sp = this.spCtx; this.ents.push(e); return e; }

  // --- Specials -----------------------------------------------------------
  special(f) {
    f.meter = 0;
    f.specialArt = this.captureArt(f);
    const proj = this.projectileOf(f.char) || this.rushOf(f.char);
    // The caster winds up for SPECIAL_CAST seconds, untouchable and rooted, while everyone else
    // keeps moving, fighting and running the clock. The special fires when the wind-up ends.
    const dur = proj?.startup ?? SPECIAL_CAST;
    f.cast = { f, char: f.char, name: f.name, t: 0, dur, target: this.nearestEnemy(f) };
    this.casts.push(f.cast); f.spPoseT = 0; f.inv = Math.max(f.inv, dur + 0.05); f.vx = 0;
    this.sfx.jingle();
    this.hooks.onSpecial && this.hooks.onSpecial(f);
  }

  // --- Projectile specials (data: roster.js PROJECTILES) -------------------
  projectileOf(char) { const p = BY_ID[char]; return p?.specialFx === "projectile" ? p.projectile : null; }
  projectileLive(f) { return this.ents.some((e) => e.kind === "projectile" && e.owner === f && e.t < e.life); }
  recovering(f) { return !!f.spLock && f.spPoseT > 0; }
  // Released on the sp row's strike frame (atlasPick): travels straight at y above the floor, hits the first enemy whose
  // size-blind hurtbox (230 tall, same for everyone) it touches, once, with a pixel burst at the contact, then disappears;
  // also disappears past the arena edge. Not blockable (the game has no block); one live per fighter (attack() refuses sp).
  // Dec 5 (t136u, every special hits): it homes on the target chosen at the wind-up (airborne too, steering with a short turn so a
  // throw away from the target swings round), hits only that target, waits out its invulnerability, and never leaves the arena.
  spawnProjectile(f, p, target = this.nearestEnemy(f)) {
    const face = f.face, x0 = clamp(f.x + face * p.spawnX, LEFT - 40, RIGHT + 40);
    return this.spawn({ kind: "projectile", team: f.team, owner: f, proj: p, sheet: p.sheet, x: x0, y: f.y - p.y, face, vx: face * p.speed, vy: 0, r: p.r,
      life: 12, dmg: p.dmg, kb: p.kb, up: p.up, stun: p.stun, single: true, target,
      hits: (e, o) => o === e.target && o.inv <= 0 && Math.abs(o.x - e.x) < e.r + 40 && Math.abs(o.y - p.y - e.y) < 110,
      hitAt: (e, o) => ({ x: e.x + Math.sign(o.x - e.x || e.face) * e.r * 0.6, y: e.y }),
      onHitSelf: (e) => {
        e.life = 0;
        if (p.breakAway) {   // the log breaks away: bounces back up and fades, wood chips fly
          this.spawn({ kind: "fxbounce", sp: null, team: f.team, owner: f, proj: p, sheet: p.sheet, x: e.x, y: e.y, face: -e.face, vx: -e.face * 320, vy: -760, grav: 2600, life: 0.7, dmg: 0 });
          this.boom(e.x, e.y + 10, ["#6b3f1f", "#a0703c", "#e8d3a0", "#ffffff"]);
        }
      },
      update: (e, dt) => {
        if (!e.target || e.target.ko) e.target = this.nearestEnemy(f);
        if (!e.target) { e.life = 0; return; }
        if (p.ground) {   // a roller: along the floor toward the target (a short skid to turn), hopping up to it when it is airborne and close
          const ddx = e.target.x - e.x, floorY = GROUND - p.y;
          e.vx += ((Math.sign(ddx) || e.face) * p.speed - e.vx) * Math.min(1, dt * 3.5);
          const wantY = Math.abs(ddx) < 300 ? Math.min(floorY, e.target.y - p.y) : floorY;
          e.vy = clamp((wantY - e.y) * 12, -1600, 1600);
          if (Math.abs(e.vx) > 60) e.face = Math.sign(e.vx);
          e.x = clamp(e.x, LEFT - 120, RIGHT + 120);
          return;
        }
        // steer: turn the heading toward the target at up to 9 rad/s (a U-turn loops up and over, about 100 px wide)
        const dx = e.target.x - e.x, dy = e.target.y - p.y - e.y, cur = Math.atan2(e.vy, e.vx);
        let da = Math.atan2(dy, dx) - cur; da = Math.atan2(Math.sin(da), Math.cos(da)); if (Math.abs(da) > 2.9) da = -Math.abs(da);
        const ang = cur + clamp(da, -9 * dt, 9 * dt); e.vx = p.speed * Math.cos(ang); e.vy = p.speed * Math.sin(ang);
        e.y = Math.min(e.y, GROUND - 30);
        if (Math.abs(e.vx) > 60) e.face = Math.sign(e.vx);
        e.x = clamp(e.x, LEFT - 120, RIGHT + 120);
      } });
  }
  rushOf(char) { const p = BY_ID[char]; return p?.specialFx === "rush" ? p.rush : null; }
  specialHit(char) {   // the damage a special is guaranteed to deal to its target (at least)
    const p = BY_ID[char], id = p?.specialFx || char;
    return id === "projectile" ? p.projectile.dmg : id === "rush" ? p.rush.dmg : SPECIAL_HIT[id] ?? SPECIAL_HIT.present;
  }
  // Guaranteed hits (Dec 5, Yuriy t136u "all the specials have to hit"): every special locks a target when its wind-up starts
  // (the nearest enemy), and once released it must deal that target at least specialHit(char). The special's own effects run as
  // designed (their ents, delayed hits and modes are tagged with the record); if they are all spent and the target was not hit
  // enough (jumped, outran, out of reach, invulnerable, ...), a homing star from the caster delivers the rest. The star waits out
  // invulnerability and cannot be outrun (1500 px/s). Cost (full meter) and damage stay the balance levers.
  updateSpecials(dt) {
    for (const r of this.spRecs) {
      r.t += dt;
      if (r.dealt >= r.need || r.target.ko || this.phase !== "fight") { r.done = true; continue; }
      if (r.seeker) continue;
      const live = this.ents.some((e) => e.sp === r && e.t < e.life) || this.pending.some((p) => p.sp === r) || this.fighters.some((o) => o.mode?.sp === r);
      if (!live) r.seeker = this.spawnSeeker(r);
    }
    this.spRecs = this.spRecs.filter((r) => !r.done);
  }
  spawnSeeker(r) {
    const f = r.f, SPEED = 1500;
    return this.spawn({ kind: "seeker", sp: null, team: f.team, owner: f, x: f.x + f.face * 60, y: f.y - 150, vx: f.face * 500, vy: -400, life: 30, dmg: 0,
      update: (e, dt) => {
        const t = r.target;
        if (r.done || t.ko || this.phase !== "fight") { e.life = 0; return; }
        const dx = t.x - e.x, dy = t.y - 110 - e.y, d = Math.hypot(dx, dy) || 1, k = Math.min(1, dt * 10);
        e.vx += (SPEED * dx / d - e.vx) * k; e.vy += (SPEED * dy / d - e.vy) * k;
        if (d < 70 && t.inv > 0) { e.vx *= 0.3; e.vy *= 0.3; return; }   // hovers until the target can be hit
        if (d < 70) {
          this.withSp(r, () => this.hurt(t, Math.max(1, r.need - r.dealt), Math.sign(dx || f.face) * 520, 420, 0.5, f, true, { x: e.x, y: e.y }));
          this.boom(e.x, e.y, ["#fff6c0", "#ffd23f", "#ffffff"]); e.life = 0;
        }
      } });
  }

  after(seconds, run) {
    const sp = this.spCtx;   // a delayed hit scheduled by a special still counts toward that special's guaranteed hit
    this.pending.push({ remaining: seconds, sp, run: sp ? () => this.withSp(sp, run) : run });
  }
  withSp(sp, run) { const prev = this.spCtx; this.spCtx = sp; try { run(); } finally { this.spCtx = prev; } }

  doSpecial(f, char = f.char, target = null) {
    if (!target || target.ko) target = this.nearestEnemy(f);
    const rec = target ? { f, target, need: this.specialHit(char), dealt: 0, t: 0, seeker: null, done: false } : null;
    if (rec) this.spRecs.push(rec);
    this.withSp(rec, () => this.runSpecial(f, char, target));
    if (rec) for (const o of this.fighters) if (o.mode && !o.mode.sp && (o === f || o.mode.by === f)) o.mode.sp = rec;
    return rec;
  }

  runSpecial(f, char, target) {
    const id = BY_ID[char]?.specialFx || char; const face = f.face; const team = f.team;
    const S = (o) => this.spawn(Object.assign({ team, owner: f }, o));
    switch (id) {
      case "projectile": { const p = this.projectileOf(char); if (p) { this.spawnProjectile(f, p, target); f.spLock = true; } break; }
      case "rush": { const p = this.rushOf(char); if (p && target) { f.mode = { type: "rush", t: 0, cfg: p, target, sp: this.spCtx }; f.vy = 0; f.inv = Math.max(f.inv, 0.2); } break; }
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
        f.x = clamp(target.x + (target.x > f.x ? 110 : -110), LEFT, RIGHT);
        this.aim(f, Math.sign(target.x - f.x) || -face);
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

  // Rush special step (FGDF-23): spin toward the target (tracking it in the air too) until in contact and hittable, then one
  // damage event with a short run of bursts, push-back and the landing pose with a locked, punishable recovery.
  rushStep(f, m, dt) {
    const p = m.cfg;
    if (!m.target || m.target.ko) m.target = this.nearestEnemy(f);
    const tg = m.target;
    if (!tg || m.t > p.maxT) { f.mode = null; f.vx = 0; return; }
    f.inv = Math.max(f.inv, 0.1);
    const dx = tg.x - f.x, dir = Math.sign(dx) || f.face, reach = pairGap(f, tg) + 24;
    f.face = dir; f.aimSide = 0;
    const want = Math.min(GROUND, tg.y) - p.hover;
    f.vy = 0; f.y += clamp(want - f.y, -p.speed * dt, p.speed * dt);
    f.vx = Math.abs(dx) > reach ? dir * p.speed : 0;
    if (Math.abs(dx) <= reach + p.speed * dt && Math.abs(tg.y - p.hover - f.y) < 140 && tg.inv <= 0) {
      // the veniks are the hitbox: contact at the near edge of the rival, at outstretched-arm (shoulder) height, with a leaf burst
      const at = { x: tg.x - dir * 30, y: f.y - 118 };
      for (let i = 0; i < 16; i++) this.parts.push({ type: "crumb", x: at.x, y: at.y, vx: rand(-620, 620), vy: rand(-760, -120), t: 0, life: rand(0.5, 1), r: rand(6, 12), c: LEAVES[i % LEAVES.length] });
      this.hurt(tg, p.dmg, dir * p.kb, p.up, p.stun, f, true, at);
      for (let k = 1; k < p.bursts; k++) this.after(k * 0.06, () => this.parts.push({ type: "pburst", x: at.x + rand(-26, 26), y: at.y + rand(-40, 30), t: 0, life: 0.15, big: k === p.bursts - 1, dir, cover: 0 }));
      f.mode = null; f.vx = -dir * p.pushBack; f.vy = -260;
      f.spPoseDur = p.recover; f.spPoseT = p.recover; f.spLock = true; f.spLand = true;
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
    const real = dt;
    if (this.slowmo > 0) { this.slowmo = Math.max(0, this.slowmo - real); dt *= 0.3; if (!this.slowmo) this.koFocus = null; }
    this.impact = Math.max(0, this.impact - real);
    this.updateCamera(real);
    this.time += dt;
    if (this.stageId !== "holiday-house") for (const s of this.flakes) { s.y += s.v * dt; s.x += Math.sin(this.time + s.s) * 20 * dt; if (s.y > H) { s.y = -10; s.x = rand(0, W); } }
    this.shake = Math.max(0, this.shake - dt * 60);
    this.whiteout = Math.max(0, this.whiteout - dt);
    for (const c of this.combos) c.t += dt;
    this.combos = this.combos.filter((c) => c.t < 1.3);
    for (const t of [0, 1]) {
      const hp = this.fighters.length ? this.teamHp(t) : 1;
      if (hp >= this.hpLag[t]) { this.hpLag[t] = hp; this.hpLagHold[t] = 0; }
      else if ((this.hpLagHold[t] += dt) > 0.45) this.hpLag[t] = Math.max(hp, this.hpLag[t] - dt * 0.9);
    }
    if (this.dark) this.dark = Math.max(0, this.dark - dt);
    for (const p of this.parts) { p.t += dt; if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.nograv) { p.vx *= 1 - Math.min(1, dt * 4); p.vy *= 1 - Math.min(1, dt * 4); } else p.vy += 1600 * dt; } }
    this.parts = this.parts.filter((p) => p.t < p.life);
    for (const p of this.pops) p.t += dt;
    this.pops = this.pops.filter((p) => p.t < 0.9);

    if (this.casts.length) {
      for (const c of this.casts.slice()) {
        if (this.phase !== "fight") { c.f.cast = null; this.casts.splice(this.casts.indexOf(c), 1); continue; }
        c.t += dt;
        if (c.t >= c.dur) { this.casts.splice(this.casts.indexOf(c), 1); c.f.cast = null; if (!c.f.ko) { c.f.spPoseDur = this.projectileOf(c.char)?.recover ?? SPECIAL_RELEASE; c.f.spPoseT = c.f.spPoseDur; this.doSpecial(c.f, c.char, c.target); } }
      }
    }
    if (this.phase === "intro") { this.introT -= dt; this.animOnly(dt); if (this.introT <= 0) { this.phase = "fight"; this.sfx.bell(); } return; }
    if (this.phase === "over") { this.overT -= dt; this.physics(dt, true); return; }
    if (this.phase !== "fight") { this.animOnly(dt); return; }

    this.timer -= dt;
    { const sec = Math.ceil(this.timer); if (sec <= 10 && sec > 0 && sec !== this.lastTick) { this.lastTick = sec; this.sfx.timer(sec <= 5); } }
    this.pending = this.pending.filter(event => {
      event.remaining -= dt;
      if (event.remaining > 0) return true;
      event.run();
      return false;
    });
    this.physics(dt, false);
    this.updateEnts(dt);
    this.updateSpecials(dt);

    // round end?
    const alive = [0, 1].map((t) => this.fighters.filter((f) => f.team === t && !f.ko).length);
    let win = null;
    if (alive[0] === 0 && alive[1] === 0) win = -1;
    else if (alive[0] === 0) win = 1; else if (alive[1] === 0) win = 0;
    else if (this.timer <= 0) {
      const hp = [0, 1].map((t) => this.teamHp(t));
      win = hp[0] === hp[1] ? -1 : hp[0] > hp[1] ? 0 : 1;
    }
    if (win !== null) this.endRound(win, alive.every(Boolean) ? "time" : "ko");
  }

  teamHp(t) { const fs = this.fighters.filter((f) => f.team === t); const max = fs.reduce((a, f) => a + f.maxHp, 0) || 1; return fs.reduce((a, f) => a + f.hp, 0) / max; }

  endRound(win, reason = null) {
    if (this.phase !== "fight") return;
    this.phase = "over"; this.overT = 6; this.winner = win; this.finishReason = reason;
    if (win >= 0) this.score[win]++;
    this.sfx.win();
    this.hooks.onRoundEnd && this.hooks.onRoundEnd(win);
  }

  animOnly(dt) { for (const f of this.fighters) f.animT += dt; }

  physics(dt, frozenInputs) {
    for (const f of this.fighters) {
      if (this.time < f.hitStopUntil) continue;
      f.animT += dt; f.hitT += dt; f.hitFlash = Math.max(0, f.hitFlash - dt); f.inv = Math.max(0, f.inv - dt); f.spPoseT = Math.max(0, (f.spPoseT || 0) - dt);
      if (!f.ko && !frozenInputs && !f.dummy) f.meter = Math.min(100, f.meter + dt * 5);
      if (f.meter < 100) f.spCue = false;
      else if (!f.spCue && !f.ko && !f.dummy && f.pid !== "cpu" && this.phase === "fight") { f.spCue = true; this.sfx.specialReady(); }
      if (f.ko) { f.koT += dt; }
      // special modes
      if (f.mode) {
        const m = f.mode; m.t += dt; this.spCtx = m.sp || null;
        if (m.type === "rush") this.rushStep(f, m, dt);
        if (m.type === "rodeo") { f.vx = f.face * 1500; f.vy = 0; if (m.t > m.dur || f.x <= LEFT || f.x >= RIGHT) { f.mode = null; f.vx = 0; } }
        else if (m.type === "flop") { if (m.t > 0.25 && f.y >= GROUND - 1) { f.mode = null; f.vx = 0; this.shake = 24; this.boom(f.x, GROUND - 20, ["#fff", "#e8364a", "#cfe8ff"]); this.areaHit({ team: f.team, owner: f }, f.x, 380, 20, 1000, 0.7); this.sfx.hit(true); } }
        else if (m.type === "stocking") { f.vx = 0; if (m.t > m.dur) { f.mode = null; this.hurt(f, 20, Math.sign(f.x - m.by.x || 1) * 700, 900, 0.5, m.by, true); } }
        this.spCtx = null;
      }
      // movement
      if (f.spLock && f.spPoseT <= 0) f.spLock = f.spLand = false;
      const busy = f.ko || f.stun > 0 || f.mode || f.cast || this.recovering(f) || frozenInputs;
      const onGround = f.y >= GROUND - 1;
      if (!busy && !f.dummy) {
        let dir = axis(f.input);
        if (f.atk && onGround) dir = 0;
        const speed = 540;
        if (dir) {
          f.vx = dir * speed;
          if (!f.atk) { this.aim(f, dir); f.spPoseT = 0; }
        }
        else if (onGround) f.vx *= Math.pow(0.0005, dt);
        if (!dir && !f.atk && !f.spPoseT && onGround && Math.abs(f.vx) <= 60) {
          const e = this.nearestEnemy(f), dx = e ? e.x - f.x : 0;
          if (Math.abs(dx) > 8 && f.aimSide !== Math.sign(dx)) {
            f.face = Math.sign(dx);
            f.aimSide = 0;
          }
        }
      } else if (onGround && !f.mode) {
        f.vx *= Math.pow(0.02, dt);
      }
      if (f.stun > 0) f.stun -= dt;
      if (f.combo && f.stun <= 0 && f.y >= GROUND - 1) f.combo = null;
      if (!(f.mode && (f.mode.type === "rodeo" || f.mode.type === "rush"))) f.vy += 3200 * dt;
      const airborne = f.y < GROUND - 1;
      f.x += f.vx * dt; f.y += f.vy * dt;
      if (f.y >= GROUND) {
        if (airborne && f.vy > CRASH_VY) this.landPuff(f);
        f.y = GROUND; f.vy = 0;
      }
      if (f.x < LEFT || f.x > RIGHT) {
        const side = f.x < LEFT ? 1 : -1, hard = (f.stun > 0 || f.ko) && Math.abs(f.vx) > 480;
        f.x = side > 0 ? LEFT : RIGHT;
        // A hard knockback bounces off the edge of the arena with a puff of snow.
        if (hard) { f.vx = side * Math.abs(f.vx) * 0.45; f.vy = Math.min(f.vy, -380); this.shake = Math.max(this.shake, 10); this.dust(f.x - side * 30, f.y - 60, side, 7, true); }
        else f.vx = side * Math.abs(f.vx) * 0.3;
      }
      if (onGround && (f.stun > 0 || f.ko) && Math.abs(f.vx) > 160) {
        f.dustT = (f.dustT || 0) + dt;
        if (f.dustT > 0.045) { f.dustT = 0; this.dust(f.x - Math.sign(f.vx) * 30, GROUND - 6, -Math.sign(f.vx), 1); }
      }
      // attacks
      if (f.atk && !frozenInputs && f.chainBuffer && f.atk.hit.size && f.atk.t >= f.atk.m.startup) {
        const b = f.chainBuffer;
        if (this.time - b.at > CHAIN_BUFFER) f.chainBuffer = null;
        else if (f.atk.t >= f.atk.m.startup + 0.04 && f.chainN < 4 && CHAIN[f.atk.move]?.includes(b.move)) {
          const next = f.chainQueue;
          f.chainBuffer = null; f.chainQueue = null; f.atk = null; f.nextAttack = null;
          this.attack(f.pid, b.move, b.face, true);
          if (next && f.atk) f.chainBuffer = { ...next, at: this.time };
        }
      }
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
            if (at && this.hurt(o, m.dmg, f.face * m.kb, m.up, m.heavy ? 0.45 : 0.3, f, !!m.heavy, at, f.face)) a.hit.add(o.pid);
          }
        }
        if (a.t > m.startup + m.active + m.recover) {
          const landed = a.hit.size > 0, from = a.move;
          f.atk = null;
          const queued = f.nextAttack || (landed && f.chainBuffer);
          f.nextAttack = null; f.chainBuffer = null; f.chainQueue = null;
          if (queued) {
            const { move, face } = queued;
            this.attack(f.pid, move, face, landed && f.chainN < 4 && CHAIN[from]?.includes(move));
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
    this.separate(dt);
  }

  // Soft body separation. Pairs of grounded, non-KO fighters outside special modes are
  // pushed apart to 2 * BODY_HALF, by at most PUSH_SPEED * dt per tick. The push is split
  // evenly (so walking into someone shoves them at half speed), except that an attacker
  // stays planted and a fighter pinned at a wall does not move: the other one yields.
  // Anyone more than PUSH_AIR above the floor is skipped, so jumping over still works.
  separate(dt) {
    const live = this.fighters.filter((f) => !f.ko && !f.mode && f.y >= GROUND - PUSH_AIR);
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j], dx = b.x - a.x;
      const overlap = pairGap(a, b) - Math.abs(dx);
      if (overlap <= 0) continue;
      const side = Math.sign(dx) || a.face || 1;           // b ends up on this side of a
      let wa = a.atk ? 0 : 1, wb = b.atk ? 0 : 1;
      if (!wa && !wb) wa = wb = 1;
      if ((side > 0 && a.x <= LEFT) || (side < 0 && a.x >= RIGHT)) wa = 0;
      if ((side > 0 && b.x >= RIGHT) || (side < 0 && b.x <= LEFT)) wb = 0;
      if (!wa && !wb) wa = wb = 1;
      const amt = Math.min(overlap, PUSH_SPEED * dt);
      a.x = clamp(a.x - side * amt * wa / (wa + wb), LEFT, RIGHT);
      b.x = clamp(b.x + side * amt * wb / (wa + wb), LEFT, RIGHT);
    }
    // Three or more on the floor (arcade 2v2, party): two walkers pushing a pair from
    // both sides close faster than the capped push separates, so the middle pair would
    // sink into each other and pass through. Hold every pair at no deeper than it was
    // last tick (and never closer than 2 * BODY_HALF once apart). Easing apart after a
    // landing keeps the speed cap; a 1v1 never reaches this.
    if (live.length > 2 && live.every((f) => f.sepX !== undefined)) {
      // A 1-D chain in last tick's left-to-right order; alternate sweeps converge fast.
      const row = live.slice().sort((p, q) => p.sepX - q.sepX);
      const hold = (a, b) => {
        const gap = pairGap(a, b), was = b.sepX - a.sepX, need = was >= gap - 2 ? gap : was;
        const overlap = need - (b.x - a.x);
        if (overlap <= 0.01) return false;
        let wa = a.atk ? 0 : 1, wb = b.atk ? 0 : 1;
        if (!wa && !wb) wa = wb = 1;
        if (a.x <= LEFT) wa = 0;
        if (b.x >= RIGHT) wb = 0;
        if (!wa && !wb) wa = wb = 1;
        a.x = clamp(a.x - overlap * wa / (wa + wb), LEFT, RIGHT);
        b.x = clamp(b.x + overlap * wb / (wa + wb), LEFT, RIGHT);
        return true;
      };
      for (let pass = 0; pass < 12; pass++) {
        let moved = false;
        if (pass % 2 === 0) { for (let k = 1; k < row.length; k++) moved = hold(row[k - 1], row[k]) || moved; }
        else { for (let k = row.length - 1; k > 0; k--) moved = hold(row[k - 1], row[k]) || moved; }
        if (!moved) break;
      }
    }
    for (const f of this.fighters) f.sepX = f.x;
  }

  updateEnts(dt) {
    for (const e of this.ents) {
      this.spCtx = e.sp || null;
      e.t += dt;
      if (e.delay && e.t < e.delay && e.kind === "ginger") continue;
      if (e.update) e.update(e, dt);
      if (e.vx) e.x += e.vx * dt; if (e.vy) e.y += e.vy * dt; if (e.grav) e.vy += e.grav * dt;
      if (e.dmg > 0) {
        for (const o of this.fighters) {
          if (o.team === e.team || o.ko || e.hit.has(o.pid) || (e.sp && o.inv > 0)) continue;
          const hitting = e.hits ? e.hits(e, o) : this.bodyHit(o, e.x, e.y, e.r || 60);
          if (hitting) {
            e.hit.add(o.pid);
            const dir = e.face || Math.sign(e.vx || o.x - e.x) || 1;
            this.hurt(o, e.dmg, dir * (e.kb || 300), e.up || 200, e.stun || 0.3, e.owner, e.dmg >= 9, e.hitAt ? e.hitAt(e, o) : { x: o.x, y: o.y - 110 });
            if (e.single) { e.onHitSelf && e.onHitSelf(e); break; }
            if (e.kind === "chestnut" || e.kind === "snowball" || e.kind === "marsh") { e.life = 0; break; }
          }
        }
      }
      if (e.x < -400 || e.x > W + 400) e.life = 0;
    }
    this.spCtx = null;
    this.ents = this.ents.filter((e) => e.t < e.life);
  }

  // A small pixel dust puff where a fighter lands: bigger and with a little shake for a knockdown or KO crash.
  landPuff(f) {
    const crash = f.ko || f.stun > 0, s = crash ? 1.25 : 0.8, w = bodyExtent(fightAtlas(f.char)).chest;
    for (const side of [-1, 1]) this.parts.push({ type: "puff", x: f.x + side * w * 0.8, y: GROUND, vx: side * (crash ? 140 : 80), vy: -20, nograv: true, t: 0, life: crash ? 0.42 : 0.3, s });
    if (crash) { this.parts.push({ type: "puff", x: f.x, y: GROUND, vx: 0, vy: -30, nograv: true, t: 0, life: 0.45, s: 1.5 }); this.shake = Math.max(this.shake, 6); }
  }

  dust(x, y, dir, n = 1, wall = false) {
    if (this.parts.length > 260) return;
    for (let i = 0; i < n; i++) this.parts.push({ type: "dust", x: x + rand(-10, 10), y: y + rand(-6, 6), vx: dir * rand(60, wall ? 360 : 180), vy: wall ? rand(-260, 120) : rand(-140, -40), t: 0, life: rand(0.32, 0.55), r: rand(10, 20), nograv: true });
  }

  updateCamera(dt) {
    const still = !this.camera || this.reduceStageMotion();
    let tx = W / 2, tz = 1;
    if (!still) {
      const live = this.fighters.filter((f) => !f.ko || f.koT < 1.5);
      if (live.length) {
        const xs = live.map((f) => f.x), lo = Math.min(...xs), hi = Math.max(...xs);
        tx = (lo + hi) / 2; tz = clamp(W / (hi - lo + 760), 1, 1.09);
      }
      if (this.koFocus) { tx = this.koFocus.x; tz = 1.2; }
    }
    const k = Math.min(1, dt * (this.koFocus ? 7 : 3.2));
    this.cam.z += (tz - this.cam.z) * k;
    const half = W / (2 * this.cam.z);
    this.cam.x += (clamp(tx, half, W - half) - this.cam.x) * k;
    this.cam.x = clamp(this.cam.x, half, W - half);
  }

  // --- Rendering ----------------------------------------------------------
  render() {
    const c = this.ctx;
    c.save();
    if (this.shake > 0) c.translate(rand(-this.shake, this.shake), rand(-this.shake, this.shake));
    const z = this.cam.z;
    if (z > 1.0005) { const ay = H * 0.64; c.translate(W / 2, ay); c.scale(z, z); c.translate(-this.cam.x, -ay); }
    const holidayHouse = this.stageId === "holiday-house";
    if (holidayHouse) {
      const pad = Math.ceil(this.shake);
      c.save(); c.translate(-pad, -pad);
      this.houseBackdrop.draw(c, this.img.stage, this.time-this.stageClockStart, W+pad*2, H+pad*2, this.reduceStageMotion());
      c.restore();
    } else if (this.img.stage?.naturalWidth) {
      c.drawImage(this.img.stage, -20, -20, W + 40, H + 40);
    } else {
      c.fillStyle = "#1a1446"; c.fillRect(-20, -20, W+40, H+40);
    }
    if (this.dark) { c.fillStyle = `rgba(10,5,30,${Math.min(0.65, this.dark * 0.5)})`; c.fillRect(-20, -20, W + 40, H + 40); }
    // ents behind fighters
    for (const e of this.ents) if (e.kind === "fort" || e.kind === "tree") this.drawEnt(e);
    for (const f of this.drawOrder()) this.drawFighter(f);
    for (const e of this.ents) if (e.kind !== "fort" && e.kind !== "tree") this.drawEnt(e);
    if (this.impact > 0) { c.fillStyle = `rgba(8,4,26,${Math.min(0.5, this.impact * 9)})`; c.fillRect(-40, -40, W + 80, H + 80); }
    this.drawParts();
    c.restore();
    // Keep the near flakes soft/sparse and the HUD completely unobscured.
    if (holidayHouse) {
      this.houseBackdrop.foreground(c, this.time-this.stageClockStart, W, H, this.reduceStageMotion());
    } else {
      c.fillStyle = "rgba(255,255,255,.85)";
      for (const s of this.flakes) { c.beginPath(); c.arc(s.x, s.y, s.r, 0, Math.PI * 2); c.fill(); }
    }
    if (this.whiteout > 0) { c.save(); c.globalAlpha = Math.min(0.55, this.whiteout * 2.6); c.fillStyle = "#fff"; c.fillRect(0, 0, W, H); c.restore(); }
    this.casts.forEach((c, i) => this.drawFlash(c, i));
    this.drawHud();
    this.drawCombos();
    if (this.phase === "intro") {
      if (ROUND_INTRO - this.introT < .8) this.drawVersus();
      else this.drawBanner("ROUND " + this.round, Math.max(0, ROUND_INTRO - this.introT - .8), "GET READY");
    }
    else if (this.phase === "over") this.drawResult();
    else if (this.phase === "fight" && this.timer > (this.hooks.demo ? 12 : ROUND_TIME) - .55) this.drawBanner("FIGHT!", 1);
  }


  drawFighter(f) {
    const c = this.ctx;
    const [row, frames, fps] = ANIM[f.anim];
    let frame = Math.floor(f.animT * fps) % frames;
    if (f.ko) frame = Math.min(4, 3 + Math.floor(f.koT * 3));
    if (f.anim === "jump") frame = jumpCel(f);
    const w = CELL_W * SCALE, h = CELL_H * SCALE;
    // shadow
    const shadowW = f.char && fightAtlas(f.char) ? Math.max(34, 70 * rankScale(fightAtlas(f.char))) : 70;
    c.fillStyle = "rgba(0,0,0,.35)"; c.beginPath(); c.ellipse(f.x, GROUND + 4, shadowW * (1 - (GROUND - f.y) / 1200), 14 * shadowW / 70, 0, 0, Math.PI * 2); c.fill();
    if (f.mode && f.mode.type === "stocking") { fx.stocking(c, f.x, f.y - 10, 1.1, f.mode.t); this.drawTag(f, f.y - 260); return; }
    const showingSpecial = f.cast || f.spPoseT > 0 || f.mode?.type === "rodeo" || f.mode?.type === "flop";
    const held = f.atk || (showingSpecial ? f.specialArt : null);
    const at = held ? held.atlas : f.char && fightAtlas(f.char);
    if (at) { this.drawFighterAtlas(f, at, held?.name); return; }
    c.save();
    c.translate(f.x, f.y);
    let lean = 0;
    if (f.atk) {
      const a = f.atk, m = a.m;
      lean = a.t < m.startup ? -0.06 : a.t < m.startup + m.active ? 0.16 : 0.05;
      if (m.kind === "kick") lean *= -0.6;
    }
    if (f.stun > 0 && !f.ko) lean = -0.15;
    if (f.ko) lean = -0.2;
    if (lean) c.rotate(lean * f.face);
    if (f.inv > 0 && Math.floor(this.time * 20) % 2 === 0 && !f.mode) c.globalAlpha = 0.6;
    if (f.mode && f.mode.type === "rodeo") { fx.reindeer(c, 0, 20, f.face, this.time); c.translate(-10 * f.face, -100); }
    const img = held ? held.fallback : f.char && this.img.sprites?.[f.char];
    if (img && img.complete && img.naturalWidth) {
      c.imageSmoothingEnabled = false;
      // The lightweight picker sheet is also our pre-duel fallback. Preserve
      // its authored left cels; only the older seven-row sheet needs a flip.
      const native = img.naturalHeight === 12 * CELL_H;
      const drawRow = native && f.face < 0 ? row + 7 : row;
      if (!native) c.scale(f.face, 1);
      c.drawImage(img, frame * CELL_W, drawRow * CELL_H, CELL_W, CELL_H, -w / 2, FIGHT_TAG_Y, w, h);
      if (!native) c.scale(f.face, 1);
    } else {
      this.drawSnowmanDummy(c, f);
    }
    if (f.mode && f.mode.type === "flop") fx.santaHat(c, 6, -h + 50, 0.9, f.face);
    c.restore();
    if (f.hitFlash > 0) { c.save(); c.globalAlpha = f.hitFlash * 4; c.fillStyle = "#fff"; c.beginPath(); c.ellipse(f.x, f.y - 110, 60, 100, 0, 0, Math.PI * 2); c.globalCompositeOperation = "overlay"; c.fill(); c.restore(); }
    if (f.atk) {
      const a = f.atk, m = a.m;
      const prog = a.t < m.startup ? a.t / m.startup * 0.3 : a.t < m.startup + m.active ? 1 : Math.max(0, 1 - (a.t - m.startup - m.active) / m.recover);
      const reach = 40 + prog * (m.range - 30);
      const y = m.kind === "kick" ? f.y - 65 : f.y - 145;
      const s = m.heavy ? 1.35 : 1;
      if (m.kind === "punch") fx.mitten(c, f.x + f.face * reach, y, f.face, s, m.heavy);
      else fx.boot(c, f.x + f.face * reach, y, f.face, s, m.heavy);
    }
    this.drawTag(f, f.y - h + 6 - (f.mode && f.mode.type === "rodeo" ? 100 : 0), held?.name);
  }


  // --- hatch-pet extended atlas path (see fightAtlas.js) -------------------
  atlasPick(f, at) {
    const rows = facingRows(at, f.face);
    if (f.ko) return ["fail", Math.min(rows.fail.frames.length - 1, Math.floor(f.koT * 9))];
    if (this.phase === "over") return this.winner === f.team ? ["wave", Math.floor(f.animT * 8) % rows.wave.frames.length] : ["fail", Math.min(rows.fail.frames.length - 1, 3 + Math.floor(f.animT * 3))];
    if (f.stun > 0) return ["hit", f.hitT < 0.09 ? 0 : f.hitT < 0.24 ? 1 : f.stun < 0.1 ? 3 : 2];
    const [spStart, spEnd] = at.meta.strike.sp;
    if (f.cast) return ["sp", Math.min(spStart - 1, Math.floor(f.cast.t / f.cast.dur * spStart))];
    if (f.mode?.type === "rodeo" || f.mode?.type === "flop") return ["sp", spEnd];
    if (f.mode?.type === "rush") return ["sp", spStart + Math.floor(f.mode.t * f.mode.cfg.spinFps) % (spEnd - spStart + 1)];   // the spin loop
    if (f.spPoseT > 0 && !f.atk) {
      const n = rows.sp.frames.length, elapsed = 1 - f.spPoseT / (f.spPoseDur || SPECIAL_RELEASE);
      if (f.spLand && spEnd < n - 1) return ["sp", Math.min(n - 1, spEnd + 1 + Math.floor(elapsed * (n - 1 - spEnd)))];   // rush landing
      return ["sp", Math.min(n - 1, spStart + Math.floor(elapsed * (n - spStart)))];
    }
    if (f.atk) {
      const a = f.atk, r = rows[a.move];
      if (r) return [a.move, attackFrame(r.frames.length, at.meta.strike[a.move], a.m, a.t, r.ms)];
    }
    if (f.y < GROUND - 2) return ["jump", jumpCel(f)];
    if (Math.abs(f.vx) > 60) return ["run", Math.floor(f.animT * 12) % rows.run.frames.length];
    return ["idle", Math.floor(f.animT * 6) % rows.idle.frames.length];
  }

  drawFighterAtlas(f, at, name = f.name) {
    const c = this.ctx;
    const [row, idx] = this.atlasPick(f, at);
    c.save();
    c.translate(Math.round(f.x), Math.round(f.y));
    if (f.inv > 0 && Math.floor(this.time * 20) % 2 === 0 && !f.mode) c.globalAlpha = 0.6;
    if (f.mode && f.mode.type === "rodeo") { fx.reindeer(c, 0, 20, f.face, this.time); c.translate(-10 * f.face, -100); }
    drawFightFrame(c, at, row, idx, f.face);
    if (f.mode && f.mode.type === "flop") fx.santaHat(c, 6, -200 * rankScale(at), 0.9 * rankScale(at), f.face);
    c.restore();
    if (f.hitFlash > 0) { c.save(); c.globalAlpha = f.hitFlash * 2; c.fillStyle = "#fff"; c.beginPath(); c.ellipse(f.x, f.y - 110, 55, 95, 0, 0, Math.PI * 2); c.globalCompositeOperation = "overlay"; c.fill(); c.restore(); }
    this.drawTag(f, f.y + FIGHT_TAG_Y * rankScale(at) - (f.mode && f.mode.type === "rodeo" ? 100 : 0), name);
  }

  drawSnowmanDummy(c, f) {
    c.fillStyle = "#f4faff"; c.strokeStyle = "#9cc3e6"; c.lineWidth = 4;
    for (const [y, r] of [[-60, 62], [-160, 46], [-238, 34]]) { c.beginPath(); c.arc(0, y, r, 0, Math.PI * 2); c.fill(); c.stroke(); }
    c.fillStyle = "#222"; c.beginPath(); c.arc(-11, -246, 5, 0, 7); c.arc(11, -246, 5, 0, 7); c.fill();
    c.fillStyle = "#ff8c1a"; c.beginPath(); c.moveTo(0, -238); c.lineTo(32 * f.face, -232); c.lineTo(0, -228); c.fill();
    c.fillStyle = TEAMS[f.team].color; c.fillRect(-40, -200, 80, 14);
    c.fillStyle = "#222"; for (const y of [-175, -150, -125]) { c.beginPath(); c.arc(0, y, 5, 0, 7); c.fill(); }
  }

  drawTag(f, y, displayName = f.name) {
    const c = this.ctx; const t = TEAMS[f.team];
    c.save(); c.font = "800 26px 'Trebuchet MS', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    const name = displayName.slice(0, 14); const tw = Math.max(110, c.measureText(name).width + 28);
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
      case "projectile": case "fxbounce": {
        const sh = fxSheet(e.sheet), at = fightAtlas(e.owner.char);
        if (sh) { c.save(); if (e.kind === "fxbounce") c.globalAlpha = Math.max(0, 1 - e.t / e.life); c.translate(Math.round(e.x), Math.round(e.y)); drawFxFrame(c, sh, Math.floor(e.t * (e.proj.fps || 12)), e.face, at ? fighterScale(at) : FIGHT_SCALE); c.restore(); }
        else fx.present(c, e.x, e.y, e.r, e.t * 8);
        break;
      }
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
      case "seeker": {   // guaranteed-hit star: chunky pixel comet (6 px cells, the 2x grid look)
        const s = 6, sx = (v) => Math.round(v / s) * s;
        for (let k = 4; k >= 1; k--) { c.globalAlpha = 0.5 - k * 0.1; c.fillStyle = "#cfe8ff"; c.fillRect(sx(e.x - e.vx * 0.014 * k) - s, sx(e.y - e.vy * 0.014 * k) - s, s * 2, s * 2); }
        c.globalAlpha = 1; c.fillStyle = "#ffd23f"; c.fillRect(sx(e.x) - s * 2, sx(e.y) - s, s * 4, s * 2); c.fillRect(sx(e.x) - s, sx(e.y) - s * 2, s * 2, s * 4);
        c.fillStyle = "#ffffff"; c.fillRect(sx(e.x) - s, sx(e.y) - s, s * 2, s * 2);
        break;
      }
    }
  }

  drawParts() {
    const c = this.ctx;
    for (const p of this.parts) {
      const k = p.t / p.life;
      if (p.type === "pburst") pfx.burst(c, p.x, p.y, k, p.big, p.dir, p.cover);
      else if (p.type === "puff") pfx.puff(c, p.x, p.y, k, p.s);
      else if (p.type === "dust") pfx.puff(c, p.x, p.y, k, p.r / 24);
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
    const barW = 750, barH = 32, y = 36;
    for (const t of [0, 1]) {
      const team = TEAMS[t]; const hp = this.teamHp(t);
      const x = t === 0 ? 60 : W - 60 - barW;
      c.save();
      // Cut-corner enamel frame; damage drains from the center-facing end.
      const rail = new Path2D();
      const q = t === 0 ? x : x + barW, side = t === 0 ? 1 : -1;
      rail.moveTo(q, y - 8); rail.lineTo(q + side*(barW + 21), y - 8);
      rail.lineTo(q + side*(barW - 3), y + barH + 11);
      rail.lineTo(q - side*13, y + barH + 11); rail.lineTo(q - side*13, y + 9); rail.closePath();
      c.fillStyle = "#171330"; c.fill(rail);
      c.lineWidth = 5; c.strokeStyle = "#bd8849"; c.stroke(rail);
      c.save(); c.clip(rail);
      c.fillStyle = "#3a0d12"; c.fillRect(x, y, barW, barH);
      // Recent damage stays as a red chunk for a moment, then drains away.
      const lag = Math.max(hp, this.hpLag?.[t] ?? hp), lw = barW * lag;
      c.fillStyle = "#ff4a3d";
      if (t === 0) c.fillRect(x + barW - lw, y, lw, barH); else c.fillRect(x, y, lw, barH);
      const g = c.createLinearGradient(0, y, 0, y + barH); g.addColorStop(0, "#fff3a1"); g.addColorStop(0.5, team.color); g.addColorStop(1, team.dark);
      c.fillStyle = g; const w = barW * hp;
      if (t === 0) c.fillRect(x + barW - w, y, w, barH); else c.fillRect(x, y, w, barH);
      // Fine candy stripes belong to health, not the depleted track.
      c.save(); c.beginPath(); c.rect(t === 0 ? x + barW - w : x, y, w, barH); c.clip();
      c.globalAlpha = 0.14; c.fillStyle = "#fff";
      for (let i = -32; i < barW; i += 38) {
        c.beginPath(); c.moveTo(x + i, y + barH); c.lineTo(x + i + 16, y);
        c.lineTo(x + i + 27, y); c.lineTo(x + i + 11, y + barH); c.fill();
      }
      c.restore();
      c.strokeStyle = "#ffcf33"; c.lineWidth = 4; c.strokeRect(x, y, barW, barH);
      c.fillStyle = "#fff5c3"; c.fillRect(x + 2, y + 2, barW - 4, 2);
      c.restore();
      c.font = "30px 'Luckiest Guy', 'Trebuchet MS', sans-serif"; c.textBaseline = "top"; c.textAlign = t === 0 ? "left" : "right";
      c.lineWidth = 6; c.strokeStyle = "#1a0b2e";
      const label = team.name.toUpperCase();
      c.strokeText(label, t === 0 ? x : x + barW, y + barH + 14); c.fillStyle = "#fff"; c.fillText(label, t === 0 ? x : x + barW, y + barH + 14);
      // Wins are stamped as a pixel medal instead of a platform glyph.
      const mark = ["01110", "11111", "11111", "01110", "01010"];
      const inner = x + (t === 0 ? c.measureText(label).width + 14 : barW - c.measureText(label).width - 34);
      const target = this.hooks.matchTarget?.() || Math.min(this.score[t], 10);
      for (let i = 0; i < target; i++) {
        const left = Math.round(inner + (t === 0 ? i : -i) * 24);
        c.fillStyle = "#19132b"; c.fillRect(left - 2, y + barH + 14, 24, 24);
        c.fillStyle = i < this.score[t] ? "#ffd572" : "#615677";
        mark.forEach((row, r) => [...row].forEach((bit, k) => {
          if (bit === "1") c.fillRect(left + k * 4, y + barH + 16 + r * 4, 4, 4);
        }));
      }
      if (this.score[t] > 10) { c.fillStyle = "#ffd572"; c.fillText(`+${this.score[t] - 10}`, inner + (t === 0 ? 244 : -224), y + barH + 14); }
      c.restore();
    }
    // Shared gold/cranberry cabinet ornament, high contrast on snow or sky.
    c.save(); c.translate(W / 2, 62);
    c.beginPath(); c.moveTo(-54,-34); c.lineTo(54,-34); c.lineTo(64,-20);
    c.lineTo(60,35); c.lineTo(43,53); c.lineTo(-43,53);
    c.lineTo(-60,35); c.lineTo(-64,-20); c.closePath();
    const timerPaint = c.createLinearGradient(0,-36,0,51);
    timerPaint.addColorStop(0, "#b53e4d"); timerPaint.addColorStop(1, "#421b3a");
    c.fillStyle = timerPaint; c.fill(); c.lineWidth = 5; c.strokeStyle = "#ffdb85"; c.stroke();
    c.fillStyle="#ffd572"; c.fillRect(-13,-43,26,8);
    c.fillStyle = this.timer <= 10 ? "#fff0a1" : "#fff"; c.font = "50px 'Luckiest Guy', 'Trebuchet MS', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    c.fillText(String(Math.max(0, Math.ceil(this.timer))), 0, 10);
    c.restore();
  }

  // "3 HITS!" floats over the fighter taking the combo, in the attacking team's colour.
  drawCombos() {
    const c = this.ctx;
    for (const k of this.combos) {
      const f = k.target; if (!f) continue;
      const pop = Math.min(1, k.t / 0.08), fade = k.t > 1 ? 1 - (k.t - 1) / 0.3 : 1;
      const team = TEAMS[k.team] || TEAMS[0];
      c.save();
      c.translate(clamp(f.x, 200, W - 200), clamp(f.y - 370, 250, H - 200));
      c.globalAlpha = Math.max(0, fade);
      const s = (k.n >= 5 ? 1.5 : 1.25) * (1.5 - 0.5 * pop);
      c.scale(s, s); c.rotate(-0.06);
      c.textAlign = "center"; c.textBaseline = "alphabetic"; c.lineJoin = "round";
      c.font = "italic 82px 'Anton', 'Luckiest Guy', sans-serif";
      c.lineWidth = 14; c.strokeStyle = "#140a24"; c.strokeText(String(k.n), -58, 0);
      const g = c.createLinearGradient(0, -70, 0, 0); g.addColorStop(0, "#fffbe0"); g.addColorStop(0.55, "#ffd23f"); g.addColorStop(1, "#ff8a1f");
      c.fillStyle = g; c.fillText(String(k.n), -58, 0);
      c.font = "italic 46px 'Anton', 'Luckiest Guy', sans-serif"; c.textAlign = "left";
      c.lineWidth = 10; c.strokeText("HITS", -22, -4); c.fillStyle = "#fff"; c.fillText("HITS", -22, -4);
      if (k.praise) {
        c.font = "italic 34px 'Anton', 'Luckiest Guy', sans-serif"; c.textAlign = "center";
        c.lineWidth = 8; c.strokeText(k.praise, 0, 44); c.fillStyle = team.light; c.fillText(k.praise, 0, 44);
      }
      c.restore();
    }
  }

  drawFlash(cast, row = 0) {
    const c = this.ctx, { f, char, name } = cast;
    const x = f.team === 0 ? 65 : W - 580, y = 150 + row * 125;
    c.save(); c.globalAlpha = 0.92;
    c.fillStyle = "#1a0b2eea"; c.strokeStyle = TEAMS[f.team].color; c.lineWidth = 5;
    c.beginPath(); c.roundRect(x, y, 515, 115, 14); c.fill(); c.stroke();
    c.font = "800 25px 'Nunito', sans-serif"; c.textBaseline = "top";
    c.fillStyle = "#fff5c3"; c.fillText(name + " / SPECIAL", x + 20, y + 13, 472);
    c.font = "46px 'Luckiest Guy', sans-serif";
    c.fillStyle = "#fff"; c.fillText((BY_ID[char]?.special || "SPECIAL").toUpperCase(), x + 20, y + 52, 472);
    c.restore();
  }

  drawResult() {
    const c = this.ctx, winner = TEAMS[this.winner];
    const champion = this.hooks.matchWinner?.();
    const done = champion === 0 || champion === 1;
    const age = Math.max(0,6-this.overT);
    const still = this.reduceStageMotion();
    if (age < .72 && this.finishReason) {
      this.drawBanner(this.finishReason === "time" ? "TIME UP!" : "K.O.!", age, null, "#fff1b6");
      return;
    }
    c.save();
    const haze = c.createLinearGradient(0,184,0,722);
    haze.addColorStop(0,"#100f2700");haze.addColorStop(.35,"#14112ed8");
    haze.addColorStop(.75,"#14112ea3");haze.addColorStop(1,"#100f2700");
    c.fillStyle=haze;c.fillRect(0,184,W,538);
    c.translate(W/2, H*.387);
    if (!still) c.translate(0, -16*(1-Math.min(1,Math.max(0,(age-.72)*5))));
    c.beginPath();c.moveTo(-590,-94);c.lineTo(639,-94);c.lineTo(591,57);c.lineTo(-636,57);c.closePath();
    const fill=c.createLinearGradient(-640,0,640,0);
    fill.addColorStop(0,this.winner===0 ? "#6d254b" : "#20203b");
    fill.addColorStop(1,this.winner===1 ? "#155643" : "#20203b");
    c.fillStyle=fill;c.fill();c.lineWidth=4;c.strokeStyle="#dcaa6e";c.stroke();
    c.textAlign="center";c.textBaseline="middle";c.lineJoin="round";
    c.font="106px 'Luckiest Guy', sans-serif";c.lineWidth=12;c.strokeStyle="#150f2a";
    const winnerName=this.hooks.demo ? this.fighters.find(f=>f.team===this.winner)?.name : winner?.short;
    const title=winnerName ? winnerName.toUpperCase()+" WINS!" : "DRAW!";
    c.strokeText(title,0,-15,1140);c.fillStyle="#ffe6a8";c.fillText(title,0,-15,1140);
    c.font="900 34px Nunito, sans-serif";c.lineWidth=7;
    const subtitle=this.hooks.demo ? "" : done ? "MATCH  •  "+this.score[champion]+" : "+this.score[1-champion] : "PASS THE PHONE OR KEEP PLAYING";
    c.strokeText(subtitle,0,94,980);c.fillStyle="#ffefdc";c.fillText(subtitle,0,94,980);
    c.restore();
  }

  drawVersus() {
    const c = this.ctx;
    c.save();
    // A short two-color sweep behind the names creates a cut, not another panel.
    c.fillStyle="#11152c7f";c.fillRect(0,H*.11,W,H*.43);
    c.translate(W/2, H*.39);
    for (const team of [0,1]) {
      const side = team ? 1 : -1;
      const squad = this.fighters.filter(f => f.team === team);
      const leader = squad[0]?.name || TEAMS[team].short;
      const name = leader + (squad.length > 1 ? " +" + (squad.length - 1) : "");
      c.save();
      c.scale(side,1);
      if (!this.reduceStageMotion()) {
        const eased=Math.min(1,Math.max(0,(ROUND_INTRO-this.introT)*5));
        c.translate((1-eased)**2*140,0);
      }
      c.beginPath(); c.moveTo(63,-56); c.lineTo(714,-56); c.lineTo(677,47); c.lineTo(27,47); c.closePath();
      const paint = c.createLinearGradient(0,-63,0,54);
      paint.addColorStop(0,team ? "#277452" : "#92394f");
      paint.addColorStop(1,team ? "#142a32" : "#491c41");
      c.fillStyle=paint; c.fill();
      c.strokeStyle = team ? "#b4ead1" : "#ffc49f"; c.lineWidth=4; c.stroke();
      c.restore();
      c.textBaseline = "middle"; c.textAlign = "center"; c.font="64px 'Luckiest Guy', sans-serif";
      c.strokeStyle="#11172a"; c.lineWidth=9; c.lineJoin="round";
      c.strokeText(name.toUpperCase(),side*374,3,525);
      c.fillStyle="#fff2d7"; c.fillText(name.toUpperCase(),side*374,3,525);
    }
    c.font="italic 116px 'Luckiest Guy', sans-serif"; c.textAlign="center"; c.textBaseline="middle";
    c.strokeStyle="#33182f"; c.lineWidth=13; c.strokeText("VS",0,0);
    c.fillStyle="#ffcf75"; c.fillText("VS",0,0);
    c.restore();
  }

  drawBanner(text, age, sub, color = "#ffcf33") {
    const c = this.ctx;
    c.save(); c.translate(W / 2, H * .40);
    const k = this.reduceStageMotion() ? 1 : Math.min(1, .72 + age * 2);
    c.scale(k,k);
    c.font = "124px 'Luckiest Guy', sans-serif"; c.textAlign = "center"; c.textBaseline = "middle";
    c.lineJoin = "round"; c.lineWidth = 17; c.strokeStyle = "#1a0b2e";
    if (text.startsWith("ROUND ") || ["FIGHT!","TIME UP!","K.O.!"].includes(text)) {
      const half = Math.min(430, c.measureText(text).width/2 + 77);
      c.beginPath();
      c.moveTo(-half+44,-69); c.lineTo(half+30,-69);
      c.lineTo(half-44,70); c.lineTo(-half-30,70); c.closePath();
      c.fillStyle="#1b1530e8"; c.fill(); c.lineWidth=4; c.strokeStyle="#e2b063"; c.stroke();
      c.lineWidth=17; c.strokeStyle="#1a0b2e";
    }
    c.strokeText(text, 0, 0, W * .80);
    c.fillStyle = color; c.fillText(text, 0, 0, W * .80);
    if (sub) {
      c.font = "900 36px 'Nunito', sans-serif"; c.lineWidth = 8;
      c.strokeText(sub, 0, 87); c.fillStyle = "#fff"; c.fillText(sub, 0, 87);
    }
    c.restore();
  }

  snapshot() {
    return this.fighters.filter((f) => !f.dummy).map((f) => ({
      pid: f.pid, name: f.name, char: f.char, team: f.team, hp: Math.round(100 * f.hp / f.maxHp), meter: Math.floor(f.meter), ko: f.ko,
    }));
  }
}
