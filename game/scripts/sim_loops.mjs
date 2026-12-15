// infinite / stunlock search: a mashing attacker vs a defender who does nothing, mid-stage and pinned at the wall.
// Reports the longest stretch the defender can't act (stun or hitstop) and the damage dealt in it.
import { index, Game, rng } from "../tests/_sim2p.js";
const ids = index.chars, MOVES = ["lp", "lk", "hp", "hk"];
let worst = [];
for (const id of ids) for (const wall of [false, true]) for (let s = 0; s < 30; s++) {
  const r = rng(s * 977 + ids.indexOf(id) * 13 + (wall ? 5 : 0));
  const realRandom = Math.random; Math.random = rng(3);
  const g = new Game({ getContext: () => ({}) }, { demo: true });
  g.startRound([{ pid: "a", name: "A", char: id, team: 0 }, { pid: "b", name: "B", char: "remi", team: 1 }]);
  g.phase = "fight"; g.timer = 99;
  const a = g.get("a"), b = g.get("b"); a.meter = 0;
  if (wall) { a.x = 1700; b.x = 1800; } else { a.x = 860; b.x = 960; }
  let streak = 0, best = 0, dmgAt = b.hp, bestDmg = 0;
  for (let t = 0; t < 60 * 12 && g.phase === "fight"; t++) {
    const d = r() < 0.25; g.setInput("a", { l: false, r: r() < 0.2, d });
    if (r() < 0.5) g.attack("a", MOVES[(r() * 4) | 0]);
    if (r() < 0.03) g.jump("a");
    g.step(1 / 60);
    const stuck = b.stun > 0 || g.time < b.hitStopUntil;
    if (stuck) { if (!streak) dmgAt = b.hp; streak++; if (streak > best) { best = streak; bestDmg = dmgAt - b.hp; } } else streak = 0;
  }
  Math.random = realRandom;
  worst.push({ id, wall, s, sec: +(best / 60).toFixed(2), dmg: bestDmg });
}
worst.sort((p, q) => q.sec - p.sec);
console.log("runs", worst.length, "longest no-control streaks:");
for (const w of worst.slice(0, 10)) console.log(JSON.stringify(w));
const over = worst.filter((w) => w.sec > 2.5).length; console.log("over 2.5 s:", over, " max damage in one streak:", Math.max(...worst.map((w) => w.dmg)));
