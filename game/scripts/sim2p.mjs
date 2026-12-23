// node scripts/sim2p.mjs [seeds] [pairsMode] : runs mirrored 2P fights and reports asymmetries
import { index, runFight, makeScript, firstDivergence } from "../tests/_sim2p.js";
const seeds = Number(process.argv[2] || 3), mode = process.argv[3] || "same";
const ids = index.chars, fails = [];
let runs = 0;
const pairs = mode === "all" ? ids.flatMap((a) => ids.map((b) => [a, b])) : ids.map((a) => [a, a]);
for (const [A, B] of pairs) for (let s = 1; s <= seeds; s++) {
  const sc = makeScript(s * 7919 + ids.indexOf(A) * 31 + ids.indexOf(B));
  const a = runFight(A, B, sc), b = runFight(B, A, sc, { mirror: true });
  runs++;
  const d = firstDivergence(a, b);
  if (d) fails.push({ A, B, s, ...d, moves: a.log[d.t]?.map((f) => f.move), prev: a.log[Math.max(0, d.t - 1)]?.map((f) => f.move) });
}
console.log("runs", runs, "asymmetric", fails.length);
const byKind = {};
for (const f of fails) { const k = f.bad[0].split(" ")[0]; byKind[k] = (byKind[k] || 0) + 1; }
console.log(JSON.stringify(byKind));
for (const f of fails.slice(0, Number(process.argv[4] || 25))) console.log(JSON.stringify(f));
