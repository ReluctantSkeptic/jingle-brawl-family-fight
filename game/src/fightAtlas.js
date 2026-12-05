// Duel sheets store both facings in logical cell coordinates, including each strike's
// contact point. Drawing and contact detection must select the exact same row and frame.

export const FIGHT_SCALE = 1.25;           // 198 px tall figure -> ~247 px on the 1920x1080 stage (same as the legacy art)
export const FIGHT_TAG_Y = -252;           // name tag anchor above the feet
// Height ranking (index.json heights, from polish/forge/height_scales.py + tiers.json, Roman = 100): each fighter's
// standing height is a DRAW scale on top of FIGHT_SCALE, so no sheet is re-rasterized (Ares/Vasily pixel art and the
// Pixel copies stay as authored). Strike tips follow the drawn height (y) but keep their authored forward reach (x), so
// a shorter fighter's normals and chains connect exactly as before (no reach nerf for the kids). Sheets rebuilt with the
// Luna stills pipeline draw shorter limbs, so index.json reach scales their tips' x back to the reach the game was tuned with.

const atlases = new Map();                 // Only decoded images are available to the renderer.
const sheets = new Map();                  // Concurrent requests and roster aliases share a sheet.
let indexPromise = null;

// TEMPORARY art toggle (Dec 3): the 8 video fighters plus yuriy, faya, matt and abby have two sheets with the same
// rows, pivot and strike tips: Realistic (img/duel/<id>, HD, default) and Pixel (img/duel/pixel/<id>, a local
// palette finish of those frames at ~0.8 scale, nearest-neighbour back to the same size). Everyone else draws the same sheet in both modes. ?art=pixel|realistic sets
// and remembers the mode; the toggle button reloads the page so every cached atlas is rebuilt.
export const ART_MODES = ["realistic", "pixel"];
export const PIXEL_VARIANT_IDS = new Set(["alla_s", "ally_b", "grandma_kb", "grandma_st", "grandpa_st", "liliya", "paul", "roman", "yuriy", "faya", "matt", "abby"]);
const ART_KEY = "jb_art";
function readArtMode() {
  try {
    const q = new URLSearchParams(globalThis.location?.search || "").get("art");
    if (ART_MODES.includes(q)) { globalThis.localStorage?.setItem(ART_KEY, q); return q; }
    const saved = globalThis.localStorage?.getItem(ART_KEY);
    if (ART_MODES.includes(saved)) return saved;
  } catch { /* storage blocked: default */ }
  return "realistic";
}
const ART = readArtMode();                 // fixed for the page's life; switching reloads
export function artMode() { return ART; }
export function sheetStem(stem, mode = ART) { return mode === "pixel" && PIXEL_VARIANT_IDS.has(stem) ? `pixel/${stem}` : stem; }
export function setArtMode(mode) {
  if (!ART_MODES.includes(mode)) return;
  try { localStorage.setItem(ART_KEY, mode); } catch { /* ignore */ }
  const u = new URL(location.href); u.searchParams.delete("art"); location.replace(u.toString());
}
export function mountArtToggle(parent = document.body) {
  if (document.querySelector(".jb-art")) return;
  const b = document.createElement("button");
  b.type = "button"; b.className = "jb-art";
  b.style.cssText = "position:fixed;left:52px;bottom:10px;z-index:9999;height:34px;padding:0 10px;border:2px solid #fff6;border-radius:6px;background:#0b1530cc;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer;opacity:.85";
  b.textContent = `Art: ${ART === "pixel" ? "Pixel" : "Realistic"}`;
  b.title = `Video fighters: ${ART === "pixel" ? "Pixel" : "Realistic"} (click to switch to ${ART === "pixel" ? "Realistic" : "Pixel"})`;
  b.addEventListener("click", (e) => { e.stopPropagation(); setArtMode(ART === "pixel" ? "realistic" : "pixel"); });
  parent.appendChild(b);
}

export function fightIndex() {
  if (!indexPromise) indexPromise = fetch("/img/duel/index.json").then((r) => {
    if (!r.ok) throw new Error("Duel index unavailable");
    return r.json();
  }).catch(() => { indexPromise = null; return { chars: [] }; });
  return indexPromise;
}

export async function preloadFightAtlas(id) {
  if (atlases.has(id)) return true;
  const index = await fightIndex();
  if (!index?.chars?.includes(id)) return false;
  const stem = sheetStem(index.aliases?.[id] || id);
  if (!sheets.has(stem)) {
    sheets.set(stem, (async () => {
      const img = new Image();
      img.src = `/img/duel/${stem}.webp`;
      const [res] = await Promise.all([fetch(`/img/duel/${stem}.json`), img.decode()]);
      if (!res.ok) throw new Error("Duel sheet unavailable");
      const meta = await res.json();
      if (meta.version !== 2 || !meta.directions?.left || !meta.directions?.right) throw new Error("Invalid duel sheet");
      return { img, meta };
    })().catch(() => { sheets.delete(stem); return null; }));
  }
  const atlas = await sheets.get(stem);
  const height = Number(index.heights?.scale?.[id]) || 1, reach = index.reach?.[id];
  if (atlas) atlases.set(id, { ...atlas, height, reach, smooth: !NATIVE_PIXEL_IDS.has(id) && stem === (index.aliases?.[id] || id) });
  return !!atlas;
}

export function fightAtlas(id) {
  return atlases.get(id);
}

export function facingRows(atlas, face) {
  return atlas.meta.directions[face < 0 ? "left" : "right"];
}

/** Map sim time inside an attack (startup / active / recover) onto the atlas row so the strike frames land on the active window. */
export function attackFrame(n, strike, m, t, ms) {
  const [s0, s1] = strike;
  if (t < m.startup) return Math.min(s0 - 1, Math.floor((t / m.startup) * s0));
  if (t < m.startup + m.active) {
    const progress = (t - m.startup) / m.active;
    if (ms && s1 === s0 + 1) return progress < ms[s0] / (ms[s0] + ms[s1]) ? s0 : s1;
    return s0 + Math.min(s1 - s0, Math.floor(progress * (s1 - s0 + 1)));
  }
  const rem = n - 1 - s1;
  if (rem <= 0) return s1;
  const r = Math.min(0.999, (t - m.startup - m.active) / m.recover);
  return Math.min(n - 1, s1 + 1 + Math.floor(r * rem));
}

// Draw-time resampling. Height tiers draw kids below 1:1 (about 0.7-1.0 source px per stage px) and adults above it (1.2-1.4),
// and nearest-neighbour upscaling by a non-integer factor doubles some source pixels and not others, which reads as coarse blocks.
// So HD sheets drawn above 1:1 are resampled with high-quality smoothing; kids (downscale) keep the crisp nearest look they had.
// Ares/Vasily are authored pixel art and the Pixel-mode copies are intentionally pixelated: both stay nearest-neighbour.
const NATIVE_PIXEL_IDS = new Set(["ares", "vasily"]);

/** the fighter's height-ranking scale (1 when the index has none) and its full stage draw scale */
export function heightScale(atlas) { return atlas?.height || 1; }
export function fighterScale(atlas) { return FIGHT_SCALE * heightScale(atlas); }

/** stage offset of a strike tip from the feet pivot: height-scaled y; forward reach x = authored, times the fighter's
 *  index.json reach factor for a rebuilt sheet (polish/forge/reach_keep.py keeps the reach the old art was tuned with) */
export function tipOffset(atlas, face, move, tip) {
  const [px, py] = atlas.meta.pivot;
  return { x: (tip[0] - px) * FIGHT_SCALE * (atlas.reach?.[move] || 1), y: (tip[1] - py) * fighterScale(atlas) };
}

/** draw frame i of row `row` with feet pivot at the current origin; face = +1 / -1. */
export function drawFightFrame(c, atlas, row, i, face, scale = fighterScale(atlas)) {
  const r = facingRows(atlas, face)[row]; if (!r) return null;
  const fr = r.frames[Math.max(0, Math.min(r.frames.length - 1, i))];
  const [px, py] = atlas.meta.pivot;
  c.save();
  c.imageSmoothingEnabled = !!atlas.smooth && scale > 1;
  if (c.imageSmoothingEnabled) c.imageSmoothingQuality = "high";
  c.drawImage(atlas.img, fr.x, fr.y, fr.w, fr.h, Math.round((fr.ox - px) * scale), Math.round((fr.oy - py) * scale), Math.round(fr.w * scale), Math.round(fr.h * scale));
  c.restore();
  return fr;
}
