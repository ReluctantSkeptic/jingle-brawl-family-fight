// find the longest continuous stun / no-control episodes in CPU vs CPU matches and what caused them
import { index, Game, rng } from "../tests/_sim2p.js";
const { makeCpu } = await import("../src/cpu.js");
const ids = index.chars, eps = [];
for (let k = 0; k < ids.length; k++) for (let n = 0; n < 4; n++) {
  const A = ids[k], B = ids[(k + 1 + n * 7) % ids.length], seed = 1000 + k * 97 + n * 13;
  const realRandom = Math.random; Math.random = rng(seed);
  const g = new Game({ getContext: () => ({}) }, { demo: true });
  g.startRound([{ pid: "cpu", name: "L", char: A, team: 0 }, { pid: "cpu2", name: "R", char: B, team: 1 }]);
  g.phase = "fight"; g.timer = 60;
  const ais = [makeCpu(g, "cpu", () => 3, rng(seed + 1)), makeCpu(g, "cpu2", () => 3, rng(seed + 1))];
  const F = [g.get("cpu"), g.get("cpu2")], run = [0, 0], cause = [[], []];
  let t = 0;
  while (g.phase === "fight" && t < 3660) {
    for (const a of ais) a.step(1 / 60); g.step(1 / 60); t++;
    F.forEach((f, i) => {
      const o = F[1 - i], stuck = f.stun > 0 || (f.mode && !f.mode.rule) || f.burn;
      if (stuck) { run[i]++; const c = (o.mode?.rule ? "rider:" + o.char : "") + (g.ents.filter((e) => e.carry?.o === f).map((e) => "ent:" + (e.kind || "?") + ":" + o.char).join(",")) + (o.atk ? "atk:" + o.atk.move : "") + (f.mode ? "mode:" + f.mode.type : ""); if (c && !cause[i].includes(c)) cause[i].push(c); }
      else { if (run[i] > 150) eps.push({ s: +(run[i] / 60).toFixed(2), victim: f.char, by: o.char, cause: cause[i].slice(0, 6).join(" ") }); run[i] = 0; cause[i] = []; }
    });
  }
  Math.random = realRandom;
}
eps.sort((a, b) => b.s - a.s);
console.log("episodes >2.5s:", eps.length);
for (const e of eps.slice(0, 25)) console.log(JSON.stringify(e));
