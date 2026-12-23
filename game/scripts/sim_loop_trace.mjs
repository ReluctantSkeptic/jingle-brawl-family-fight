import { index, Game, rng } from "../tests/_sim2p.js";
const ids = index.chars, MOVES = ["lp", "lk", "hp", "hk"];
const [id, wallS, sS] = process.argv.slice(2); const wall = wallS === "1", s = Number(sS);
const r = rng(s * 977 + ids.indexOf(id) * 13 + (wall ? 5 : 0));
Math.random = rng(3);
const g = new Game({ getContext: () => ({}) }, { demo: true });
g.startRound([{ pid: "a", name: "A", char: id, team: 0 }, { pid: "b", name: "B", char: "remi", team: 1 }]);
g.phase = "fight"; g.timer = 99;
const a = g.get("a"), b = g.get("b"); a.meter = 0;
if (wall) { a.x = 1700; b.x = 1800; } else { a.x = 860; b.x = 960; }
let hp = b.hp;
for (let t = 0; t < 60 * 12 && g.phase === "fight"; t++) {
  const d = r() < 0.25; g.setInput("a", { l: false, r: r() < 0.2, d });
  if (r() < 0.5) g.attack("a", MOVES[(r() * 4) | 0]);
  if (r() < 0.03) g.jump("a");
  g.step(1 / 60);
  if (b.hp !== hp) { console.log((t / 60).toFixed(2), "hit", hp - b.hp, "by", a.atk?.move, "combo n/normals", b.combo?.n, b.combo?.normals, "stun", b.stun.toFixed(2), "inv", b.inv.toFixed(2), "y", b.y.toFixed(0), "x", b.x.toFixed(0)); hp = b.hp; }
}
