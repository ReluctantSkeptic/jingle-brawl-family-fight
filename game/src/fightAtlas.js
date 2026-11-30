// Duel sheets store both facings in logical cell coordinates, including each strike's
// contact point. Drawing and contact detection must select the exact same row and frame.

export const FIGHT_SCALE = 1.25;           // 198 px tall figure -> ~247 px on the 1920x1080 stage (same as the legacy art)
export const FIGHT_TAG_Y = -252;           // name tag anchor above the feet

const atlases = new Map();                 // Only decoded images are available to the renderer.
const sheets = new Map();                  // Concurrent requests and roster aliases share a sheet.
let indexPromise = null;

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
  if (atlas) atlases.set(id, atlas);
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

/** draw frame i of row `row` with feet pivot at the current origin; face = +1 / -1. */
export function drawFightFrame(c, atlas, row, i, face, scale = FIGHT_SCALE) {
  const r = facingRows(atlas, face)[row]; if (!r) return null;
  const fr = r.frames[Math.max(0, Math.min(r.frames.length - 1, i))];
  const [px, py] = atlas.meta.pivot;
  c.save();
  c.imageSmoothingEnabled = false;
  c.drawImage(atlas.img, fr.x, fr.y, fr.w, fr.h, Math.round((fr.ox - px) * scale), Math.round((fr.oy - py) * scale), Math.round(fr.w * scale), Math.round(fr.h * scale));
  c.restore();
  return fr;
}
