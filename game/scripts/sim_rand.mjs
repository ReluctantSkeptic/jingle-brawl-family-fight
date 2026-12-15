// same as sim2p for a list of pairs, but with Math.random pinned (separates side bias from cosmetic-random order)
import { index, runFight, makeScript, firstDivergence } from "../tests/_sim2p.js";
const ids = index.chars;
for (const [A, B, s] of JSON.parse(process.argv[2])) {
  const sc = makeScript(s * 7919 + ids.indexOf(A) * 31 + ids.indexOf(B));
  const keep = Math.random;
  const pin = () => { Math.random = () => 0.37; };
  const a = runFight(A, B, sc, { seed: "pin" }), b = runFight(B, A, sc, { mirror: true, seed: "pin" });
  console.log(A, B, s, "seeded:", JSON.stringify(firstDivergence(a, b)));
}
