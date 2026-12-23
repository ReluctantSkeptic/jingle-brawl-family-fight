// effective gameplay reach per move per fighter: the furthest the strike tip gets in front of the feet during the active window
import { index, fa, Game, GROUND } from "../tests/_sim2p.js";
const { MOVES } = await import("../src/roster.js");
const g = new Game({ getContext: () => ({}) }, {});
const H = index.heights.rank;
const rows = [];
for (const id of index.chars) {
  const atlas = fa.fightAtlas(id), out = { id, h: +H[id].toFixed(2) };
  for (const [mv, m] of Object.entries(MOVES)) {
    let best = -1e9;
    for (let t = m.startup; t < m.startup + m.active; t += 1 / 120) { const tip = g.strikeTip({ char: id, x: 0, y: GROUND, face: 1 }, { atlas, move: mv, m, t }); if (tip) best = Math.max(best, tip.x); }
    out[mv] = Math.round(best);
  }
  rows.push(out);
}
const mv = Object.keys(MOVES);
console.log("id h " + mv.join(" "));
for (const r of rows.sort((a, b) => a.h - b.h)) console.log(r.id, r.h, mv.map((m) => r[m]).join(" "));
for (const m of mv) { const v = rows.map((r) => r[m]); console.log(m, "min", Math.min(...v), "max", Math.max(...v), "spread", Math.max(...v) - Math.min(...v)); }
