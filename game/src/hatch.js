// The grid shows transparent portraits; the selected fighter preview uses the same
// in-game duel sheet (and the same draw scale) as the fight, so select screens are
// not a chunky upscale of the 96x104 hatch atlas (FGDF-39).
import { BY_ID } from "./roster.js";
import { preloadFightAtlas, fightAtlas, facingRows, drawFightFrame, fighterScale } from "./fightAtlas.js";

export function portraitUrl(id) {
  return `/img/picker/${id}.webp`;
}

function atlasUrl(id) {
  return Object.hasOwn(BY_ID, id) ? `/img/atlas/${id}.webp` : null;
}

export const SELECT_ACTIONS = [
  { id: "idle", label: "IDLE", row: 0, frames: 6, fps: 8 },
  { id: "running", label: "RUNNING", row: 1, frames: 8, fps: 12 },
  { id: "jumping", label: "JUMPING", row: 3, frames: 5, fps: 8 },
  { id: "waving", label: "WAVING", row: 2, frames: 4, fps: 8 },
  { id: "waiting", label: "WAITING", row: 5, frames: 6, fps: 8 },
  { id: "review", label: "REVIEW", row: 6, frames: 6, fps: 8 },
  { id: "failed", label: "FAILED", row: 4, frames: 8, fps: 8 },
];

const IDLE = SELECT_ACTIONS[0];
const LEFT_ROW = { idle: 7, running: 8, waving: 9, jumping: 10, failed: 11 };

const loading = new Map();

export function prefetchAtlas(id) {
  const url = atlasUrl(id);
  if (!url) return Promise.resolve(null);
  if (loading.has(id)) return loading.get(id);
  const img = new Image();
  img.decoding = "async";
  const p = new Promise((resolve) => {
    img.onload = () => resolve(img);
    img.onerror = () => {
      // A transient fetch or decode failure must not pin the static portrait.
      if (loading.get(id) === p) loading.delete(id);
      resolve(null);
    };
  });
  loading.set(id, p);
  img.src = url;
  return p;
}

function sprStyle(action, scale, url) {
  const a = action || IDLE;
  return [
    `--s:${scale}`,
    `--row:${a.row}`,
    `--frames:${a.frames}`,
    `--dur:${(a.frames / a.fps).toFixed(3)}s`,
    url ? `background-image:url(${url})` : "",
  ].filter(Boolean).join(";");
}

export function actionSprHtml(charId, action, scale = 3, extraClass = "") {
  const url = atlasUrl(charId);
  if (!url) return "";
  return `<div class="hatch-spr hatch-ready f${action.frames} ${extraClass}" data-atlas="${url}" style="${sprStyle(action, scale, url)}" aria-hidden="true"></div>`;
}

export function applyAction(el, action, face = Number(el?.dataset.face ?? 1)) {
  if (!el) return;
  el.dataset.face = face < 0 ? "-1" : "1";
  const left = face < 0 ? LEFT_ROW[action.id] : undefined;
  const native = el.dataset.atlasRows === "12";
  el.classList.toggle("is-preview-mirror", face < 0 && !(native && left !== undefined));
  el.style.setProperty("--row", String(native && left !== undefined ? left : action.row));
  el.style.setProperty("--frames", String(action.frames));
  el.style.setProperty("--dur", `${(action.frames / action.fps).toFixed(3)}s`);
  el.classList.remove("f4", "f5", "f6", "f8");
  el.classList.add(`f${action.frames}`);
  // Rows of equal length reuse the same CSS animation. Start the new action
  // on its first drawn cel rather than carrying over the old row's phase.
  const strip = el.getAnimations().find((a) => a.animationName === `hatch-x-${action.frames}`);
  if (strip) strip.currentTime = 0;
}

const cycles = new WeakMap();
const reducePreviewMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// Pose names on the duel sheet (idle / run / jump / the strikes). A missing row is skipped.
const DUEL_FPS = { idle: 8, wave: 8, run: 12, jump: 8, fail: 9, hp: 14, hk: 14, lp: 16, lk: 16, sp: 10, hit: 10 };
const DUEL_CYCLE = ["idle", "run", "jump", "wave", "hp", "hk"];
const DUEL_LABEL = { idle: "IDLE", run: "RUNNING", jump: "JUMPING", wave: "WAVING", hp: "HEAVY", hk: "KICK", fail: "FAILED", sp: "SPECIAL" };

export function startActionCycle(panel, charId, scale, { interval = 2200, offset = 0, face = 0, readyUntil = 0 } = {}) {
  stopActionCycle(panel);
  const stage = panel.querySelector(".feat-stage");
  if (!stage) return;
  const slot = panel.querySelector(".feat-spr-slot") || stage;
  const nameEl = panel.querySelector(".action-name");
  const token = { stop: false, raf: 0, timers: [] };
  cycles.set(panel, token);
  const showPortrait = () => {
    slot.innerHTML = `<img class="feat-face" src="${portraitUrl(charId)}" alt="" width="480" height="640" />`;
    if (nameEl) nameEl.textContent = "";
  };
  // Backing store at 2x CSS (same density as the rest of the UI). The fighter is drawn at
  // fighterScale * 2, i.e. the same source pixels-per-game-pixel as in a fight, so CSS never
  // has to upscale a tiny blit with nearest-neighbour (FGDF-39).
  const density = 2, s = scale || 3;
  const cv = document.createElement("canvas");
  cv.className = "feat-duel"; cv.setAttribute("aria-hidden", "true");
  cv.width = Math.round(256 * s); cv.height = Math.round(208 * s);
  cv.style.width = cv.width / density + "px"; cv.style.height = cv.height / density + "px";
  slot.innerHTML = ""; slot.appendChild(cv);
  const ctx = cv.getContext("2d");
  let facing = face < 0 ? -1 : 1, row = "idle", t0 = performance.now() / 1000, switchAt = t0 + (interval + offset) / 1000;
  const rowsOf = (at) => DUEL_CYCLE.filter((r) => facingRows(at, facing)[r]?.frames?.length);
  const paint = (now) => {
    if (token.stop) return;
    const at = fightAtlas(charId);
    if (!at) { token.raf = requestAnimationFrame(paint); return; }
    const t = now / 1000, cycle = rowsOf(at), use = (facingRows(at, facing)[row] ? row : "idle");
    if (!reducePreviewMotion.matches && t >= switchAt && cycle.length) {
      const k = cycle.indexOf(use);
      const next = cycle[(k < 0 ? 0 : k + 1) % cycle.length];
      if (!face && next === "idle") facing = -facing;
      row = next; t0 = t; switchAt = t + interval / 1000;
      if (nameEl) nameEl.textContent = DUEL_LABEL[row] || row.toUpperCase();
    }
    const frames = facingRows(at, facing)[use].frames, fps = DUEL_FPS[use] || 8;
    const i = Math.floor(Math.max(0, t - t0) * fps) % frames.length;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.save(); ctx.translate(cv.width / 2, cv.height - 5 * s);
    drawFightFrame(ctx, at, use, i, facing, fighterScale(at) * density);
    ctx.restore();
    token.raf = requestAnimationFrame(paint);
  };
  preloadFightAtlas(charId).then((ok) => {
    if (token.stop) return;
    if (!ok) { showPortrait(); return; }
    if (nameEl) nameEl.textContent = "IDLE";
    const remaining = readyUntil - performance.now();
    if (remaining > 0) {
      row = "wave"; t0 = performance.now() / 1000; switchAt = t0 + remaining / 1000;
      panel.dataset.lockCue = "accepted";
      const tid = setTimeout(() => { delete panel.dataset.lockCue; row = "idle"; t0 = performance.now() / 1000; switchAt = t0 + interval / 1000; }, remaining);
      token.timers.push(tid);
    }
    token.raf = requestAnimationFrame(paint);
  });
}

export function stopActionCycle(panel) {
  const cur = cycles.get(panel);
  if (!cur) return;
  cur.stop = true; cur.abort?.(); // old AbortController path, if any leftover
  if (cur.raf) cancelAnimationFrame(cur.raf);
  for (const t of cur.timers || []) clearTimeout(t);
  cycles.delete(panel);
}

export const PLAYER_COLORS = [
  { label: "P1", color: "#3ec7ff", dark: "#074a72" },
  { label: "P2", color: "#ff5a7a", dark: "#7a1028" },
  { label: "P3", color: "#ffe14d", dark: "#7a5a00" },
  { label: "P4", color: "#c084fc", dark: "#5b21b6" },
  { label: "P5", color: "#ff8c32", dark: "#9a4a00" },
  { label: "P6", color: "#5eead4", dark: "#0f766e" },
  { label: "P7", color: "#fb7185", dark: "#9f1239" },
  { label: "P8", color: "#a3e635", dark: "#3f6212" },
];
