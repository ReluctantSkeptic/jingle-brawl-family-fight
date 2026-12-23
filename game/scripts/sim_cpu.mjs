// CPU vs CPU 2P matches on every fighter, both sides: does the left seat (P1 / team 0) win more often than the right?
// node scripts/sim_cpu.mjs [matchesPerFighter] [level]
import { index, Game, rng } from "../tests/_sim2p.js";
const { makeCpu } = await import("../src/cpu.js");
const N = Number(process.argv[2] || 6), LV = Number(process.argv[3] || 2);
let left = 0, right = 0, draw = 0, trades = 0, maxCombo = 0, longStun = 0, stalls = 0, overlapT = 0, ticksAll = 0;
const ids = index.chars;
for (let k = 0; k < ids.length; k++) for (let n = 0; n < N; n++) {
  const A = ids[k], B = ids[(k + 1 + n * 7) % ids.length];
  for (const swap of [false, true]) {
    const seed = 1000 + k * 97 + n * 13;
    const realRandom = Math.random; Math.random = rng(seed);
    const g = new Game({ getContext: () => ({}) }, { demo: true });
    g.startRound([{ pid: "cpu", name: "L", char: swap ? B : A, team: 0 }, { pid: "cpu2", name: "R", char: swap ? A : B, team: 1 }]);
    g.phase = "fight"; g.timer = 60;
    const ais = [makeCpu(g, "cpu", () => LV, rng(seed + 1)), makeCpu(g, "cpu2", () => LV, rng(seed + 1))];
    const F = [g.get("cpu"), g.get("cpu2")];
    let t = 0, stunRun = [0, 0], prevHp = F.map((f) => f.hp);
    while (g.phase === "fight" && t < 60 * 61) {
      for (const a of ais) a.step(1 / 60); g.step(1 / 60); t++;
      const hpNow = F.map((f) => f.hp);
      if (hpNow[0] < prevHp[0] && hpNow[1] < prevHp[1]) trades++;
      prevHp = hpNow;
      F.forEach((f, i) => { stunRun[i] = f.stun > 0 || f.mode?.type === "stocking" ? stunRun[i] + 1 : 0; if (stunRun[i] > 60 * 4) longStun++; if ((f.combo?.n || 0) > maxCombo) maxCombo = f.combo.n; });
      if (!F[0].ko && !F[1].ko && Math.abs(F[0].x - F[1].x) < 40 && F[0].y > 980 && F[1].y > 980) overlapT++;
      ticksAll++;
    }
    Math.random = realRandom;
    // the side whose fighter is A gets the "A" credit; we only care about left/right
    if (g.winner === 0) left++; else if (g.winner === 1) right++; else draw++;
  }
}
const tot = left + right + draw;
console.log(JSON.stringify({ matches: tot, leftWins: left, rightWins: right, draws: draw, leftPct: +(100 * left / Math.max(1, left + right)).toFixed(1), sameTickTrades: trades, maxCombo, ticksStunnedOver4s: longStun, overlapPct: +(100 * overlapT / ticksAll).toFixed(2) }));
