// Fight-time sprites in the hatch-pet *extended* atlas format (see scripts/build_fight_atlas.py):
// 256x208 logical cells, official rows (idle / run / jump / wave / fail ...) + generated attack rows
// (jab, big punch, kick, big kick, special, hit). Frames are trimmed + packed; pivot = cell [128, 203] (feet on floor).
// Characters without /img/fight/<id>.json keep the legacy 144x156 sprites / pose art.

export const FIGHT_SCALE = 1.25;           // 198 px tall figure -> ~247 px on the 1920x1080 stage (same as the legacy art)
export const FIGHT_TAG_Y = -252;           // name tag anchor above the feet

const atlases = new Map();                 // id -> { img, meta, ready }
let indexPromise = null;

export function fightIndex() {
  if (!indexPromise) indexPromise = fetch("/img/fight/index.json").then((r) => (r.ok ? r.json() : { chars: [] })).catch(() => ({ chars: [] }));
  return indexPromise;
}

export async function preloadFightAtlases(ids) {
  const idx = await fightIndex();
  const have = new Set(idx.chars || []);
  await Promise.all(ids.filter((id) => have.has(id) && !atlases.has(id)).map(async (id) => {
    const a = { img: new Image(), meta: null, ready: false };
    atlases.set(id, a);
    try {
      a.meta = await fetch(`/img/fight/${id}.json`).then((r) => r.json());
      await new Promise((res) => { a.img.onload = res; a.img.onerror = res; a.img.src = `/img/fight/${id}.webp`; });
      a.ready = !!a.img.naturalWidth;
    } catch { a.ready = false; }
  }));
}

export function fightAtlas(id) {
  const a = id && atlases.get(id);
  return a && a.ready ? a : null;
}

/** Map sim time inside an attack (startup / active / recover) onto the atlas row so the strike frames land on the active window. */
export function attackFrame(n, strike, m, t) {
  const [s0, s1] = strike;
  if (t < m.startup) return Math.min(s0 - 1, Math.floor((t / m.startup) * s0));
  if (t < m.startup + m.active) return s0 + Math.min(s1 - s0, Math.floor(((t - m.startup) / m.active) * (s1 - s0 + 1)));
  const rem = n - 1 - s1;
  if (rem <= 0) return s1;
  const r = Math.min(0.999, (t - m.startup - m.active) / m.recover);
  return Math.min(n - 1, s1 + 1 + Math.floor(r * rem));
}

/** draw frame i of row `row` with feet pivot at the current origin; face = +1 / -1. */
export function drawFightFrame(c, atlas, row, i, face, scale = FIGHT_SCALE) {
  const r = atlas.meta.rows[row]; if (!r) return null;
  const fr = r.frames[Math.max(0, Math.min(r.frames.length - 1, i))];
  const [px, py] = atlas.meta.pivot;
  c.save();
  c.imageSmoothingEnabled = false;
  c.scale(face, 1);
  c.drawImage(atlas.img, fr.x, fr.y, fr.w, fr.h, Math.round((fr.ox - px) * scale), Math.round((fr.oy - py) * scale), Math.round(fr.w * scale), Math.round(fr.h * scale));
  c.restore();
  return fr;
}
