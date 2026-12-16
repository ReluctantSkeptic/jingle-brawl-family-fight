import { index, runFight, makeScript, firstDivergence, rng } from "../tests/_sim2p.js";
const ids = index.chars; const r = rng(99);
for (let k = 0; k < 60; k++) {
  const A = ids[(r() * ids.length) | 0], B = ids[(r() * ids.length) | 0], sc = makeScript(k * 131 + 7);
  const a = runFight(A, B, sc), b = runFight(B, A, sc, { mirror: true });
  const d = firstDivergence(a, b);
  if (d) { console.log(A, B, k, JSON.stringify(d).slice(0, 400)); for (let t = Math.max(0, d.t - 4); t <= d.t; t++) console.log(t, JSON.stringify(a.log[t]).slice(0, 300), "|", JSON.stringify(b.log[t]).slice(0, 300)); }
}
