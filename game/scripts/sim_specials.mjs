// specials: (1) each special alone vs a standing rival: damage, time to free; (2) both fire on the same tick, every pair: how long until both are free
import { index, Game, rng } from "../tests/_sim2p.js";
const ids = index.chars;
const busy = (f, g) => !!(f.mode || f.cast || f.spLock || f.stun > 0 || f.ride || f.burn || g.ents.some((e) => e.carry?.o === f));
function duel(A, B, both, xA = 500, xB = 1420) {
  const realRandom = Math.random; Math.random = rng(5);
  const g = new Game({ getContext: () => ({}) }, { demo: true });
  g.startRound([{ pid: "a", name: "A", char: A, team: 0 }, { pid: "b", name: "B", char: B, team: 1 }]);
  g.phase = "fight"; g.timer = 99;
  const a = g.get("a"), b = g.get("b"); a.x = xA; b.x = xB; a.meter = b.meter = 100;
  g.attack("a", "sp"); if (both) g.attack("b", "sp");
  let t = 0, freeAt = null;
  for (; t < 60 * 20 && g.phase === "fight"; t++) { g.step(1 / 60); if (t > 40 && !busy(a, g) && !busy(b, g) && !g.ents.some((e) => e.rule && e.t < e.life)) { freeAt = t; break; } }
  Math.random = realRandom;
  return { s: (freeAt ?? t) / 60, dmgB: 100 - b.hp, dmgA: 100 - a.hp, ko: g.phase !== "fight" };
}
const solo = ids.map((id) => ({ id, ...duel(id, "roman", false) }));
console.log("solo damage range", Math.min(...solo.map((x) => x.dmgB)), Math.max(...solo.map((x) => x.dmgB)), "slowest", solo.slice().sort((p, q) => q.s - p.s).slice(0, 5).map((x) => x.id + ":" + x.s.toFixed(1) + "s/" + x.dmgB).join(" "));
console.log("solo per fighter", solo.map((x) => x.id + ":" + x.dmgB + "/" + x.s.toFixed(1)).join(" "));
const pairs = [];
for (const A of ids) for (const B of ids) { const r = duel(A, B, true); pairs.push({ A, B, ...r }); }
pairs.sort((p, q) => q.s - p.s);
console.log("both-fire pairs", pairs.length, "over 6s:", pairs.filter((p) => p.s > 6).length, "over 8s:", pairs.filter((p) => p.s > 8).length);
for (const p of pairs.slice(0, 15)) console.log(JSON.stringify(p));
// mirror check: A vs B damage == B vs A damage mirrored
let asym = 0; const by = new Map(pairs.map((p) => [p.A + "|" + p.B, p]));
for (const p of pairs) { const q = by.get(p.B + "|" + p.A); if (p.dmgA !== q.dmgB || p.dmgB !== q.dmgA) asym++; }
console.log("both-fire side asymmetries", asym, pairs.filter((p) => { const q = by.get(p.B + "|" + p.A); return p.dmgA !== q.dmgB || p.dmgB !== q.dmgA; }).map((p) => p.A + "/" + p.B + ":" + p.dmgA + "," + p.dmgB).join(" "));
