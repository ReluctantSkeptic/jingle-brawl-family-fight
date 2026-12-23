// does a special freeze the other fighter? p2 casts, p1 walks right (from far away)
import { loadAll } from "../tests/_atlasNode.js";
const { index } = await loadAll();
const { Game } = await import(process.env.GAME_SRC || "../src/game.js");
const chars = index.chars;
const bad = [];
for (const c of chars) {
  const g = new Game({ getContext: () => ({}) }, { demo: true });
  try { g.startRound([{ pid: "p1", name: "a", char: "yuriy", team: 0 }, { pid: "p2", name: "b", char: c, team: 1 }]); } catch { continue; }
  g.phase = "fight"; g.timer = 99;
  const a = g.get("p1"), b = g.get("p2"); a.x = 300; b.x = 1600; b.meter = 100;
  g.setInput("p1", { r: true, l: false, d: false });
  for (let i = 0; i < 20; i++) g.step(1/60);
  g.attack("p2", "sp");
  const x0 = a.x, t0 = g.timer;
  for (let i = 0; i < 15; i++) g.step(1/60);
  const moved = a.x - x0;
  if (!(moved > 40) || g.casts.length !== 1) bad.push(c + " moved=" + moved.toFixed(0) + " casts=" + g.casts.length + " clock=" + (t0 - g.timer).toFixed(2));
}
console.log(chars.length, "chars; bad:", bad.length); console.log(bad.slice(0, 40).join("\n"));
