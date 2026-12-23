// shared node loader for the real duel sheets (no images decoded)
import { readFile } from "node:fs/promises";
const root = new URL("../public/", import.meta.url);
globalThis.fetch = async (u) => { try { const b = await readFile(new URL("." + u, root)); return { ok: true, json: async () => JSON.parse(b) }; } catch { return { ok: false }; } };
globalThis.Image = class { decode() { return Promise.resolve(); } };
export async function loadAll() {
  const fa = await import("../src/fightAtlas.js");
  const index = await fa.fightIndex();
  for (const id of index.chars) assertTrue(await fa.preloadFightAtlas(id), id);
  return { index, fa };
}
function assertTrue(v, m) { if (!v) throw new Error("atlas failed " + m); }
