import { index, runFight, makeScript, Game, W } from "../tests/_sim2p.js";
const [A, B, k] = ["grandma_st", "liliya", 22]; const sc = makeScript(k * 131 + 7);
let rec = [];
const orig = Game.prototype.step;
Game.prototype.step = function (dt) { orig.call(this, dt); const F = this.fighters; rec.push({ ents: this.ents.map(e => JSON.stringify(Object.fromEntries(Object.entries(e).filter(([k,v]) => typeof v !== "object" || v === null).map(([k,v]) => [k, typeof v === "number" ? +v.toFixed(3) : v])))), f: F.map(f => [f.atk ? f.atk.t.toFixed(3) : "-", f.hitStopUntil.toFixed(3), this.time.toFixed(3), f.inv,f.pid, f.char, Math.round(f.x), f.stun > 0 ? "S" : "", f.atk?.move || "", f.inBuf ? "B" + f.inBuf.move : "", f.cast ? "C" : "", f.mode?.type || "", Math.round(f.meter)].join(",")) }); };
rec = []; runFight(A, B, sc); const ra = rec; rec = []; runFight(B, A, sc, { mirror: true }); const rb = rec;
for (let t = 443; t <= 445; t++) { const a = ra[t], b = rb[t]; const fa = a.f.join(" "), fb = b.f.slice().reverse().join(" "); console.log(t, fa, "||", fb, "|", a.ents.join(";"), "||", b.ents.join(";")); }
