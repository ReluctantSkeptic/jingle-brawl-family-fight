// Compact hatch-pet atlases used by the Street Fighter-style character select.
// Official sheets are 8x9 of 192x208; we ship a shared 8x7 half-res (96x104)
// lossless webp per character so TV and phones can integer-scale crisply.
// Inna and Slavic have no sheet in the hatch pack (empty final/ folders).

export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 7;
export const CELL_W = 96;
export const CELL_H = 104;
export const SRC_CELL_W = 192;
export const SRC_CELL_H = 208;

/** @type {Record<string, string>} char id → atlas file stem (run folder) */
export const ATLAS_FOR = {
  yuriy: "yuriy",
  ares: "ares",
  mars: "mars",
  vasily: "vasily",
  esther: "esther",
  abby: "abby",
  gracy: "gracy",
  esty: "esty",
  harper: "harper",
  nora: "nora",
  shiloh: "shiloh",
  em: "em",
  phoebe: "phoebe",
  remi: "remi",
  grandpa: "grandpa",
  bella: "bella",
  elizabeth: "elizabeth",
};

export function hasAtlas(id) {
  return !!ATLAS_FOR[id];
}

export function atlasUrl(id) {
  const stem = ATLAS_FOR[id];
  return stem ? `/img/atlas/${stem}.webp` : null;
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

const loading = new Map();

export function prefetchAtlas(id) {
  const url = atlasUrl(id);
  if (!url) return Promise.resolve(null);
  if (loading.has(id)) return loading.get(id);
  const img = new Image();
  img.decoding = "async";
  const p = new Promise((resolve) => {
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
  });
  img.src = url;
  loading.set(id, p);
  return p;
}

export function prefetchFamilyAtlases(ids) {
  for (const id of ids) prefetchAtlas(id);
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

/** Idle tile sprite (CSS steps animation). */
export function idleSprHtml(charId, scale = 1, eager = false) {
  const url = atlasUrl(charId);
  if (!url) return "";
  const cls = `hatch-spr f${IDLE.frames}${eager ? " hatch-ready" : " hatch-lazy"}`;
  const src = eager ? url : "";
  return `<div class="${cls}" data-atlas="${url}" style="${sprStyle(IDLE, scale, src)}" aria-hidden="true"></div>`;
}

export function actionSprHtml(charId, action, scale = 3, extraClass = "") {
  const url = atlasUrl(charId);
  if (!url) return "";
  return `<div class="hatch-spr hatch-ready f${action.frames} ${extraClass}" data-atlas="${url}" style="${sprStyle(action, scale, url)}" aria-hidden="true"></div>`;
}

export function applyAction(el, action) {
  if (!el) return;
  el.style.setProperty("--row", String(action.row));
  el.style.setProperty("--frames", String(action.frames));
  el.style.setProperty("--dur", `${(action.frames / action.fps).toFixed(3)}s`);
  el.classList.remove("f4", "f5", "f6", "f8");
  el.classList.add(`f${action.frames}`);
}

/** Lazy-set background-image when a tile is near the viewport. */
export function wireLazyTiles(root) {
  const nodes = [...root.querySelectorAll(".hatch-lazy")];
  if (!nodes.length) return;
  const show = (el) => {
    if (!el.classList.contains("hatch-lazy")) return;
    const url = el.dataset.atlas;
    if (url) el.style.backgroundImage = `url("${url}")`;
    el.classList.remove("hatch-lazy");
    el.classList.add("hatch-ready");
  };
  if (!("IntersectionObserver" in window)) {
    nodes.forEach(show);
    return;
  }
  const io = new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (e.isIntersecting) {
        show(e.target);
        io.unobserve(e.target);
      }
    }
  }, { rootMargin: "120px" });
  for (const el of nodes) io.observe(el);
}

const cycles = new WeakMap();

export function startActionCycle(panel, charId, scale, { interval = 2200, offset = 0 } = {}) {
  stopActionCycle(panel);
  const stage = panel.querySelector(".feat-stage");
  if (!stage) return;
  const slot = panel.querySelector(".feat-spr-slot") || stage;
  const nameEl = panel.querySelector(".action-name");
  const token = { tid: 0, to: 0 };
  cycles.set(panel, token);
  if (!hasAtlas(charId)) {
    slot.innerHTML = `<img class="feat-face" src="/img/faces/${charId}.webp" alt="" />`;
    if (nameEl) nameEl.textContent = "";
    return;
  }
  slot.innerHTML = actionSprHtml(charId, SELECT_ACTIONS[0], scale);
  if (nameEl) nameEl.textContent = SELECT_ACTIONS[0].label;
  let i = 1;
  const tick = () => {
    const action = SELECT_ACTIONS[i % SELECT_ACTIONS.length];
    applyAction(slot.querySelector(".hatch-spr"), action);
    if (nameEl) nameEl.textContent = action.label;
    i += 1;
  };
  const begin = () => {
    if (cycles.get(panel) !== token) return;
    token.tid = setInterval(tick, interval);
  };
  prefetchAtlas(charId).then(() => {
    if (cycles.get(panel) !== token) return;
    if (offset) token.to = setTimeout(begin, offset);
    else begin();
  });
}

export function stopActionCycle(panel) {
  const cur = cycles.get(panel);
  if (!cur) return;
  if (cur.tid) clearInterval(cur.tid);
  if (cur.to) clearTimeout(cur.to);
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
