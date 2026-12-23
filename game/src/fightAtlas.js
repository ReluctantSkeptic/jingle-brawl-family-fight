// Duel sheets store both facings in logical cell coordinates, including each strike's
// contact point. Drawing and contact detection must select the exact same row and frame.

export const FIGHT_SCALE = 1.25;           // 198 px tall figure -> ~247 px on the 1920x1080 stage (same as the legacy art)
export const FIGHT_TAG_Y = -252;           // name tag anchor above the feet
// Height ranking (index.json heights, from polish/forge/height_scales.py + tiers.json, Roman = 100): heights.scale is each
// fighter's DRAW scale on top of FIGHT_SCALE. Chibi sheets (Dec 4 redo, listed in heights.baked) carry their standing height in
// the sheet itself (Roman 170 px .. Remi/Shiloh 85 px in the same 256x208 cell) and all share ONE draw scale (heights.draw), so
// every baked fighter's 2x2 pixel blocks land the same size on stage (kids stay chunky). heights.rank keeps the per-fighter
// relative height (shadow width, name tag, hat) exactly as before the bake.
// Strike tips follow the drawn sprite (y) but keep their tuned forward reach (x), so
// a shorter fighter's normals and chains connect exactly as before (no reach nerf for the kids). Sheets rebuilt with the
// Luna stills pipeline draw shorter limbs, so index.json reach scales their tips' x back to the reach the game was tuned with.

const atlases = new Map();                 // Only decoded images are available to the renderer.
const sheets = new Map();                  // Concurrent requests and roster aliases share a sheet.
let indexPromise = null;
const fxSheets = new Map();                // projectile strips (index.json fx[id]): stem -> { img, meta } once decoded

// Pixel mode retired (Dec 4): there is one sheet per fighter (img/duel/<id>) and every fighter is drawn from it the same way
// (baked chibi 2x-grid sheets nearest-neighbour, HD sheets smoothed). A saved ?art=pixel / jb_art=pixel preference from the old Realistic/Pixel toggle is ignored and cleared.
try { globalThis.localStorage?.removeItem("jb_art"); } catch { /* storage blocked */ }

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
  const stem = index.aliases?.[id] || id;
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
  const height = Number(index.heights?.scale?.[id]) || 1, rank = Number(index.heights?.rank?.[id]) || height, reach = index.reach?.[id];
  const baked = !!index.heights?.baked?.includes?.(id);
  if (atlas) atlases.set(id, { ...atlas, height, rank, reach, body: index.body?.[id], baked, smooth: !baked });
  await Promise.all((index.fx?.[id] || []).map(preloadFxSheet));
  return !!atlas;
}

export async function preloadFxSheet(stem) {
  if (fxSheets.has(stem)) return fxSheets.get(stem);
  try {
    const img = new Image(); img.src = `/img/duel/${stem}.webp`;
    const [res] = await Promise.all([fetch(`/img/duel/${stem}.json`), img.decode()]);
    if (!res.ok) return null;
    const meta = await res.json(); if (meta.version !== 1 || !meta.frames?.length) return null;
    fxSheets.set(stem, { img, meta }); return fxSheets.get(stem);
  } catch { return null; }
}
export function fxSheet(stem) { return fxSheets.get(stem) || null; }
/** draw frame i of a projectile strip centred on its pivot at the current origin, nearest-neighbour (2x pixel grid), mirrored for face -1 */
export function drawFxFrame(c, sheet, i, face, scale) {
  const m = sheet.meta, fr = m.frames[((i % m.frames.length) + m.frames.length) % m.frames.length], [px, py] = m.pivot;
  c.save(); c.imageSmoothingEnabled = false;
  if (face < 0) c.scale(-1, 1);
  c.drawImage(sheet.img, fr.x, fr.y, fr.w, fr.h, Math.round(-px * scale), Math.round(-py * scale), Math.round(fr.w * scale), Math.round(fr.h * scale));
  c.restore(); return fr;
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
  if (t < m.startup) {
    if (s0 <= 1) return 0;
    const u = t / m.startup;
    // Hold wind-up anticipation for ~60% of startup, then snap into the pre-strike frame.
    if (u < 0.6) return Math.min(s0 - 2, Math.floor((u / 0.6) * (s0 - 1)));
    return s0 - 1;
  }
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

// Draw-time resampling: HD sheets are smoothed (high quality) at any scale; baked chibi 2x-grid sheets (heights.baked, Dec 4 redo,
// Yuriy: keep the Nov 30 chunky pixels) are drawn nearest-neighbour at their one uniform scale, so the blocks stay crisp.

// Menu fighters keep the in-game height ranking (the sheets' baked heights x heights.scale, the same as the fight stage), so kids
// stand shorter than adults with feet on one baseline. The tallest authored stage height (~1.11) fills the slot exactly as the old
// uniform draw did; everyone else is proportionally smaller.
export const PREVIEW_TALLEST_SCALE = 1.11;
export function previewHeightFactor(atlas) { return Math.min(1, heightScale(atlas) / PREVIEW_TALLEST_SCALE); }

/** the fighter's height-ranking scale (1 when the index has none) and its full stage draw scale */
export function heightScale(atlas) { return atlas?.height || 1; }
export function fighterScale(atlas) { return FIGHT_SCALE * heightScale(atlas); }
/** the fighter's relative standing height (index.json heights.rank; = heightScale for sheets that are not height-baked):
 *  sizes what follows the figure but is not the sprite itself (floor shadow, name tag, flop hat) */
export function rankScale(atlas) { return atlas?.rank || heightScale(atlas); }

/** polish 2p: a tip is a PIXEL index, and the left row is the right row mirrored pixel for pixel (x -> cell - 1 - x). Measuring from
 *  the pixel's centre makes both facings reach exactly as far (the old tip[0] - px gave every left-facing strike 1 cell px more). */
export const tipX = (tip, px) => tip[0] + 0.5 - px;
/** stage offset of a strike tip from the feet pivot: height-scaled y; forward reach x = authored, times the fighter's
 *  index.json reach factor for a rebuilt sheet (polish/forge/reach_keep.py keeps the reach the old art was tuned with) */
export function tipOffset(atlas, face, move, tip) {
  const [px, py] = atlas.meta.pivot;
  return { x: tipX(tip, px) * FIGHT_SCALE * (atlas.reach?.[move] || 1), y: (tip[1] - py) * fighterScale(atlas) };
}

/** where a strike tip is DRAWN (stage offset from the feet pivot, height-scaled like the sprite). Gameplay keeps tipOffset;
 *  this is only for placing the impact burst on the visible fist / foot. */
export function drawnTipOffset(atlas, tip) {
  const [px, py] = atlas.meta.pivot, s = fighterScale(atlas);
  return { x: tipX(tip, px) * s, y: (tip[1] - py) * s };
}

/** visible body extents on stage (index.json body[id] x draw scale): guard = front of the guard fists, chest = front of the
 *  body, h = standing height. Drawing / push contact only; hit detection never looks at it (the hurtbox is size-blind). */
export const DEFAULT_BODY = { guard: 54, chest: 40, h: 230 };
export function bodyExtent(atlas) {
  const b = atlas?.body; if (!b) return DEFAULT_BODY;
  const s = fighterScale(atlas); return { guard: b[0] * s, chest: b[1] * s, h: b[2] * s };
}

/** draw frame i of row `row` with feet pivot at the current origin; face = +1 / -1. */
export function drawFightFrame(c, atlas, row, i, face, scale = fighterScale(atlas)) {
  const r = facingRows(atlas, face)[row]; if (!r) return null;
  const fr = r.frames[Math.max(0, Math.min(r.frames.length - 1, i))];
  const [px, py] = atlas.meta.pivot;
  c.save();
  c.imageSmoothingEnabled = !!atlas.smooth;
  if (c.imageSmoothingEnabled) c.imageSmoothingQuality = "high";
  c.drawImage(atlas.img, fr.x, fr.y, fr.w, fr.h, Math.round((fr.ox - px) * scale), Math.round((fr.oy - py) * scale), Math.round(fr.w * scale), Math.round(fr.h * scale));
  c.restore();
  return fr;
}
