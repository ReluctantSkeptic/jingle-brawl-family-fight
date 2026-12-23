import { Game, rng } from "../tests/_sim2p.js";
const [A, B, both] = [process.argv[2], process.argv[3], process.argv[4] !== "0"];
Math.random = rng(5);
const g = new Game({ getContext: () => ({}) }, { demo: true });
g.startRound([{ pid: "a", name: "A", char: A, team: 0 }, { pid: "b", name: "B", char: B, team: 1 }]);
g.phase = "fight"; g.timer = 99;
const a = g.get("a"), b = g.get("b"); a.x = 500; b.x = 1420; a.meter = b.meter = 100;
g.attack("a", "sp"); if (both) g.attack("b", "sp");
const st = (f) => [f.x.toFixed(0), f.y.toFixed(0), f.hp, f.mode ? f.mode.type + (f.mode.hold ? "h" + f.mode.hold.toFixed(1) : "") : "", f.cast ? "cast" : "", f.ride ? "ride" : "", f.spLock ? "lock" : "", f.inv > 0 ? "inv" : "", f.stun > 0 ? "stun" : ""].filter(Boolean).join(",");
for (let t = 0; t < 60 * 12; t++) { g.step(1 / 60); if (t % 20 === 0) console.log((t / 60).toFixed(2), "A[" + st(a) + "] B[" + st(b) + "] ents", g.ents.filter((e) => e.t < (e.life ?? 99)).map((e) => (e.kind || "?") + "@" + Math.round(e.x) + (e.hold ? "h" + e.hold.toFixed(1) : "") + (e.carry ? "C" : "") + (e.rule ? "R" : "")).join(" ")); }
