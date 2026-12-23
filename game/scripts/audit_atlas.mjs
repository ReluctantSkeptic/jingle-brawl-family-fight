// Static left/right audit of every duel sheet: tips, frame mirrors, strike tips, ms, frame counts, foot line.
import { readFile } from "node:fs/promises";
const root = new URL("../public/img/duel/", import.meta.url);
const index = JSON.parse(await readFile(new URL("index.json", root)));
const out = { tipX: [], tipY: [], frame: [], noTip: [], ms: [], count: [], feet: [], rows: [] };
const STRIKE = ["lp","hp","lk","hk","sp","jp","jk","clk","cup"];
for (const id of index.chars) {
  const stem = index.aliases?.[id] || id;
  const m = JSON.parse(await readFile(new URL(stem + ".json", root)));
  const [px] = m.pivot, CW = m.cell[0];
  const R = m.directions.right, L = m.directions.left;
  for (const row of Object.keys(R)) {
    if (!L[row]) { out.rows.push([id,row,"no left"]); continue; }
    const rf = R[row].frames, lf = L[row].frames;
    if (rf.length !== lf.length) out.count.push([id,row,rf.length,lf.length]);
    if (JSON.stringify(R[row].ms) !== JSON.stringify(L[row].ms)) out.ms.push([id,row]);
    for (let i = 0; i < Math.min(rf.length, lf.length); i++) {
      const a = rf[i], b = lf[i];
      if (a.ox + a.w !== CW - b.ox || a.oy !== b.oy || a.w !== b.w || a.h !== b.h) out.frame.push([id,row,i,a.ox,a.w,b.ox]);
      if (a.tip && b.tip) {
        const dr = a.tip[0] + 0.5 - px, dl = px - (b.tip[0] + 0.5);   // tips are pixel indices: measure from the pixel centre
        if (dr !== dl) out.tipX.push([id,row,i,dr,dl]);
        if (a.tip[1] !== b.tip[1]) out.tipY.push([id,row,i,a.tip[1],b.tip[1]]);
      } else if (!!a.tip !== !!b.tip) out.tipX.push([id,row,i,"one-sided"]);
    }
    const s = m.strike[row];
    if (STRIKE.includes(row) && s) for (let i = s[0]; i <= s[1]; i++) if (!rf[i]?.tip || !lf[i]?.tip) out.noTip.push([id,row,i]);
  }
  for (const row of STRIKE) if (R[row] && !m.strike[row]) out.noTip.push([id,row,"no strike"]);
  for (const row of Object.keys(R)) for (const [i,a] of R[row].frames.entries()) { const foot = a.oy + a.h; if (row !== "jump" && row !== "jp" && row !== "jk" && (foot < 200 || foot > 206)) out.feet.push([id,row,i,foot]); }
}
const summ = Object.fromEntries(Object.entries(out).map(([k,v]) => [k, v.length]));
console.log(JSON.stringify(summ));
if (process.argv[2]) for (const k of process.argv.slice(2)) console.log(k, JSON.stringify(out[k].slice(0, 400)));
export default out;
