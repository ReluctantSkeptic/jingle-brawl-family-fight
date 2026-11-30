// The grid shows transparent portraits; only the selected fighter uses an action sheet.
import { BY_ID } from "./roster.js";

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

export function startActionCycle(panel, charId, scale, { interval = 2200, offset = 0, face = 0, readyUntil = 0 } = {}) {
  stopActionCycle(panel);
  const stage = panel.querySelector(".feat-stage");
  if (!stage) return;
  const slot = panel.querySelector(".feat-spr-slot") || stage;
  const nameEl = panel.querySelector(".action-name");
  const token = new AbortController();
  cycles.set(panel, token);
  if (!atlasUrl(charId)) return;
  slot.innerHTML = actionSprHtml(charId, SELECT_ACTIONS[0], scale);
  if (nameEl) nameEl.textContent = SELECT_ACTIONS[0].label;
  const actions = BY_ID[charId].art === "placeholder" ? SELECT_ACTIONS.slice(0, 4) : SELECT_ACTIONS;
  let i = 1;
  let facing = face < 0 ? -1 : 1;
  const sprite = slot.querySelector(".hatch-spr");
  sprite.style.visibility = "hidden";
  const tick = (event) => {
    if (event.target !== sprite || !event.animationName.startsWith("hatch-x-") || reducePreviewMotion.matches) return;
    // Switch after a whole loop, not in the middle of a stride or jump.
    if (Math.round(event.elapsedTime * 1000) < interval + (i === 1 ? offset : 0)) return;
    const action = actions[i % actions.length];
    // Phone previews switch side between full cycles, never halfway through a pose.
    if (!face && action === IDLE) facing = -facing;
    applyAction(sprite, action, facing);
    if (nameEl) nameEl.textContent = action.label;
    i += 1;
  };
  prefetchAtlas(charId).then((image) => {
    if (cycles.get(panel) !== token) return;
    if (!image) {
      slot.innerHTML = `<img class="feat-face" src="${portraitUrl(charId)}" alt="" />`;
      if (nameEl) nameEl.textContent = "";
      return;
    }
    const rows = image.naturalHeight === 12 * 104 ? 12 : 7;
    sprite.dataset.atlasRows = String(rows);
    sprite.style.setProperty("--atlas-rows", String(rows));
    applyAction(sprite, IDLE, facing);
    sprite.style.visibility = "";
    const resume = () => sprite.addEventListener("animationiteration", tick, { signal: token.signal });
    const remaining = readyUntil - performance.now();
    if (remaining > 0) {
      const wave = SELECT_ACTIONS.find(a => a.id === "waving");
      panel.dataset.lockCue = "accepted";
      applyAction(sprite, wave, facing);
      const rewind = setTimeout(() => {
        delete panel.dataset.lockCue;
        applyAction(sprite, IDLE, facing);
        resume();
      }, remaining);
      token.signal.addEventListener("abort", () => clearTimeout(rewind), { once:true });
    } else resume();
  });
}

export function stopActionCycle(panel) {
  const cur = cycles.get(panel);
  if (!cur) return;
  cur.abort();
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
