import { index, runFight, makeScript, firstDivergence, W } from "../tests/_sim2p.js";
const [A, B, s] = [process.argv[2], process.argv[3], Number(process.argv[4])];
const ids = index.chars;
const sc = makeScript(s * 7919 + ids.indexOf(A) * 31 + ids.indexOf(B));
const a = runFight(A, B, sc), b = runFight(B, A, sc, { mirror: true });
const d = firstDivergence(a, b); console.log(JSON.stringify(d));
const o = runFight(A, B, sc, { order: [1, 0] }); 
let od = null; for (let t = 0; t < Math.min(a.log.length, o.log.length); t++) if (JSON.stringify(a.log[t]) !== JSON.stringify(o.log[t])) { od = t; break; }
console.log("order-dependence first tick", od);
if (d) for (let t = Math.max(0, d.t - 12); t <= d.t; t++) {
  const p = a.log[t], q = b.log[t];
  console.log(t, "A", p.map((f) => [f.x.toFixed(1), f.y.toFixed(1), f.hp, f.move, f.face, f.stun, f.md].join(",")).join(" | "), " B(mirr)", [q[1], q[0]].map((f) => [(W - f.x).toFixed(1), f.y.toFixed(1), f.hp, f.move, -f.face, f.stun, f.md].join(",")).join(" | "),
    " cmds", JSON.stringify([sc[0][t], sc[1][t]].map((c) => [c.dir, c.d ? 1 : 0, c.press])));
}
