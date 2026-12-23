// 2P mirror harness: the same scripted fight played on both sides must play out as an exact mirror image.
// A fight A(left) vs B(right) driven by script S is compared against B(left) vs A(right) driven by mirror(S):
// every tick, each fighter's x must mirror around the stage centre, and y / hp / meter / stun / move must match.
import { loadAll } from "./_atlasNode.js";
export const { index, fa } = await loadAll();
export const { Game, W, GROUND } = await import("../src/game.js");

export function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
const PRESS = ["lp", "hp", "lk", "hk", "jump", "sp", null, null, null];
// one script = a list of per-tick commands for each of the 2 players: { dir: -1|0|1 (toward +x), d: bool, press: move|null }
export function makeScript(seed, ticks = 600) {
  const r = rng(seed), s = [[], []];
  for (const p of [0, 1]) { let dir = 0, d = false; for (let t = 0; t < ticks; t++) {
    if (r() < 0.06) dir = [-1, 0, 1][(r() * 3) | 0];
    if (r() < 0.04) d = r() < 0.3;
    s[p].push({ dir, d, press: r() < 0.12 ? PRESS[(r() * PRESS.length) | 0] : null });
  } }
  return s;
}
const mirrorCmd = (c) => ({ ...c, dir: -c.dir });

export function runFight(charL, charR, script, { mirror = false, order = [0, 1], ticks = script[0].length, meter = 100, seed = 7, trace = null } = {}) {
  const realRandom = Math.random; Math.random = seed === "pin" ? () => 0.37 : rng(seed);
  try {
    const g = new Game({ getContext: () => ({}) }, { demo: true });
    g.startRound([{ pid: "p1", name: "P1", char: charL, team: 0 }, { pid: "p2", name: "P2", char: charR, team: 1 }]);
    g.phase = "fight"; g.timer = 99;
    const F = [g.get("p1"), g.get("p2")];
    for (const f of F) { f.meter = meter; f.animT = 0; }
    const pids = ["p1", "p2"], last = [{}, {}], log = [];
    for (let t = 0; t < ticks; t++) {
      for (const p of order) {
        // in the mirrored run, seat p plays the script of the other side, mirrored
        const c = mirror ? mirrorCmd(script[1 - p][t]) : script[p][t], pid = pids[p];
        const k = { l: c.dir < 0, r: c.dir > 0, d: c.d };
        if (k.l !== last[p].l || k.r !== last[p].r || k.d !== last[p].d) { g.setInput(pid, { ...k, ...(c.dir && c.dir !== last[p].dir ? { aim: c.dir } : {}) }); }
        last[p] = { ...k, dir: c.dir };
        if (c.press === "jump") g.jump(pid); else if (c.press) g.attack(pid, c.press);
      }
      g.step(1 / 60);
      log.push(F.map((f) => ({ x: f.x, y: f.y, hp: f.hp, meter: Math.round(f.meter * 1000), stun: Math.round(f.stun * 1000), move: f.atk?.move || null, face: f.face, ko: f.ko, md: [f.mode?.type || "", f.cast ? "cast" : "", f.inv > 0 ? "inv" : "", f.ride ? "ride" : "", f.spLock ? "lock" : "", Math.round(f.vy)].join("/") })));
      if (g.phase !== "fight") break;
    }
    return { log, g };
  } finally { Math.random = realRandom; }
}

// compare run a (A left) with run b (B left, mirrored script): fighter i of a is fighter 1-i of b
export function firstDivergence(a, b, tol = 0.01) {
  const n = Math.min(a.log.length, b.log.length);
  for (let t = 0; t < n; t++) for (const i of [0, 1]) {
    const p = a.log[t][i], q = b.log[t][1 - i];
    const bad = [];
    if (Math.abs(p.x + q.x - W) > tol) bad.push("x " + p.x.toFixed(2) + " vs " + (W - q.x).toFixed(2));
    if (Math.abs(p.y - q.y) > tol) bad.push("y");
    if (p.hp !== q.hp) bad.push("hp " + p.hp + " vs " + q.hp);
    if (p.meter !== q.meter) bad.push("meter");
    if (p.stun !== q.stun) bad.push("stun");
    if (p.move !== q.move) bad.push("move " + p.move + " vs " + q.move);
    if (p.face !== -q.face) bad.push("face");
    if (bad.length) return { t, side: i, bad };
  }
  if (a.log.length !== b.log.length) return { t: n, bad: ["length " + a.log.length + " vs " + b.log.length] };
  return null;
}
