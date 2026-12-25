// Host-side fight simulation + rendering (simple Street Fighter-style team brawl).
import { BY_ID, TEAMS, MOVES, AIR_MOVE, CROUCH_MOVE, ROW_FALLBACK } from "./roster.js";
import { hitZone, flinchPick } from "./flinch.js";   // t222u directional flinches
import * as fx from "./fx.js";
import { sfx as liveSfx } from "./audio.js";
import { playStageMusic } from "./stageMusic.js";   // per-stage Christmas carols
// The attract demo plays under the title theme, so it stays quiet.
const quietSfx = new Proxy({}, { get: () => () => {} });
import { fightAtlas, facingRows, attackFrame, drawFightFrame, rankScale, tipOffset, drawnTipOffset, bodyExtent, fighterScale, fxSheet, drawFxFrame, FIGHT_SCALE, FIGHT_TAG_Y } from "./fightAtlas.js";
import * as pfx from "./pixelFx.js";

import { HouseBackdrop, STAGES } from "./stages.js";
import { FiresideBackdrop } from "./firesideStage.js";
import { VillageBackdrop } from "./villageStage.js";
import { LightingEngine } from "./lightingFx.js";

export const W = 1920, H = 1080, GROUND = 985, LEFT = 90, RIGHT = 1830;
const CELL_W = 96, CELL_H = 104, SCALE = FIGHT_SCALE * 2;
const ANIM = { idle: [0, 6, 6], runR: [1, 8, 12], runL: [1, 8, 12], wave: [2, 4, 6], jump: [3, 5, 10], sad: [4, 8, 7] };
const ROUND_TIME = 99;
const ROUND_INTRO = 2.2;
const SPECIAL_RELEASE = 0.54;
// THE JUMP RULE (FGDF-25, Dec 5, Yuriy t141u): every special is a low traveller that crosses the arena at one shared, slightly slow
// speed and can be dodged by jumping and ONLY by jumping. See runSpecial(). speed: px/s for every special (thrown, rolled, slid,
// ridden or spun); clear: a rival whose feet are this high above the floor or more is missed (a normal jump peaks at ~244 and
// stays above 90 for ~0.62 s); holdMax: the longest a special waits on an invulnerable rival in its path.
// FGDF-45: small code-drawn helpers for the music specials (rainbow colours, a pixel-chunky eighth note)
export const rainbow = (k) => `hsl(${Math.round(k * 300)},95%,60%)`;
// t195u: forge pixel FX strips for the small code-drawn effects (fx/mars_flame, fx/mars_ring, fx/mars_slash, fx/grandmakb_notes, fx/em_cookies,
// fx/rope_segs). fxFit draws frame i centred on its pivot, scaled so the strip's reference frame is `size` world px on `dim` ("h" or "w");
// every caller keeps its old code drawing as the fallback while a sheet is not loaded.
export const FX_SPRITES = { flame: "fx/mars_flame", ring: "fx/mars_ring", slash: "fx/mars_slash", notes: "fx/grandmakb_notes", cookies: "fx/em_cookies", segs: "fx/rope_segs" };
export function fxFit(c, sh, i, size, dim = "h", face = 1, ref = 0) {
  const b = sh.meta.bbox?.[ref] || [0, 0, sh.meta.cell[0], sh.meta.cell[1]], u = dim === "w" ? b[2] - b[0] : b[3] - b[1];
  return drawFxFrame(c, sh, i, face, size / Math.max(1, u));
}
const hashCol = (s) => { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h); };
export function drawNote(c, x, y, s, col) {
  const sh = fxSheet(FX_SPRITES.notes);
  if (sh) { c.save(); c.translate(Math.round(x / 2) * 2, Math.round(y / 2) * 2 - 18 * s); fxFit(c, sh, hashCol(col) % sh.meta.frames.length, 52 * s); c.restore(); return; }
  c.save(); c.translate(Math.round(x / 4) * 4, Math.round(y / 4) * 4); c.scale(s, s); c.lineJoin = "round"; c.lineCap = "round";
  c.strokeStyle = "#1a0b2e"; c.lineWidth = 11; c.beginPath(); c.moveTo(10, -2); c.lineTo(10, -42); c.quadraticCurveTo(28, -36, 24, -16); c.stroke();
  c.lineWidth = 6; c.beginPath(); c.ellipse(0, 0, 12, 9, -0.45, 0, 7); c.stroke(); c.fillStyle = col; c.fill();
  c.strokeStyle = col; c.lineWidth = 4; c.beginPath(); c.moveTo(10, -2); c.lineTo(10, -42); c.quadraticCurveTo(28, -36, 24, -16); c.stroke();
  c.restore();
}
// FGDF-47: ents drawn BEHIND the fighters (never over the fight); the code rain stays below RAIN_TOP so it can't reach the HUD band
// t195u: a rectangle path with pixel-stepped corners (two s-px steps per corner), for pixel-art bubbles
export function pixelRectPath(c, x, y, w, h, s = 8) {
  const R = x + w, B = y + h;
  [[x + 2 * s, y], [R - 2 * s, y], [R - 2 * s, y + s], [R - s, y + s], [R - s, y + 2 * s], [R, y + 2 * s], [R, B - 2 * s], [R - s, B - 2 * s], [R - s, B - s], [R - 2 * s, B - s], [R - 2 * s, B],
   [x + 2 * s, B], [x + 2 * s, B - s], [x + s, B - s], [x + s, B - 2 * s], [x, B - 2 * s], [x, y + 2 * s], [x + s, y + 2 * s], [x + s, y + s], [x + 2 * s, y + s]].forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b)));
  c.closePath();
}
export const BEHIND_KINDS = new Set(["fort", "tree", "chordfx", "hauler", "promptfx"]);
export const RAIN_TOP = 170;
// FGDF-52: the pot's visual base (meta.foot[frame], else the cell bottom) sits on the ground line
export function potPlant(meta, frame, s) {
  const py = meta.pivot[1], foot = (meta.foot || [])[frame] ?? meta.cell[1] - 1;
  return (foot - py) * s;
}
const RAIN_GLYPHS = "01{}[]<>/\\;:=+-*#$%&@abcdefxyz";
export const SPECIAL_RULE = { speed: 500, clear: 90, holdMax: 2.5, pulse: 0.16, pulseShare: 0.15, pulseCap: 0.6 };
// Carry (t147u, applies to every special): a special that connects does NOT stop: it keeps travelling its full distance, pushing the
// rival in front of it (held, can't act) with small hit pulses every `pulse` s (each pulseShare of the damage, pulses together at
// most pulseCap of it), and the last hit, when the rival is pinned at the wall, deals the rest with the knockdown. Total = the
// special's damage. A rival who jumps it before contact is still cleared.
// Damage of the specials not rebuilt yet (they ride the rule as low carriers, see LEGACY); rebuilt ones use their roster config
// dmg (laptop 16, log 16, venik 16, pan 16, syringe 16, thunder 16, cartwheel 16). Balance comes later (t139u).
// t195u: the FIGHT! call sits at ~25% of the screen height, ~90 px tall, for ~0.35 s (out of the way of the fighters)
export const FIGHT_BANNER = { y: 0.25, h: 90, t: 0.35 };
export const KO_SLOWMO = 0.5;   // t195u: K.O. slow motion (real seconds), was 0.95
export const SPECIAL_HIT = { abby: 16, alla_s: 16, ares: 22, em: 20, esther: 18, esty: 14, gracy: 9, harper: 16,
  mars: 16, nora: 16, phoebe: 15, remi: 16, shiloh: 16, present: 14 };   // t195u: the five placeholder fighters all hit 16
// Legacy specials as rule carriers (their signature object rolling/sliding low along the floor) until each is rebuilt.
// y: centre height above the floor; spin: rolls; half: contact half-width (default from r).
const LEGACY = {
  abby: { kind: "lights", len: 180, y: 64, half: 90, boom: ["#ff4d6d", "#ffd23f", "#4dd2ff", "#7dff6a"], pop: "LIGHTS OUT!" },
  ares: { kind: "fruitcake", r: 44, y: 44, spin: true, boom: ["#7a4520", "#e8364a", "#22a35a", "#fff"], pop: "FRUITCAKE!" },
  esther: { kind: "snowman", r: 48, y: 48, spin: true, boom: ["#fff", "#cfe8ff"], pop: "FROSTY!" },
  gracy: { kind: "present", r: 40, y: 40, spin: true, giggle: true, pop: "GO TEAM!" },
  harper: { kind: "chestnut", r: 38, y: 38, boom: ["#ff6a1f", "#ffcf33"], pop: "HOT HOT HOT!", popColor: "#ff6a1f" },
  nora: { kind: "snowball", r: 44, y: 44, boom: ["#fff", "#cfe8ff"], pop: "SNOWED IN!", popColor: "#cfe8ff" },
  remi: { kind: "marsh", y: 40, half: 80, boom: ["#fff", "#f6e6d0"], pop: "EXTRA WHIP!", popColor: "#f6e6d0" },
  shiloh: { kind: "coal", r: 50, y: 50, spin: true, boom: ["#24222b", "#555", "#ff6a1f"], pop: "LUMP OF COAL!", popColor: "#ff6a1f" },
  alla_s: { kind: "present", r: 40, y: 40, spin: true, pop: "JINGLE!", popColor: "#ffd23f" },
  present: { kind: "present", r: 40, y: 40, spin: true, pop: "SURPRISE!", popColor: "#e8364a" },
};
// Fighter-travel specials without a roster rush config: Grandpa belly-slides in his Santa hat.
const RIDERS = {
};
const S_BELT = 500;   // the treadmill belt's chevrons scroll at the special's speed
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
export const CHAIN = { lp: ["lp", "lk", "hp", "hk"], lk: ["lk", "hp", "hk"], hp: ["hk"], hk: [], clk: ["lp", "hp"], cup: [], jp: [], jk: [] };   // clk -> a held-down punch = the uppercut
// t215u crouch (hold down): grounded only, no walking; the hurtbox drops from 230 to CROUCH_HURT, so tall punches and kicks and
// high jump-ins pass over. Specials still use the full body (bodyHit): only a jump dodges them (the jump rule).
export const CROUCH_HURT = 115;
export const HURT_H = 230;
export const COMBO_CAP = 5;
// Anti lock-in: a combo only resets after the defender has been free for COMBO_GRACE s (prevents Big Kick / slow-mash infinite loops).
export const COMBO_GRACE = 0.35;
export const COMBO_TIME_CAP = 1.25;
export const JUGGLE_CAP = 3;
export const WAKEUP_INV = 0.75;
export const COMBO_SCALE = [1, 1, 0.8, 0.65, 0.55];
export const HITSTUN_SCALE = [1, 0.9, 0.78, 0.64, 0.5];
export const HIT_STOP = { light: 0.067, heavy: 0.117, finish: 0.2, block: 0.05, counter: 0.033 };   // polish r2: 4 / 7 / 12 frames, both fighters freeze (fighting-game weight)
// polish r2: presses made while reeling, blocking or landing a special pose are kept INPUT_BUFFER s and fire on the first free frame (a reversal);
// a special pressed during a light normal that connects cancels into the special (SP_CANCEL), pressed up to SP_CANCEL_BUF s before the hit
export const INPUT_BUFFER = 0.1, BLOCK_STUN = 0.12, SP_CANCEL = new Set(["lp", "lk", "clk"]), SP_CANCEL_BUF = 0.25;
const CHAIN_BUFFER = 0.4;
export const JUMP_BUFFER = 0.2;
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

export class Game {
  constructor(canvas, images, hooks = {}) {
    this.cv = canvas; this.ctx = canvas.getContext("2d"); this.img = images; this.hooks = hooks;
    this.renderScale = 1;
    if (canvas && canvas.width === W && canvas.height === H) {
      const s = hooks.renderScale ?? 0.5;
      if (s > 0 && s < 1) {
        this.renderScale = s;
        canvas.width = Math.round(W * s);
        canvas.height = Math.round(H * s);
      }
    }
    this.sfx = hooks.demo ? quietSfx : liveSfx;
    this.fighters = []; this.ents = []; this.parts = []; this.pops = []; this.spRecs = []; this.spCtx = null;
    this.flakes = Array.from({ length: 90 }, () => ({ x: rand(0, W), y: rand(0, H), r: rand(2, 6), v: rand(40, 120), s: rand(0, 6) }));
    this.stageId = "village"; this.stageClockStart = 0; this.houseBackdrop = new HouseBackdrop(); this.fireside = new FiresideBackdrop(); this.villageBackdrop = new VillageBackdrop();
    this.lighting = new LightingEngine();
    this.reduceStageMotion = () => false;
    this.time = 0; this.realTime = 0; this.shake = 0; this.shakeDir = null; this.koPunchT = 0; this.casts = []; this.phase = "idle"; this.timer = ROUND_TIME; this.winner = null;
    this.score = [0, 0]; this.round = 0; this.actSeq = 0;
    this.hpLag = [1, 1]; this.hpLagHold = [0, 0]; this.combos = []; this.whiteout = 0;
    // Game feel: a camera that tracks and zooms a little, KO slow motion, impact frames.
    this.cam = { x: W / 2, z: 1 }; this.slowmo = 0; this.impact = 0; this.koFocus = null; this.superZoomT = 0; this.superZoomX = W / 2; this.camera = true;
  }

  // players: [{pid,name,char,team}]
  startRound(players) {
    this.round++;
    this.pending = []; this.shake = 0; this.shakeDir = null; this.koPunchT = 0; this.realTime = 0; this.dark = 0; this.spRecs = []; this.spCtx = null;
    this.ents = []; this.parts = []; this.pops = []; this.casts = []; this.winner = null;
    this.hpLag = [1, 1]; this.hpLagHold = [0, 0]; this.combos = []; this.whiteout = 0;
    this.slowmo = 0; this.impact = 0; this.koFocus = null; this.superZoomT = 0; this.superZoomX = W / 2; this.cam = { x: W / 2, z: 1 }; this.lighting.reset();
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
        meter: 30, actT: 0, input: { l: false, r: false }, atk: null, lastPunchAnim: null, chainN: 0, chainBuffer: null, chainQueue: null, combo: null, bestCombo: 0, stun: 0, ko: false, koT: 0, inv: 0, mode: null, anim: "idle", animT: Math.random(), hitStopUntil: 0, hitStopDir: 0, hitFlash: 0, spFlashT: 0, hitT: 9, recoilT: 0, recoilDur: 0.18, recoilDir: 1, recoilAmp: 1, spRecoilT: 0, spRecoilDur: 0.16, spRecoilDir: 1, koSpin: null, winHopT: 0, winHopDur: 0.42, trail: Array.from({ length: 4 }, () => ({ active: false, x: 0, y: 0, face: 1, row: "sp", idx: 0, age: 0 })), trailHead: 0, trailAcc: 0, dmgDealt: 0, kos: 0, spPoseT: 0,
      });
    }));
    this.finishReason = null;
    this.timer = this.hooks.demo ? 12 : (this.hooks.roundTime ?? ROUND_TIME); this.phase = "intro"; this.introT = ROUND_INTRO; this.lastTick = null;
    this.sfx.round(); if (!this.hooks.demo) playStageMusic(this.stageId);
  }

  get(pid) { return this.fighters.find((f) => f.pid === pid); }

  releaseInput(pid) {
    const f = this.get(pid);
    if (f) { f.input = { l: false, r: false, d: false }; f.rawInput = { l: false, r: false, d: false }; f.nextAttack = null; f.chainBuffer = null; f.chainQueue = null; }
  }

  setInput(pid, k) {
    const f = this.get(pid); if (!f) return;
    const was = axis(f.input);
    f.rawInput = { l: !!k.l, r: !!k.r, d: !!k.d };
    f.input = this.stinkInput(f);
    if (axis(f.input) && axis(f.input) !== was) this.acted(f);
    // The phone can deliver turn and attack between two host simulation ticks.
    // Record the requested facing immediately, but never turn an ongoing action.
    const dir = k.aim === -1 || k.aim === 1 ? (f.stinkT > 0 ? -k.aim : k.aim) : axis(f.input);
    if (dir && this.phase === "fight" && !f.cast && !this.recovering(f) && !f.atk && !f.mode && !f.ko && f.stun <= 0) {
      this.aim(f, dir);
      f.spPoseT = 0;
    }
  }

  // t197u: Aura's Diaper Blowout leaves the rival STINKY for STINK_T s: their left/right are reversed (the raw stick is kept in
  // f.rawInput, f.input is what the fight reads). stink(o, t) starts it, the physics tick re-reads the stick when it runs out.
  stinkInput(f) { const k = f.rawInput || f.input || { l: false, r: false }; return f.stinkT > 0 ? { l: !!k.r, r: !!k.l, d: !!k.d } : { l: !!k.l, r: !!k.r, d: !!k.d }; }
  stink(o, t) { if (!o || o.ko) return; if (!(o.stinkT > 0)) o.rawInput = { ...(o.rawInput || o.input) }; o.stinkT = Math.max(o.stinkT || 0, t); o.input = this.stinkInput(o); }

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
    f.aimSide = target ? Math.sign(this.seenX(target) - f.x) : 0;
  }

  // t195u: guard (the CPU's block mood; no button maps to it). Only while standing still on the ground, not attacking or reeling.
  guard(pid, on) {
    const f = this.get(pid); if (!f) return;
    f.guard = !!on && !f.ko && !f.atk && !f.mode && !f.cast && f.stun <= 0 && this.standing(f) && this.phase === "fight";
  }
  // A guarded punch or kick from the front: 1 chip, no stun, a small push back. Specials are never blocked (the jump rule).
  blocked(o, f, m, at) {
    if (m.low || !o.guard || o.face !== -f.face || !this.standing(o) || o.stun > 0 || o.atk || o.mode || o.inv > 0) return false;   // t215u: the low kick goes under a standing guard
    o.hp = Math.max(1, o.hp - 1); o.vx = f.face * (m.heavy ? 520 : 380); o.guardFlash = 0.18;
    f.hitStopUntil = Math.max(f.hitStopUntil, this.time + HIT_STOP.block); o.hitStopUntil = Math.max(o.hitStopUntil || 0, this.time + HIT_STOP.block); o.hitStopDir = f.face; f.hitStopDir = -f.face; this.sfx.hit?.(false, 1);
    o.blockT = BLOCK_STUN;   // polish r2: blockstun, so a blocked jab cannot be answered on the very next frame
    this.parts.push({ type: "pburst", x: at.x, y: at.y, t: 0, life: 0.12, big: false, dir: -f.face, cover: 0, block: true });
    this.pops.push({ text: "BLOCK!", x: at.x, y: at.y - 40, t: 0, color: "#9fe3ff", small: true });
    return true;
  }

  jump(pid) {
    const f = this.get(pid);
    if (f && !f.ko && this.phase === "fight" && !f.cast && !f.mode && (f.stun > 0 || f.blockT > 0) && this.standing(f)) { f.inBuf = { move: "jump", at: this.time }; return; }
    if (!f || f.ko || f.blockT > 0 || f.cast || this.recovering(f) || this.phase !== "fight" || f.stun > 0 || f.mode) return;
    // audit 2026-12-15: a grounded punch / kick finishes on the ground (jumping out of it floated the standing art and hitbox);
    // a jump pressed in its last JUMP_BUFFER s fires the moment it ends
    if (f.atk && this.standing(f)) { f.jumpAt = this.time; return; }
    if (this.standing(f)) { f.spPoseT = 0; f.vy = -1250; f.plat = false; this.acted(f); this.sfx.jump(); }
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
    if (f && !f.ko && this.phase === "fight" && !f.cast && !f.mode && (f.stun > 0 || this.recovering(f) || f.blockT > 0)) { f.inBuf = { move, at: this.time }; return; }
    if (!f || f.ko || f.cast || this.recovering(f) || this.phase !== "fight" || f.stun > 0 || f.mode || f.blockT > 0) return;
    if (f.atk) {
      const { m, t } = f.atk;
      if (move === "sp") { if (SP_CANCEL.has(f.atk.move)) f.spBuf = { a: f.atk, at: this.time }; return; }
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
    move = this.moveFor(f, move);
    if (!move) return;
    const m = MOVES[move];
    f.spPoseT = 0;
    // If a missing/slow sheet arrives during this move, switch only after recovery:
    // the visible startup, strike envelope and recovery must use one set of art.
    let animMove = move;
    if (move === "lp" || move === "hp") {
      animMove = f.lastPunchAnim ? (f.lastPunchAnim === "lp" ? "hp" : "lp") : move;
      f.lastPunchAnim = animMove;
    }
    f.atk = { move, animMove, m, t: 0, hit: new Set(), ...this.captureArt(f) };
    f.chainN = chained ? f.chainN + 1 : 1; f.chainBuffer = null; f.chainQueue = null;
    this.sfx.whoosh();
  }

  // t215u: a button press in the air is the jump punch / jump kick (one per jump), from a crouch the uppercut / low kick
  moveFor(f, move) {
    // audit 2026-12-15: vy < 0 is the takeoff tick (feet still on the floor): that press is already a jump attack
    if (!this.standing(f) || f.vy < 0) { if (!AIR_MOVE[move] && !MOVES[move]?.air) return move; if (f.airAtk) return null; f.airAtk = true; return AIR_MOVE[move] || move; }
    if (this.crouching(f) || (f.input?.d && !f.atk && !f.dummy)) return CROUCH_MOVE[move] || move;
    return move;
  }
  crouching(f) { return !!f.crouch && this.standing(f); }
  // the top of the (size-blind) hurtbox above the feet: crouched (also during the low kick) it is CROUCH_HURT, otherwise HURT_H
  hurtTop(o) { return this.crouching(o) && (!o.atk || o.atk.m.low) ? CROUCH_HURT : HURT_H; }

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
    if (target.ko || target.inv > 0 || target.downed || this.phase !== "fight") return false;
    // A hit landing while the target is still reeling from the same team extends the combo.
    const team = src ? src.team : -1;
    const airborneTarget = target.y < GROUND - 2 && !this.standing(target);
    const continuing = target.combo && target.combo.team === team && (target.stun > 0 || airborneTarget || (target.freeT || 0) < COMBO_GRACE);
    const combo = continuing ? target.combo : { team, n: 0, normals: 0, juggles: 0, dmg: 0, by: src, startedAt: this.time };
    combo.n++;
    if (direction) {
      combo.normals++;
      if (airborneTarget) combo.juggles = (combo.juggles || 0) + 1;
    }
    if (direction && combo.normals > 1) {
      dmg = Math.max(1, Math.round(dmg * COMBO_SCALE[Math.min(COMBO_SCALE.length - 1, combo.normals - 1)]));
      stun = stun * HITSTUN_SCALE[Math.min(HITSTUN_SCALE.length - 1, combo.normals - 1)];
    }
    const hitDir = direction || Math.sign(kbx) || (src ? src.face : -target.face) || 1;
    const wallR = this.rightWallFor(target);
    const atCorner = !!direction && ((hitDir > 0 && target.x >= wallR - 75) || (hitDir < 0 && target.x <= LEFT + 75));
    const capped = !!direction && (combo.normals >= COMBO_CAP || (combo.juggles || 0) >= JUGGLE_CAP || (combo.n >= 3 && (this.time - (combo.startedAt ?? this.time)) >= COMBO_TIME_CAP));
    // Corner pushback transfers to the attacker when the defender is pinned at a wall (arena edge or Backyard planter).
    if (atCorner && src && !src.ko) {
      const pushBack = capped ? 680 : Math.max(Math.abs(kbx) * 0.85, 360);
      src.vx = -hitDir * Math.max(Math.abs(src.vx), pushBack);
      // Grounded attackers have high friction, so also nudge x directly away from the corner.
      const stepBack = capped ? 90 : heavy ? 42 : 24;
      src.x = clamp(src.x - hitDir * stepBack, LEFT, this.rightWallFor(src));
    }
    if (capped) {
      if (atCorner) { kbx = 0; kbUp = Math.max(kbUp, 420); stun = Math.min(stun, 0.35); }
      else { kbx *= 1.5; kbUp = Math.max(kbUp, 520); stun = Math.max(stun, 0.45); }
    }
    const dealt = Math.min(target.hp, dmg);
    target.hp -= dealt;
    target.vx = kbx; target.vy = -kbUp; target.stun = Math.max(target.stun, stun); target.atk = null; target.nextAttack = null; target.chainBuffer = null; target.chainQueue = null; target.spPoseT = 0; target.hitFlash = 0.15; target.hitT = 0; target.hitZone = at?.zone || "mid";   // t222u
    target.recoilT = 0.18; target.recoilDur = 0.18; target.recoilDir = hitDir; target.recoilAmp = heavy || capped || target.hp <= 0 ? 1.35 : 1;
    target.squashT = Math.max(target.squashT || 0, heavy || capped || target.hp <= 0 ? 0.14 : 0.1);
    target.hitStopDir = hitDir;
    if (src) src.hitStopDir = -hitDir;
    if (this.spCtx || !direction) target.spFlashT = Math.max(target.spFlashT || 0, 0.045);
    combo.dmg += dealt; target.combo = combo;
    // Lockout breaker: knockdown + cannot be re-hit while downed + free wake-up invulnerability.
    if (capped) { target.downed = true; target.inv = Math.max(target.inv, WAKEUP_INV); }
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
    if (heavy || finisher || this.spCtx || !direction) {
      const flRgb = finisher ? [255, 240, 175] : (this.spCtx || !direction) ? [255, 205, 95] : [255, 224, 130];
      this.lighting.addFlash(px, py, flRgb, finisher ? 520 : 380, finisher ? 0.30 : 0.22, finisher ? 1.0 : 0.82);
    }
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
    if (heavy || dmg >= 9) this.shake = Math.max(this.shake, heavy ? 14 : 8);
    // polish r2: a grounded rival skids back on the knockback: a dust kick at the heels (one puff for a light, three for a heavy)
    if (direction && this.standing(target) && !target.ko) this.dust(target.x - direction * 22, this.surfY(target) - 6, direction, heavy ? 3 : 1);
    this.pops = this.pops.filter((p) => p.text !== "BLOCK!" || Math.abs(p.x - target.x) > 220);
    if ((heavy || dmg >= 9) && !at?.noPop) this.pops.push({ text: POPS[(Math.random() * POPS.length) | 0], x: px, y: py - 60, t: 0, color: TEAMS[src ? src.team : 0].color });
    // FGDF-42 impact juice (visual only, damage untouched): a big hit shakes the rival up/down/side to side with a mild wiggle; a knockdown
    // or KO tumbles them (an exaggerated tilt through the air). Specials add the same wiggle every tick of the carry (ruleCarry).
    if (heavy || finisher) this.juice(target, finisher ? 0.34 : 0.18, finisher ? 1.7 : 1.1, finisher || (heavy && !direction) ? Math.sign(kbx) || direction || 1 : 0);
    this.sfx.hit(heavy || dmg >= 9, dmg);
    this.hooks.onHit?.(target.dummy ? null : target.pid, dmg, src?.dummy ? null : src?.pid, !!heavy);
    if (target.hp <= 0) {
      const koDir = Math.sign(kbx || hitDir || 1) || 1;
      target.ko = true; target.koT = 0; target.vy = -900; target.vx = koDir * 600; target.mode = null; target.tumbleT = 0; target.rollA = 0; target.rolling = false; target.rollHeld = false; target.flipT = 0;
      target.koSpin = { dir: koDir, angle: 0, turns: 1.75, landed: false, bounceT: 0, bounceDur: 0.28, bounceAmp: 0 };
      if (src) src.kos++;
      this.shake = 20; this.shakeDir = { x: koDir, y: -0.35 }; this.whiteout = 0.22; this.sfx.ko();
      if (!this.reduceStageMotion()) { this.slowmo = KO_SLOWMO; this.koPunchT = 0.26; this.koFocus = { x: target.x, y: target.y - 120 }; }
    }
    if (this.spCtx && target === this.spCtx.target) this.spCtx.dealt += dealt;
    return true;
  }

  // FGDF-42: visual jitter on a struck fighter. t: seconds, amp: strength; tumble: +-1 sends them tilting back through the air for 0.7 s
  juice(o, t, amp, tumble = 0) {
    o.jitT = Math.max(o.jitT || 0, t); o.jitA = Math.max(o.jitA || 0, amp);
    if (tumble && !o.rollA && !o.rolling && !o.rollLock) { o.tumbleT = 0.7; o.tumbleDir = tumble; }
  }

  bodyHit(o, x, y, r) {
    const cx = clamp(x, o.x - 48, o.x + 48), cy = clamp(y, o.y - 230, o.y);
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r + 1e-6;
  }

  strikeTip(f, attack) {
    const atlas = attack.atlas; if (!atlas) return null;
    const rows = facingRows(atlas, f.face), name = rows[attack.move] ? attack.move : ROW_FALLBACK[attack.move] || attack.move;
    const meta = atlas.meta, row = rows[name], strike = meta.strike[name];
    if (!row || !strike) return null;
    const tip = row.frames[attackFrame(row.frames.length, strike, attack.m, attack.t, row.ms)]?.tip;
    if (!tip) return null;
    const o = tipOffset(atlas, f.face, name, tip), d = drawnTipOffset(atlas, tip);
    return { x: f.x + o.x, y: f.y + o.y, drawX: f.x + d.x, drawY: f.y + d.y };
  }

  normalImpact(f, target, attack, fallbackY, tip = this.strikeTip(f, attack)) {
    if (!tip) return { x: target.x - f.face * 40, y: fallbackY };
    // The extended limb also connects at close range. Allow eight stage pixels at its leading edge.
    // Hit/miss is decided only by the gameplay tip against the size-blind hurtbox above.
    if ((target.x - tip.x) * f.face > 48 + 8 || tip.y < target.y - this.hurtTop(target) - 8 || tip.y > target.y + 8) return null;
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
    const proj = this.projectileOf(f.char) || this.rushOf(f.char) || this.vineOf(f.char) || this.matOf(f.char);
    // The caster winds up for SPECIAL_CAST seconds, untouchable and rooted, while everyone else
    // keeps moving, fighting and running the clock. The special fires when the wind-up ends.
    const dur = proj?.startup ?? SPECIAL_CAST;
    f.cast = { f, char: f.char, name: f.name, t: 0, dur, target: this.nearestEnemy(f) };
    this.casts.push(f.cast); f.spPoseT = 0; f.inv = Math.max(f.inv, dur + 0.05); f.vx = 0;
    if (proj?.tower) this.towerStart(f, proj, this.sideOf(f, f.cast.target));   // Ares (FGDF-56): the brick tower is built during the wind-up
    if (proj?.slamAt) {   // Liliya (FGDF-54): the treadmill comes down on the floor: shake and dust both ways
      const dir = this.sideOf(f, f.cast.target);
      this.after(proj.slamAt, () => { if (f.ko || !f.cast) return; this.shake = Math.max(this.shake, 9); this.boom(f.x + dir * 90, GROUND - 14, proj.boom); this.dust(f.x + dir * 60, GROUND - 6, -1, 5); this.dust(f.x + dir * 110, GROUND - 6, 1, 5); });
    }
    if (proj?.build) {   // Ares (FGDF-36): the block buddy is built in front of him during the wind-up, one block per step (bottom, middle, top)
      const dir = this.sideOf(f, f.cast.target), B = proj.build;
      this.spawn({ kind: "build", team: f.team, owner: f, proj, sheet: proj.sheet, x: clamp(f.x + dir * proj.spawnX, LEFT - 40, RIGHT + 40), y: GROUND - proj.y, face: dir, vx: 0, vy: 0, life: dur, dmg: 0, n: 0,
        update: (e) => { const n = Math.min(B.steps.length, 1 + Math.floor(B.steps.length * e.t / e.life));
          if (n !== e.n) { e.n = n;
            for (let i = 0; i < 7; i++) this.parts.push({ type: "crumb", x: e.x + rand(-30, 30), y: GROUND - 20 - n * 28, vx: rand(-260, 260), vy: rand(-420, -120), t: 0, life: rand(0.3, 0.6), r: rand(5, 8), c: proj.boom[i % proj.boom.length] }); } } });
    }
    this.sfx.jingle();
    if (proj?.chord) this.spawnChordStage(f, proj);
    if (proj?.deliver) this.spawnHauler(f, proj);
    if (proj?.prompt) this.spawnPromptStage(f, proj);
    if (proj?.poof) { const Z = proj.poof, poof = () => { this.boom(f.x, GROUND - 110, Z.colors); this.shake = Math.max(this.shake, 3); };
      this.after(dur * Z.at, poof); if (!proj.ride) this.after(dur + proj.recover * Z.back, poof); }   // Bella / Elizabeth: poof into the special; ride specials poof back at the end, wherever they stopped
    this.hooks.onSpecial && this.hooks.onSpecial(f);
  }

  // --- Specials: the jump rule (FGDF-25) ----------------------------------------------------------------------------------
  // Every special is released toward the side of the target locked at the wind-up (the nearest enemy) and travels LOW in a straight
  // line along the floor at SPECIAL_RULE.speed until it reaches the arena edge on that side, so it crosses most of the screen and a
  // rival cannot walk or run out of it (the wall stops them, running through it is touching it). It hits the first enemy it touches
  // who is on the ground (feet under SPECIAL_RULE.clear), once; a rival in the air as it passes is missed and it travels on (no
  // tracking into the air, no turning back). An invulnerable rival in its path is waited on (up to holdMax), not passed. No block.
  // Thrown/rolled specials are ents (spawnRuleEnt); fighter-travel specials (rush, rodeo) move the caster (ruleRiderStep).
  projectileOf(char) { const p = BY_ID[char]; return p?.specialFx === "projectile" ? p.projectile : null; }
  projectileLive(f) { return this.ents.some((e) => e.kind === "projectile" && e.owner === f && e.t < e.life); }
  recovering(f) { return !!f.spLock && f.spPoseT > 0; }
  // FGDF-52: Bella / Elizabeth BECOME the special (the hedgehog ball, the capybara ride). Hide the caster
  // sprite, move her with it, and poof her back wherever it ended — not at the start.
  rideFollow(f, e) {
    f.ride = e; f.x = clamp(e.x, LEFT, RIGHT); f.y = GROUND; f.vx = 0; f.vy = 0; f.face = e.face; f.inv = Math.max(f.inv, 0.12); f.spLock = true;
  }
  dismountRide(f, e) {
    if (f.ride !== e) return;
    const p = e.proj; f.x = clamp(e.x, LEFT, RIGHT); f.y = GROUND; f.vx = 0; f.vy = 0; f.face = e.face; f.ride = null;
    if (p?.poof) this.boom(f.x, GROUND - 110, p.poof.colors);
    f.spPoseDur = p?.recover ?? SPECIAL_RELEASE; f.spPoseT = f.spPoseDur; f.spLock = true; f.spLand = true; f.inv = Math.max(f.inv, f.spPoseDur);
  }
  vineOf(char) { const p = BY_ID[char]; return p?.specialFx === "vine" ? p.vine : null; }
  matOf(char) { const p = BY_ID[char]; return p?.specialFx === "mat" ? p.mat : null; }
  // Inna (FGDF-33 / t159u): the rival is rolled a full turn (2π) in the direction of the mat; they always finish upright.
  // Inna's 360 flip (FGDF-33), reused on rolling specials (FGDF-52): `turns` full spins, paced to finish
  // at the wall so they land upright; `hop` is a small visual bounce on the way (code-only, their y stays grounded).
  startRoll(o, dir, turns = 1, hop = 0) { o.rollDir = dir; o.rolling = true; o.rollHeld = true; o.rollA = o.rollA || 0; o.rollTurns = turns; o.rollHop = hop; o.rollLock = true; }
  advanceRoll(o, dt, tLeft) {
    const TAU = Math.PI * 2, target = (o.rollTurns || 1) * TAU, remain = target - (o.rollA || 0);
    if (!o.rolling || remain <= 1e-6) { o.rollA = 0; o.rolling = o.rollHeld = false; return; }
    o.rollA += tLeft > 0.02 ? remain * (dt / tLeft) : Math.min(remain, dt * TAU / 0.45);
    if (o.rollA >= target - 1e-6) { o.rollA = 0; o.rolling = o.rollHeld = false; }
  }
  paceRoll(o, x, dir, dt) { this.advanceRoll(o, dt, Math.abs((dir > 0 ? RIGHT : LEFT) - x) / SPECIAL_RULE.speed); }
  rushOf(char) { const p = BY_ID[char]; return p?.specialFx === "rush" ? p.rush : null; }
  specialHit(char) {   // the damage a special deals when it connects
    const p = BY_ID[char], id = p?.specialFx || char;
    return id === "projectile" ? p.projectile.dmg : id === "rush" ? p.rush.dmg : id === "vine" ? p.vine.dmg : id === "mat" ? p.mat.dmg : RIDERS[id]?.dmg ?? SPECIAL_HIT[id] ?? SPECIAL_HIT.present;
  }
  sideOf(f, target) { return target ? Math.sign(target.x - f.x) || f.face : f.face; }
  ruleEnd(dir) { return dir > 0 ? this.rightWallAt(GROUND) + 30 : LEFT - 30; }
  grounded(o) { return GROUND - this.seenY(o) < SPECIAL_RULE.clear; }
  // the first grounded enemy of `f` whose centre is inside the swept span [x0, x1] widened by `half` (nearest to x0 along dir)
  ruleVictim(f, x0, x1, half, dir) {
    let best = null, bd = Infinity;
    const lo = Math.min(x0, x1) - half - 1e-6, hi = Math.max(x0, x1) + half + 1e-6;   // polish r2: an exact touch counts on both sides (float ties broke the mirror)
    for (const o of this.fighters) {
      const ox = this.seenX(o);
      if (o.team === f.team || o.ko || ox < lo || ox > hi || !this.grounded(o)) continue;
      const d = (ox - x0) * dir; if (d < bd) { bd = d; best = o; }
    }
    return best;
  }
  // the nearest special coming at f along the floor (an ent or a fighter mid-rush): distance in px, or Infinity (the CPU's jump cue)
  incomingSpecial(f) {
    let best = Infinity;
    for (const e of this.ents) if (e.rule && e.team !== f.team && e.t < e.life && (f.x - e.x) * e.face > -40) best = Math.min(best, Math.abs(f.x - e.x));
    for (const o of this.fighters) if (o.mode?.rule && o.team !== f.team && (f.x - o.x) * o.mode.dir > -40) best = Math.min(best, Math.abs(f.x - o.x));
    return best;
  }
  // the carry: the rival is held `gap` in front of the special at x; pulses, then the last hit at the wall. true when finished.
  ruleCarry(c, x, dir, gap, dt, hit) {
    const o = c.o, S = SPECIAL_RULE;
    if (o.ko) return true;
    const wall = dir > 0 ? this.rightWallAt(GROUND) : LEFT;
    o.x = clamp(x + dir * gap, LEFT, dir > 0 ? wall : RIGHT); o.y = GROUND; o.vx = 0; o.vy = 0; o.stun = Math.max(o.stun, 0.3); o.atk = null; o.nextAttack = null;
    const at = { x: o.x - dir * 36, y: hit.y };
    if (!c.flashed) { c.flashed = true; o.spFlashT = Math.max(o.spFlashT || 0, 0.045); this.impact = Math.max(this.impact, 0.04); this.superZoomT = 0.38; this.superZoomX = o.x; this.lighting.addFlash(o.x, o.y - 120, o.team === 0 ? [120, 232, 255] : [255, 198, 92], 460, 0.32, 0.95); }
    this.juice(o, 0.1, 1);   // FGDF-42: shoved along, they jitter up/down/side to side
    if ((x + dir * gap - wall) * dir >= 0) {   // pinned at the wall: the last hit, with the knockdown
      const stop = this.time + 0.1; o.hitStopUntil = Math.max(o.hitStopUntil, stop);   // FGDF-42: a short hitstop on the rival for the big one (the caster's recovery timing is untouched)
      this.hurt(o, Math.max(1, hit.dmg - c.dealt), dir * hit.kb, hit.up, hit.stun, hit.f, true, { ...at, noPop: hit.noPop }); hit.final?.(at); return true;
    }
    if ((c.pulseT -= dt) <= 0 && (c.n || 0) < (hit.maxPulses ?? Infinity)) {   // FGDF-45: a special can set its own beat (pulseGap) and pulse count (maxPulses)
      c.pulseT = hit.pulseGap ?? S.pulse;
      const d = Math.min(Math.max(1, Math.round(hit.dmg * S.pulseShare)), Math.floor(hit.dmg * S.pulseCap) - c.dealt);
      if (d > 0 && this.hurt(o, d, 0, 0, 0.45, hit.f, false, at)) { c.dealt += d; c.n = (c.n || 0) + 1; hit.pulse?.(at); this.shake = Math.max(this.shake, 3); }
    }
    return false;
  }
  // a low traveller ent: look = { kind, y (absolute), r, half, hitDmg, kb, up, stun, tick, onHit, onEnd, ...draw fields }
  spawnRuleEnt(f, look, dir, x0) {
    const S = SPECIAL_RULE, half = look.half ?? (look.r || 50) * 0.7 + 48;
    return this.spawn(Object.assign({ team: f.team, owner: f, x: x0, face: dir, vx: dir * S.speed, vy: 0, life: 12, rot: 0, hold: 0 }, look, { rule: true, dmg: 0,
      update: (e, dt) => {
        look.tick?.(e, dt);
        e.vx = dir * S.speed;
        const hit = { f, dmg: look.hitDmg, kb: look.kb, up: look.up, stun: look.stun, y: look.hitY != null ? GROUND - look.hitY : e.y, pulseGap: look.pulseGap, maxPulses: look.maxPulses, noPop: !!(look.pop || look.hitPop || look.quiet),   // FGDF-41: themed callout only, no generic POW
          pulse: (at) => { this.parts.push({ type: "pburst", x: at.x, y: at.y + rand(-20, 20), t: 0, life: 0.15, big: false, dir, cover: 0 }); look.onPulse?.(e, at); },
          final: (at) => { if (look.pop) this.pops.push({ text: look.pop, x: look.popX ?? clamp((at || e).x, LEFT + 200, RIGHT - 200), y: (at || e).y - (look.popUp || 80), t: 0, color: look.popColor || "#e8364a", big: true }); look.onHit?.(e, e.carry.o); } };
        const hh = e.half ?? half;   // (Slavic's golf ball grows: its hit span grows with it)
        if (e.carry) { if (this.ruleCarry(e.carry, e.x + e.vx * dt, dir, hh, dt, hit)) e.life = 0; return; }   // pushing the rival along
        const o = this.ruleVictim(f, e.x, e.x + dir * S.speed * dt, hh, dir);
        const q = e.carry ? null : this.ruleFoeEnt(f.team, e.x, e.x + dir * S.speed * dt, hh, dir);
        if (q && q !== o?.ride && (!e.clashed || !q.clashed)) this.entEntClash(e, q);   // projectile vs projectile / ride, ride vs ride: head-on
        if (o?.mode?.rule && o.mode.dir === -dir && (!e.clashed || !o.mode.clashed)) this.entClash(e, o);
        if (o?.ride?.rule && o.ride !== e && o.ride.face === -dir && o.ride.t < o.ride.life && (!e.clashed || !o.ride.clashed)) this.entEntClash(e, o.ride);   // two ridden specials head-on
        if (e.clashed) {   // spent by a clash: travels on to its normal end, never catches anyone
          if ((e.x - this.ruleEnd(dir)) * dir >= 0) { e.life = 0; look.onEnd?.(e); }
          return;
        }
        if (!q && o && !o.mode?.rule && !o.ride && this.specialBusy(o)) {   // the rival's own special is still out: pass through, never grab a caster mid-special
          if ((e.x - this.ruleEnd(dir)) * dir >= 0) { e.life = 0; look.onEnd?.(e); }
          return;
        }
        if (o && o.inv > 0 && e.hold < S.holdMax) { e.vx = 0; e.hold += dt; return; }   // waits on an invulnerable rival
        if (o) { e.carry = { o, dealt: 0, pulseT: 0 }; look.onCatch?.(e, o); if (this.ruleCarry(e.carry, e.x, dir, hh, 0, hit)) e.life = 0; return; }
        if ((e.x - this.ruleEnd(dir)) * dir >= 0) { e.life = 0; look.onEnd?.(e); }
      } }));
  }
  spawnProjectile(f, p, target = this.nearestEnemy(f), crashDir = 0) {
    const dir = crashDir || this.sideOf(f, target); f.face = dir;
    if (p.tower && !crashDir) return this.towerRelease(f, p, dir);   // FGDF-56: the tower topples first; its crash calls back here with crashDir for the brick wave
    if (p.summon) return this.spawnSummon(f, p, dir);
    const splat = (o, n) => { const cl = p.paint.colors; for (let i = 0; i < n; i++) this.parts.push({ type: "crumb", x: o.x + rand(-40, 40), y: o.y - rand(60, 220), vx: rand(-380, 380), vy: rand(-520, -60), t: 0, life: rand(0.4, 0.8), r: rand(6, 12), c: cl[i % cl.length] }); };
    const k0 = p.grow ? p.grow.from : 1;
    // FGDF-41: themed impact text on the signature beat (slam / splat / boom / last hit), never a launch shout + generic POW
    const signed = !!(p.paint || p.explode || p.slam || p.cork || p.tower);
    const ch = p.chord ? this.chordHooks(f, p, dir) : p.deliver ? this.deliverHooks(f, p, dir) : p.prompt ? this.promptHooks(f, p, dir) : null;   // FGDF-45: Grandma KB's Power Chord; FGDF-46: Grandpa's Special Delivery
    if (p.deliver) this.pops.push({ text: p.pop, x: clamp(f.x, LEFT + 200, RIGHT - 200), y: GROUND - 340, t: 0, color: p.popColor, big: true });   // he points and shouts ПОЕХАЛИ! once
    if (p.cork) this.corkFire(f, p, dir);   // FGDF-53: the blunderbuss goes off (callout, smoke, recoil, the cap flies)
    return this.spawnRuleEnt(f, { kind: "projectile", proj: p, sheet: p.sheet, y: GROUND - p.y * k0, r: p.r * k0, k: k0, half: p.half ?? (p.grow ? p.r * k0 * 0.7 + 48 : p.cork?.bullet ? p.cork.bullet.reach : undefined), hitDmg: p.dmg, kb: p.kb, up: p.up, stun: p.stun,
      hitY: p.hitY, maxPulses: p.chord ? p.chord.pulses : undefined, get pulseGap() { return ch?.gap; }, onPulse: ch?.pulse,
      pop: signed || p.deliver ? null : p.pop, quiet: !!p.deliver, hitPop: p.hitPop || (signed ? p.pop : null), popColor: p.popColor, popX: p.popX, popUp: p.popUp,
      tick: (e, dt) => { ch?.tick(e); if (p.ride) this.rideFollow(f, e); if (p.cork) this.corkTick(e, p); if (p.tower) this.waveTick(e, p, dir, dt);
        if (p.roll && e.carry) this.paceRoll(e.carry.o, e.x + dir * SPECIAL_RULE.speed * (dt || 0) + dir * (e.half ?? 76), dir, dt || 0);
        if (p.spiky && e.carry) e.carry.o.spikeT = Math.max(e.carry.o.spikeT || 0, p.spiky.t);   // Bella: the spikes stay in all through the carry
   // a spiked ball (Gracie) drops from her hand and slams the floor once: dust both ways and a little shake
        if (p.slam && !e.slammed && e.t >= p.slam.t) { e.slammed = true; this.shake = Math.max(this.shake, 5); this.dust(e.x - 30, GROUND - 6, -1, 4); this.dust(e.x + 30, GROUND - 6, 1, 4);
          if (p.pop) this.pops.push({ text: p.pop, x: clamp(e.x, LEFT + 200, RIGHT - 200), y: e.y - 200, t: 0, color: p.popColor || "#ff5a4e", big: true }); }
        if (p.grow) { const k = Math.min(1, p.grow.from + (1 - p.grow.from) * e.t / p.grow.t); e.k = k; e.y = GROUND - p.y * k; e.r = p.r * k; e.half = p.r * k * 0.7 + 48; }   // Slavic: the golf ball grows to log size as it rolls
        if (p.paint && e.carry) { const o = e.carry.o; o.paintT = Math.max(o.paintT || 0, p.paint.t); if (Math.random() < 0.3) splat(o, 2); }   // Abby: dripping all through the carry
      },
      onCatch: (e, o) => { if (p.stink) this.stinkCloud(o, p, 0.8);   // t197u: the diaper bursts on contact
        ch?.catch(e, o); if (p.cork?.bullet) this.bulletPunch(e, o, p, dir); if (p.roll) this.startRoll(o, dir, p.roll.turns, p.roll.hop); if (p.spiky) { o.spikeT = p.spiky.t; o.spikeAge = 0; } if (p.explode) this.pops.push({ text: "HSSSS...", x: clamp(o.x, LEFT + 160, RIGHT - 160), y: o.y - 280, t: 0, color: "#ff8a1f", small: true }); if (p.paint) { o.paintT = p.paint.t; splat(o, 10); this.pops.push({ text: p.hitPop || "SPLAT!", x: o.x, y: o.y - 300, t: 0, color: p.popColor || "#fb34ad", big: true }); } },
      onHit: (e, o) => {
        ch?.hit(e, o);
        if (p.roll && o) { this.advanceRoll(o, 1, 0); o.rollHeld = false; }   // FGDF-52: snap the flip so they land upright
        if (p.spiky && o) o.spikeT = p.spiky.t + 0.7;   // the knockdown tumble first, then a full second of hopping with the spikes in
        if (p.stink && o) { this.stinkCloud(o, p, 1.1); this.stink(o, p.stink.t + p.stun); this.shake = Math.max(this.shake, 9); }   // t197u: the BLOWOUT at the wall: big cloud, reversed controls (the stun first, then ~2 s of stumbling)

        if (p.explode) {   // Ares's block buddy: KA-BOOM at the wall
          for (let k = 0; k < 2; k++) this.boom(e.x + rand(-20, 20), e.y - 30 - k * 40, p.boom);
          for (let k = 0; k < 4; k++) this.after(k * 0.05, () => this.parts.push({ type: "pburst", x: e.x + rand(-40, 40), y: e.y - rand(0, 90), t: 0, life: 0.18, big: true, dir: e.face, cover: 0 }));
          for (let k = 0; k < 3; k++) this.parts.push({ type: "smoke", x: e.x + rand(-40, 40), y: e.y - rand(0, 80), t: 0, life: 0.6 });
          this.shake = Math.max(this.shake, 14); this.pops.push({ text: p.hitPop || "KA-BOOM!", x: clamp(e.x, LEFT + 220, RIGHT - 220), y: e.y - 260, t: 0, color: p.popColor || "#ff8a1f", big: true });
        }
        if (p.paint && o) { o.paintT = p.paint.t; splat(o, 18); this.boom(e.x, e.y, p.paint.colors); }   // the big SPLAT at the wall: painted for p.paint.t s
        if (p.breakAway) {   // the log breaks away: bounces back up and fades, wood chips fly
          this.spawn({ kind: "fxbounce", team: f.team, owner: f, proj: p, sheet: p.sheet, x: e.x, y: e.y, k: e.k, face: -e.face, vx: -e.face * 320, vy: -760, grav: 2600, life: 0.7, dmg: 0 });
          this.boom(e.x, e.y + 10, p.boom || ["#6b3f1f", "#a0703c", "#e8d3a0", "#ffffff"]);
        }
      },
      onEnd: (e) => { this.parts.push({ type: "smoke", x: e.x, y: e.y, t: 0, life: 0.4 }); if (p.poofOff) this.boom(e.x, e.y - 50, p.poof.colors);   // Elizabeth's rodeo: the pair poofs off
 if (p.explode) { this.boom(e.x, e.y - 30, p.boom); this.shake = Math.max(this.shake, 6); } } }, dir, clamp(f.x + dir * p.spawnX, LEFT - 40, RIGHT + 40));
  }

  // Ares's Brick Tower Topple (FGDF-56). The tower ent: build (bricks snap in, sparkles, a counter) during the wind-up -> wobble -> topple toward the rival -> crash, which
  // sends the low brick wave (spawnProjectile with crashDir) along the floor at the shared speed. Ares is locked in his shove pose from the release until the crash.
  towerStart(f, p, dir) {
    const T = p.tower, x = clamp(f.x + dir * p.spawnX, LEFT + 50, RIGHT - 50), rows = [];
    for (let i = 0; i < T.rows; i++) rows.push({ c: T.colors[(i * 5 + (i >> 1)) % T.colors.length], c2: T.colors[(i * 3 + 2) % T.colors.length], seam: ((i * 37) % 3 - 1) * 12 + (i % 2 ? 9 : -9), at: -1 });
    const e = this.spawn({ kind: "tower", team: f.team, owner: f, proj: p, x, y: GROUND, face: dir, vx: 0, vy: 0, life: 40, dmg: 0, rows, n: 0, phase: "build", pt: 0, ang: 0, pose: 4, bump: 0, dir, startX: f.x, jump: null,
      update: (e, dt) => this.towerTick(e, f, p, dir, dt) });
    f.towerE = e; return e;
  }
  towerRelease(f, p, dir) { const e = f.towerE; f.spLock = true; if (!e) return this.spawnProjectile(f, p, null, dir); if (e.phase === "build") { e.phase = "wobble"; e.pt = 0; e.pose = 4; } return e; }
  towerSnap(e) {
    const T = e.proj.tower; e.bump = 1;
    if (this.parts.length < 230) this.parts.push({ type: "twinkle", x: e.x + rand(-T.w / 2, T.w / 2), y: GROUND - e.n * T.rowH - rand(2, 14), vx: rand(-60, 60), vy: rand(-140, -30), g: 200, t: 0, life: rand(0.35, 0.6), r: rand(5, 9), ph: rand(0, 6), c: ["#ffe066", "#ffffff", "#8fe3ff", "#ff9ad5"][(Math.random() * 4) | 0] });
  }
  towerTick(e, f, p, dir, dt) {
    const T = p.tower; dir = e.dir; e.pt += dt; e.bump = Math.max(0, e.bump - dt * 6);
    if (f.ko) { e.life = 0; f.towerE = null; f.y = GROUND; f.x = e.jump ? e.jump.tx : e.startX; this.towerDebris(e, dir, p, 12, 300); return; }
    f.vx = 0; f.face = dir; f.vy = 0;
    if (e.phase !== "build") { f.spLock = true; f.spPoseDur = 9; f.spPoseT = Math.max(f.spPoseT, 0.1); }
    f.inv = Math.max(f.inv, 0.25);
    this.towerRide(e, f, T, dir, dt);
    if (e.phase === "build") {
      const want = Math.min(T.rows, Math.floor(T.rows * Math.pow(Math.min(1, e.t / T.build), 1.15)));
      while (e.n < want) { e.rows[e.n].at = e.t; e.n++; this.towerSnap(e); }
    } else if (e.phase === "wobble") {
      e.ang = dir * (0.01 + 0.07 * e.pt / T.wobble) * Math.sin(e.pt * 26); this.shake = Math.max(this.shake, 2 + 3 * e.pt / T.wobble);
      if (Math.random() < 0.25) this.parts.push({ type: "brick", x: e.x + rand(-30, 30), y: GROUND - rand(200, 700), vx: rand(-120, 120), vy: rand(-200, 0), t: 0, life: 0.9, w: rand(20, 30), rot: rand(0, 6), spin: rand(-9, 9), bounce: 0.45, g: 2200, c: T.colors[(Math.random() * T.colors.length) | 0] });
      if (e.pt >= T.wobble) {
        e.phase = "topple"; e.pt = 0; e.pose = 6;
        const foe = this.enemies(f).sort((a, b) => Math.abs(a.x - e.x) - Math.abs(b.x - e.x))[0];   // a rival who ran past the tower while it was going up: it falls the way HE is now (the rule: always reaches / carries)
        if (foe && Math.abs(foe.x - e.x) > 30 && Math.sign(foe.x - e.x) !== e.dir) { e.dir = Math.sign(foe.x - e.x); e.face = e.dir; dir = e.dir; }
      }
    } else if (e.phase === "topple") {
      const k = Math.min(1, e.pt / T.topple); e.ang = dir * (0.08 + (Math.PI / 2 - 0.08) * k * k);
      if (k >= 1) this.towerCrash(e, f, p, dir);
    }
  }
  // FGDF-56 (t188u): Ares STANDS on top of the tower and rises with every row that snaps in (a little hop on each snap); when it wobbles he jumps clear (backward,
  // away from the rival) and lands back on the floor where he started, just as it crashes. His hit position never matters (he is invulnerable up there).
  towerRide(e, f, T, dir, dt) {
    const H = e.n * T.rowH, tipX = e.x + Math.sin(e.ang) * H, tipY = GROUND - Math.cos(e.ang) * H - e.bump * 7;
    if (!e.jump && e.phase !== "build" && e.pt >= T.jumpAt) { e.jump = { t: 0, sx: f.x, sy: f.y, tx: clamp(e.startX, LEFT + 40, RIGHT - 40) }; e.pose = 6; }
    if (e.jump) {
      const j = e.jump, D = Math.max(0.2, T.wobble - T.jumpAt + T.topple); j.t += dt; const k = Math.min(1, j.t / D), ease = k * k;
      f.y = j.sy + (GROUND - j.sy) * ease - 90 * Math.sin(Math.PI * Math.min(1, k * 1.5)) * (1 - k); f.x = j.sx + (j.tx - j.sx) * k;
    } else { const k = Math.min(1, e.t / 0.2); f.x = e.startX + (tipX - e.startX) * k; f.y = tipY; }
    f.y = Math.min(GROUND, f.y);
  }
  towerDebris(e, dir, p, n, reach) {
    const T = p.tower;
    for (let i = 0; i < n; i++) this.parts.push({ type: "brick", x: e.x + dir * rand(30, reach), y: GROUND - rand(10, 70), vx: dir * rand(80, 520) + rand(-120, 120), vy: -rand(300, 900), t: 0, life: rand(1.0, 1.6), w: rand(24, 42), rot: rand(0, 6), spin: rand(-12, 12), bounce: 0.5, g: 2200, c: T.colors[i % T.colors.length] });
  }
  towerCrash(e, f, p, dir) {
    const T = p.tower; e.phase = "done"; e.life = 0; f.towerE = null; this.shake = Math.max(this.shake, 18);
    f.x = e.jump ? e.jump.tx : f.x; f.y = GROUND; f.vy = 0;   // he is back on the floor, where he started
    this.towerDebris(e, dir, p, T.debris, 700); this.boom(e.x + dir * 150, GROUND - 30, p.boom);
    for (let k = 0; k < 5; k++) this.dust(e.x + dir * (60 + k * 110), GROUND - 6, dir, 3);
    for (let k = 0; k < 3; k++) this.after(k * 0.05, () => this.parts.push({ type: "pburst", x: e.x + dir * rand(60, 360), y: GROUND - rand(10, 90), t: 0, life: 0.18, big: k === 2, dir, cover: 0 }));
    this.pops.push({ text: p.pop, x: clamp(e.x + dir * 220, LEFT + 220, RIGHT - 220), y: GROUND - 420, t: 0, color: p.popColor, big: true });
    f.spPoseDur = p.recover; f.spPoseT = p.recover; f.spLock = true; f.spRow = { row: p.row, seq: p.landSeq };
    const lx = f.x; f.x = e.x - dir * p.spawnX; this.spawnProjectile(f, p, null, dir); f.x = lx; f.face = dir;   // the wave starts at the tower's foot, he stays where he landed
  }
  waveTick(e, p, dir, dt) {
    e.dustT = (e.dustT || 0) - (dt || 0);
    if (e.dustT <= 0) { e.dustT = 0.09; this.dust(e.x - dir * rand(0, 120), GROUND - 6, -dir, 1);
      if (Math.random() < 0.35 && this.parts.length < 230) this.parts.push({ type: "brick", x: e.x - dir * rand(0, 140), y: GROUND - 30, vx: -dir * rand(40, 200), vy: -rand(300, 600), t: 0, life: 0.8, w: rand(18, 26), rot: rand(0, 6), spin: rand(-9, 9), bounce: 0.45, g: 2200, c: p.tower.colors[(Math.random() * p.tower.colors.length) | 0] }); }
  }
  drawBrick(c, x, y, w, h, col) {   // one chunky toy brick with two studs on top (x,y = top-left)
    c.fillStyle = "#1d1a26"; c.fillRect(x - 2, y - 2, w + 4, h + 4); c.fillStyle = col; c.fillRect(x, y, w, h);
    c.fillStyle = "rgba(255,255,255,.38)"; c.fillRect(x, y, w, 4); c.fillStyle = "rgba(0,0,0,.28)"; c.fillRect(x, y + h - 4, w, 4);
    const sw = Math.max(8, Math.min(14, w * 0.28)); for (const q of [0.28, 0.72]) { const sx = Math.round(x + w * q - sw / 2); c.fillStyle = "#1d1a26"; c.fillRect(sx - 2, y - 8, sw + 4, 8); c.fillStyle = col; c.fillRect(sx, y - 6, sw, 6); c.fillStyle = "rgba(255,255,255,.4)"; c.fillRect(sx, y - 6, sw, 2); }
  }
  drawTower(e) {
    const c = this.ctx, T = e.proj.tower, d = e.face, w = T.w, h = T.rowH;
    c.save(); c.translate(Math.round(e.x), GROUND); c.rotate(e.ang);
    for (let i = 0; i < e.n; i++) {
      const r = e.rows[i], k = Math.min(1, (e.t - r.at) / 0.07), x = -w / 2 - (1 - k) * d * 26, y = -(i + 1) * h - (1 - k) * 60, seam = Math.max(-w / 2 + 14, Math.min(w / 2 - 14, r.seam));
      this.drawBrick(c, Math.round(x), Math.round(y), Math.round(w / 2 + seam), h, r.c); this.drawBrick(c, Math.round(x + w / 2 + seam), Math.round(y), Math.round(w / 2 - seam), h, r.c2);
    }
    c.restore();
    if (e.phase === "build" || (e.phase === "wobble" && e.pt < 0.3)) {   // the build counter rides on top of the tower
      const ty = Math.max(70, GROUND - e.n * h - 70), k = 1 + 0.3 * e.bump; c.save(); c.translate(Math.round(e.x - d * 110), Math.round(ty + 40)); c.scale(k, k);
      c.fillStyle = "#1d1a26"; c.fillRect(-58, -22, 116, 44); c.fillStyle = "#2a2f5a"; c.fillRect(-54, -18, 108, 36); c.fillStyle = "#ffe066"; c.font = "bold 30px monospace"; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText("x" + e.n * 2, 0, 2); c.restore();
    }
  }
  drawBrickWave(e) {
    const c = this.ctx, W = e.proj.wave, d = e.face, cols = e.proj.tower.colors;
    for (let i = W.bricks - 1; i >= 0; i--) {
      const x = e.x + d * (46 - i * 17 - (i % 3) * 5), lift = W.amp * Math.abs(Math.sin(e.t * 8.5 + i * 1.15)) * (i < 3 ? 0.7 : 1), sz = i < 3 ? 1.2 : 1;
      c.fillStyle = "rgba(0,0,0,.25)"; c.beginPath(); c.ellipse(Math.round(x), GROUND - 3, 20 * sz * (1 - lift / 120), 6, 0, 0, 7); c.fill();
      c.save(); c.translate(Math.round(x), Math.round(GROUND - 14 * sz - lift)); c.rotate(Math.sin(e.t * 7 + i) * 0.45 * d); this.drawBrick(c, -19 * sz, -12 * sz, 38 * sz, 24 * sz, cols[i % cols.length]); c.restore();
    }
  }
  drawBrickPart(c, p, k) {
    c.save(); c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1; c.translate(Math.round(p.x), Math.round(p.y)); c.rotate(p.rot); this.drawBrick(c, -p.w / 2, -9, p.w, 18, p.c); c.restore();
  }

  // Paul's Blunderbuss Blam (FGDF-53). The cork is shot from the muzzle, drops to the floor and then bounces low along it (a code-only bounce:
  // its hit position stays the rule's grounded line), spinning as it rolls. The recoil slides Paul back (away from the rival, inside the arena).
  corkLift(e) {
    const C = e.proj.cork, t0 = Math.sqrt(2 * C.drop / C.g);
    if (e.t < t0) return C.drop - 0.5 * C.g * e.t * e.t;
    const tau = e.t - t0, A = C.amp * (0.62 + 0.38 * Math.exp(-tau * 1.1)), u = (tau / C.per) % 1;
    return A * 4 * u * (1 - u);
  }
  corkLandings(e) { const C = e.proj.cork, t0 = Math.sqrt(2 * C.drop / C.g); return e.t < t0 ? 0 : 1 + Math.floor((e.t - t0) / C.per); }
  corkTick(e, p) {
    if (e.sx === undefined) e.sx = e.x;
    const B = p.cork.bullet;
    if (B) {   // FGDF-53 (t191u): a mean little bullet flies straight and low; when a rival is close its boxing glove springs out of the nose on a coil
      const foes = this.enemies(e.owner).map((o) => (o.x - e.x) * e.face).filter((d) => d > -30), d = foes.length ? Math.min(...foes) : 1e9;
      e.glove = e.carry ? 1 : Math.max(0, Math.min(1, (B.near - d) / (B.near - B.reach)));
      if (e.punchT !== undefined) e.punchT += 1 / 60;
      e.trailT = (e.trailT || 0) - 1 / 60; if (e.trailT <= 0 && e.t > 0.25) { e.trailT = 0.07; this.dust(e.x - e.face * 85, GROUND - 6, -e.face, 1); }
      return;
    }
    const n = this.corkLandings(e);
    if (n > (e.lands || 0)) { e.lands = n; this.dust(e.x, GROUND - 6, -e.face, 3); this.shake = Math.max(this.shake, 2.5); }
  }
  // the glove lands: THIS is the hit (the carry and the 16 damage start here) and the callout
  bulletPunch(e, o, p, dir) {
    const B = p.cork.bullet; e.punchT = 0; this.shake = Math.max(this.shake, 16);
    const at = { x: o.x - dir * 30, y: GROUND - 110 };
    this.boom(at.x, at.y, p.cork.boom);
    for (let k = 0; k < 3; k++) this.after(k * 0.04, () => this.parts.push({ type: "pburst", x: at.x + rand(-26, 26), y: at.y + rand(-30, 30), t: 0, life: 0.2, big: k === 2, dir, cover: 0 }));
    this.dust(o.x, GROUND - 6, -dir, 4);
    this.pops.push({ text: p.pop, x: clamp(o.x - dir * 90, LEFT + 220, RIGHT - 220), y: GROUND - 400, t: 0, color: p.popColor, big: true });
  }
  drawCuteFace(c, nose, K) {   // big sparkly happy eyes, rosy cheeks, a big open smile
    for (const ex of [nose - 64, nose - 24]) {
      c.fillStyle = K; c.beginPath(); c.ellipse(ex, -8, 17, 21, 0, 0, 7); c.fill();
      c.fillStyle = "#fff"; c.beginPath(); c.ellipse(ex, -8, 14, 18, 0, 0, 7); c.fill();
      c.fillStyle = "#2f7fe0"; c.beginPath(); c.ellipse(ex + 3, -5, 9, 12, 0, 0, 7); c.fill();
      c.fillStyle = K; c.beginPath(); c.ellipse(ex + 4, -4, 5, 8, 0, 0, 7); c.fill();
      c.fillStyle = "#fff"; c.beginPath(); c.arc(ex + 7, -11, 4.5, 0, 7); c.fill(); c.beginPath(); c.arc(ex - 1, 1, 2.4, 0, 7); c.fill();
    }
    c.fillStyle = "rgba(255,110,140,.75)"; for (const bx of [nose - 84, nose - 4]) { c.beginPath(); c.ellipse(bx, 12, 9, 5.5, 0, 0, 7); c.fill(); }
    c.fillStyle = K; c.beginPath(); c.moveTo(nose - 62, 12); c.quadraticCurveTo(nose - 44, 40, nose - 26, 12); c.closePath(); c.fill();
    c.fillStyle = "#8a1d2b"; c.beginPath(); c.moveTo(nose - 58, 15); c.quadraticCurveTo(nose - 44, 36, nose - 30, 15); c.closePath(); c.fill();
    c.fillStyle = "#ff7d8f"; c.beginPath(); c.ellipse(nose - 44, 27, 9, 5, 0, 0, 7); c.fill();
    c.fillStyle = "#fff"; c.fillRect(nose - 58, 14, 28, 5);
  }
  drawUppercutArm(c, e, B, ext, pt, K) {   // a muscly arm pops out of the bullet's nose and throws an UPPERCUT at the hit
    if (ext <= 0.02) return;
    const skin = "#f6b98a", skinD = "#d98d5c", grow = Math.min(1, ext / 0.55);
    const u = pt >= 0 ? Math.min(1, pt / 0.16) : 0, sw = u * u * (3 - 2 * u);   // 0 = fist cocked low, 1 = fist up
    const sx = B.nose - 6, sy = 12;
    const reach = (B.reach - B.nose) * 0.5;            // the fist's far edge stays inside the contact reach (98)
    const ex = sx + (18 + reach * 0.55) * grow, ey = 26 - 6 * grow;
    const fx = sx + (24 + reach * 0.85) * grow, fy = 14 - sw * 78 * grow;
    const limb = (x1, y1, x2, y2, w, col) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = "round"; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); };
    // upper arm + forearm, dark outline then skin
    limb(sx, sy, ex, ey, 30, K); limb(ex, ey, fx, fy, 24, K);
    limb(sx, sy, ex, ey, 22, skin); limb(ex, ey, fx, fy, 16, skin);
    // biceps bulge on the upper arm
    const bx = (sx + ex) / 2 - 2, by = (sy + ey) / 2 - 13;
    c.fillStyle = K; c.beginPath(); c.ellipse(bx, by, 17, 13, -0.3, 0, 7); c.fill(); c.fillStyle = skin; c.beginPath(); c.ellipse(bx, by, 14, 10, -0.3, 0, 7); c.fill();
    c.fillStyle = skinD; c.beginPath(); c.ellipse(bx + 3, by + 4, 8, 4, -0.3, 0, 7); c.fill();
    // fist
    c.fillStyle = K; c.beginPath(); c.arc(fx, fy, 17, 0, 7); c.fill(); c.fillStyle = skin; c.beginPath(); c.arc(fx, fy, 13.5, 0, 7); c.fill();
    c.strokeStyle = skinD; c.lineWidth = 2.5; for (const k of [-6, 0, 6]) { c.beginPath(); c.moveTo(fx + k, fy - 9); c.lineTo(fx + k, fy - 2); c.stroke(); }
    c.fillStyle = skinD; c.beginPath(); c.ellipse(fx - 9, fy + 5, 5, 6, 0.4, 0, 7); c.fill();   // thumb
    if (sw > 0.5) {   // little motion streaks under the rising fist
      c.strokeStyle = "rgba(255,255,255,.85)"; c.lineWidth = 3; for (const dx of [-14, 0, 14]) { c.beginPath(); c.moveTo(fx + dx, fy + 24); c.lineTo(fx + dx, fy + 40); c.stroke(); }
    }
  }
  // t194u: the cute bullet + muscly uppercut arm as real pixel-art frames (fx/paul_bullet: 0-2 + 7 flight, 3 arm sprouting, 4 arm out and cocked, 5 uppercut swing, 6 uppercut peak)
  bulletFrame(e) {
    const g = e.glove || 0, pt = e.punchT ?? -1;
    if (pt >= 0) return pt < 0.09 ? 5 : 6;
    if (g < 0.04) return [0, 1, 2, 0, 7, 2][Math.floor(e.t * 10) % 6];
    return g < 0.5 ? 3 : 4;
  }
  drawBulletSprite(e, sh, at) {
    const c = this.ctx, lift = this.corkLift(e), s = (at ? fighterScale(at) : FIGHT_SCALE);
    c.save(); c.fillStyle = "rgba(0,0,0,.3)"; c.beginPath(); c.ellipse(Math.round(e.x), GROUND - 4, 62 * (1 - Math.min(0.35, lift / 200)), 8, 0, 0, 7); c.fill(); c.restore();
    c.save(); c.translate(Math.round(e.x), Math.round(e.y - lift + Math.sin(e.t * 22) * 1.5)); drawFxFrame(c, sh, this.bulletFrame(e), e.face, s); c.restore();
  }
  drawBullet(e) {   // an original angry black bullet (not any existing character): rounded nose, glossy back, flame stub, big furious eyes, fangs, a boxing glove on a spring
    const c = this.ctx, B = e.proj.cork.bullet, lift = this.corkLift(e), K = "#0d0b14";
    const g = e.glove || 0, pt = e.punchT ?? -1, over = pt >= 0 && pt < 0.2 ? Math.sin(pt / 0.2 * Math.PI) * 0.1 : 0, ext = Math.min(1.12, g < 1 ? 1 - Math.pow(1 - g, 2.2) * 1 : 1 + over);
    c.save(); c.fillStyle = "rgba(0,0,0,.3)"; c.beginPath(); c.ellipse(Math.round(e.x), GROUND - 4, 70 * (1 - Math.min(0.35, lift / 200)), 9, 0, 0, 7); c.fill(); c.restore();
    c.save(); c.translate(Math.round(e.x), Math.round(e.y - lift)); c.scale(e.face, 1);
    const back = B.back, nose = B.nose, h = B.h / 2, bob = Math.sin(e.t * 22) * 1.5; c.translate(0, bob);
    const cute = !!B.cute;   // t192u: cute happy bullet (sunny yellow, big sparkly eyes, big smile) + a muscly-arm UPPERCUT
    // exhaust flame stub
    const fl = 16 + 10 * Math.abs(Math.sin(e.t * 40)); c.fillStyle = K; c.beginPath(); c.moveTo(back - 4, -16); c.lineTo(back - fl - 8, 0); c.lineTo(back - 4, 16); c.fill();
    c.fillStyle = "#ff8a1f"; c.beginPath(); c.moveTo(back - 4, -11); c.lineTo(back - fl - 2, 0); c.lineTo(back - 4, 11); c.fill(); c.fillStyle = "#ffe066"; c.beginPath(); c.moveTo(back - 4, -5); c.lineTo(back - fl * 0.55, 0); c.lineTo(back - 4, 5); c.fill();
    // body
    const body = () => { c.beginPath(); c.moveTo(back, -h); c.lineTo(nose - 44, -h); c.quadraticCurveTo(nose, -h, nose, 0); c.quadraticCurveTo(nose, h, nose - 44, h); c.lineTo(back, h); c.closePath(); };
    body(); c.lineWidth = 8; c.strokeStyle = K; c.stroke(); c.fillStyle = cute ? "#ffcf2e" : "#1c1b27"; c.fill();
    c.save(); body(); c.clip(); if (cute) { c.fillStyle = "#fff1a0"; c.fillRect(back, -h + 5, nose - back, 10); c.fillStyle = "#ffffff"; c.fillRect(back + 12, -h + 7, 44, 4); c.fillStyle = "rgba(214,120,0,.35)"; c.fillRect(back, h - 13, nose - back, 13); } else { c.fillStyle = "#3b3b58"; c.fillRect(back, -h + 5, nose - back, 9); c.fillStyle = "#585879"; c.fillRect(back + 10, -h + 6, 60, 4); c.fillStyle = "rgba(0,0,0,.35)"; c.fillRect(back, h - 12, nose - back, 12); } c.restore();
    // rear band
    c.fillStyle = K; c.fillRect(back - 2, -h - 4, 22, B.h + 8); c.fillStyle = "#a9a9bd"; c.fillRect(back + 1, -h - 1, 16, B.h + 2); c.fillStyle = "#d9d9e8"; c.fillRect(back + 2, -h, 5, B.h);
    if (cute) this.drawCuteFace(c, nose, K);
    else {
    // angry eyes: white ovals, slanted heavy brows, small hot-red pupils looking at the rival
    for (const ex of [nose - 62, nose - 26]) {
      c.fillStyle = K; c.beginPath(); c.ellipse(ex, -6, 15, 19, 0, 0, 7); c.fill(); c.fillStyle = "#fff"; c.beginPath(); c.ellipse(ex, -6, 12, 16, 0, 0, 7); c.fill();
      c.fillStyle = "#d2182b"; c.beginPath(); c.arc(ex + 5, -4, 6, 0, 7); c.fill(); c.fillStyle = K; c.beginPath(); c.arc(ex + 6, -4, 3, 0, 7); c.fill();
    }
    c.fillStyle = K;
    c.beginPath(); c.moveTo(nose - 82, -34); c.lineTo(nose - 48, -18); c.lineTo(nose - 48, -28); c.lineTo(nose - 82, -42); c.closePath(); c.fill();   // left brow slants down toward the middle
    c.beginPath(); c.moveTo(nose - 8, -34); c.lineTo(nose - 42, -18); c.lineTo(nose - 42, -28); c.lineTo(nose - 8, -42); c.closePath(); c.fill();   // right brow slants down toward the middle
    // scowl with fangs
    c.strokeStyle = K; c.lineWidth = 6; c.lineCap = "round"; c.beginPath(); c.moveTo(nose - 80, 24); c.quadraticCurveTo(nose - 44, 8, nose - 8, 24); c.stroke();
    c.fillStyle = "#fff"; for (const fx2 of [nose - 68, nose - 22]) { c.strokeStyle = K; c.lineWidth = 3; c.beginPath(); c.moveTo(fx2 - 7, 17); c.lineTo(fx2 + 7, 17); c.lineTo(fx2, 31); c.closePath(); c.fill(); c.stroke(); }
    }
    // the glove springs out of the nose on a coil  (t192u: the muscly arm instead, for the cute bullet)
    if (B.uppercut) this.drawUppercutArm(c, e, B, ext, pt, K);
    else if (ext > 0.02) {
      const gr0 = B.glove / 2, x0 = nose - 2, len = (B.reach - gr0 - gr0 * 0.55) - x0, x1 = x0 + len * ext, gy = -2;
      c.strokeStyle = K; c.lineWidth = 9; c.lineJoin = "round"; c.beginPath(); c.moveTo(x0, gy); const n = 6; for (let i = 1; i <= n; i++) c.lineTo(x0 + (x1 - x0) * i / n, gy + (i % 2 ? -11 : 11) * Math.min(1, ext)); c.stroke();
      c.strokeStyle = "#d4d4e2"; c.lineWidth = 4; c.stroke();
      const gr = gr0, gx = x1 + gr * 0.55; c.save(); c.translate(gx, gy); c.scale(1 + over * 1.2, 1 + over * 0.6);
      c.fillStyle = K; c.beginPath(); c.arc(0, 0, gr + 4, 0, 7); c.fill(); c.fillStyle = "#e8352b"; c.beginPath(); c.arc(0, 0, gr, 0, 7); c.fill(); c.fillStyle = "#ff6a5e"; c.beginPath(); c.arc(4, -gr * 0.35, gr * 0.42, 0, 7); c.fill();
      c.fillStyle = K; c.beginPath(); c.arc(-gr * 0.1, gr * 0.5, gr * 0.36 + 3, 0, 7); c.fill(); c.fillStyle = "#c4221a"; c.beginPath(); c.arc(-gr * 0.1, gr * 0.5, gr * 0.36, 0, 7); c.fill();   // thumb
      c.fillStyle = K; c.fillRect(-gr - 12, -gr * 0.55 - 3, 14, gr * 1.1 + 6); c.fillStyle = "#fff"; c.fillRect(-gr - 10, -gr * 0.55, 10, gr * 1.1); c.restore();
    }
    c.restore();
  }
  corkFire(f, p, dir) {
    const C = p.cork, mx = f.x + dir * C.muzzleX, my = GROUND - C.muzzleY;
    this.shake = Math.max(this.shake, C.shake); this.boom(mx, my, C.boom);
    for (let k = 0; k < 4; k++) this.after(k * 0.04, () => this.parts.push({ type: "pburst", x: mx + rand(-30, 30), y: my + rand(-30, 30), t: 0, life: 0.2, big: true, dir, cover: 0 }));
    for (let k = 0; k < 3; k++) this.parts.push({ type: "smoke", x: mx - dir * rand(10, 80), y: my - rand(20, 80), t: 0, life: rand(0.35, 0.55) });   // a few small puffs up and behind the gun, never over the cork
    this.dust(f.x, GROUND - 6, -dir, 7); this.dust(f.x - dir * 40, GROUND - 6, -dir, 5);
    if (!C.bullet) this.pops.push({ text: p.pop, x: clamp(f.x + dir * 160, LEFT + 220, RIGHT - 220), y: GROUND - 380, t: 0, color: p.popColor, big: true });   // (the bullet shouts on the PUNCH instead)
    f.slide = { x0: f.x, x1: clamp(f.x - dir * C.slide, LEFT + 50, RIGHT - 50), t: 0, dur: C.slideT };
    // the hunting cap pops off his head, flips through the air and bounces to rest behind him
    this.spawn({ kind: "cap", team: f.team, owner: f, x: f.x - dir * 6, y: GROUND - 250, vx: -dir * 230, vy: -1100, grav: 2600, life: 2.4, rot: 0, spin: -dir * 11, dmg: 0, face: dir,
      update: (c, dt) => { c.rot += (c.spin || 0) * dt;
        if (c.grav && c.y >= GROUND - 22 && c.vy > 0) { c.y = GROUND - 22; if (c.vy > 380) { c.vy *= -0.4; c.vx *= 0.65; c.spin *= 0.6; this.dust(c.x, GROUND - 6, Math.sign(c.vx) || 1, 2); } else { c.vy = 0; c.vx = 0; c.grav = 0; c.spin = 0; c.rot = Math.round(c.rot / Math.PI) * Math.PI; } }
        c.x = clamp(c.x, LEFT, RIGHT); } });
  }
  drawCork(e, sh, at) {
    const c = this.ctx, C = e.proj.cork, s = at ? fighterScale(at) : FIGHT_SCALE, lift = this.corkLift(e), t0 = Math.sqrt(2 * C.drop / C.g);
    const tau = e.t - t0, sq = tau < 0 ? 0 : Math.max(0, 1 - Math.min(tau % C.per, C.per - (tau % C.per)) / 0.06);
    const ang = e.face * ((e.x - (e.sx ?? e.x)) / e.proj.r);
    c.save(); c.fillStyle = "rgba(0,0,0,.28)"; c.beginPath(); c.ellipse(Math.round(e.x), GROUND - 4, e.proj.r * (0.95 - Math.min(0.4, lift / 220)), 9, 0, 0, 7); c.fill(); c.restore();
    c.save(); c.translate(Math.round(e.x), Math.round(e.y - lift));
    c.translate(0, e.proj.r); c.scale(1 + 0.22 * sq, 1 - 0.2 * sq); c.translate(0, -e.proj.r);   // squash on touchdown (pivot at the floor)
    c.rotate(ang); drawFxFrame(c, sh, Math.floor(Math.abs(ang) / Math.PI) % 2, 1, s); c.restore();
  }
  drawCap(e) {
    const sh = fxSheet("fx/paul_cork"), at = fightAtlas(e.owner.char), c = this.ctx; if (!sh) return;
    c.save(); c.globalAlpha = Math.min(1, (e.life - e.t) / 0.5); c.translate(Math.round(e.x), Math.round(e.y)); c.rotate(e.rot);
    drawFxFrame(c, sh, 2 + (Math.floor(e.t * 8) % 2), 1, at ? fighterScale(at) : FIGHT_SCALE); c.restore();
  }

  // Grandma KB's Power Chord (FGDF-45): a rainbow music-note / sound-ring wave rolls along the floor (the standard jump rule, carry
  // and 16 damage). On the carry the rival does a code-only wiggle dance on their own hit frame (o.danceT), EQ bars bounce under
  // them, hearts and notes pop on each of the 3 beats, and the last strum snaps a string with a BOING and sends them tumbling.
  chordHooks(f, p, dir) {
    const st = { gap: undefined }, C = p.chord, spawnNotes = (x, y, n) => { for (let i = 0; i < n; i++) this.parts.push({ type: "note", x: x + rand(-50, 50), y: y + rand(-40, 40), dx: rand(-70, 70), rise: rand(90, 190), ph: rand(0, 6), s: rand(0.8, 1.25), c: rainbow(Math.random()), t: 0, life: rand(0.7, 1.1) }); };
    return {
      get gap() { return st.gap; },
      tick: (e) => { if (e.carry) { e.carry.o.danceT = 0.3; if (Math.random() < 0.2) spawnNotes(e.carry.o.x, e.carry.o.y - 120, 1); } else if (Math.random() < 0.2) spawnNotes(e.x, e.y, 1); },
      catch: (e, o) => { const tw = Math.max(0, (dir > 0 ? RIGHT - e.x : e.x - LEFT) - (e.half ?? 76)) / SPECIAL_RULE.speed; st.gap = clamp(tw / C.pulses, 0.2, 0.8); o.danceT = 0.3; },
      pulse: (at) => {
        const x = at.x + dir * 36;
        for (let i = 0; i < 3; i++) this.parts.push({ type: "heart", x: x + rand(-40, 40), y: GROUND - rand(120, 240), vx: rand(-120, 120), vy: rand(-380, -200), nograv: true, t: 0, life: 0.85 });
        spawnNotes(x, GROUND - 200, 4);
        const sg = this.ents.find((s) => s.kind === "chordfx" && s.owner === f); if (sg) sg.spike = 1;
        this.sfx.strum();
      },
      hit: (e, o) => {
        if (o) o.danceT = 0;
        const x = o ? o.x : e.x;
        this.parts.push({ type: "word", text: "BOING!", x: x - dir * 30, y: GROUND - 330, rot: -0.16 * dir, c: "#fff7c2", t: 0, life: 0.95 });
        this.parts.push({ type: "coil", x: x - dir * 50, y: GROUND - 170, dir, t: 0, life: 0.95 });
        this.shake = Math.max(this.shake, 8); this.sfx.boing();
      },
    };
  }
  // the stage around the chord: the spotlight switches on at the cast, golden rays + floating notes + a beat on the screen while it plays
  spawnChordStage(f, p) {
    return this.spawn({ kind: "chordfx", team: f.team, owner: f, proj: p, x: f.x, y: GROUND, face: f.face, vx: 0, vy: 0, life: 14, dmg: 0, on: 0, spot: 0, beat: 0, spike: 0, bar: 0, barX: f.x, acc: 0,
      update: (e, dt) => {
        const src = this.ents.find((x) => x.kind === "projectile" && x.owner === f && x.t < x.life); e.x = f.x; e.src = src;
        if (src) e.seen = true;
        if (!e.endT && ((e.seen && !src) || e.t > 11 || f.ko)) e.endT = e.t;
        const out = e.endT ? Math.max(0, 1 - (e.t - e.endT) / 0.6) : 1;
        e.on = Math.min(1, e.t / 0.35) * out;
        const hold = p.startup + p.recover;
        e.spot = Math.min(1, Math.max(0, (e.t - 0.2) / 0.15)) * (e.t < hold ? 1 : Math.max(0, 1 - (e.t - hold) / 0.4)) * out;
        const ph = (e.t * 2.2) % 1; e.beat = Math.pow(Math.max(0, 1 - ph * 3), 2) * e.on;
        e.spike = Math.max(0, e.spike - dt * 3);
        const o = src?.carry?.o; if (o && !o.ko) { e.barX = o.x; e.bar = Math.min(1, e.bar + dt * 8); } else e.bar = Math.max(0, e.bar - dt * 6);
        if ((e.acc += dt) > 0.17 && e.on > 0.3) { e.acc = 0; this.parts.push({ type: "note", x: rand(120, W - 120), y: GROUND - rand(0, 200), dx: rand(-40, 40), rise: rand(160, 300), ph: rand(0, 6), s: rand(0.8, 1.3), c: rainbow(Math.random()), t: 0, life: rand(1.2, 1.8) }); }
        if (e.endT && e.t - e.endT > 0.7) e.life = 0;
      } });
  }
  drawChordStage(e) {
    const c = this.ctx, T = this.time;
    c.save();
    if (e.on > 0.01) {
      c.fillStyle = `rgba(24,10,48,${0.26 * e.on})`; c.fillRect(-20, -20, W + 40, H + 40);
      // soft golden light rays slowly swaying down from the top
      for (let i = 0; i < 7; i++) {
        const sx = 60 + i * 290 + Math.sin(T * 0.7 + i * 1.7) * 40, ex = sx - 150 + Math.sin(T * 0.5 + i) * 60, a = (0.1 + 0.09 * e.beat) * e.on;
        const gr = c.createLinearGradient(sx, -40, ex, GROUND); gr.addColorStop(0, `rgba(255,196,64,${a * 1.5})`); gr.addColorStop(1, "rgba(255,196,64,0)");
        c.fillStyle = gr; c.beginPath(); c.moveTo(sx - 26, -40); c.lineTo(sx + 26, -40); c.lineTo(ex + 120, GROUND); c.lineTo(ex - 120, GROUND); c.closePath(); c.fill();
      }
    }
    if (e.spot > 0.01) {   // the spotlight on Grandma's stool
      const gr = c.createLinearGradient(e.x, -40, e.x, GROUND); gr.addColorStop(0, `rgba(255,248,214,${0.5 * e.spot})`); gr.addColorStop(1, `rgba(255,236,170,${0.22 * e.spot})`);
      c.fillStyle = gr; c.beginPath(); c.moveTo(e.x - 40, -40); c.lineTo(e.x + 40, -40); c.lineTo(e.x + 190, GROUND + 6); c.lineTo(e.x - 190, GROUND + 6); c.closePath(); c.fill();
      c.fillStyle = `rgba(255,240,180,${0.4 * e.spot})`; c.beginPath(); c.ellipse(e.x, GROUND - 2, 200, 28, 0, 0, 7); c.fill();
    }
    c.restore();
    if (e.bar > 0.01) {   // equalizer bars bouncing on the floor under the carried rival
      c.save(); c.globalAlpha = e.bar; const n = 11, bw = 18, gap = 6, x0 = e.barX - (n * (bw + gap) - gap) / 2;
      for (let i = 0; i < n; i++) {
        const h = Math.round((24 + (0.5 + 0.5 * Math.sin(T * 10 + i * 1.1)) * 60 + e.spike * (48 + 30 * Math.abs(Math.sin(i * 2.3)))) / 4) * 4, x = Math.round(x0 + i * (bw + gap));
        c.fillStyle = rainbow(i / (n - 1)); c.strokeStyle = "#1a0b2e"; c.lineWidth = 4; c.fillRect(x, GROUND - 4 - h, bw, h); c.strokeRect(x, GROUND - 4 - h, bw, h);
        c.fillStyle = "rgba(255,255,255,.6)"; c.fillRect(x + 3, GROUND - 4 - h + 3, 5, Math.max(4, h - 6));
      }
      c.restore();
    }
  }

  // Grandpa's Special Delivery (FGDF-46): a car-hauler backs in from his side during the whistle, amber hazards blinking and BEEP BEEP BEEP, drops its
  // rear ramp; ONE cartoon car rolls off low (standard 500 px/s, jump rule, carry-through, 16 dmg) and honks on the hit; ПОЕХАЛИ! once at the point;
  // the truck then pulls away in exhaust smoke. The truck is scenery (never hits).
  deliverHooks(f, p, dir) {
    const D = p.deliver, honk = (e, o) => { this.sfx.honk(); this.parts.push({ type: "word", text: "HONK!", x: (o ? o.x : e.x) - dir * 40, y: GROUND - 300, rot: 0.12 * dir, c: "#ffd23f", sz: 46, t: 0, life: 0.7 }); };
    return {
      tick: (e) => {
        if (e.x0 === undefined) e.x0 = e.x;
        const d = (e.x - e.x0) * dir; e.y = GROUND - p.y - D.deck * clamp(1 - (d - (D.slot - 80)) / D.ramp, 0, 1);   // from the lower deck down the ramp
        if (!e.carry && Math.random() < 0.25) this.parts.push({ type: "puff", x: e.x - dir * 120, y: GROUND - rand(6, 30), vx: -dir * rand(40, 120), vy: rand(-80, -20), nograv: true, t: 0, life: rand(0.3, 0.5), s: rand(0.5, 0.9) });
      },
      catch: (e, o) => honk(e, o),
      hit: (e, o) => { honk(e, o); this.shake = Math.max(this.shake, 8); },
    };
  }
  spawnHauler(f, p) {
    const D = p.deliver, dir = this.sideOf(f, f.cast.target), x0 = clamp(f.x + dir * p.spawnX, LEFT - 40, RIGHT + 40), tx = x0 + dir * D.slot;   // tx: the truck's rear (ramp hinge)
    return this.spawn({ kind: "hauler", team: f.team, owner: f, proj: p, sheet: D.sheet, x: clamp(tx - dir * D.back, -380, W + 380), tx, face: dir, y: GROUND, vx: 0, vy: 0, life: 12, dmg: 0, ramp: 0, beeps: 0, whistled: false, smokeT: 0,
      update: (e, dt) => {
        e.sx ??= e.x; const t = e.t, away = -dir;
        if (!e.leaving) {
          const k = Math.min(1, t / D.arrive); e.x = e.sx + (e.tx - e.sx) * (1 - (1 - k) * (1 - k));
          while (e.beeps < 3 && t >= 0.1 + e.beeps * 0.28) { e.beeps++; this.sfx.beep(); this.parts.push({ type: "word", text: "BEEP!", x: e.x + dir * 60, y: GROUND - 250 - (e.beeps % 2) * 24, rot: -0.1 * dir, c: "#ffb020", sz: 40, t: 0, life: 0.55 }); }
          if (!e.whistled && t >= 0.35) { e.whistled = true; this.sfx.whistle(); }
          if (!e.landed && k >= 1) { e.landed = true; for (let i = 0; i < 4; i++) this.dust(e.x + rand(-60, 20) * dir, GROUND - 6, rand(-1, 1) < 0 ? -1 : 1, 1); this.shake = Math.max(this.shake, 3); }
          e.ramp = Math.floor(clamp((t - D.rampT[0]) / (D.rampT[1] - D.rampT[0]), 0, 1) * 3.999);
          if (t >= D.leave) { e.leaving = true; e.lt = t; }
        } else {
          const lt = t - e.lt, v = Math.min(D.leaveSpeed, lt * D.accel);
          e.x += away * v * dt; e.ramp = Math.max(0, 3 - Math.floor(lt / 0.1));
          if ((e.smokeT += dt) > 0.05) { e.smokeT = 0; this.parts.push({ type: "smoke", x: e.x + away * D.stack, y: GROUND - D.stackY, t: 0, life: 0.55 }); }
          if ((e.x - (dir > 0 ? -160 : W + 160)) * dir <= 0 || lt > 4) e.life = 0;
        }
        e.hazard = Math.floor(t * 4) % 2 === 0;
      } });
  }
  drawHauler(e) {
    const c = this.ctx, sh = fxSheet(e.sheet); if (!sh) return;
    const s = fighterScale(fightAtlas(e.owner.char)), m = sh.meta;
    c.save(); c.translate(Math.round(e.x), GROUND + 2); drawFxFrame(c, sh, e.ramp, e.face, s);
    if (e.hazard) for (const [lx, ly] of m.lamps || []) {   // the amber hazard lamps blink
      const x = e.face * lx * s, y = -ly * s, gr = c.createRadialGradient(x, y, 2, x, y, 46); gr.addColorStop(0, "rgba(255,190,40,.95)"); gr.addColorStop(0.35, "rgba(255,150,20,.55)"); gr.addColorStop(1, "rgba(255,150,20,0)");
      c.fillStyle = gr; c.beginPath(); c.arc(x, y, 46, 0, 7); c.fill(); c.fillStyle = "#fff4c2"; c.fillRect(Math.round(x) - 6, Math.round(y) - 6, 12, 12);
    }
    c.restore();
  }

  // Yuriy's Mission-Critical Prompt (FGDF-47): he sits and types furiously (sp row) while translucent green code rain pours and streams off him,
  // BEHIND the fighters and kept on his side (it stops short of any other fighter and stays under the HUD band); a chat bubble types out
  // "Chat, how do I spell cat?"; then three chunky C-A-T letter blocks roll out low (the standard jump rule, carry-through, 16 dmg), hit way too
  // hard (jitter, shake, hitstop, tumble, letters flying) and THANKS, CHAT! once.
  promptHooks(f, p, dir) {
    const P = p.prompt, order = dir > 0 ? [2, 1, 0] : [0, 1, 2], sc = fighterScale(fightAtlas(f.char));
    const blk = (frame, x, y, vx, vy, s, life) => this.parts.push({ type: "blk", sheet: p.sheet, frame, sc, s, x, y, vx, vy, rot: rand(-0.4, 0.4), spin: rand(-9, 9), t: 0, life });
    return {
      tick: () => {},
      catch: () => {},
      pulse: (at) => { blk(Math.floor(rand(0, 3)), at.x + dir * 30, at.y - 20, rand(-260, 260), -rand(500, 820), 0.55, 0.7); },
      hit: (e) => {
        for (let k = 0; k < 3; k++) blk(order[k], e.x + (P.lead - k * P.gap) * dir, GROUND - 40, -dir * rand(120, 460), -rand(760, 1150), 1, 1.2);
        this.boom(e.x, GROUND - 60, P.boom); this.shake = Math.max(this.shake, 14);
      },
    };
  }
  spawnPromptStage(f, p) {
    const P = p.prompt, dir = this.sideOf(f, f.cast.target);
    return this.spawn({ kind: "promptfx", team: f.team, owner: f, proj: p, x: f.x, y: GROUND, face: dir, dir, vx: 0, vy: 0, life: p.startup + 2.4 + (P.linger || 0), dmg: 0, rain: 0, bub: 0, chars: 0, lo: f.x, hi: f.x, acc: 0, text: P.text,
      update: (e, dt) => {
        const t = e.t, rel = p.startup, linger = P.linger || 0; e.x = f.x;
        if (f.ko) { e.life = 0; return; }
        e.rain = Math.min(1, t / 0.3) * (t < rel + 0.7 ? 1 : Math.max(0, 1 - (t - rel - 0.7) / 0.5));
        e.chars = t < P.at ? 0 : Math.min(P.text.length, Math.floor((t - P.at) / P.dur * P.text.length) + 1);
        e.bub = t < P.at ? 0 : Math.min(1, (t - P.at) / 0.12) * (t < rel + 0.9 + linger ? 1 : Math.max(0, 1 - (t - rel - 0.9 - linger) / 0.3));
        let front = f.x + dir * P.front;   // the rain is Yuriy's: it stops well short of every other fighter
        for (const o of this.fighters) { if (o === f || o.ko) continue; const lim = o.x - dir * 70; if ((front - lim) * dir > 0) front = lim; }
        if ((front - f.x) * dir < 30) front = f.x + dir * 30;
        const back = f.x - dir * P.back; e.lo = Math.min(back, front); e.hi = Math.max(back, front);
        if (t > 0.3 && t < rel && (e.acc += dt) > 0.075) { e.acc = 0; this.sfx.clack(); }
      } });
  }
  drawPromptBehind(e) {
    const c = this.ctx, T = this.time, f = e.owner, dir = e.dir, P = e.proj.prompt;
    if (e.rain > 0.01) {
      c.save(); c.beginPath(); c.rect(e.lo, RAIN_TOP, e.hi - e.lo, GROUND + 8 - RAIN_TOP); c.clip();
      { const cx = (e.lo + e.hi) / 2, cy = (RAIN_TOP + GROUND) / 2, rx = Math.max(40, (e.hi - e.lo) / 2), ry = (GROUND - RAIN_TOP) / 2;   // a soft dark-green wash that fades to nothing at the region's edge (so the green reads on the bright snow and never has a hard edge)
        c.save(); c.translate(cx, cy); c.scale(rx, ry); const gl = c.createRadialGradient(0, 0, 0, 0, 0, 1);
        gl.addColorStop(0, `rgba(0,28,12,${0.46 * e.rain})`); gl.addColorStop(0.6, `rgba(0,40,16,${0.3 * e.rain})`); gl.addColorStop(1, "rgba(0,40,16,0)"); c.fillStyle = gl; c.fillRect(-1, -1, 2, 2); c.restore(); }
      c.font = "bold 18px monospace"; c.textAlign = "center"; c.textBaseline = "middle";
      const glyph = (a, b) => RAIN_GLYPHS[(Math.imul(a * 7919 + b * 104729, 2654435761) >>> 0) % RAIN_GLYPHS.length], fadeTop = (y) => Math.min(1, Math.max(0, (y - RAIN_TOP) / 70));
      const step = 12, cell = 16, len = 22, span = GROUND - RAIN_TOP + len * cell;
      for (let x = Math.ceil(e.lo / step) * step; x < e.hi; x += step) {
        const col = Math.round(x / step), edge = Math.min(1, (x - e.lo) / 50, (e.hi - x) / 50); if (edge <= 0) continue;
        const sp = 170 + (col * 53 % 200), headY = RAIN_TOP + ((T * sp + (col * 37 % 100) * 9) % span);
        for (let j = 0; j < len; j++) {
          const y = headY - j * cell; if (y < RAIN_TOP || y > GROUND) continue;
          c.globalAlpha = Math.min(1, (1 - j / len) * 0.95) * e.rain * edge * fadeTop(y); c.fillStyle = j === 0 ? "#d6ffe0" : "#27ff6b";
          c.fillText(glyph(col, Math.floor(y / cell) + Math.floor(T * (j ? 3 : 14))), x, y);
        }
      }
      const lx = f.x + dir * 50, ly = GROUND - 105;   // streams spouting off the laptop, up and back behind him
      for (let i = 0; i < 11; i++) {
        const sx = -170 + i * 34, top = RAIN_TOP + 20 + i * 10, head = (T * 1.1 + i / 11) % 1;
        for (let j = 0; j < 14; j++) {
          const s = head - j * 0.035; if (s < 0) continue;
          const x = lx + dir * sx * s + Math.sin(T * 6 + i + s * 8) * 10, y = ly - s * (ly - top);
          if (x < e.lo || x > e.hi || y < RAIN_TOP || y > GROUND) continue;
          c.globalAlpha = Math.min(1, (1 - j / 14) * 1.1) * e.rain; c.fillStyle = j === 0 ? "#eafff0" : "#3dff7a"; c.fillText(glyph(i + 40, j + Math.floor(T * 10)), x, y);
        }
      }
      // FGDF-52: a hurricane vortex of glyphs swirling around him (still clipped to his side, under the HUD, short of the rival)
      const cx = f.x, cy = GROUND - 170;
      for (let ring = 0; ring < 4; ring++) {
        const n = 22 + ring * 10, R = 55 + ring * 48, spin = T * (2.8 - ring * 0.4);
        for (let i = 0; i < n; i++) {
          const ang = spin + i * (Math.PI * 2 / n);
          const x = cx + Math.cos(ang) * R * 1.2, y = cy + Math.sin(ang) * R * 0.58 + Math.sin(T * 5 + i) * 6;
          if (x < e.lo || x > e.hi || y < RAIN_TOP || y > GROUND) continue;
          const edge = Math.min(1, (x - e.lo) / 40, (e.hi - x) / 40, (y - RAIN_TOP) / 40);
          c.globalAlpha = 0.85 * e.rain * edge; c.fillStyle = i % 5 === 0 ? "#eafff0" : "#27ff6b";
          c.fillText(glyph(ring * 17 + i, Math.floor(T * 12 + i)), x, y);
        }
      }
      for (let i = 0; i < 48; i++) {   // inward spiral arms
        const u = (T * 0.7 + i / 48) % 1, ang = u * Math.PI * 8 + i * 0.4, R = 30 + u * 230;
        const x = cx + Math.cos(ang) * R, y = cy + Math.sin(ang) * R * 0.52;
        if (x < e.lo || x > e.hi || y < RAIN_TOP || y > GROUND) continue;
        const edge = Math.min(1, (x - e.lo) / 40, (e.hi - x) / 40, (y - RAIN_TOP) / 40);
        c.globalAlpha = (1 - u) * 0.9 * e.rain * edge; c.fillStyle = "#9dffc0";
        c.fillText(glyph(80 + i, Math.floor(u * 20)), x, y);
      }
      c.restore();
    }
    if (e.bub > 0.01) {   // the chat bubble above his head, behind the fighters (a jumping rival passes in front of it)
      c.save(); const fs = P.size || 46; c.font = `700 ${fs}px Nunito, sans-serif`; const tw = c.measureText(P.text).width, bw = Math.min(W - 40, tw + 52), bh = fs + 40, bx = clamp(f.x - dir * 40, bw / 2 + 20, W - bw / 2 - 20), by = Math.max(RAIN_TOP + 8, GROUND - 250 - bh);
      c.globalAlpha = 0.93 * e.bub; c.translate(bx, by + bh / 2); c.scale(0.8 + 0.2 * e.bub, 0.8 + 0.2 * e.bub);
      // t195u: pixel-stepped corners and a stepped tail (2 steps of 8 px), crisp mitred outline; the text below is unchanged
      const tx0 = Math.round(clamp(f.x - bx, -bw / 2 + 36, bw / 2 - 36) / 2) * 2, x0 = -Math.round(bw / 4) * 2, y0 = -Math.round(bh / 4) * 2, x1 = -x0, y1 = -y0;
      c.fillStyle = "#f4fff7"; c.strokeStyle = "#1a0b2e"; c.lineWidth = 6; c.lineJoin = "miter";
      c.beginPath(); pixelRectPath(c, x0, y0, x1 - x0, y1 - y0, 8); c.stroke(); c.fill();
      c.beginPath(); c.moveTo(tx0 - 16, y1 - 2); c.lineTo(tx0 + 16, y1 - 2); c.lineTo(tx0 + 16, y1 + 6); c.lineTo(tx0 + 8, y1 + 6); c.lineTo(tx0 + 8, y1 + 14); c.lineTo(tx0, y1 + 14); c.lineTo(tx0, y1 + 24); c.lineTo(tx0 - 8, y1 + 24); c.lineTo(tx0 - 8, y1 + 6); c.lineTo(tx0 - 16, y1 + 6); c.closePath(); c.stroke(); c.fill();
      c.fillStyle = "#f4fff7"; c.fillRect(tx0 - 13, y1 - 6, 26, 9);
      c.fillStyle = "#14331f"; c.textAlign = "left"; c.textBaseline = "middle"; c.fillText(P.text.slice(0, e.chars) + (e.chars < P.text.length && Math.floor(T * 6) % 2 ? "▍" : ""), -tw / 2, 2);
      c.restore();
    }
  }
  // the C-A-T blocks: three unmirrored letter blocks in one row, the lead block at the contact point (the others trail behind it), hopping as they roll
  drawBlocks(e, sh, at) {
    const c = this.ctx, P = e.proj.prompt, s = fighterScale(at), dir = e.face, pop = Math.min(1, e.t / 0.25), T = this.time, order = dir > 0 ? [2, 1, 0] : [0, 1, 2];
    for (let k = 0; k < 3; k++) {
      const ph = T * 10 + k * 1.3, hop = Math.abs(Math.sin(ph)) * P.hop * (e.carry ? 0.4 : 1);
      c.save(); c.translate(Math.round(e.x + (P.lead - k * P.gap) * dir), Math.round(e.y - hop)); c.rotate(Math.sin(ph) * 0.1); c.scale(pop, pop); drawFxFrame(c, sh, order[k], 1, s); c.restore();
    }
  }

  // Grandma St's borscht (FGDF-43): the pot (a plain ent, not the special itself) rises at the far wall on the rival's side and tips;
  // at the pour frame the borscht (the rule ent: low, jump-only, carry) crawls back across toward her and beyond, to the other wall
  spawnSummon(f, p, dir) {
    const P = p.summon, wall = dir > 0 ? RIGHT : LEFT, x = wall - dir * P.inset, B = p.burn;
    const burn = (o, t) => { o.burnT = Math.max(o.burnT || 0, t); o.steamT = Math.max(o.steamT || 0, t); };
    const pot = this.spawn({ kind: "pot", team: f.team, owner: f, proj: p, sheet: P.sheet, x, y: GROUND, face: dir, vx: 0, vy: 0, life: 30, dmg: 0, sinkT: 0,
      update: (e, dt) => {
        if (e.t < P.rise) { if (Math.random() < 0.6) this.dust(e.x + rand(-90, 90), GROUND - 6, rand(-1, 1) < 0 ? -1 : 1, 1); if (e.t < 0.02) this.shake = Math.max(this.shake, 4); }
        if (!e.wave && e.t >= P.rise + P.tip * P.pour / 3) {   // the pour frame: the soup leaves the pot
          this.shake = Math.max(this.shake, 3);
          e.wave = this.spawnRuleEnt(f, { kind: "projectile", proj: p, sheet: p.sheet, y: GROUND - p.y, r: p.r, k: 1, hitDmg: p.dmg, kb: p.kb, up: p.up, stun: p.stun, pop: p.pop, popColor: p.popColor, hitY: p.hitY,
            tick: (w) => { if (Math.random() < 0.25) this.parts.push({ type: "steam", x: w.x + rand(-80, 80), y: GROUND - rand(40, 70), r: rand(10, 16), rise: rand(60, 110), ph: rand(0, 6), t: 0, life: rand(0.5, 0.8) });
              if (w.carry) { burn(w.carry.o, B.t); if (Math.random() < 0.3) this.parts.push({ type: "crumb", x: w.carry.o.x + rand(-30, 30), y: GROUND - rand(20, 120), vx: rand(-300, 300), vy: rand(-500, -100), t: 0, life: rand(0.4, 0.7), r: rand(6, 10), c: p.boom[(Math.random() * 3) | 0] }); } },
            onCatch: (w, o) => burn(o, B.t),
            onHit: (w, o) => { if (o) burn(o, B.t + 0.1); this.boom(w.x, GROUND - 40, p.boom); },
            onEnd: (w) => this.parts.push({ type: "smoke", x: w.x, y: w.y, t: 0, life: 0.4 }) }, -dir, wall - dir * 30);   // from the wall (a rival behind the pot is caught too) ...
          e.wave.mouth = x - dir * P.mouth;   // ... but drawn only once it is out of the pot's mouth
        }
        if (e.wave && e.wave.t >= e.wave.life && !e.sinkT) e.sinkT = e.t;
        if (e.sinkT && e.t - e.sinkT >= P.sink) e.life = 0;
      } });
    return pot;
  }

  // Faya's vine (FGDF-31): out low at the shared speed (jump-only: ruleVictim skips a rival in the air) to the arena edge; on a grounded
  // rival: the wrap tick, reel them in to just in front of her, the BOINK on the top of the head (squash, stars), then a skid back
  // v.fling px (~4 fighter widths), clamped at the wall. Faya is rooted and locked while it is out; hit or KO'd, it lets go.
  spawnVine(f, v, target = this.nearestEnemy(f)) {
    const S = SPECIAL_RULE, dir = this.sideOf(f, target), hand = () => f.x + dir * 70;
    f.face = dir;
    const done = (e) => {
      e.life = 0; e.rule = false; if (f.vineE === e) f.vineE = null;
      f.vx = 0; f.spPoseDur = v.recover; f.spPoseT = v.recover; f.spLock = true; f.spLand = true;
    };
    const bits = v.bits || ["#4f9a2a", "#7ccf3f", "#b8ea6a", "#ff9ac8"];   // Faya's leaves, Grandpa's mic sparks
    const leaves = (x, y, n) => { for (let i = 0; i < n; i++) this.parts.push({ type: "crumb", x, y, vx: rand(-420, 420), vy: rand(-620, -120), t: 0, life: rand(0.5, 0.9), r: rand(6, 10), c: bits[i % 4] }); };
    const e = this.spawn({ kind: "vine", team: f.team, owner: f, proj: v, sheet: v.sheet, x: hand(), y: GROUND - v.y, face: dir, vx: 0, vy: 0, life: 12, rot: 0,
      rule: true, dmg: 0, phase: "out", pt: 0, hold: 0,
      update: (e, dt) => {
        e.pt += dt; e.vx = 0; e.vy = 0;
        f.vx = 0; f.face = dir; f.spLock = true; f.spPoseDur = 9; f.spPoseT = Math.max(f.spPoseT, 0.1);
        const o = e.o;
        if (this.seenDown(f)) { if (o) o.stun = Math.min(o.stun, 0.2); done(e); return; }   // Faya interrupted: the vine lets go
        if (e.phase === "out") {
          const nx = e.x + dir * S.speed * dt, hit = this.ruleVictim(f, e.x, nx, v.half, dir);
          if (hit && hit.inv > 0 && e.hold < S.holdMax) { e.hold += dt; return; }   // waits on an invulnerable rival
          if (hit) {   // wrapped: the small vine tick, then reel in
            e.o = hit; e.phase = "reel"; e.pt = 0; e.rule = false;
            this.hurt(hit, v.tick, 0, 0, 0.6, f, false, { x: hit.x - dir * 30, y: e.y, noPop: true });
            leaves(hit.x, e.y - 30, 10); this.pops.push({ text: v.grabPop || "GOTCHA!", x: clamp(hit.x, LEFT + 160, RIGHT - 160), y: hit.y - 260, t: 0, color: v.popColor || "#4f9a2a", small: true });
            return;
          }
          e.x = nx;
          if ((e.x - this.ruleEnd(dir)) * dir >= 0) { e.phase = "back"; e.pt = 0; e.rule = false; }
          return;
        }
        if (e.phase === "back") { e.x -= dir * S.speed * 2 * dt; if ((e.x - hand()) * dir <= 0) done(e); return; }
        if (o.ko) { done(e); return; }
        o.vx = 0; o.vy = 0; o.atk = null; o.nextAttack = null; o.stun = Math.max(o.stun, 0.35);
        if (e.phase === "reel") {   // reeled in along the floor
          const stop = f.x + dir * (2 * BODY_HALF + 20);
          o.y = GROUND; e.x -= dir * v.reelSpeed * dt; o.x = e.x + dir * 20;
          if ((o.x - stop) * dir <= 0) { o.x = stop; e.x = o.x - dir * 20; e.phase = "bonk"; e.pt = 0; }
          return;
        }
        if (e.phase === "bonk") {   // the BOINK on the top of the head
          o.y = GROUND;
          if (e.pt >= v.bonkAt) {
            const top = { x: o.x, y: o.y - bodyExtent(fightAtlas(o.char)).h * 0.95 };
            this.hurt(o, v.dmg - v.tick, 0, 0, v.stun, f, true, { ...top, noPop: true });
            o.vx = 0; o.vy = 0; o.squashT = 0.4; this.shake = Math.max(this.shake, 8);
            if (v.pop !== null) this.pops.push({ text: v.pop || "BOINK!", x: top.x, y: top.y - 70, t: 0, color: v.popColor || "#7ccf3f", big: true });
            for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; this.parts.push({ type: "flake", x: top.x, y: top.y - 10, vx: Math.cos(a) * 220, vy: Math.sin(a) * 120 - 60, nograv: true, t: 0, life: 0.9, r: rand(7, 10), rot: a, gold: true }); }
            leaves(top.x, top.y, 6);
            e.to = clamp(o.x + dir * v.fling, LEFT, RIGHT); e.x0 = o.x; e.phase = "fling"; e.pt = 0;
          }
          return;
        }
        // fling: skids back ~4 fighter widths (a small hop at the start), clamped at the wall
        const step = v.flingSpeed * dt, left = (e.to - o.x) * dir;
        o.x = left <= step ? e.to : o.x + dir * step;
        const k = Math.min(1, Math.abs(o.x - e.x0) / Math.max(1, Math.abs(e.to - e.x0)));
        o.y = GROUND - Math.sin(Math.min(1, k * 2) * Math.PI) * 40; o.stun = Math.max(o.stun, 0.5);
        if (Math.random() < 0.6) this.dust(o.x - dir * 30, GROUND - 6, -dir, 1);
        e.x -= dir * S.speed * 2 * dt; if ((e.x - hand()) * dir < 0) e.x = hand();
        if (o.x === e.to) { o.y = GROUND; done(e); }
      } });
    f.vineE = e; return e;
  }

  // Inna's yoga mat (FGDF-33, t153u): she pushes a rolled-up yoga mat and it UNROLLS along the floor toward the rival at the shared
  // speed to the arena edge (the jump rule: only the rolling front hits, a rival in the air is missed; the flat mat behind it is harmless).
  // A grounded rival is carried on the front to the wall (pulses, the last hit + knockdown) and ROLLED in a full 360 (rollA) as the mat
  // turns them: the spin is paced to finish exactly at the wall so they land upright. If the carry is short or Inna lets go mid-roll,
  // the last of the spin finishes on its own (~0.45 s). Inna holds a yoga tree pose while it is out; then the mat rolls back up and vanishes.
  // Inna hit or KO'd: the mat lets the rival go and rolls straight back (the rival finishes their spin upright).
  spawnMat(f, m, target = this.nearestEnemy(f)) {
    const S = SPECIAL_RULE, dir = this.sideOf(f, target), x0 = clamp(f.x + dir * m.spawnX, LEFT - 40, RIGHT + 40), half = m.r * 0.7 + 48;
    f.face = dir;
    const done = (e) => { e.life = 0; e.rule = false; if (f.matE === e) f.matE = null; f.spPoseDur = m.recover; f.spPoseT = m.recover; f.spLock = true; f.spLand = true; };
    const toRest = (e) => { e.phase = "rest"; e.pt = 0; e.rule = false; e.carry = null; };
    const cols = m.boom || ["#b58be8", "#7a52b8", "#ffffff", "#7fe0d0"];
    const e = this.spawn({ kind: "mat", team: f.team, owner: f, proj: m, sheet: m.sheet, x: x0, x0, y: GROUND - m.y, face: dir, vx: 0, vy: 0, life: 12, rot: 0,
      rule: true, dmg: 0, phase: "out", pt: 0, hold: 0,
      update: (e, dt) => {
        e.pt += dt; e.vx = 0; e.vy = 0;
        f.vx = 0; f.face = dir; f.spLock = true; f.spPoseDur = 9; f.spPoseT = Math.max(f.spPoseT, 0.1);
        if (e.phase !== "back" && this.seenDown(f)) { if (e.carry) { e.carry.o.stun = Math.min(e.carry.o.stun, 0.2); e.carry.o.rollHeld = false; e.carry.o.scrambleT = 0; } e.phase = "back"; e.pt = 0; e.rule = false; e.carry = null; }
        if (e.phase === "out") {
          const hit = { f, dmg: m.dmg, kb: m.kb, up: m.up, stun: m.stun, y: GROUND - 70, noPop: true,
            pulse: (at) => { this.parts.push({ type: "pburst", x: at.x + rand(-16, 16), y: at.y + rand(-30, 30), t: 0, life: 0.15, big: false, dir, cover: 0 }); },
            final: (at) => { const o = e.carry.o; if (m.belt) { o.scrambleT = 0; o.tumbleT = 0; this.startRoll(o, dir, 1, 26); o.rollHeld = false; this.shake = Math.max(this.shake, 8); } else this.advanceRoll(o, 1, 0); this.boom(at.x, at.y, cols);   // snap any leftover of the 360 so they land upright
              this.pops.push({ text: m.pop || "NAMASTE!", x: at.x, y: at.y - 140, t: 0, color: m.popColor || "#9a62e0", big: true }); } };
          if (m.belt) this.beltTick(e, f, m, dir, dt);
          if (e.carry) {
            const o = e.carry.o, nx = e.x + dir * S.speed * dt;
            if (m.belt) this.scrambleTick(e, o, dir, dt);
            this.advanceRoll(o, dt, Math.abs((dir > 0 ? RIGHT : LEFT) - (nx + dir * half)) / S.speed);
            if (this.ruleCarry(e.carry, nx, dir, half, dt, hit)) { o.rollHeld = false; toRest(e); } else e.x = nx;
            return;
          }
          const nx = e.x + dir * S.speed * dt, o = this.ruleVictim(f, e.x, nx, half, dir);
          if (o && o.inv > 0 && e.hold < S.holdMax) { e.hold += dt; return; }   // waits on an invulnerable rival
          if (o) { e.carry = { o, dealt: 0, pulseT: 0 }; if (!m.belt) this.startRoll(o, dir); if (this.ruleCarry(e.carry, e.x, dir, half, 0, hit)) { o.rollHeld = false; toRest(e); } return; }
          e.x = nx;
          if ((e.x - this.ruleEnd(dir)) * dir >= 0) toRest(e);
          return;
        }
        if (e.phase === "rest") { if (e.pt >= m.rest) { e.phase = "back"; e.pt = 0; } return; }
        e.x -= dir * m.backSpeed * dt;   // rolls back up to her, then vanishes in a little sparkle
        if ((e.x - x0) * dir <= 0) {
          e.x = x0; this.parts.push({ type: "smoke", x: x0, y: GROUND - 30, t: 0, life: 0.4 });
          for (let i = 0; i < 8; i++) this.parts.push({ type: "flake", x: x0 + rand(-30, 30), y: GROUND - rand(10, 70), vx: rand(-160, 160), vy: rand(-220, -60), nograv: true, t: 0, life: 0.6, r: rand(6, 9), rot: 0, gold: true });
          done(e);
        }
      } });
    f.matE = e; return e;
  }
  // Liliya's treadmill belt (FGDF-54): sweat flies while she jogs, the readout stage follows how far the belt has run; the carried rival scrambles.
  beltTick(e, f, m, dir, dt) {
    e.sweatT = (e.sweatT || 0) - dt;
    if (e.sweatT <= 0) { e.sweatT = 0.07; this.parts.push({ type: "crumb", x: f.x - dir * rand(0, 24), y: GROUND - rand(190, 270), vx: -dir * rand(80, 300), vy: rand(-460, -200), t: 0, life: rand(0.45, 0.8), r: rand(4, 7), c: "#9fe3ff" }); }
    e.stage = e.phase !== "out" ? 2 : Math.min(2, Math.floor(3 * Math.abs(e.x - e.x0) / Math.max(1, Math.abs(this.ruleEnd(dir) - e.x0))));
    if (e.stage !== e.lastStage) { e.lastStage = e.stage; e.stageT = 0; if (e.stage === 2) this.shake = Math.max(this.shake, 3); }
    e.stageT = (e.stageT || 0) + dt;
  }
  scrambleTick(e, o, dir, dt) {
    o.scrambleT = 0.25; o.scrambleDir = dir; e.dustT = (e.dustT || 0) - dt;
    if (e.dustT <= 0) { e.dustT = 0.05; this.dust(o.x - dir * 10, GROUND - 6, -dir, 1); }
  }
  drawBelt(e) {
    const c = this.ctx, d = e.face, m = e.proj, lead = (m.r * 0.7 + 48) - 20, fx0 = Math.round(e.x0), fx1 = Math.round(e.x + d * lead), a = Math.min(fx0, fx1), b = Math.max(fx0, fx1);
    if (b - a > 6) {
      // Grounded shadow beneath the treadmill conveyor
      c.fillStyle = "rgba(10,6,22,.36)"; c.fillRect(a - 6, GROUND - 2, b - a + 24, 8);
      c.save(); c.beginPath(); c.rect(a, GROUND - 48, b - a, 48); c.clip();
      c.fillStyle = "#1d1a26"; c.fillRect(a, GROUND - 44, b - a, 38);                // outline
      c.fillStyle = "#8a86a4"; c.fillRect(a, GROUND - 42, b - a, 3);                 // top rail highlight
      c.fillStyle = "#5c5874"; c.fillRect(a, GROUND - 39, b - a, 4);                 // top rail body
      c.fillStyle = "#262434"; c.fillRect(a, GROUND - 35, b - a, 21);                // rubber belt
      c.fillStyle = "#1b1926"; c.fillRect(a, GROUND - 35, b - a, 3);                 // inner groove
      c.fillStyle = "#56526a"; c.fillRect(a, GROUND - 14, b - a, 6);                 // bottom rail
      c.fillStyle = e.stage === 2 ? "#e8ff6a" : "#7dff6a"; const off = (e.t * S_BELT * d) % 40;
      for (let x = a - 40 + ((off % 40) + 40) % 40; x < b; x += 40) { c.beginPath(); c.moveTo(x, GROUND - 32); c.lineTo(x + 9 * d, GROUND - 24); c.lineTo(x, GROUND - 17); c.lineTo(x + 5 * d, GROUND - 17); c.lineTo(x + 14 * d, GROUND - 24); c.lineTo(x + 5 * d, GROUND - 32); c.closePath(); c.fill(); }
      c.restore();
      // Front roller wheel with pixel specular
      c.fillStyle = "#1d1a26"; c.beginPath(); c.arc(fx1, GROUND - 25, 19, 0, 7); c.fill();
      c.fillStyle = "#9d99b6"; c.beginPath(); c.arc(fx1, GROUND - 25, 15, 0, 7); c.fill();
      c.fillStyle = "#d4d0e8"; c.fillRect(fx1 - 6, GROUND - 35, 8, 4);
      c.fillStyle = "#4a4660"; c.beginPath(); c.arc(fx1, GROUND - 25, 5, 0, 7); c.fill();
      c.fillStyle = "#1d1a26"; for (let x = a + 30; x < b - 20; x += 180) c.fillRect(x, GROUND - 5, 22, 5);   // little feet
    }
    if (e.phase === "back" && b - a <= 6) return;
    // Crisp 16-bit pixel-bitmap LED speed readout (zero system-font dependency, never blank)
    const PX_DIGITS = {
      "0": ["111","101","101","101","111"], "1": ["010","110","010","010","111"],
      "2": ["111","001","111","100","111"], "6": ["111","100","111","101","111"],
      "9": ["111","101","111","001","111"], ".": ["0","0","0","0","1"], "!": ["1","1","1","0","1"],
    };
    const o = e.owner, stg = Math.max(0, Math.min(2, e.stage || 0));
    const lab = (m.speeds && m.speeds[stg]) || "6.0";
    const k = e.stageT < 0.15 ? 1 + 0.2 * (1 - e.stageT / 0.15) : 1;
    // Physically mount the LED console onto the treadmill front post with an angled 16-bit pixel steel mast
    const x = Math.round(o.x - d * 104), y = GROUND - 260;
    const ps = 5; // 5px per bitmap dot
    const glyphs = [...lab].map((ch) => PX_DIGITS[ch] || PX_DIGITS["0"]);
    const totalCols = glyphs.reduce((acc, g) => acc + g[0].length, 0) + (glyphs.length - 1);
    const gw = totalCols * ps, gh = 5 * ps;
    const padX = 14, padY = 9, bw = Math.max(96, gw + padX * 2), bh = gh + padY * 2 + 8;
    const alpha = e.phase === "back" ? Math.max(0, 1 - e.pt / 0.3) : 1;
    c.save(); c.globalAlpha = alpha; c.imageSmoothingEnabled = false;
    // Pixel-stepped angled steel support mast bolting directly into the treadmill front handrail post
    const baseX = Math.round(o.x - d * 94), baseY = GROUND - 152;
    const topX = x, topY = y + Math.round(bh / 2) + 2;
    const steps = 12;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const mx = Math.round((baseX + (topX - baseX) * u) / 4) * 4;
      const my = Math.round((baseY + (topY - baseY) * u) / 4) * 4;
      c.fillStyle = "#120d1d"; c.fillRect(mx - 8, my - 4, 16, 12);
      c.fillStyle = "#4d4868"; c.fillRect(mx - 4, my - 4, 8, 12);
      c.fillStyle = "#9d99b6"; c.fillRect(mx - 4, my - 4, 4, 12);
    }
    // Sturdy lower collar bolted onto the treadmill's front console housing
    c.fillStyle = "#120d1d"; c.fillRect(baseX - 14, baseY - 6, 28, 14);
    c.fillStyle = "#6c688a"; c.fillRect(baseX - 10, baseY - 2, 20, 6);
    c.translate(x, y); c.scale(k, k);
    // Metallic 16-bit console bezel + sturdy mast neck collar
    c.fillStyle = "#120d1d"; c.fillRect(-bw / 2 - 4, -bh / 2 - 4, bw + 8, bh + 8);
    c.fillRect(-10, bh / 2 + 2, 20, 8);
    c.fillStyle = "#6c688a"; c.fillRect(-6, bh / 2 + 2, 12, 4);
    c.fillStyle = "#8a86a8"; c.fillRect(-bw / 2 - 2, -bh / 2 - 2, bw + 4, 3);
    c.fillStyle = "#4d4868"; c.fillRect(-bw / 2 - 2, -bh / 2 + 1, bw + 4, bh + 1);
    c.fillStyle = "#2b2740"; c.fillRect(-bw / 2 - 2, bh / 2, bw + 4, 2);
    // Dark recessed LED screen + subtle scanline sheen
    c.fillStyle = "#0b1f14"; c.fillRect(-bw / 2 + 3, -bh / 2 + 3, bw - 6, bh - 12);
    c.fillStyle = "rgba(125,255,106,.08)"; c.fillRect(-bw / 2 + 3, -bh / 2 + 3, bw - 6, 6);
    // 3 LED speed pips along bottom bar of console
    for (let i = 0; i < 3; i++) {
      c.fillStyle = i <= stg ? (stg === 2 ? "#ffe85a" : "#7dff6a") : "#23362a";
      c.fillRect(-20 + i * 16, bh / 2 - 7, 10, 4);
    }
    // Crisp bitmap digits with 1px dark drop shadow + glowing LED fill
    const colMain = stg === 2 ? "#f2ff78" : "#7dff6a";
    const colGlow = stg === 2 ? "rgba(242,255,120,.28)" : "rgba(125,255,106,.25)";
    let cx0 = Math.round(-gw / 2), cy0 = Math.round(-bh / 2 + 3 + ((bh - 12) - gh) / 2);
    for (const g of glyphs) {
      for (let r = 0; r < 5; r++) for (let q = 0; q < g[r].length; q++) {
        if (g[r][q] !== "1") continue;
        const px = cx0 + q * ps, py = cy0 + r * ps;
        c.fillStyle = colGlow; c.fillRect(px - 1, py - 1, ps + 2, ps + 2);
        c.fillStyle = colMain; c.fillRect(px, py, ps, ps);
      }
      cx0 += (g[0].length + 1) * ps;
    }
    c.restore();
  }
  // the roll's size: it gets smaller as the mat unrolls (and grows back as it rolls back up)
  matRoll(e) { return 1 - 0.35 * Math.min(1, Math.abs(e.x - e.x0) / 1400); }

  after(seconds, run) {
    const sp = this.spCtx;
    this.pending.push({ remaining: seconds, sp, run: sp ? () => this.withSp(sp, run) : run });
  }
  withSp(sp, run) { const prev = this.spCtx; this.spCtx = sp; try { run(); } finally { this.spCtx = prev; } }

  doSpecial(f, char = f.char, target = null) {
    if (!target || target.ko) target = this.nearestEnemy(f);
    this.runSpecial(f, char, target);
  }

  runSpecial(f, char, target) {
    const id = BY_ID[char]?.specialFx || char, dir = this.sideOf(f, target);
    const proj = this.projectileOf(char);
    if (proj) { if (!proj.ride && !proj.tower) { f.spRecoilT = 0.16; f.spRecoilDur = 0.16; f.spRecoilDir = -dir; } this.spawnProjectile(f, proj, target); f.spLock = true; if (proj.row && proj.landSeq) f.spRow = { row: proj.row, seq: proj.landSeq }; return; }   // t192u: Paul machine gun recovers on its own sp2 row
    const vine = this.vineOf(char);
    if (vine) { this.spawnVine(f, vine, target); return; }
    const mat = this.matOf(char);
    if (mat) { this.spawnMat(f, mat, target); return; }
    const rider = this.rushOf(char) || RIDERS[id];
    if (rider) { if (rider.startPop) this.pops.push({ text: rider.startPop, x: f.x, y: f.y - 300, t: 0, color: "#e8364a", big: true }); f.mode = { type: rider.mode || "rush", rule: true, t: 0, hold: 0, cfg: rider, dir }; f.face = dir; f.aimSide = 0; f.vy = 0; f.y = GROUND - (rider.hover || 0); /* polish 2p: on its travel line from the start (a first-tick clash left one side mid-air) */ f.inv = Math.max(f.inv, 0.2); return; }
    f.spRecoilT = 0.16; f.spRecoilDur = 0.16; f.spRecoilDir = -dir;
    const l = LEGACY[char] || LEGACY[id] || LEGACY.present, S = SPECIAL_RULE;
    this.spawnRuleEnt(f, { kind: l.kind, r: l.r, h: l.h, len: l.len, w: l.w, delay: 0, half: l.half, y: GROUND - l.y,
      hitDmg: this.specialHit(char), kb: 600, up: 700, stun: 0.6, pop: l.pop, popColor: l.popColor,
      tick: (e, dt) => {
        if (l.spin) e.rot += dir * dt * S.speed / (l.r || 40);
        if (l.hearts && Math.random() < 0.3) this.parts.push({ type: "heart", x: e.x + rand(-30, 30), y: e.y - 30, vx: rand(-40, 40), vy: rand(-140, -60), t: 0, life: 1.0 });
        if (l.giggle && Math.random() < 0.06) this.pops.push({ text: "hee hee!", x: e.x + rand(-60, 60), y: e.y - 120, t: 0, color: "#ff7ae0", small: true });
      },
      onHit: (e) => this.boom(e.x, e.y, l.boom || ["#e8364a", "#22a35a", "#ffcf33", "#fff"]),
      onEnd: (e) => this.parts.push({ type: "smoke", x: e.x, y: e.y, t: 0, life: 0.4 }) }, dir, clamp(f.x + dir * 70, LEFT - 40, RIGHT + 40));
  }

  // Fighter-travel step (rush / rodeo) under the jump rule: the caster crosses the arena low at the shared speed toward the locked
  // side, hits the first grounded enemy within reach in front of him once (bursts of the cfg colours at the contact), then push-back
  // and a locked, punishable recovery with the landing frame(s). Reaching the wall without a hit ends the same way.
  // a rush special ends: the caster hops back and plays its landing (the normal end and a head-on clash)
  endRider(f, m = f.mode) {
    const p = m.cfg, dir = m.dir;
    f.mode = null; f.vx = -dir * (p.pushBack || 200); f.vy = -260;
    f.spPoseDur = p.recover; f.spPoseT = p.recover; f.spLock = true; f.spLand = true; if (p.row) f.spRow = { row: p.row, seq: p.landSeq };
  }
  // special clash rebalance: two specials meeting head-on never abort, freeze or vanish. They cancel each other's damage (both are spent: neither
  // can catch or hit anyone any more), a CLASH! burst pops where they met, and BOTH keep travelling and animating to their normal end (the wall,
  // then the usual landing / dismount / recovery), so each fighter gets control back cleanly.
  clashFx(x) {
    this.shake = Math.max(this.shake, 12); this.whiteout = Math.max(this.whiteout, 0.08);
    this.boom(x, GROUND - 120, ["#fff", "#ffd23f", "#9fe3ff", "#ff7a3d"]);
    for (let k = 0; k < 3; k++) this.parts.push({ type: "ring", x, y: GROUND - 120, t: 0, life: 0.45 + k * 0.12 });
    for (const d of [-1, 1]) this.parts.push({ type: "pburst", x, y: GROUND - 120, t: 0, life: 0.28, big: true, dir: d, cover: 0 });
    this.pops.push({ text: "CLASH!", x: clamp(x, LEFT + 200, RIGHT - 200), y: GROUND - 330, t: 0, color: "#ffd23f", big: true });
    this.sfx.hit?.(true);
  }
  // two rush specials meet head-on: both are spent, CLASH!, both keep rushing on through each other to the wall
  riderClash(f, o) {
    if (f.mode.clashed && o.mode.clashed) return;
    f.mode.clashed = o.mode.clashed = true; this.clashFx((f.x + o.x) / 2);
  }
  // polish 2p: a travelling special (thrown, rolled or ridden) meets a rush special head-on: both are spent, like two riders (riderClash).
  // Before, each waited holdMax on the other's invulnerability and then carried its caster, so the pair stalled for ~10 s.
  entClash(e, o) {
    if (e.clashed && o.mode.clashed) return;
    e.clashed = o.mode.clashed = true; this.clashFx((e.x + o.x) / 2);
  }
  // two travelling specials (thrown, rolled or ridden) meet head-on between the fighters: both are spent, CLASH!, both travel on
  entEntClash(e, q) {
    if (e.clashed && q.clashed) return;
    e.clashed = q.clashed = true; this.clashFx((e.x + q.x) / 2);
  }
  // is this fighter busy with, or holding, a special of its own that is still out (casting, rushing, riding, recovering, vine / mat out)?
  specialBusy(o) { return !!(o.cast || o.mode?.rule || o.ride || o.vineE || o.matE || (o.spLock && !o.spLand)); }
  // the opposing travelling special (a rule ent of the other team coming the other way, not a vine / mat) whose span overlaps [x0, x1] widened by half
  ruleFoeEnt(team, x0, x1, half, dir) {
    let best = null, bd = Infinity;
    for (const q of this.ents) {
      if (!q.rule || q.team === team || q.t >= q.life || q.face !== -dir || q.kind === "vine" || q.kind === "mat") continue;
      const qh = q.half ?? ((q.r || 50) * 0.7 + 48), lo = Math.min(x0, x1) - half - qh - 1e-6, hi = Math.max(x0, x1) + half + qh + 1e-6;
      if (q.x < lo || q.x > hi) continue;
      const d = (q.x - x0) * dir; if (d < bd) { bd = d; best = q; }
    }
    return best;
  }
  ruleRiderStep(f, m, dt) {
    const p = m.cfg, S = SPECIAL_RULE, dir = m.dir, reach = p.reach ?? 2 * BODY_HALF + 24;
    f.inv = Math.max(f.inv, 0.1); f.face = dir; f.aimSide = 0;
    f.vy = 0; f.y = GROUND - (p.hover || 0);
    const o = m.carry ? null : this.ruleVictim(f, f.x - dir * 20, f.x + dir * (S.speed * dt + reach), 0, dir);
    const q = m.carry ? null : this.ruleFoeEnt(f.team, f.x - dir * 20, f.x + dir * (S.speed * dt + reach), 0, dir);
    if (q && q !== o?.ride && (!m.clashed || !q.clashed)) this.entClash(q, f);   // a projectile coming the other way
    if (o?.mode?.rule && o.mode.dir === -dir && (!m.clashed || !o.mode.clashed)) this.riderClash(f, o);
    if (o?.ride?.rule && o.ride.face === -dir && o.ride.t < o.ride.life && (!m.clashed || !o.ride.clashed)) this.entClash(o.ride, f);   // audit 2026-12-15: two rush specials head-on used to push each other in place until the round timed out
    if (m.clashed) {   // spent by a clash: rushes on to the wall, then the usual landing
      f.vx = dir * S.speed; if (p.fire) this.fireTick(f, dir, dt, m);
      if ((dir > 0 ? f.x >= this.rightWallAt(GROUND) - 1 : f.x <= LEFT + 1) || m.t > (p.maxT || 6)) this.endRider(f, m);
      return;
    }
    if (!q && o && !o.mode?.rule && !o.ride && this.specialBusy(o)) {   // the rival's own special is still out: rush through, never grab a caster mid-special
      f.vx = dir * S.speed; if ((dir > 0 ? f.x >= this.rightWallAt(GROUND) - 1 : f.x <= LEFT + 1) || m.t > (p.maxT || 6)) this.endRider(f, m);
      return;
    }
    if (o && o.inv > 0 && m.hold < S.holdMax) { f.vx = 0; m.hold += dt; return; }
    f.vx = dir * S.speed;
    if (p.fire) this.fireTick(f, dir, dt, m);
    if (p.stride) { const k = Math.floor(m.t * p.spinFps / 2); if (k !== m.lastStep) { m.lastStep = k; this.dust(f.x - dir * 20 + dir * (k % 2 ? 24 : -8), GROUND - 6, -dir, 2); this.parts.push({ type: "puff", x: f.x - dir * 30, y: GROUND - 10, vx: -dir * rand(60, 160), vy: rand(-70, -20), nograv: true, t: 0, life: 0.35, s: 0.7 }); } }   // a footfall puff every stride
    if (p.trail && Math.random() < 0.5) {   // travel flourish: Em's hearts, Esty's sparkles, Mars's electric arcs
      const x = f.x + rand(-60, 60), y = f.y - rand(30, 150);
      if (p.trail === "twinkle") { for (let i = 0; i < 2; i++) this.parts.push({ type: "twinkle", x: f.x + rand(-70, 70), y: f.y - rand(20, 190), vx: -dir * rand(10, 70) + rand(-30, 30), vy: rand(-60, 40), g: 260, t: 0, life: rand(0.7, 1.1), r: rand(7, 13), ph: rand(0, 6), c: ["#ffe066", "#ff9ad5", "#ffffff", "#d9b8ff"][(Math.random() * 4) | 0] }); }   // Phoebe (FGDF-40): sparkles drift down off her cartwheels
      else if (p.trail === "heart") this.parts.push({ type: "heart", x, y, vx: -dir * rand(40, 140), vy: rand(-140, -60), t: 0, life: 0.8 });
      else if (p.trail === "cookie") { if (Math.random() < 0.6) this.parts.push({ type: "cookie", kind: (Math.random() * (fxSheet(FX_SPRITES.cookies) ? 4 : 3)) | 0, x: f.x + rand(-40, 40), y: f.y - rand(60, 170), vx: -dir * rand(20, 120) + rand(-60, 60), vy: rand(-380, -120), spin: rand(-9, 9), rot: rand(0, 6), t: 0, life: 1.1 }); }   // Em (FGDF-26): little cookies tumble off her as she twirls
      else if (p.trail === "speed") { this.parts.push({ type: "streak", x: f.x - dir * rand(40, 90), y: f.y - rand(20, 200), dir, len: rand(90, 200), t: 0, life: 0.22 });
        if (Math.random() < 0.5) this.dust(f.x - dir * 30, GROUND - 6, -dir, 1); }
      else if (p.trail === "zap") this.parts.push({ type: "bolt", x1: x, y1: y, x2: x - dir * rand(40, 110), y2: y + rand(-50, 50), t: 0, life: 0.12 });
      else this.parts.push({ type: "flake", x, y, vx: -dir * rand(80, 220), vy: rand(-120, -20), t: 0, life: 0.5, r: rand(5, 9), rot: 0, gold: true });
    }
    const end = () => this.endRider(f, m);
    const cols = p.burst || ["#fff", "#ffd23f"];
    const crumbs = (at, n) => { for (let i = 0; i < n; i++) this.parts.push({ type: "crumb", x: at.x, y: at.y, vx: rand(-620, 620), vy: rand(-760, -120), t: 0, life: rand(0.5, 1), r: rand(6, 12), c: cols[i % cols.length] }); };
    const hit = { f, dmg: p.dmg, kb: p.kb, up: p.up, stun: p.stun, y: f.y - (p.hitY ?? 118), noPop: !!(p.pop || p.startPop),   // FGDF-41 / Ally B: themed callout only, no generic POW beside it
      pulse: (at) => { crumbs(at, 5); this.parts.push({ type: "pburst", x: at.x + rand(-20, 20), y: at.y + rand(-30, 30), t: 0, life: 0.15, big: false, dir, cover: 0 }); if (p.steam && m.carry) m.carry.o.steamT = Math.max(m.carry.o.steamT || 0, 0.5); },
      final: (at) => {
        crumbs(at, 16); if (p.steam && m.carry) m.carry.o.steamT = 1.6;   // Vasily: the rival steams for a moment after the venik hit
        for (let k = 1; k < (p.bursts || 3); k++) this.after(k * 0.06, () => this.parts.push({ type: "pburst", x: at.x + rand(-26, 26), y: at.y + rand(-40, 30), t: 0, life: 0.15, big: k === p.bursts - 1, dir, cover: 0 }));
        if (p.pop) this.pops.push({ text: p.pop, x: p.popX ?? clamp(at.x, LEFT + 200, RIGHT - 200), y: at.y - (p.popUp || 80), t: 0, color: p.popColor || "#ff7ae0", big: true });
        if (p.kick) this.flameKick(f, dir, at);
        if (p.fireTumble && m.carry) this.releaseBurn(m.carry.o);
      } };
    if (m.carry) { if (p.fireTumble && m.carry.o.burn) m.carry.o.burn.heldT = 0.15; if (this.ruleCarry(m.carry, f.x + f.vx * dt, dir, reach, dt, hit)) end(); return; }   // carrying the rival to the wall
    if (o) { m.carry = { o, dealt: 0, pulseT: 0 }; if (p.fireTumble) this.startBurn(o, dir); if (this.ruleCarry(m.carry, f.x, dir, reach, 0, hit)) end(); return; }
    if ((dir > 0 ? f.x >= this.rightWallAt(GROUND) - 1 : f.x <= LEFT + 1) || m.t > (p.maxT || 6)) end();
  }

  // Mars's Fire Breakdance (FGDF-55): floor flames, ember sparks and flame rings stream off him (small and low: they never cover the fight); the carried rival gets a NEW
  // code-only reaction instead of the shared 360: a burning jump-and-roll tumble that bounces (about 2.7 bounces/s) all the way to the wall, flames licking off them; at the
  // last hit they are flung off, finish the spin upright and the fire goes out.
  fireTick(f, dir, dt, m) {
    if (this.parts.length > 230) return;
    for (let k = 0; k < 2; k++) this.parts.push({ type: "flame", x: f.x - dir * rand(10, 110), y: GROUND - rand(4, 28), vx: -dir * rand(60, 220), vy: rand(-140, -30), nograv: true, t: 0, life: rand(0.35, 0.6), s: rand(0.6, 1.1), ph: rand(0, 6) });
    if (Math.random() < 0.7) this.parts.push({ type: "crumb", x: f.x + rand(-50, 50), y: GROUND - rand(20, 160), vx: -dir * rand(60, 320) + rand(-80, 80), vy: -rand(200, 560), t: 0, life: rand(0.5, 0.9), r: rand(2.5, 4.5), c: ["#ffd23f", "#ff8a1f", "#fff2a8"][(Math.random() * 3) | 0] });
    m.fireT = (m.fireT || 0) - dt;
    if (m.fireT <= 0) { m.fireT = 0.3; this.parts.push({ type: "fring", x: f.x, y: GROUND - 12, t: 0, life: 0.55, dir }); }
  }
  flameKick(f, dir, at) {
    this.shake = Math.max(this.shake, 9); this.boom(at.x, at.y, ["#ff3d1a", "#ff8a1f", "#ffd23f", "#fff2a8"]);
    for (let k = 0; k < 3; k++) this.after(k * 0.07, () => this.parts.push({ type: "slash", x: f.x + dir * rand(70, 120), y: f.y - rand(70, 170), dir, rot: rand(-0.6, 0.6), t: 0, life: 0.28, s: rand(0.9, 1.3) }));
    for (let k = 0; k < 10; k++) this.parts.push({ type: "flame", x: at.x + rand(-60, 60), y: at.y + rand(-50, 60), vx: rand(-120, 120), vy: rand(-260, -60), nograv: true, t: 0, life: rand(0.4, 0.7), s: rand(0.9, 1.5), ph: rand(0, 6) });
  }
  startBurn(o, dir) { o.burn = { dir, t: 0, a: 0, heldT: 0.15, rel: false, relT: 0 }; }
  releaseBurn(o) { if (!o?.burn || o.burn.rel) return; o.burn.rel = true; o.burn.relT = 0; o.tumbleT = 0; }
  burnPose(b) {
    const A = b.rel ? 66 * Math.max(0, 1 - b.relT / 0.5) : 66, ph = b.t * 2.7, lift = A * Math.abs(Math.sin(Math.PI * ph)) * (b.t < 0.37 ? 1.5 : 1), near = Math.abs(ph - Math.round(ph));
    return { lift, sq: Math.max(0, 1 - near / 0.08) * (lift < 14 ? 1 : 0) };
  }
  burnStep(f, dt) {
    const b = f.burn, TAU = Math.PI * 2; b.t += dt;
    if (f.ko) { f.burn = null; return; }
    if (!b.rel) { b.heldT -= dt; b.a += dt * 9.5; if (b.heldT <= 0) this.releaseBurn(f); }
    else { b.relT += dt; const rem = Math.ceil(b.a / TAU - 1e-6) * TAU - b.a; b.a += Math.min(rem, dt * TAU / 0.4); if (rem <= 1e-4 && b.relT >= 0.5) { f.burn = null; return; } }
    if (this.parts.length < 232 && Math.random() < 0.6) {
      const { lift } = this.burnPose(b);
      this.parts.push({ type: "flame", x: f.x + rand(-44, 44), y: f.y - rand(10, 190) - lift, vx: rand(-70, 70) - b.dir * 40, vy: -rand(70, 220), nograv: true, t: 0, life: rand(0.3, 0.5), s: rand(0.5, 0.9), ph: rand(0, 6) });
      if (Math.random() < 0.4) this.parts.push({ type: "crumb", x: f.x + rand(-40, 40), y: f.y - rand(20, 180) - lift, vx: rand(-200, 200), vy: -rand(150, 420), t: 0, life: rand(0.4, 0.7), r: rand(2.5, 4), c: ["#ffd23f", "#ff8a1f"][(Math.random() * 2) | 0] });
    }
  }
  drawFlame(c, x, y, s, k, ph) {   // a layered cartoon flame tongue (red / orange / yellow), standing on (x, y), sways and shrinks as it dies
    const sh = fxSheet(FX_SPRITES.flame);
    if (sh) {   // t195u: the pixel flame strip (3 flicker frames, frame 3 = dying), base on (x, y)
      const h = 58 * s * (1 - k * 0.45), fi = k > 0.72 ? 3 : Math.floor(Math.abs(ph) / 1.7) % 3, b = sh.meta.bbox[0], sc = h / Math.max(1, b[3] - b[1]);
      c.save(); c.globalAlpha = Math.min(1, (1 - k) * 1.6); c.translate(Math.round(x / 2) * 2, Math.round(y / 2) * 2 - (b[3] - sh.meta.pivot[1]) * sc); drawFxFrame(c, sh, fi, 1, sc); c.restore(); return;
    }
    const h = 54 * s * (1 - k * 0.55), w = 24 * s * (1 - k * 0.3), sway = Math.sin(ph) * 6 * s;
    c.save(); c.globalAlpha = Math.min(1, (1 - k) * 1.6);
    [["#ff3d1a", 1], ["#ff8a1f", 0.7], ["#ffd23f", 0.42]].forEach(([col, q]) => { c.fillStyle = col; c.beginPath(); c.moveTo(Math.round(x - w * q / 2), Math.round(y)); c.quadraticCurveTo(Math.round(x - w * q * 0.7), Math.round(y - h * q * 0.5), Math.round(x + sway * q), Math.round(y - h * q)); c.quadraticCurveTo(Math.round(x + w * q * 0.7), Math.round(y - h * q * 0.5), Math.round(x + w * q / 2), Math.round(y)); c.fill(); });
    c.restore();
  }
  drawFireRing(c, p, k) {   // a flat ring of fire spreading across the floor (low alpha, never over the faces)
    const sh = fxSheet(FX_SPRITES.ring);
    if (sh) { c.save(); c.globalAlpha = 0.85 * (1 - k); c.translate(Math.round(p.x / 2) * 2, Math.round(p.y / 2) * 2); fxFit(c, sh, Math.floor(p.t * 12) % 2, 2 * (40 + k * 190), "w"); c.restore(); return; }
    const rx = 40 + k * 190, ry = 8 + k * 30; c.save(); c.globalAlpha = 0.75 * (1 - k);
    [["#ff3d1a", 12], ["#ff8a1f", 7], ["#ffd23f", 3]].forEach(([col, lw]) => { c.strokeStyle = col; c.lineWidth = lw * (1 - k * 0.5); c.beginPath(); c.ellipse(Math.round(p.x), Math.round(p.y), rx, ry, 0, 0, 7); c.stroke(); });
    c.restore();
  }
  drawFireSlash(c, p, k) {   // a flaming crescent from a kick
    const sh = fxSheet(FX_SPRITES.slash);
    if (sh) { const R = 70 + k * 40; c.save(); c.translate(Math.round(p.x), Math.round(p.y)); c.rotate(p.rot); c.scale(p.dir * p.s, p.s); c.globalAlpha = 1 - k; c.translate(-30 + R * 0.8, 0); fxFit(c, sh, k > 0.45 ? 1 : 0, 1.6 * R, "h", -1); c.restore(); return; }   // the strip is drawn convex-left: mirror it so the bulge leads the kick
    c.save(); c.translate(Math.round(p.x), Math.round(p.y)); c.rotate(p.rot); c.scale(p.dir * p.s, p.s); c.globalAlpha = 1 - k;
    [["#ff3d1a", 16], ["#ff8a1f", 9], ["#fff2a8", 3]].forEach(([col, lw]) => { c.strokeStyle = col; c.lineWidth = lw; c.lineCap = "round"; c.beginPath(); c.arc(-30, 0, 70 + k * 40, -0.9, 0.9); c.stroke(); });
    c.restore();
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
    this.realTime += real;
    if (this.koPunchT > 0) this.koPunchT = Math.max(0, this.koPunchT - real);
    if (this.superZoomT > 0) this.superZoomT = Math.max(0, this.superZoomT - real);
    this.lighting.update(real);
    if (this.slowmo > 0) { this.slowmo = Math.max(0, this.slowmo - real); dt *= 0.3; if (!this.slowmo) this.koFocus = null; }
    this.impact = Math.max(0, this.impact - real);
    this.updateCamera(real);
    this.time += dt;
    if (this.stageId !== "holiday-house") for (const s of this.flakes) { s.y += s.v * dt; s.x += Math.sin(this.time + s.s) * 20 * dt; if (s.y > H) { s.y = -10; s.x = rand(0, W); } }
    this.shake = Math.max(0, this.shake - dt * 60);
    if (this.shake <= 0) this.shakeDir = null;
    this.whiteout = Math.max(0, this.whiteout - dt);
    for (const c of this.combos) c.t += dt;
    this.combos = this.combos.filter((c) => c.t < 1.3);
    for (const t of [0, 1]) {
      const hp = this.fighters.length ? this.teamHp(t) : 1;
      if (hp >= this.hpLag[t]) { this.hpLag[t] = hp; this.hpLagHold[t] = 0; }
      else if ((this.hpLagHold[t] += dt) > 0.45) this.hpLag[t] = Math.max(hp, this.hpLag[t] - dt * 0.9);
    }
    if (this.dark) this.dark = Math.max(0, this.dark - dt);
    for (const p of this.parts) { p.t += dt; if (p.vx !== undefined) { p.x += p.vx * dt; p.y += p.vy * dt; if (p.nograv) { p.vx *= 1 - Math.min(1, dt * 4); p.vy *= 1 - Math.min(1, dt * 4); } else p.vy += (p.g ?? 1600) * dt; }
      if (p.type === "brick") { p.rot += p.spin * dt; if (p.y > GROUND - 10 && p.vy > 0) { p.y = GROUND - 10; p.vy *= -p.bounce; p.vx *= 0.85; p.spin *= 0.7; if (Math.abs(p.vy) < 140) p.vy = 0; } } }   // FGDF-56: toy bricks bounce on the floor
    this.parts = this.parts.filter((p) => p.t < p.life);
    for (const p of this.pops) p.t += dt;
    this.pops = this.pops.filter((p) => p.t < (p.big ? 0.62 : 0.44));

    this.snapFighters();   // polish 2p: specials that start on the same tick see the same world whichever was pressed first
    if (this.casts.length) {
      for (const c of this.casts.slice()) {
        if (this.phase !== "fight") { c.f.cast = null; this.casts.splice(this.casts.indexOf(c), 1); continue; }
        c.t += dt;
        const rw = this.rushOf(c.char);
        if (rw?.windDust && c.t > 0.12 && !c.f.ko) {   // feet spinning in one spot: dust kicked back and puffs of smoke billowing behind the shoes (never over the leg wheel)
          c.dustT = (c.dustT || 0) + dt;
          if (c.dustT > 0.05) { c.dustT = 0; const side = -c.f.face || -1; this.dust(c.f.x + side * 24, GROUND - 8, side, 2);
            if (Math.random() < 0.5) this.parts.push({ type: "puff", x: c.f.x + side * rand(50, 90), y: GROUND - rand(0, 16), vx: side * rand(60, 160), vy: rand(-90, -30), nograv: true, t: 0, life: rand(0.35, 0.55), s: rand(0.6, 1.0) }); }
        }
        if (c.t >= c.dur) { this.casts.splice(this.casts.indexOf(c), 1); c.f.cast = null; if (!c.f.ko) { const pr = this.projectileOf(c.char); if (pr?.ride) { c.f.spLock = true; c.f.spPoseT = 0; } else { c.f.spPoseDur = pr?.recover ?? SPECIAL_RELEASE; c.f.spPoseT = c.f.spPoseDur; } this.doSpecial(c.f, c.char, c.target); } }
      }
    }
    this.tickX = null;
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
    this.snapFighters(); this.updateEnts(dt); this.tickX = null;   // every special in flight sees the fighters where this tick left them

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
    if (win >= 0) {
      this.score[win]++;
      for (const f of this.fighters) if (f.team === win && !f.ko) { f.winHopT = 0.42; f.winHopDur = 0.42; }
    }
    this.sfx.win();
    this.hooks.onRoundEnd && this.hooks.onRoundEnd(win);
  }

  animOnly(dt) { for (const f of this.fighters) f.animT += dt; }

  // the x another fighter is seen at: inside physics()' per-fighter pass, its start-of-tick x, so who the loop reaches first never matters
  seenX(o) { return this.tickX?.get(o)?.x ?? o.x; }
  seenY(o) { return this.tickX?.get(o)?.y ?? o.y; }
  snapFighters() { this.tickX = new Map(this.fighters.map((f) => [f, { x: f.x, y: f.y, stun: f.stun, ko: f.ko }])); }
  // was f knocked out of its own special at the start of this pass? (a rival special catching it on the same tick is a trade, not an interrupt)
  seenDown(f) { const s = this.tickX?.get(f); return s ? s.ko || s.stun > 0 : f.ko || f.stun > 0; }
  // --- Winter Backyard planter wall (stage geometry; inert on stages without STAGES[].geometry) ---
  stageWall() { return this.stagePicked ? STAGES.find((s) => s.id === this.stageId)?.geometry?.wall || null : null; }   // only once a match has picked its stage
  // standing surface of the wall top at x (the snowy cedar cap, drawn sloping down toward the camera on the right)
  wallTop(w, x) { const k = clamp((x - w.x0) / (w.slopeEnd - w.x0), 0, 1); return w.top0 + (w.top1 - w.top0) * k; }
  onWallTop(w, x) { return x >= w.x0 - 6 && x <= w.x1; }
  // the surface under a fighter: the wall top while standing on it, otherwise the floor
  surfY(f) { const w = f.plat ? this.stageWall() : null; return w ? this.wallTop(w, f.x) : GROUND; }
  // standing on a surface (floor or wall top), not airborne
  standing(f) { return f.y >= GROUND - 1 || (!!f.plat && !!this.stageWall()); }
  // the right-hand wall for a body at height y: the planter face for anything below its top, else the arena edge
  rightWallAt(y) { const w = this.stageWall(); return w && y > w.top1 + 4 ? Math.min(RIGHT, w.face) : RIGHT; }
  rightWallFor(f) { return f.plat ? RIGHT : this.rightWallAt(f.y); }
  resolveStageWall(f, prevY) {
    const w = this.stageWall(); if (!w) return;
    if (f.plat) {
      if (f.vy < -1) f.plat = false;                                   // jumped or knocked up off the top
      else if (!this.onWallTop(w, f.x)) f.plat = false;                // walked / slid off the left end: normal fall
      else { f.y = this.wallTop(w, f.x); f.vy = 0; return; }
    }
    const top = this.wallTop(w, f.x);
    if (f.vy >= 0 && this.onWallTop(w, f.x) && prevY <= top + 2 && f.y >= top && f.y < GROUND - 1) {
      if (f.atk?.m.air) { f.atk = null; f.nextAttack = null; f.chainBuffer = null; f.chainQueue = null; }
      if (prevY < top - 1 && f.vy > CRASH_VY) this.landPuff(f);
      f.plat = true; f.y = top; f.vy = 0; f.airAtk = false;
      return;
    }
    if (f.x > w.face && f.y > this.wallTop(w, Math.max(f.x, w.face)) + 4) {   // below the top: the planter face is solid
      const hard = (f.stun > 0 || f.ko) && !f.downed && f.vx > 480;
      f.x = w.face;
      if (hard) { f.vx = -Math.abs(f.vx) * 0.45; f.vy = Math.min(f.vy, -380); this.shake = Math.max(this.shake, 10); this.dust(f.x - 24, f.y - 60, -1, 7, true); }
      else if (f.vx > 0) f.vx = 0;
    }
  }
  // safety net after specials / separation moved bodies: nobody stands inside the planter or floats off its top
  enforceStageWall() {
    const w = this.stageWall(); if (!w) return;
    for (const f of this.fighters) {
      if (f.ride) continue;
      if (f.plat) {
        if (!this.onWallTop(w, f.x)) f.plat = false;
        else if (f.vy >= 0) { f.y = this.wallTop(w, f.x); f.vy = 0; }
        continue;
      }
      if (f.x > w.face && f.y > this.wallTop(w, Math.max(f.x, w.face)) + 4) { f.x = w.face; if (f.vx > 0) f.vx = 0; }
    }
  }

  physics(dt, frozenInputs) {
    // polish 2p: three passes. 1) each fighter thinks and moves, seeing the others where they stood at the start of the tick;
    // 2) every active strike is tested against the same moved world; 3) all of them connect at once, then moves end and anims are picked.
    // A single pass let team 0 (P1) always act first: its hit cancelled a P2 strike landing on the same tick, and it saw P2 a tick late.
    this.snapFighters();
    const stepped = [];
    // pass 0: special modes (rush riders carry, clash and hit) before anyone's clocks run, so a rider never catches one side a tick later
    for (const f of this.fighters) {
      if (this.time < f.hitStopUntil) continue;
      // special modes
      if (f.mode) {
        const m = f.mode; m.t += dt; this.spCtx = m.sp || null;
        if (m.rule) this.ruleRiderStep(f, m, dt);
        else if (m.type === "flop") { if (m.t > 0.25 && f.y >= GROUND - 1) { f.mode = null; f.vx = 0; this.shake = 24; this.boom(f.x, GROUND - 20, ["#fff", "#e8364a", "#cfe8ff"]); this.areaHit({ team: f.team, owner: f }, f.x, 380, 20, 1000, 0.7); this.sfx.hit(true); } }
        else if (m.type === "stocking") { f.vx = 0; if (m.t > m.dur) { f.mode = null; this.hurt(f, 20, Math.sign(f.x - m.by.x || 1) * 700, 900, 0.5, m.by, true); } }
        this.spCtx = null;
      }
    }
    for (const f of this.fighters) {
      if (this.time < f.hitStopUntil) continue;
      f.animT += dt; f.hitT += dt; f.hitFlash = Math.max(0, f.hitFlash - dt); f.spFlashT = Math.max(0, (f.spFlashT || 0) - dt); f.recoilT = Math.max(0, (f.recoilT || 0) - dt); f.spRecoilT = Math.max(0, (f.spRecoilT || 0) - dt); f.winHopT = Math.max(0, (f.winHopT || 0) - dt); f.squashT = Math.max(0, (f.squashT || 0) - dt); f.flipT = Math.max(0, (f.flipT || 0) - dt); f.paintT = Math.max(0, (f.paintT || 0) - dt); f.burnT = Math.max(0, (f.burnT || 0) - dt); f.jitT = Math.max(0, (f.jitT || 0) - dt); f.tumbleT = Math.max(0, (f.tumbleT || 0) - dt); f.danceT = Math.max(0, (f.danceT || 0) - dt); f.scrambleT = Math.max(0, (f.scrambleT || 0) - dt); f.spikeT = Math.max(0, (f.spikeT || 0) - dt); f.spikeAge = (f.spikeAge || 0) + dt; if (!f.jitT) f.jitA = 0;
      if (f.steamT > 0) { f.steamT -= dt; f.steamAcc = (f.steamAcc || 0) + dt; while (f.steamAcc > 0.03) { f.steamAcc -= 0.03; const h = bodyExtent(fightAtlas(f.char)).h; this.parts.push({ type: "steam", x: f.x + rand(-34, 34), y: f.y - rand(h * 0.3, h * 0.95), r: rand(16, 28), rise: rand(110, 190), ph: rand(0, 6), t: 0, life: rand(0.7, 1.0) }); } }
      if (f.burn) this.burnStep(f, dt);
      if (f.stinkT > 0) { f.stinkT = Math.max(0, f.stinkT - dt); if (f.ko) f.stinkT = 0; if (!(f.stinkT > 0)) f.input = this.stinkInput(f); }   // t197u: the stink wears off: the stick reads normally again
      if (f.rolling && !f.rollHeld) this.advanceRoll(f, dt, 0);   // finish a leftover 360 after the mat lets go
      if (f.guard && (f.ko || f.atk || f.mode || f.cast || f.stun > 0 || !this.standing(f) || axis(f.input))) f.guard = false;
      f.guardFlash = Math.max(0, (f.guardFlash || 0) - dt);
      f.inv = Math.max(0, f.inv - dt); f.spPoseT = Math.max(0, (f.spPoseT || 0) - dt);
      if (!f.ko && !frozenInputs && !f.dummy) f.meter = Math.min(100, f.meter + dt * 5);
      if (f.meter < 100) f.spCue = false;
      else if (!f.spCue && !f.ko && !f.dummy && f.pid !== "cpu" && this.phase === "fight") { f.spCue = true; this.sfx.specialReady(); }
      if (f.ko) {
        f.koT += dt;
        if (f.koSpin) {
          if (!f.koSpin.landed && !this.standing(f)) f.koSpin.angle = Math.min(f.koSpin.turns * Math.PI * 2, f.koSpin.angle + Math.PI * 2 * 2.8 * dt);
          else if (f.koSpin.bounceT > 0) f.koSpin.bounceT = Math.max(0, f.koSpin.bounceT - dt);
        }
      }
      if (f.trail) {
        for (let ti = 0; ti < f.trail.length; ti++) {
          const sl = f.trail[ti];
          if (sl.active) { sl.age += dt; if (sl.age > 0.18) sl.active = false; }
        }
        const wantsTrail = !f.ko && !this.reduceStageMotion() && !this.lighting.isOff() && (
          f.mode?.type === "rush" || f.cast || f.spPoseT > 0 || f.spLock ||
          f.tumbleT > 0 || (f.stun > 0 && Math.hypot(f.vx, f.vy) > 420)
        );
        if (wantsTrail) {
          f.trailAcc = (f.trailAcc || 0) + dt;
          if (f.trailAcc >= 0.034) {
            f.trailAcc = 0;
            const at = f.char && fightAtlas(f.char);
            const [trRow, trIdx] = at ? this.atlasPick(f, at) : ["sp", 0];
            const sl = f.trail[f.trailHead];
            sl.active = true; sl.x = f.x; sl.y = f.y; sl.face = f.face; sl.row = trRow; sl.idx = trIdx; sl.age = 0;
            sl.tint = f.tumbleT > 0 ? "#ff7ec8" : (f.team === 0 ? "#5ceeff" : "#ffb84d");
            f.trailHead = (f.trailHead + 1) % f.trail.length;
          }
        }
      }
      // movement
      if (f.rollLock && !f.rolling && !f.stun && this.standing(f)) f.rollLock = false;
      if (f.slide) { const sl = f.slide; sl.t += dt; const k = Math.min(1, sl.t / sl.dur); f.x = sl.x0 + (sl.x1 - sl.x0) * (1 - (1 - k) * (1 - k)); f.vx = 0; if (k >= 1 || f.ko) f.slide = null; }   // FGDF-53: Paul's blunderbuss recoil
      if (f.spLock && f.spPoseT <= 0 && !f.ride) { f.spLock = f.spLand = false; f.spRow = null; }
      if (f.ride && !this.ents.includes(f.ride)) this.dismountRide(f, f.ride);   // polish 2p: never left riding a special that is gone
      if (f.ride) { f.vx = 0; f.vy = 0; f.y = GROUND; f.x = clamp(f.ride.x, LEFT, RIGHT); f.face = f.ride.face || f.face; f.anim = "idle"; continue; }
      const busy = f.ko || f.stun > 0 || f.mode || f.cast || this.recovering(f) || frozenInputs;
      const onGround = this.standing(f);
      // t215u: hold down to crouch (grounded, free or in a crouch move); a standing move started first finishes standing
      const wasCrouch = f.crouch;
      f.crouch = !busy && !f.dummy && onGround && !!f.input?.d && (!f.atk || f.atk.move === "clk" || f.atk.move === "cup");
      f.crouchT = f.crouch ? (wasCrouch ? (f.crouchT || 0) + dt : 0) : 0;
      if (!busy && !f.dummy) {
        let dir = axis(f.input);
        if ((f.atk && onGround) || f.crouch) dir = 0;
        const speed = 540;
        if (dir) {
          f.vx = dir * speed;
          if (!f.atk) { this.aim(f, dir); f.spPoseT = 0; }
        }
        else if (onGround) f.vx *= Math.pow(0.0005, dt);
        if (!dir && !f.atk && !f.spPoseT && onGround && Math.abs(f.vx) <= 60) {
          const e = this.nearestEnemy(f), dx = e ? this.seenX(e) - f.x : 0;
          if (Math.abs(dx) > 8 && f.aimSide !== Math.sign(dx)) {
            f.face = Math.sign(dx);
            f.aimSide = 0;
          }
        }
      } else if (onGround && !f.mode) {
        f.vx *= Math.pow(0.02, dt);
      }
      if (f.stun > 0) f.stun -= dt;
      if (f.downed && f.stun <= 0 && this.standing(f)) { f.downed = false; f.inv = Math.max(f.inv, WAKEUP_INV); f.combo = null; f.freeT = COMBO_GRACE; }
      f.freeT = f.stun <= 0 && this.standing(f) ? (f.freeT || 0) + dt : 0;
      if (f.combo && f.freeT >= COMBO_GRACE) f.combo = null;
      if (!f.mode?.rule) f.vy += 3200 * dt;
      const airborne = !this.standing(f);
      const prevY = f.y;
      f.x += f.vx * dt; f.y += f.vy * dt;
      this.resolveStageWall(f, prevY);
      if (f.y >= GROUND) {
        if (airborne && f.vy > CRASH_VY) this.landPuff(f);
        if (airborne && f.ko && f.koSpin && !f.koSpin.landed) {
          f.koSpin.landed = true;
          f.koSpin.bounceDur = 0.28;
          f.koSpin.bounceT = 0.28;
          f.koSpin.bounceAmp = clamp(Math.abs(f.vy) * 0.045, 22, 46);
          this.dust(f.x, GROUND - 6, -Math.sign(f.vx || f.koSpin.dir || 1), 4);
        }
        if (airborne && f.atk?.m.air) { f.atk = null; f.nextAttack = null; f.chainBuffer = null; f.chainQueue = null; }   // t215u: a jump attack ends on landing
        f.y = GROUND; f.vy = 0; f.airAtk = false; f.plat = false;
      }
      if (f.x < LEFT || f.x > this.rightWallFor(f)) {
        const side = f.x < LEFT ? 1 : -1, hard = (f.stun > 0 || f.ko) && !f.downed && Math.abs(f.vx) > 480;
        f.x = side > 0 ? LEFT : this.rightWallFor(f);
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
      if (f.atk && !frozenInputs) f.atk.t += dt;
      stepped.push(f);
    }
    this.tickX = null;
    const hits = [];
    if (!frozenInputs) for (const f of stepped) {
      const a = f.atk; if (!a) continue; const m = a.m;
      if (a.t >= m.startup && a.t < m.startup + m.active) {
        const tip = this.strikeTip(f, a);
        const hy = f.y - (m.kind === "kick" ? 75 : 145);
        for (const o of this.fighters) {
          if (o.team === f.team || o.ko || a.hit.has(o.pid)) continue;
          const dx = (o.x - f.x) * f.face;
          if (dx <= -30 || (!tip && (dx >= m.range + 45 || Math.abs(o.y - 100 - hy) >= 150))) continue;
          const at = this.normalImpact(f, o, a, hy, tip);
          if (at) { at.zone = hitZone({ move: a.move, hy: tip ? tip.y : hy, o, hurtTop: this.hurtTop(o), crouched: this.crouching(o) }); hits.push({ f, o, a, m, at }); }   // t222u
        }
      }
    }
    for (const { f, o, a, m, at } of hits) {
      if (this.blocked(o, f, m, at)) { a.hit.add(o.pid); continue; }
      const counter = !!o.atk && o.atk.t < o.atk.m.startup;   // polish r2: struck during your own wind-up
      if (this.hurt(o, m.dmg, f.face * m.kb, m.up, m.heavy ? 0.45 : 0.3, f, !!m.heavy, at, f.face)) {
        a.hit.add(o.pid);
        if (counter) {
          const until = Math.max(f.hitStopUntil, o.hitStopUntil) + HIT_STOP.counter; f.hitStopUntil = until; o.hitStopUntil = until;
          if (!(this.time < (f.counterPopT || 0))) { f.counterPopT = this.time + 2; this.pops.push({ text: "COUNTER!", x: at.x, y: at.y - 150, t: 0, color: "#ffd23f", small: true }); }
        }
      }
    }
    for (const f of stepped) {
      if (f.atk && !frozenInputs) {
        const a = f.atk, m = a.m;
        if (a.t > m.startup + m.active + m.recover) {
          const landed = a.hit.size > 0, from = a.move;
          f.atk = null;
          if (from === "clk" || from === "cup") f.crouchT = 1;
          const queued = f.nextAttack || (landed && f.chainBuffer);
          f.nextAttack = null; f.chainBuffer = null; f.chainQueue = null;
          const jumpLate = !queued && f.jumpAt != null && this.time - f.jumpAt <= JUMP_BUFFER; f.jumpAt = null;
          if (queued) {
            const { move, face } = queued;
            this.attack(f.pid, move, face, landed && f.chainN < 4 && CHAIN[from]?.includes(move));
          } else if (jumpLate) this.jump(f.pid);
        }
      }
      if (f.blockT > 0) f.blockT = Math.max(0, f.blockT - dt);
      // animation state
      if (f.ko) f.anim = "sad";
      else if (this.phase === "over" && this.winner === f.team) f.anim = "wave";
      else if (this.phase === "over") f.anim = "sad";
      else if (f.stun > 0) f.anim = "sad";
      else if (f.y < GROUND - 2 && !this.standing(f)) f.anim = "jump";
      else if (Math.abs(f.vx) > 60 && !f.atk) f.anim = f.vx > 0 ? "runR" : "runL";
      else f.anim = "idle";
    }
    // polish r2: buffered presses and special cancels fire after every fighter has stepped (as if pressed between ticks: order-free)
    // (who is free is decided for everyone first; normals and jumps start before specials, so one side's special never eats the other's press)
    const fire = [];
    for (const f of stepped) {
      if (f.spBuf && f.atk === f.spBuf.a && f.atk.hit.size > 0 && !frozenInputs && f.meter >= 100 && !this.projectileLive(f)
        && this.time - f.spBuf.at <= SP_CANCEL_BUF + f.atk.m.startup + f.atk.m.active) { f.spBuf = null; fire.push([f, "cancel"]); }
      if (f.spBuf && f.atk !== f.spBuf.a) f.spBuf = null;
      if (f.inBuf && !f.atk && !f.ko && f.stun <= 0 && !(f.blockT > 0) && !this.recovering(f) && !f.mode && !f.cast && !frozenInputs) {
        const b = f.inBuf; f.inBuf = null;
        if (this.time - b.at <= INPUT_BUFFER + dt / 2) fire.push([f, b.move]);
      }
    }
    for (const [f, mv] of fire) if (mv !== "sp" && mv !== "cancel") { if (mv === "jump") this.jump(f.pid); else this.attack(f.pid, mv); }
    for (const [f, mv] of fire) {
      if (mv === "sp") this.attack(f.pid, "sp");
      else if (mv === "cancel" && f.atk && !f.ko && f.stun <= 0) { f.atk = null; f.chainBuffer = f.chainQueue = f.nextAttack = null; this.acted(f); this.special(f); }
    }
    this.separate(dt);
    this.enforceStageWall();
  }

  // Soft body separation. Pairs of grounded, non-KO fighters outside special modes are
  // pushed apart to 2 * BODY_HALF, by at most PUSH_SPEED * dt per tick. The push is split
  // evenly (so walking into someone shoves them at half speed), except that an attacker
  // stays planted and a fighter pinned at a wall does not move: the other one yields.
  // Anyone more than PUSH_AIR above the floor is skipped, so jumping over still works.
  separate(dt) {
    const live = this.fighters.filter((f) => !f.ko && !f.mode && !f.ride && f.y >= GROUND - PUSH_AIR);
    for (let i = 0; i < live.length; i++) for (let j = i + 1; j < live.length; j++) {
      const a = live[i], b = live[j], dx = b.x - a.x;
      const overlap = pairGap(a, b) - Math.abs(dx);
      if (overlap <= 0) continue;
      // b ends up on this side of a. polish 2p: two bodies on the exact same x (a jump landing on a rival pinned at the wall) keep last
      // tick's order, else the one coming down is put on the arena-centre side; the old tiebreak (a.face) always favoured team 0.
      const side = Math.sign(dx) || Math.sign((b.sepX ?? b.x) - (a.sepX ?? a.x)) || (b.y < a.y ? Math.sign(W / 2 - a.x) : a.y < b.y ? Math.sign(b.x - W / 2) : 0) || (a.atk && !b.atk ? Math.sign(W / 2 - a.x) : b.atk && !a.atk ? Math.sign(a.x - W / 2) : 0) || a.face || 1;
      let wa = a.atk ? 0 : 1, wb = b.atk ? 0 : 1;
      if (!wa && !wb) wa = wb = 1;
      if ((side > 0 && a.x <= LEFT) || (side < 0 && a.x >= this.rightWallFor(a))) wa = 0;
      if ((side > 0 && b.x >= this.rightWallFor(b)) || (side < 0 && b.x <= LEFT)) wb = 0;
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
        if (b.x >= this.rightWallFor(b)) wb = 0;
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
      if (e.owner?.ride === e) {   // FGDF-52: stay glued after this tick's travel (and poof off only once it has finished moving)
        if (e.t >= e.life || e.life <= 0) this.dismountRide(e.owner, e); else this.rideFollow(e.owner, e);
      }
      if (e.dmg > 0) {
        for (const o of this.fighters) {
          if (o.team === e.team || o.ko || e.hit.has(o.pid) || (e.sp && o.inv > 0)) continue;
          let hitting = e.hits ? e.hits(e, o) : this.bodyHit(o, e.x, e.y, e.r || 60);
          if (hitting && o.plat && this.stageWall() && e.y > o.y + 40) hitting = false;   // a floor traveller passes under a fighter on the wall top
          if (hitting) {
            e.hit.add(o.pid);
            const dir = e.face || Math.sign(e.vx || o.x - e.x) || 1;
            this.hurt(o, e.dmg, dir * (e.kb || 300), e.up || 200, e.stun || 0.3, e.owner, e.dmg >= 9, { ...(e.hitAt ? e.hitAt(e, o) : { x: o.x, y: o.y - 110 }), zone: hitZone({ hy: e.y, o, hurtTop: this.hurtTop(o), crouched: this.crouching(o) }) });   // t222u: specials hit mid unless they land low
            if (e.single) { e.onHitSelf && e.onHitSelf(e); break; }
            if (e.kind === "chestnut" || e.kind === "snowball" || e.kind === "marsh") { e.life = 0; break; }
          }
        }
      }
      const sw = this.stageWall();
      if (sw && e.life > 0 && e.kind !== "cap") {
        const face = sw.face, low = e.y >= sw.top1 - 30;
        if (low && e.face > 0 && e.x + (e.half ?? e.r ?? 40) * 0.5 > face && e.x < face + 260 && !e.carry) {
          if (e.rule || e.kind === "projectile" || e.vx > 0) { e.life = 0; this.parts.push({ type: "pburst", x: face, y: e.y, t: 0, life: 0.16, big: false, dir: 1, cover: 0, block: true }); this.dust(face - 10, GROUND - 6, -1, 4, true); }
        }
      }
      if (e.x < -400 || e.x > W + 400) e.life = 0;
    }
    this.enforceStageWall();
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
    const still = !this.camera || this.reduceStageMotion() || this.lighting.isOff();
    let tx = W / 2, tz = 1;
    if (!still) {
      const live = this.fighters.filter((f) => !f.ko || f.koT < 1.5);
      if (live.length) {
        const xs = live.map((f) => f.x), lo = Math.min(...xs), hi = Math.max(...xs);
        tx = (lo + hi) / 2; tz = clamp(W / (hi - lo + 760), 1, 1.09);
      }
      if (this.superZoomT > 0 && !this.koFocus) {
        const su = clamp(this.superZoomT / 0.38, 0, 1);
        tx = tx * 0.4 + this.superZoomX * 0.6;
        tz = Math.max(tz, 1.0 + 0.13 * Math.sin(su * Math.PI * 0.78));
      }
      if (this.koFocus) { tx = this.koFocus.x; tz = 1.2 + (this.koPunchT > 0 ? 0.06 * (this.koPunchT / 0.26) : 0); }
    }
    const k = Math.min(1, dt * (this.koPunchT > 0 ? 15 : this.koFocus ? 7 : this.superZoomT > 0 ? 9 : 3.2));
    this.cam.z += (tz - this.cam.z) * k;
    const half = W / (2 * this.cam.z);
    this.cam.x += (clamp(tx, half, W - half) - this.cam.x) * k;
    this.cam.x = clamp(this.cam.x, half, W - half);
  }

  // --- Rendering ----------------------------------------------------------
  render() {
    const tRender0 = typeof performance !== "undefined" ? performance.now() : 0;
    const c = this.ctx;
    if (this.renderScale !== 1 && c.setTransform) c.setTransform(this.renderScale, 0, 0, this.renderScale, 0, 0);
    c.save();
    if (this.shake > 0) {
      if (this.shakeDir) {
        const s = Math.sin(this.realTime * 95) * this.shake;
        c.translate(s * this.shakeDir.x + rand(-this.shake * 0.3, this.shake * 0.3), s * this.shakeDir.y + rand(-this.shake * 0.3, this.shake * 0.3));
      } else {
        c.translate(rand(-this.shake, this.shake), rand(-this.shake, this.shake));
      }
    }
    { const cf = this.ents.find((e) => e.kind === "chordfx"); if (cf && cf.beat > 0.001 && !this.reduceStageMotion()) { const s = 1 + 0.016 * cf.beat, ay = H * 0.64; c.translate(W / 2, ay); c.scale(s, s); c.translate(-W / 2, -ay); } }   // FGDF-45: the screen gently pulses to the chord's beat
    const z = this.cam.z;
    if (z > 1.0005) { const ay = H * 0.64; c.translate(W / 2, ay); c.scale(z, z); c.translate(-this.cam.x, -ay); }
    const holidayHouse = this.stageId === "holiday-house";
    if (holidayHouse) {
      const pad = Math.ceil(this.shake);
      c.save(); c.translate(-pad, -pad);
      this.houseBackdrop.draw(c, this.img.stage, this.time-this.stageClockStart, W+pad*2, H+pad*2, this.reduceStageMotion(), this);
      c.restore();
    } else if (this.stageId === "fireside") {
      // Fireside Den v2: parallax pixel layers (src/firesideStage.js); the still composite covers the atlas load.
      const pad = Math.ceil(this.shake);
      c.save(); c.translate(-pad, -pad); c.imageSmoothingEnabled = false;
      if (!this.fireside.draw(c, this, W, W + pad * 2, H + pad * 2)) {
        this.fireside.prepare();
        if (this.img.stage?.naturalWidth) c.drawImage(this.img.stage, 0, 0, W + pad * 2, H + pad * 2);
      }
      c.restore();
    } else {
      this.villageBackdrop.draw(c, this.img.stage, this, W, H, this.reduceStageMotion());
    }
    if (this.dark) { c.fillStyle = `rgba(10,5,30,${Math.min(0.65, this.dark * 0.5)})`; c.fillRect(-20, -20, W + 40, H + 40); }
    this.lighting.drawFloorBounce(c, this.stageId, GROUND, this.time - this.stageClockStart, this.reduceStageMotion());
    // ents behind fighters
    for (const e of this.ents) if (BEHIND_KINDS.has(e.kind)) this.drawEnt(e);
    for (const f of this.drawOrder()) this.drawFighter(f);
    for (const e of this.ents) if (!BEHIND_KINDS.has(e.kind)) this.drawEnt(e);
    if (this.impact > 0) { c.fillStyle = `rgba(8,4,26,${Math.min(0.5, this.impact * 9)})`; c.fillRect(-40, -40, W + 80, H + 80); }
    this.drawParts();
    const perfOff = this.lighting.isOff();
    if (!perfOff) {
      this.lighting.drawSelectiveBloom(c, this, W, H, this.reduceStageMotion());
      if (this.stageId === "fireside") this.fireside.foreground(c, W, H, this.time - this.stageClockStart, this.reduceStageMotion());
    }
    c.restore();
    // Keep the near flakes soft/sparse and the HUD completely unobscured.
    if (!perfOff) {
      if (holidayHouse) {
        this.houseBackdrop.foreground(c, this.time-this.stageClockStart, W, H, this.reduceStageMotion());
      } else if (this.stageId !== "fireside") {   // Winter Village crisp 16-bit foreground pixel snow
        this.villageBackdrop.foreground(c, this, W, H, this.reduceStageMotion());
      }
    }
    if (this.whiteout > 0) { c.save(); c.globalAlpha = Math.min(0.55, this.whiteout * 2.6); c.fillStyle = "#fff"; c.fillRect(0, 0, W, H); c.restore(); }
    this.casts.forEach((c, i) => this.drawFlash(c, i));
    this.drawHud();
    this.drawCombos();
    if (this.renderScale !== 1 && c.setTransform) c.setTransform(1, 0, 0, 1, 0, 0);
    if (tRender0) this.lighting.recordFrame(tRender0, performance.now() - tRender0);
    if (this.phase === "intro") {
      if (ROUND_INTRO - this.introT < .8) this.drawVersus();
      else this.drawBanner("ROUND " + this.round, Math.max(0, ROUND_INTRO - this.introT - .8), "GET READY");
    }
    else if (this.phase === "over") this.drawResult();
    else if (this.phase === "fight" && this.timer > (this.hooks.demo ? 12 : ROUND_TIME) - FIGHT_BANNER.t) this.drawBanner("FIGHT!", 1, null, undefined, FIGHT_BANNER);   // t195u: short, small, high
  }


  drawFighter(f) {
    if (f.ride) return;   // FGDF-52: she IS the special (the hedgehog / the capybara ride); don't draw a second copy of her
    const c = this.ctx;
    const [row, frames, fps] = ANIM[f.anim];
    let frame = Math.floor(f.animT * fps) % frames;
    if (f.ko) frame = Math.min(4, 3 + Math.floor(f.koT * 3));
    if (f.anim === "jump") frame = jumpCel(f);
    const w = CELL_W * SCALE, h = CELL_H * SCALE;
    // Stepped 16-bit pixel-grid contact shadow (quantized 4px art grid + dithered rim, zero vector bull's-eye)
    const shadowW = f.char && fightAtlas(f.char) ? Math.max(40, 78 * rankScale(fightAtlas(f.char))) : 78;
    const surf = this.shadowSurf(f);
    const airK = clamp(1 - (surf - f.y) / 760, 0.35, 1);
    this.drawPixelShadow(c, f.x, surf + 4, shadowW * airK, (13 * shadowW / 74) * (0.68 + 0.32 * airK), airK);
    if (f.mode && f.mode.type === "stocking") { fx.stocking(c, f.x, f.y - 10, 1.1, f.mode.t); this.drawTag(f, f.y - 260); return; }
    const showingSpecial = f.cast || f.spPoseT > 0 || !!f.towerE || !!f.mode?.rule || f.mode?.type === "rodeo" || f.mode?.type === "flop";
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
    // fallback sprite flash omitted (atlas fighters use silhouette-masked source-atop flash)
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
  sp2Pick(f) {
    const cc = f.cast ? (this.rushOf(f.cast.char) || this.projectileOf(f.cast.char)) : null;
    if (cc?.row) { const q = cc.castSeq; return [cc.row, cc.castFps ? q[Math.floor(f.cast.t * cc.castFps) % q.length] : q[Math.min(q.length - 1, Math.floor(f.cast.t / f.cast.dur * q.length))]]; }
    if (f.towerE) return [f.towerE.proj.row, f.towerE.pose];
    if (f.mode?.type === "rush" && f.mode.cfg.row) { const q = f.mode.cfg.loop; return [f.mode.cfg.row, q[Math.floor(f.mode.t * f.mode.cfg.loopFps) % q.length]]; }
    if (f.spRow && f.spPoseT > 0 && !f.atk) { const q = f.spRow.seq, el = 1 - f.spPoseT / (f.spPoseDur || SPECIAL_RELEASE); return [f.spRow.row, q[Math.min(q.length - 1, Math.floor(el * q.length))]]; }
    return null;
  }
  atlasPick(f, at) {
    const rows = facingRows(at, f.face);
    if (f.ko) return ["fail", Math.min(rows.fail.frames.length - 1, Math.floor(f.koT * 9))];
    if (this.phase === "over") return this.winner === f.team ? ["wave", Math.floor(f.animT * 8) % rows.wave.frames.length] : ["fail", Math.min(rows.fail.frames.length - 1, 3 + Math.floor(f.animT * 3))];
    if (f.stun > 0) return flinchPick(f, rows);   // t222u: hit_hi / hit_mid / hit_lo by zone, "hit" fallback
    const [spStart, spEnd] = at.meta.strike.sp;
    const sp2 = this.sp2Pick(f); if (sp2) return sp2;   // FGDF-55/56: Mars's breakdance and Ares's tower use a second special row (the old specials keep the first)
    const wind = f.cast && this.rushOf(f.cast.char)?.wind;   // Esther: the feet-spin wheel frames loop through the wind-up
    if (wind && f.cast.t > 0.12) return ["sp", wind[Math.floor(f.cast.t * this.rushOf(f.cast.char).windFps) % wind.length]];
    if (f.cast) { const n = this.vineOf(f.cast.char)?.castFrames || spStart; return ["sp", Math.min(n - 1, Math.floor(f.cast.t / f.cast.dur * n))]; }
    if (f.vineE) { const e = f.vineE; return ["sp", e.phase === "reel" ? 4 : e.phase === "bonk" ? (e.pt < e.proj.bonkAt * 0.6 ? 5 : 6) : e.phase === "fling" ? 6 : 3]; }   // Faya: lash 3, reel 4, bonk 5-6
    if (f.matE?.proj.jog) return ["sp", f.matE.t < 0.1 ? 3 : 4 + Math.floor((f.matE.t - 0.1) * f.matE.proj.jog) % 4];   // Liliya: steps on (3), then jogs in place on the treadmill (4-7)
    if (f.matE) { const t = f.matE.t; return ["sp", t < 0.14 ? 3 : t < 0.4 ? 4 : 5 + (Math.floor((t - 0.4) / 0.7) % 2)]; }   // Inna: push 3, rise 4, tree pose 5-6
    if (f.mode?.type === "rodeo" || f.mode?.type === "flop") return ["sp", spEnd];
    if (f.mode?.type === "rush") return ["sp", spStart + Math.floor(f.mode.t * f.mode.cfg.spinFps) % (spEnd - spStart + 1)];   // the spin loop
    if (f.spPoseT > 0 && !f.atk) {
      const n = rows.sp.frames.length, elapsed = 1 - f.spPoseT / (f.spPoseDur || SPECIAL_RELEASE);
      if (f.spLand && spEnd < n - 1) return ["sp", Math.min(n - 1, spEnd + 1 + Math.floor(elapsed * (n - 1 - spEnd)))];   // rush landing
      return ["sp", Math.min(n - 1, spStart + Math.floor(elapsed * (n - spStart)))];
    }
    if (f.atk) {
      const a = f.atk, req = a.animMove || a.move, name = rows[req] ? req : ROW_FALLBACK[req] || req, r = rows[name];
      if (r) return [name, attackFrame(r.frames.length, at.meta.strike[name], a.m, a.t, r.ms)];
    }
    if (f.y < GROUND - 2 && !this.standing(f)) return ["jump", jumpCel(f)];
    if (f.crouch && rows.crouch) { const r = rows.crouch; return ["crouch", f.crouchT * 1000 < r.ms[0] ? 0 : r.frames.length - 1]; }   // t215u: squat in, then hold
    if (Math.abs(f.vx) > 60) return ["run", Math.floor(f.animT * 12) % rows.run.frames.length];
    return ["idle", Math.floor(f.animT * 6) % rows.idle.frames.length];
  }

  drawFighterAtlas(f, at, name = f.name) {
    const c = this.ctx;
    const [row, idx] = this.atlasPick(f, at);
    const still = this.reduceStageMotion();
    // Pre-allocated rush ghost afterimages drawn behind the main fighter (zero per-frame allocations)
    if (f.trail && !still) {
      for (let ti = 0; ti < f.trail.length; ti++) {
        const sl = f.trail[ti];
        if (!sl.active) continue;
        const a = Math.max(0, 1 - sl.age / 0.20) * 0.42;
        if (a <= 0.01) continue;
        c.save();
        c.translate(Math.round(sl.x), Math.round(sl.y));
        this.lighting.drawTintedAfterimage(c, (o) => drawFightFrame(o, at, sl.row, sl.idx, sl.face), sl.tint || (f.team === 0 ? "#5ceeff" : "#ffb84d"), a);
        c.restore();
      }
    }
    c.save();
    c.translate(Math.round(f.x), Math.round(f.y));
    const h = bodyExtent(at).h;
    // Hitstop micro-vibration: directional +-2-3 px buzz while frozen
    if (this.time < f.hitStopUntil && !still) {
      const vibDir = f.hitStopDir || f.recoilDir || -f.face || 1;
      const vib = ((Math.floor(this.realTime * 60 + 0.25) % 2) ? 1 : -1) * (f.ko ? 3 : 2.5);
      c.translate(Math.round(vibDir * vib), 0);
    }
    // Special cast wind-up: pulsing team-color ground glow + anticipation crouch/squash -> release stretch
    if (f.cast && !f.ko && !still) {
      const p = clamp(f.cast.t / (f.cast.dur || SPECIAL_CAST), 0, 1);
      const col = TEAMS[f.team]?.color || "#ffcf33";
      const rx = 50 + 36 * p + Math.sin(this.realTime * 30) * 6, ry = 14 + 8 * p;
      c.save();
      c.fillStyle = col; c.globalAlpha = 0.22 + 0.38 * p;
      c.beginPath(); c.ellipse(0, 2, rx, ry, 0, 0, Math.PI * 2); c.fill();
      c.strokeStyle = "#fff8d6"; c.lineWidth = 3; c.globalAlpha = 0.45 + 0.45 * p;
      c.beginPath(); c.ellipse(0, 2, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2); c.stroke();
      c.restore();
      if (p < 0.55) {
        const sq = Math.sin((p / 0.55) * Math.PI * 0.5);
        c.scale(1 + 0.09 * sq, 1 - 0.11 * sq);
      } else {
        const st = (p - 0.55) / 0.45;
        c.scale(1 + 0.09 * (1 - st) - 0.05 * st, 1 - 0.11 * (1 - st) + 0.08 * st);
      }
    }
    // Winner celebration hop + landing squash when round ends
    if (this.phase === "over" && f.winHopT > 0 && !f.ko && !still) {
      const u = 1 - f.winHopT / (f.winHopDur || 0.42);
      if (u < 0.75) {
        const hu = u / 0.75, lift = Math.sin(hu * Math.PI) * 34, stretch = Math.sin(hu * Math.PI);
        c.translate(0, -Math.round(lift));
        c.scale(1 - 0.05 * stretch, 1 + 0.07 * stretch);
      } else {
        const su = (u - 0.75) / 0.25, sq = Math.sin(su * Math.PI);
        c.scale(1 + 0.14 * sq, 1 - 0.14 * sq);
      }
    }
    // Subtle idle breathing & weight shift / run forward lean & step bounce / attack anticipation & lunge
    if (!f.ko && !f.mode && !f.cast && f.stun <= 0 && !still) {
      if (f.atk) {
        const a = f.atk, m = a.m;
        if (a.t < m.startup) {
          const pull = Math.sin((a.t / Math.max(1e-4, m.startup)) * Math.PI * 0.5);
          c.translate(Math.round(-f.face * 2 * pull), 0);
        } else if (a.t < m.startup + m.active) {
          c.translate(Math.round(f.face * (m.heavy ? 6 : 4)), 0);
        } else {
          const r = clamp((a.t - m.startup - m.active) / Math.max(1e-4, m.recover), 0, 1);
          c.translate(Math.round(f.face * (m.heavy ? 6 : 4) * (1 - r) * (1 - r)), 0);
        }
      } else if (this.standing(f) && !f.crouch) {
        if (Math.abs(f.vx) > 60) {
          const runDir = Math.sign(f.vx), bob = Math.abs(Math.sin(f.animT * Math.PI * 3));
          c.translate(0, -Math.round(bob * 3));
          c.rotate(runDir * 0.04);
        } else if (!(f.guardFlash > 0)) {
          const br = Math.sin(f.animT * Math.PI * 2 * 1.25);
          c.translate(Math.round(br), 0);
          if (at.smooth) c.scale(1 - 0.006 * br, 1 + 0.012 * br);
        }
      }
    }
    // Block brace lean + compression on guard impact
    if (f.guardFlash > 0 && !f.ko && !still) {
      const bk = clamp(f.guardFlash / 0.18, 0, 1);
      c.translate(Math.round(-f.face * 4 * bk), 0);
      c.rotate(-f.face * 0.065 * bk);
      c.scale(1 - 0.06 * bk, 1 + 0.03 * bk);
    }
    // Thrown/projectile special backward recoil lean
    if (f.spRecoilT > 0 && !f.ko && !f.mode && !still) {
      const u = 1 - f.spRecoilT / (f.spRecoilDur || 0.16);
      const rk = Math.exp(-u * 4.5) * Math.cos(u * Math.PI * 1.2);
      c.translate(Math.round((f.spRecoilDir || -f.face) * 9 * rk), 0);
      c.rotate((f.spRecoilDir || -f.face) * 0.085 * rk);
    }
    // Directional hit recoil lean-back + spring recovery (light & heavy hits) + extra head-hit upper-body snap
    if (f.recoilT > 0 && !f.ko && !f.tumbleT && !f.rollA && !f.burn && !still) {
      const u = 1 - f.recoilT / (f.recoilDur || 0.18);
      const sp = Math.exp(-u * 5.2) * Math.cos(u * Math.PI * 1.5);
      const rDir = f.recoilDir || -f.face || 1, rAmp = f.recoilAmp || 1;
      c.translate(Math.round(rDir * 6 * rAmp * sp), 0);
      c.rotate(rDir * 0.08 * rAmp * sp);
      if (f.hitZone === "hi" && f.hitT < 0.12) {
        const hk = Math.sin((1 - f.hitT / 0.12) * Math.PI * 0.5);
        c.translate(0, -h * 0.45);
        c.rotate(rDir * 0.065 * rAmp * hk);
        c.translate(0, h * 0.45);
      }
    }
    // Full 1.5-2 turn KO air tumble + crisp draw-only ground bounce settling cleanly to fail pose
    if (f.ko && f.koSpin && !f.rollA && !f.burn && !still) {
      if (!f.koSpin.landed) {
        c.translate(0, -h / 2); c.rotate(f.koSpin.dir * f.koSpin.angle); c.translate(0, h / 2);
      } else if (f.koSpin.bounceT > 0) {
        const bu = 1 - f.koSpin.bounceT / (f.koSpin.bounceDur || 0.28);
        if (bu < 0.82) {
          const hu = bu / 0.82, lift = Math.sin(hu * Math.PI) * f.koSpin.bounceAmp;
          c.translate(0, -Math.round(lift));
          const rem = ((f.koSpin.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
          const shortest = rem > Math.PI ? rem - Math.PI * 2 : rem;
          c.translate(0, -h / 2); c.rotate(f.koSpin.dir * shortest * (1 - hu)); c.translate(0, h / 2);
        } else {
          const su = (bu - 0.82) / 0.18, sq = Math.sin(su * Math.PI);
          c.scale(1 + 0.12 * sq, 1 - 0.12 * sq);
        }
      }
    }
    if (f.inv > 0 && Math.floor(this.time * 20) % 2 === 0 && !f.mode) c.globalAlpha = 0.6;
    if (f.mode && f.mode.type === "rodeo") { fx.reindeer(c, 0, 20, f.face, this.time); c.translate(-10 * f.face, -100); }
    if (f.squashT > 0) { const s = f.squashT / 0.4; c.scale(1 + 0.3 * s, 1 - 0.32 * s); }   // BOINK squash
    if (f.mode?.type === "rush" && f.mode.cfg.stride && !f.spPoseT) {   // Esther (FGDF-30 / t162u): exaggerated strides: every frame swaps the leading leg, with a big bounce and lean on each footfall
      const ph = f.mode.t * f.mode.cfg.spinFps / 2, hop = Math.abs(Math.sin(Math.PI * ph)), h = bodyExtent(at).h;
      c.translate(0, -hop * 26); c.translate(0, -h / 2); c.rotate(f.face * (0.06 + 0.05 * Math.sin(Math.PI * ph))); c.translate(0, h / 2);
    }
    if (f.jitT > 0 && !f.ko) {   // FGDF-42 jitter: up/down/side to side + a mild wiggle about the body middle
      const A = f.jitA || 1, T = this.time, h = bodyExtent(at).h;
      c.translate(Math.sin(T * 95) * 5 * A, Math.cos(T * 120) * 4 * A);
      if (!f.rollA) { c.translate(0, -h / 2); c.rotate(Math.sin(T * 60) * 0.07 * A); c.translate(0, h / 2); }
    }
    if (f.danceT > 0 && !f.ko && !f.tumbleT && !f.rollA && !f.flipT) {   // FGDF-45: the Power Chord's code-only wiggle dance on their own hit frame (side-to-side sway, rotation, a bob)
      const ph = this.time * 13.8, h = bodyExtent(at).h;
      c.translate(Math.sin(ph) * 16, -Math.abs(Math.sin(ph)) * 9); c.translate(0, -h / 2); c.rotate(Math.sin(ph) * 0.2); c.translate(0, h / 2);
    }
    if (f.scrambleT > 0 && !f.ko && !f.tumbleT && !f.rollA && !f.flipT) {   // FGDF-54: dragged along the treadmill belt: a code-only scramble (leaning back, a frantic bob, legs windmilling under them)
      const ph = this.time * 26, h = bodyExtent(at).h, sd = f.scrambleDir || 1;
      c.save(); c.lineCap = "round"; for (let i = 0; i < 2; i++) { const a = ph * 1.4 + i * Math.PI, sx = Math.cos(a) * 30, sy = Math.sin(a) * 14 - 12; c.strokeStyle = "#1d1a26"; c.lineWidth = 15; c.beginPath(); c.moveTo(0, -48); c.lineTo(sx, sy); c.stroke(); c.strokeStyle = "#47589e"; c.lineWidth = 9; c.beginPath(); c.moveTo(0, -48); c.lineTo(sx, sy); c.stroke(); c.fillStyle = "#fff"; c.strokeStyle = "#1d1a26"; c.lineWidth = 3; c.beginPath(); c.ellipse(sx + sd * 6, sy + 3, 13, 7, 0, 0, 7); c.fill(); c.stroke(); } c.restore();
      c.translate(-sd * 6 + Math.sin(ph) * 5, -Math.abs(Math.sin(ph * 0.5)) * 12); c.translate(0, -h / 2); c.rotate(-sd * 0.22 + Math.sin(ph) * 0.05); c.translate(0, h / 2);
    }
    if (f.stinkT > 0 && !f.ko && !f.tumbleT && !f.rollA && !f.flipT && !(f.spikeT > 0) && f.stun <= 0) {   // t197u: stinky: a woozy, nose-wrinkling sway (code only)
      const ph = this.time * 9, h = bodyExtent(at).h;
      c.translate(Math.sin(ph) * 5, 0); c.translate(0, -h * 0.1); c.rotate(Math.sin(ph) * 0.09 - (f.face || 1) * 0.06); c.translate(0, h * 0.1);
    }
    if (f.spikeT > 0 && !f.ko && !f.tumbleT && !f.rollA && !f.flipT) {   // FGDF-48: spikes in the bottom: OW! a code-only hop with a wobble (about a second)
      const ph = this.time * 17, h = bodyExtent(at).h;
      c.translate(Math.sin(ph * 0.5) * 7, -Math.abs(Math.sin(ph)) * 38); c.translate(0, -h / 2); c.rotate(Math.sin(ph) * 0.13); c.translate(0, h / 2);
    }
    if (f.burn && !f.ko) { const b = f.burn, h = bodyExtent(at).h, P = this.burnPose(b);   // FGDF-55: Mars's burning, bouncing tumble: hop, squash on each landing, rolling forward
      c.translate(0, -P.lift); c.scale(1 + P.sq * 0.28, 1 - P.sq * 0.26); c.translate(0, -h / 2); c.rotate(b.dir * b.a); c.translate(0, h / 2); }
    if (f.tumbleT > 0 && !f.rollA && !f.flipT && !f.burn) { const h = bodyExtent(at).h, k = 1 - f.tumbleT / 0.7; c.translate(0, -h / 2); c.rotate((f.tumbleDir || 1) * 1.25 * Math.sin(Math.PI * k)); c.translate(0, h / 2); }   // knockdown tilt through the air
    if (f.rollA) { const h = bodyExtent(at).h, target = (f.rollTurns || 1) * Math.PI * 2, k = Math.min(1, f.rollA / Math.max(1e-6, target)), hops = Math.max(1, Math.round((f.rollTurns || 1) * 2));
      c.translate(0, -((f.rollHop || 0) * Math.abs(Math.sin(k * hops * Math.PI)))); c.translate(0, -h / 2); c.rotate((f.rollDir || 1) * f.rollA); c.translate(0, h / 2); }   // Inna's mat / FGDF-52 rolling specials: they spin and hop, and land upright
    else if (f.flipT > 0) { c.translate(0, -bodyExtent(at).h); c.scale(1, -1); }
    drawFightFrame(c, at, row, idx, f.face);
    if (!f.ko) this.lighting.drawFighterLighting(c, (o) => drawFightFrame(o, at, row, idx, f.face), this.stageId, f.x, f.y, this.time - this.stageClockStart, still, `${f.pid || f.char}|${row}|${idx}|${f.face}`);
    if (f.spikeT > 0 && !f.ko) this.drawSpikes(c, f, bodyExtent(at).h);
    if (f.guard && !f.ko) this.drawGuard(c, f, bodyExtent(at).h);
    if (f.paintT > 0) this.drawPaint(c, f, at, row, idx);
    if (f.burnT > 0) this.drawBurn(c, f, at, row, idx);
    if (f.hitFlash > 0 || f.spFlashT > 0) this.drawHitFlash(c, f, at, row, idx);
    if (f.mode && f.mode.type === "flop") fx.santaHat(c, 6, -200 * rankScale(at), 0.9 * rankScale(at), f.face);
    c.restore();
    if (f.stinkT > 0 && !f.ko) this.drawStinkLines(c, f, bodyExtent(at).h);
    this.drawTag(f, f.y + FIGHT_TAG_Y * rankScale(at) - (f.mode && f.mode.type === "rodeo" ? 100 : 0), name);
  }

  // shadow surface: the wall top when standing on it or airborne above it, otherwise the floor
  shadowSurf(f) {
    const w = this.stageWall();
    if (!w || !this.onWallTop(w, f.x)) return GROUND;
    if (f.plat) return this.wallTop(w, f.x);
    const top = this.wallTop(w, f.x);
    return f.x > w.face - 6 && f.y <= top + 2 ? top : GROUND;
  }

  // Stepped 16-bit pixel-grid contact shadow (pre-rendered sprite cached by quantized size -> 1 drawImage/fighter)
  drawPixelShadow(c, x, y, rx, ry, airK = 1) {
    const P = 4;
    const cx = Math.round(x / P) * P, cy = Math.round(y / P) * P;
    const gx = Math.max(4, Math.round(rx / P)), gy = Math.max(2, Math.round(ry / P));
    const dark = this.stageId === "village" ? 0.44 : this.stageId === "holiday-house" ? 0.44 : 0.42;
    this._shadowSprites ||= new Map();
    const key = `${gx}|${gy}`;
    let sp = this._shadowSprites.get(key);
    if (!sp && (typeof OffscreenCanvas !== "undefined" || typeof document !== "undefined")) {
      const sw = gx * 2 + 2, sh = gy * 2 + 2, scx = gx + 1, scy = gy + 1;
      sp = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(sw, sh) : Object.assign(document.createElement("canvas"), { width: sw, height: sh });
      const o = sp.getContext("2d");
      for (let dy = -gy; dy <= gy; dy++) {
        const ny = dy / Math.max(1, gy);
        const span = Math.floor(gx * Math.sqrt(Math.max(0, 1 - ny * ny)));
        if (span <= 0) continue;
        const inner = Math.max(0, span - 1);
        if (inner > 0 && Math.abs(dy) < gy) {
          o.fillStyle = "rgba(12,8,28,1)";
          o.fillRect(scx - inner, scy + dy, inner * 2, 1);
        }
        o.fillStyle = "rgba(12,8,28,0.52)";
        if (Math.abs(dy) === gy) {
          for (let dx = -span; dx < span; dx++) if (((dx + dy) & 1) === 0) o.fillRect(scx + dx, scy + dy, 1, 1);
        } else {
          o.fillRect(scx - span, scy + dy, 1, 1);
          o.fillRect(scx + (span - 1), scy + dy, 1, 1);
        }
      }
      if (this._shadowSprites.size > 24) this._shadowSprites.clear();
      this._shadowSprites.set(key, sp);
    }
    if (sp) {
      c.save();
      c.globalAlpha = dark * airK;
      c.imageSmoothingEnabled = false;
      c.drawImage(sp, cx - (gx + 1) * P, cy - (gy + 1) * P, sp.width * P, sp.height * P);
      c.restore();
    }
  }

  // Crisp silhouette-masked white/cream 16-bit hit-flash (source-atop on offscreen buffer; zero oval bleed onto stage)
  drawHitFlash(c, f, at, row, idx) {
    if (typeof document === "undefined" && typeof OffscreenCanvas === "undefined") return;
    const S = 256, SCALE = 0.5, cv = this.flashCv ||= (typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(S, S) : Object.assign(document.createElement("canvas"), { width: S, height: S }));
    const o = cv.getContext("2d");
    o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = "source-over"; o.globalAlpha = 1; o.clearRect(0, 0, S, S);
    o.imageSmoothingEnabled = false;
    o.scale(SCALE, SCALE);
    o.translate(S, S * 2 - 24);
    drawFightFrame(o, at, row, idx, f.face);
    const isSp = f.spFlashT > 0;
    const a = isSp ? clamp(f.spFlashT * 14, 0.25, 0.85) : clamp(f.hitFlash * 5.5, 0.2, 0.78);
    o.globalCompositeOperation = "source-atop";
    o.fillStyle = isSp ? "#fff6c4" : "#ffffff";
    o.fillRect(-S, -(S * 2 - 24), S * 2, S * 2);
    o.globalCompositeOperation = "source-over"; o.setTransform(1, 0, 0, 1, 0, 0);
    c.save(); c.globalAlpha = a; c.imageSmoothingEnabled = false;
    c.drawImage(cv, -S, -(S * 2 - 24), S * 2, S * 2);
    c.restore();
  }

  // t195u: the guard: sleek forward-placed pixel energy shield held at blocking forearms (never buries defender's face)
  drawGuard(c, f, h) {
    const P = 4, cols = [[0,1,1,0],[1,1,1,1],[1,1,1,1],[1,1,1,1],[1,1,1,1],[0,1,1,0]];
    const k = 2.5, w = 4 * P * k, hh = 6 * P * k, x0 = f.face * 58 - w / 2, y0 = -h * 0.56 - hh / 2;
    const fill = f.guardFlash > 0 ? "#ffffff" : "#7fd3ff", lite = "#d6f3ff", K = "#1a1430";
    c.save(); c.globalAlpha = f.guardFlash > 0 ? 0.92 : 0.72; c.imageSmoothingEnabled = false;
    if (f.guardFlash > 0) {
      const pk = clamp(f.guardFlash / 0.18, 0, 1), cx = x0 + w / 2, cy = y0 + hh / 2, sc = 1 + 0.18 * pk;
      c.translate(cx, cy); c.scale(sc, sc); c.translate(-cx, -cy);
      c.save(); c.strokeStyle = "#d6f3ff"; c.lineWidth = 4; c.globalAlpha = 0.7 * pk;
      c.strokeRect(x0 - 8 * (1.2 - pk), y0 - 8 * (1.2 - pk), w + 16 * (1.2 - pk), hh + 16 * (1.2 - pk));
      c.restore();
    }
    for (let r = 0; r < 6; r++) for (let q = 0; q < 4; q++) if (cols[r][q]) { c.fillStyle = K; c.fillRect(x0 + q * P * k - 4, y0 + r * P * k - 4, P * k + 8, P * k + 8); }
    for (let r = 0; r < 6; r++) for (let q = 0; q < 4; q++) if (cols[r][q]) { c.fillStyle = (q === 1 && r < 3) ? lite : fill; c.fillRect(x0 + q * P * k, y0 + r * P * k, P * k, P * k); }
    c.restore();
  }
  // Bella's hedgehog spikes (FGDF-48): a fan of little dark-brown spikes with pale tips stuck in the rival's bottom (behind them, low), popping in over 0.12 s;
  // small enough never to cover the face, the body or the other fighters
  drawSpikes(c, f, h) {
    const s = Math.min(1, (f.spikeAge ?? 1) / 0.12 + 0.35), ox = -f.face * 24, oy = -h * 0.27;
    c.save(); c.translate(ox, oy); c.scale(s, s); c.lineJoin = "round";
    for (let i = 0; i < 7; i++) {
      const wob = Math.sin(this.time * 24 + i) * 0.05, ang = (i - 3) * 0.34 + wob, L = 24 + (i % 2) * 7;
      const bx = -f.face * 4, by = (i - 3) * 7, tx = bx - f.face * Math.cos(ang) * L, ty = by + Math.sin(ang) * L * 0.9;
      c.fillStyle = "#4b2a14"; c.strokeStyle = "#1d0f07"; c.lineWidth = 2; c.beginPath(); c.moveTo(bx, by - 4.5); c.lineTo(tx, ty); c.lineTo(bx, by + 4.5); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = "#e8c48a"; c.beginPath(); c.arc(tx, ty, 2.2, 0, Math.PI * 2); c.fill();
    }
    c.restore();
  }
  // Em's little cookies (FGDF-26, t163u): 0 chocolate chip, 1 pink-frosted sugar cookie with sprinkles, 2 gingerbread man; chunky outlined pixel art
  drawCookie(c, x, y, kind, rot) {
    const sh = fxSheet(FX_SPRITES.cookies);
    if (sh) { c.save(); c.translate(Math.round(x), Math.round(y)); c.rotate(rot); fxFit(c, sh, kind, kind === 2 ? 46 : 38, "w", 1, kind); c.restore(); return; }   // t195u: pixel cookie strip
    c.save(); c.translate(Math.round(x), Math.round(y)); c.rotate(rot);
    const R = (col, a, b, w, h) => { c.fillStyle = col; c.fillRect(a, b, w, h); };
    if (kind === 2) {   // gingerbread man
      R("#3b1d0a", -9, -17, 18, 16); R("#3b1d0a", -22, -5, 44, 12); R("#3b1d0a", -17, 3, 14, 18); R("#3b1d0a", 3, 3, 14, 18); R("#3b1d0a", -9, -3, 18, 14);
      R("#b5702f", -6, -14, 12, 10); R("#b5702f", -19, -2, 38, 6); R("#b5702f", -14, 4, 8, 14); R("#b5702f", 6, 4, 8, 14); R("#b5702f", -6, -2, 12, 10);
      R("#ffffff", -4, -11, 3, 3); R("#ffffff", 2, -11, 3, 3); R("#ffffff", -3, -6, 6, 2); R("#ff5a7a", -2, 2, 4, 4); R("#ffffff", -19, 0, 4, 2); R("#ffffff", 15, 0, 4, 2); R("#ffffff", -14, 14, 6, 2); R("#ffffff", 8, 14, 6, 2);
    } else {
      c.fillStyle = "#4a2a14"; c.beginPath(); c.arc(0, 0, 17, 0, 7); c.fill();
      c.fillStyle = kind === 1 ? "#e8b878" : "#d9a15a"; c.beginPath(); c.arc(0, 0, 14, 0, 7); c.fill();
      if (kind === 1) { c.fillStyle = "#ff9ad5"; c.beginPath(); c.arc(0, -1, 11, 0, 7); c.fill(); c.fillStyle = "#ffc2e6"; c.beginPath(); c.arc(-3, -4, 5, 0, 7); c.fill();
        for (const [a, b, col] of [[-6, -2, "#ffffff"], [3, -6, "#ffd23f"], [5, 3, "#7fe0d0"], [-3, 5, "#ffffff"], [-8, 4, "#ffd23f"]]) R(col, a, b, 3, 3); }
      else { c.fillStyle = "#b9803e"; c.beginPath(); c.arc(4, 5, 8, 0, 7); c.fill();
        for (const [a, b] of [[-7, -6], [2, -8], [6, 0], [-4, 2], [1, 7], [-10, 3]]) R("#3a1d0c", a, b, 5, 5); }
    }
    c.restore();
  }

  // Grandma St's borscht (FGDF-43): "burnt" red: the fighter's own frame tinted red (source-atop), fading out over the last 0.3 s
  drawBurn(c, f, at, row, idx) {
    if (typeof document === "undefined" && typeof OffscreenCanvas === "undefined") return;
    const S = 512, cv = this.burnCv ||= (typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(S, S) : Object.assign(document.createElement("canvas"), { width: S, height: S }));
    const o = cv.getContext("2d");
    o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = "source-over"; o.globalAlpha = 1; o.clearRect(0, 0, S, S);
    o.translate(S / 2, S - 24); drawFightFrame(o, at, row, idx, f.face);
    o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = "source-atop"; o.fillStyle = BY_ID.grandma_st?.projectile?.burn?.color || "#e8203a"; o.fillRect(0, 0, S, S); o.globalCompositeOperation = "source-over";
    c.save(); c.globalAlpha = 0.35 * Math.min(1, f.burnT / 0.3) * (0.85 + 0.15 * Math.sin(this.time * 30)); c.imageSmoothingEnabled = false; c.drawImage(cv, -S / 2, -(S - 24)); c.restore();
  }

  // Abby's paint (FGDF-34): the fighter's own frame redrawn off-screen and covered in chunky paint blobs and drips (source-atop, so only
  // the sprite's pixels are painted), drawn over the fighter at the current transform; fades in the last 0.25 s
  drawPaint(c, f, at, row, idx) {
    if (typeof document === "undefined" && typeof OffscreenCanvas === "undefined") return;
    const S = 512, cv = this.paintCv ||= (typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(S, S) : Object.assign(document.createElement("canvas"), { width: S, height: S }));
    const o = cv.getContext("2d"), h = bodyExtent(at).h, P = BY_ID.abby?.projectile?.paint?.colors || ["#fb34ad", "#42b0fd", "#fee40a"];
    o.setTransform(1, 0, 0, 1, 0, 0); o.globalCompositeOperation = "source-over"; o.globalAlpha = 1; o.clearRect(0, 0, S, S);
    o.translate(S / 2, S - 24); drawFightFrame(o, at, row, idx, f.face);
    o.globalCompositeOperation = "source-atop"; o.globalAlpha = 0.88;
    const q = (v) => Math.round(v / 4) * 4, drip = Math.min(1, (1.0 - f.paintT) * 2 + 0.35) * h * 0.35;
    const blob = (x, y, rx, ry, col) => { o.fillStyle = col; o.beginPath(); o.ellipse(q(x), q(y), rx, ry, 0, 0, 7); o.fill(); };
    blob(0, -h * 0.86, 78, 58, P[0]); blob(-26, -h * 0.62, 56, 34, P[1]); blob(30, -h * 0.5, 50, 30, P[2]); blob(-10, -h * 0.34, 62, 26, P[0]);
    for (const [x, y, w, k] of [[-40, -h * 0.8, 12, 1], [-8, -h * 0.7, 8, 0.7], [22, -h * 0.75, 12, 1.2], [44, -h * 0.55, 8, 0.8], [-30, -h * 0.5, 12, 0.9], [10, -h * 0.4, 8, 1.1]]) {
      o.fillStyle = P[(x + 64) % 3 | 0] || P[0]; o.fillRect(q(x), q(y), w, q(drip * k)); o.fillRect(q(x) - 2, q(y + drip * k) - 4, w + 4, 8);
    }
    o.globalAlpha = 1; o.globalCompositeOperation = "source-over"; o.setTransform(1, 0, 0, 1, 0, 0);
    c.save(); c.globalAlpha = Math.min(1, f.paintT / 0.25); c.imageSmoothingEnabled = false; c.drawImage(cv, -S / 2, -(S - 24)); c.restore();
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
      case "lights": fx.lightsString(c, e.rule ? e.x - e.face * e.len / 2 : e.x, e.y, e.len, e.face, this.time); break;
      case "fruitcake": for (let i = 0; i < 6; i++) { c.fillStyle = ["#ffef5a", "#ffb02e", "#ff6a1f", "#d92b16", "#a3120c", "#5a0b07"][i]; c.beginPath(); c.arc(e.x - e.vx * 0.03 * i, e.y - e.vy * 0.03 * i, e.r * (1 - i * 0.12), 0, 7); c.fill(); } fx.fruitcake(c, e.x, e.y, e.r, e.rot); break;
      case "mistletoe": fx.mistletoe(c, e.x, e.y, 1.3, this.time); break;
      case "eggnog": fx.eggnogWave(c, e.x, e.y, e.face, e.h, this.time); break;
      case "snowman": fx.snowmanBall(c, e.x, e.y, e.r, e.rot); break;
      case "vine": {   // the stem from Faya's hand to the leafy head (chunky pixel rope with leaves), then the head strip
        const V = e.proj, o = e.owner, d = e.face;
        if (V.inHand && (e.phase === "bonk" || e.phase === "fling")) break;   // Grandpa: the mic is back in his hand (his own sp frames)
        const sc = (() => { const at = fightAtlas(o.char); return at ? fighterScale(at) : FIGHT_SCALE; })();
        // FGDF-31 (t162u): ONE continuous line from her hand to the grabber at all times. The stem starts at the tip of the vine she holds in
        // the sp frame in use (V.anchors: cell px from the pivot, per sp frame: lash 3, reel 4, bonk 5/6) and ends at the cell end of the head strip
        // (V.tail, cell px), so there is no gap at either end in any phase, even when the head is almost back in her hand.
        const fi = e.phase === "reel" ? 4 : e.phase === "bonk" ? (e.pt < V.bonkAt * 0.6 ? 5 : 6) : e.phase === "fling" ? 6 : 3, an = V.anchors?.[fi];
        const hx = an ? o.x + d * an[0] * sc : o.x + d * (V.hand?.[0] ?? 70), hy = an ? o.y + an[1] * sc : GROUND - (V.hand?.[1] ?? 92);
        const tx = e.x - d * (V.tail != null ? V.tail * sc : 34), ty = e.y, len = Math.abs(tx - hx), fwd = V.anchors ? len > 1 : (tx - hx) * d > 0;
        const seg = fxSheet(FX_SPRITES.segs);
        if (seg && len > 4 && fwd) {   // t195u: chained pixel rope segments (vine: frames 0/1, mic cable: 2/3), each laid from one path point to the next (overlapping, so the line never breaks)
          const step = V.cord ? 26 : 30, thick = V.cord ? 10 : 26, n = Math.max(1, Math.ceil(len / step)), sag = V.cord ? Math.min(34, len * 0.06) : 0, pts = [];
          for (let i = 0; i <= n; i++) { const u = i / n, x = hx + (tx - hx) * u; pts.push([x, hy + (ty - hy) * u + (V.cord ? Math.sin(u * Math.PI) * (sag + Math.sin(x / 50 + this.time * 7) * 4) : Math.sin(x / 38 + this.time * 9) * 7 * Math.sin(u * Math.PI))]); }
          for (let i = 0; i < n; i++) {
            const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], fi = (V.cord ? 2 : 0) + ((i + (V.cord ? 0 : 1)) % 2), b = seg.meta.bbox[fi], bw = Math.max(1, b[2] - b[0]), bh = Math.max(1, b[3] - b[1]);
            const dl = Math.hypot(x1 - x0, y1 - y0), ang = x1 >= x0 ? Math.atan2(y1 - y0, x1 - x0) : Math.atan2(y0 - y1, x0 - x1), q = Math.abs(ang) < 0.06;   // facing left: the mirrored piece turns by the reversed vector
            c.save(); c.translate(Math.round((x0 + x1) / 4) * 2, Math.round((y0 + y1) / 4) * 2); if (!q) c.rotate(ang); c.scale((dl + 10) / bw, thick / bh);
            drawFxFrame(c, seg, fi, x1 >= x0 ? 1 : -1, 1); c.restore();
          }
        } else if (V.cord && len > 4 && fwd) {   // Grandpa's mic cable: a black cord from his hand, sagging a little
          const n = Math.max(2, Math.round(len / 12)), sag = Math.min(34, len * 0.06), pts = [];
          for (let i = 0; i <= n; i++) { const u = i / n, x = hx + (tx - hx) * u; pts.push([Math.round(x / 2) * 2, Math.round((hy + (ty - hy) * u + Math.sin(u * Math.PI) * (sag + Math.sin(x / 50 + this.time * 7) * 4)) / 2) * 2]); }
          c.save(); c.lineCap = "round"; c.lineJoin = "round";
          for (const [w, col] of [[8, "#0b0b0e"], [4, "#34343c"], [1.5, "#5c5c66"]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }
          c.restore();
        } else if (!V.cord && len > 1 && fwd) {
          const n = Math.max(2, Math.round(len / 14)), pts = [];
          for (let i = 0; i <= n; i++) { const u = i / n, x = hx + (tx - hx) * u; pts.push([Math.round(x / 2) * 2, Math.round((hy + (ty - hy) * u + Math.sin(x / 38 + this.time * 9) * 7 * Math.sin(u * Math.PI)) / 2) * 2]); }
          c.save(); c.lineCap = "square"; c.lineJoin = "miter";
          for (const [w, col] of [[14, "#1d3b10"], [8, "#5fae2e"], [3, "#9ee05a"]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.stroke(); }
          for (let i = 2; i < pts.length - 1; i += 4) { const [x, y] = pts[i], s = i % 8 === 2 ? -1 : 1;
            c.fillStyle = "#1d3b10"; c.fillRect(x - 8, y + s * 6 - (s < 0 ? 12 : 0), 16, 12); c.fillStyle = "#7ccf3f"; c.fillRect(x - 6, y + s * 6 - (s < 0 ? 10 : -2), 12, 8); }
          c.restore();
        }
        const sh = fxSheet(e.sheet), at = fightAtlas(o.char);
        if (sh) { c.save(); c.translate(Math.round(e.x), Math.round(e.y)); drawFxFrame(c, sh, Math.floor(e.t * (e.proj.fps || 10)), e.face, at ? fighterScale(at) : FIGHT_SCALE); c.restore(); }
        else { c.fillStyle = "#5fae2e"; c.beginPath(); c.arc(e.x, e.y, 22, 0, 7); c.fill(); }
        break;
      }
      case "mat": {
        if (e.proj.belt) { this.drawBelt(e); break; }
        // the flat mat laid on the floor behind the rolling front (chunky pixel band), then the roll strip, smaller as it unrolls
        const d = e.face, k = this.matRoll(e), cl = e.proj.colors || ["#2a1840", "#7a52b8", "#b58be8"], a = Math.round(Math.min(e.x0, e.x) / 2) * 2, b = Math.round(Math.max(e.x0, e.x) / 2) * 2;
        if (b - a > 4) {
          c.save(); c.fillStyle = cl[0]; c.fillRect(a, GROUND - 12, b - a, 12); c.fillStyle = cl[1]; c.fillRect(a + 2, GROUND - 10, b - a - 4, 8); c.fillStyle = cl[2]; c.fillRect(a + 2, GROUND - 10, b - a - 4, 4);
          c.fillStyle = cl[1]; for (let x = a + 20; x < b - 10; x += 28) c.fillRect(x, GROUND - 10, 4, 4);
          c.restore();
        }
        const sh = fxSheet(e.sheet), at = fightAtlas(e.owner.char), s = (at ? fighterScale(at) : FIGHT_SCALE) * k;
        if (sh) { c.save(); c.translate(Math.round(e.x), Math.round(GROUND - e.proj.y * k)); drawFxFrame(c, sh, Math.floor(e.t * (e.proj.fps || 12)) * (e.phase === "back" ? -1 : 1), d, s); c.restore(); }
        else { c.fillStyle = cl[2]; c.beginPath(); c.arc(e.x, GROUND - e.proj.y * k, e.proj.r * k, 0, 7); c.fill(); }
        break;
      }
      case "build": {   // Ares's block buddy being built: the full frame clipped from the feet up, one block more per step
        const sh = fxSheet(e.sheet), at = fightAtlas(e.owner.char), s = at ? fighterScale(at) : FIGHT_SCALE, B = e.proj.build, fr = B.steps[Math.max(0, (e.n || 1) - 1)];
        if (sh) { const top = (B.feet - fr * (B.feet - B.top) - sh.meta.pivot[1]) * s; c.save(); c.translate(Math.round(e.x), Math.round(e.y)); c.beginPath(); c.rect(-300, Math.round(top), 600, 600); c.clip(); drawFxFrame(c, sh, 0, e.face, s); c.restore(); }
        break;
      }
      case "pot": {   // Grandma St's borscht pot: rises out of the floor (clipped at the floor line), tips over frames 0-3, sinks back when the soup is spent
        const sh = fxSheet(e.sheet), at = fightAtlas(e.owner.char), P = e.proj.summon, s = (at ? fighterScale(at) : FIGHT_SCALE) * P.k;
        if (!sh) break;
        const up = e.sinkT ? Math.max(0, 1 - (e.t - e.sinkT) / P.sink) : Math.min(1, e.t / P.rise), fi = e.t < P.rise ? 0 : Math.min(3, Math.max(0, Math.floor((e.t - P.rise) / (P.tip / 3)) + 1));
        const hgt = sh.meta.cell[1] * s, plant = potPlant(sh.meta, fi, s);   // FGDF-52: the pot's visual base sits on the ground through the rise and the spill
        c.save(); c.beginPath(); c.rect(e.x - 400, 0, 800, GROUND + 4); c.clip();
        c.translate(Math.round(e.x), Math.round(GROUND - plant + (1 - up) * hgt)); drawFxFrame(c, sh, fi, e.face, s); c.restore();
        break;
      }
      case "projectile": case "fxbounce": {
        const sh = fxSheet(e.sheet), at = fightAtlas(e.owner.char);
        if (sh && e.kind === "projectile" && e.proj.prompt) { this.drawBlocks(e, sh, at); break; }
        if (e.kind === "projectile" && e.proj.cork?.bullet) { if (sh && e.proj.cork.bullet.sprite) this.drawBulletSprite(e, sh, at); else this.drawBullet(e); break; }
        if (sh && e.kind === "projectile" && e.proj.cork) { this.drawCork(e, sh, at); break; }
        if (e.kind === "projectile" && e.proj.tower) { this.drawBrickWave(e); break; }
        const sl = e.kind === "projectile" && e.proj.slam, sq = sl && e.t >= sl.t && e.t < sl.t + 0.14 ? 1 - (e.t - sl.t) / 0.14 : 0;   // spike drop, then squash on the slam
        if (sh) { c.save(); if (e.kind === "fxbounce") c.globalAlpha = Math.max(0, 1 - e.t / e.life);
          if (e.mouth !== undefined) { c.beginPath(); if (e.face < 0) c.rect(-200, 0, e.mouth + 200, H); else c.rect(e.mouth, 0, W + 200 - e.mouth, H); c.clip(); }   // the borscht pours out of the pot's mouth
          c.translate(Math.round(e.x), Math.round(e.y - (sl && e.t < sl.t ? (1 - e.t / sl.t) * sl.h : 0)));
          if (sq) { c.translate(0, e.proj.y); c.scale(1 + 0.28 * sq, 1 - 0.32 * sq); c.translate(0, -e.proj.y); }
          const P = e.proj, fi = P.walkN ? (e.carry ? P.walkN + Math.floor(e.t * 12) % P.fuseN : Math.floor(e.t * P.fps) % P.walkN) : Math.floor(e.t * (P.fps || 12));   // Ares's buddy: walk, then the fuse flashing on the carry
          drawFxFrame(c, sh, fi, e.face, (at ? fighterScale(at) : FIGHT_SCALE) * (e.k || 1)); c.restore(); }
        else fx.present(c, e.x, e.y, e.r, e.t * 8);
        break;
      }
      case "cap": this.drawCap(e); break;
      case "tower": this.drawTower(e); break;
      case "chordfx": this.drawChordStage(e); break;
      case "hauler": this.drawHauler(e); break;
      case "promptfx": this.drawPromptBehind(e); break;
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

  // t197u: Aura's green pixel stink cloud (fx/aura_stink, 6 frames) bursts at the rival's feet; see-through so the fight stays readable
  stinkCloud(o, p, s = 1) {
    this.parts.push({ type: "stinkfx", sheet: p.stink.cloud, x: o.x + rand(-10, 10), y: GROUND, s, t: 0, life: 0.6 });
    for (let i = 0; i < 6; i++) this.parts.push({ type: "crumb", x: o.x + rand(-40, 40), y: o.y - rand(40, 160), vx: rand(-320, 320), vy: rand(-480, -80), t: 0, life: rand(0.35, 0.6), r: rand(5, 9), c: p.boom[i % p.boom.length] });
  }
  drawStinkFx(c, p, k) {
    const sh = fxSheet(p.sheet); if (!sh) { fx.smokePuff(c, p.x, p.y - 80, 70 + k * 70, (1 - k) * 0.7); return; }
    const n = sh.meta.frames.length, fi = Math.min(n - 1, Math.floor(k * n)), at = fightAtlas("aura"), sc = (at ? fighterScale(at) : FIGHT_SCALE) * p.s;
    c.save(); c.globalAlpha = 0.82; c.translate(Math.round(p.x / 2) * 2, Math.round(p.y / 2) * 2); drawFxFrame(c, sh, fi, 1, sc); c.restore();
  }
  // t197u: stinky = three wavy pixel stink lines rising over the head (2x grid, dark outline), until the reversed controls wear off
  drawStinkLines(c, f, h) {
    const P = 6, x0 = Math.round(f.x / 2) * 2, y0 = Math.round((f.y - h - 18) / 2) * 2, fade = Math.min(1, f.stinkT / 0.3);
    c.save(); c.globalAlpha = fade;
    for (let i = 0; i < 3; i++) {
      const bx = x0 + (i - 1) * 22, ph = this.time * 7 + i * 2.1;
      for (let j = 0; j < 7; j++) {
        const x = bx + Math.round(Math.sin(ph - j * 0.9) * 1.4) * P - P / 2, y = y0 - j * P - (i === 1 ? 10 : 0);
        c.fillStyle = "#1d3a0c"; c.fillRect(x - 2, y - 2, P + 4, P + 4);
      }
      for (let j = 0; j < 7; j++) {
        const x = bx + Math.round(Math.sin(ph - j * 0.9) * 1.4) * P - P / 2, y = y0 - j * P - (i === 1 ? 10 : 0);
        c.fillStyle = j > 4 ? "#d9ff8a" : "#8fdc2a"; c.fillRect(x, y, P, P);
      }
    }
    c.restore();
  }

  drawParts() {
    const c = this.ctx;
    for (const p of this.parts) {
      const k = p.t / p.life;
      if (p.type === "stinkfx") { this.drawStinkFx(c, p, k); continue; }
      const dustTone = this.stageId === "fireside" ? "warm" : "snow";
      if (p.type === "pburst") pfx.burst(c, p.x, p.y, k, p.big, p.dir, p.cover, !!p.block);
      else if (p.type === "puff") pfx.puff(c, p.x, p.y, k, p.s, dustTone);
      else if (p.type === "dust") pfx.puff(c, p.x, p.y, k, p.r / 24, dustTone);
      else if (p.type === "flame") this.drawFlame(c, p.x, p.y, p.s, k, p.ph + p.t * 14);
      else if (p.type === "fring") this.drawFireRing(c, p, k);
      else if (p.type === "slash") this.drawFireSlash(c, p, k);
      else if (p.type === "brick") this.drawBrickPart(c, p, k);
      else if (p.type === "flake") { c.save(); c.globalAlpha = 1 - k; fx.snowflake(c, p.x, p.y, p.r, p.rot + p.t * 6, p.gold ? "#ffe066" : "#fff"); c.restore(); }
      else if (p.type === "crumb") { c.globalAlpha = 1 - k; c.fillStyle = p.c; c.beginPath(); c.arc(p.x, p.y, p.r, 0, 7); c.fill(); c.globalAlpha = 1; }
      else if (p.type === "ring") { c.save(); c.globalAlpha = 1 - k; c.strokeStyle = "#fff"; c.lineWidth = 10; c.beginPath(); c.ellipse(p.x, p.y, 40 + k * 300, 10 + k * 60, 0, 0, 7); c.stroke(); c.restore(); }
      else if (p.type === "twinkle") { const tw = 0.55 + 0.45 * Math.sin(p.t * 22 + p.ph), r = p.r * tw, x = Math.round(p.x / 4) * 4, y = Math.round(p.y / 4) * 4;   // a 4-point star that twinkles as it falls
        c.save(); c.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1; c.fillStyle = p.c; c.strokeStyle = "#1a0b2e"; c.lineWidth = 3; c.beginPath();
        c.moveTo(x, y - r * 1.6); c.lineTo(x + r * 0.35, y - r * 0.35); c.lineTo(x + r * 1.6, y); c.lineTo(x + r * 0.35, y + r * 0.35); c.lineTo(x, y + r * 1.6); c.lineTo(x - r * 0.35, y + r * 0.35); c.lineTo(x - r * 1.6, y); c.lineTo(x - r * 0.35, y - r * 0.35); c.closePath(); c.stroke(); c.fill(); c.restore(); }
      else if (p.type === "heart") { c.save(); c.globalAlpha = 1 - k; fx.heart(c, p.x, p.y, 2); c.restore(); }
      else if (p.type === "cookie") { c.save(); c.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1; this.drawCookie(c, p.x, p.y, p.kind, p.rot + p.t * p.spin); c.restore(); }
      else if (p.type === "steam") { c.save(); const r = p.r * (0.6 + k * 0.9); c.globalAlpha = (k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8) * 0.8; c.fillStyle = "#ffffff"; c.strokeStyle = "#8fb8e0"; c.lineWidth = 5;
        const x = Math.round((p.x + Math.sin(p.t * 6 + p.ph) * 10) / 4) * 4, y = Math.round((p.y - k * p.rise) / 4) * 4; c.beginPath(); c.arc(x, y, r, 0, 7); c.arc(x - r * 0.7, y + r * 0.3, r * 0.7, 0, 7); c.arc(x + r * 0.7, y + r * 0.3, r * 0.65, 0, 7); c.stroke(); c.fill(); c.restore(); }
      else if (p.type === "smoke") fx.smokePuff(c, p.x, p.y, 60 + k * 60, 1 - k);
      else if (p.type === "stamp") fx.stamp(c, p.x, p.y, 1.4 - Math.min(0.4, p.t * 3), Math.min(1, (1 - k) * 3));
      else if (p.type === "streak") { c.save(); c.globalAlpha = (1 - k) * 0.85; c.strokeStyle = "#ffffff"; c.lineWidth = 6; c.lineCap = "round"; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.dir * p.len * (1 - k * 0.5), p.y); c.stroke(); c.restore(); }
      else if (p.type === "note") { c.save(); c.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : Math.min(1, k * 6); drawNote(c, p.x + p.dx * k + Math.sin(p.t * 5 + p.ph) * 14, p.y - k * p.rise, p.s, p.c); c.restore(); }
      else if (p.type === "word") { c.save(); const s = k < 0.15 ? 0.4 + k / 0.15 * 0.9 : 1.3 - Math.min(0.3, (k - 0.15) * 0.5); c.translate(p.x, p.y - k * 40); c.rotate(p.rot); c.scale(s, s); c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
        c.font = `${p.sz || 54}px 'Luckiest Guy', 'Trebuchet MS', sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 10; c.lineJoin = "round"; c.strokeStyle = "#1a0b2e"; c.strokeText(p.text, 0, 0); c.fillStyle = p.c || "#fff"; c.fillText(p.text, 0, 0); c.restore(); }
      else if (p.type === "coil") { c.save(); c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1; c.translate(p.x, p.y - k * 90); c.rotate(-0.3 * p.dir + Math.sin(p.t * 22) * 0.25);   // the snapped string, boinging
        const len = 90 * (1 + 0.5 * Math.sin(p.t * 34) * (1 - k)); c.lineJoin = "round"; c.lineCap = "round";
        for (const [w, col] of [[11, "#1a0b2e"], [5, "#f1e4b8"]]) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(0, 0); for (let i = 1; i <= 7; i++) c.lineTo((i % 2 ? 16 : -16), -len * i / 7); c.stroke(); }
        c.restore(); }
      else if (p.type === "blk") { const sh = fxSheet(p.sheet); if (sh) { c.save(); c.globalAlpha = k > 0.75 ? (1 - k) / 0.25 : 1; c.translate(p.x, p.y); c.rotate(p.rot + p.spin * p.t); drawFxFrame(c, sh, p.frame, 1, p.sc * p.s); c.restore(); } }   // a flying letter block
      else if (p.type === "bolt") fx.bolt(c, p.x1, p.y1, p.x2, p.y2, this.time, "#ffd84d");
    }
    for (const p of this.pops) {
      const dur = p.big ? 0.62 : 0.44;
      const k = clamp(p.t / dur, 0, 1); let s = p.big ? 1.45 : p.small ? 0.62 : 1.0;
      const cyr = /[Ѐ-ӿ]/.test(p.text); let size = cyr ? 56 : 64;
      const fontOf = () => { c.font = cyr ? `700 ${size}px Nunito, sans-serif` : `${size}px 'Luckiest Guy', 'Trebuchet MS', sans-serif`; };
      c.save(); fontOf();
      // long callouts (SUPERINTELLIGENCE ACHIEVED!, НАПАРИЛСЯ!) wrap and/or shrink so they stay on screen
      let lines = [p.text]; const maxW = W - 120; let widthOf = (t) => c.measureText(t).width * s;
      if (p.text.includes("\n")) { lines = p.text.split("\n"); if (s > 1.15) s = 1.15; }
      else if (widthOf(p.text) > maxW && p.text.includes(" ")) {
        const mid = Math.floor(p.text.length / 2); let i = p.text.lastIndexOf(" ", mid); if (i < 4) i = p.text.indexOf(" ", mid);
        if (i > 0) lines = [p.text.slice(0, i), p.text.slice(i + 1)];
      }
      let tw = Math.max(...lines.map(widthOf));
      while (tw > maxW && size > 28) { size -= 4; if (s > 1.1) s = 1.1; fontOf(); tw = Math.max(...lines.map(widthOf)); }
      const popS = k < 0.16 ? (0.6 + 0.52 * (k / 0.16)) : k < 0.28 ? (1.12 - 0.12 * ((k - 0.16) / 0.12)) : 1.0;
      const hw = (tw * popS) / 2 + 56, px = clamp(p.x, hw, W - hw);
      const py = clamp(p.y - k * 72, 130, H - 90);
      c.translate(px, py); c.scale(s * popS, s * popS); c.rotate(-0.08);
      c.globalAlpha = k > 0.62 ? clamp((1 - k) / 0.38, 0, 1) : 1;
      fontOf(); c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 12; c.strokeStyle = "#1a0b2e"; c.fillStyle = p.color || "#ffd23f";
      const lh = size + 10; lines.forEach((line, i) => { const yy = (i - (lines.length - 1) / 2) * lh; c.strokeText(line, 0, yy); c.fillText(line, 0, yy); });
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

  drawBanner(text, age, sub, color = "#ffcf33", at = null) {
    const c = this.ctx;
    c.save(); c.translate(W / 2, H * (at?.y ?? .40));
    if (at?.h) c.scale(at.h / 139, at.h / 139);   // the plate is 139 px tall at scale 1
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
