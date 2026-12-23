// t222u: directional flinches. Where a hit lands on the defender picks the flinch row:
//   hit_hi  (head snaps back), hit_mid (doubles over at the stomach), hit_lo (legs knocked / stumble).
// The existing "hit" row stays the fallback when a sheet has no flinch row.
export const FLINCH_ROW = { hi: "hit_hi", mid: "hit_mid", lo: "hit_lo" };
const MOVE_ZONE = { hp: "hi", jp: "hi", cup: "hi", lp: "mid", hk: "mid", lk: "lo", clk: "lo" };
export const LOW_HIT = 70;   // stage px above the defender's feet: a hit this low is a crouch-height hit -> legs

/** zone "hi" | "mid" | "lo" for a hit on `o`.
 *  move: the attacker's move name (null for projectiles / specials / area hits).
 *  hy: the gameplay hit height (stage y of the strike tip or projectile), or null when unknown.
 *  hurtTop: the defender's current hurtbox height above the feet. crouched: the defender is crouching. */
export function hitZone({ move = null, hy = null, o, hurtTop = 230, crouched = false }) {
  const up = hy == null || !o ? null : o.y - hy;          // hit height above the defender's feet
  let z;
  if (move && MOVE_ZONE[move]) z = MOVE_ZONE[move];
  else if (move === "jk" && up != null) z = zoneByHeight(up, hurtTop);   // jump kick: by where it lands
  else if (move === "jk") z = "mid";
  else z = "mid";                                         // specials, projectiles, area hits
  if (up != null && up <= LOW_HIT) z = "lo";              // crouch-height hits land on the legs
  if (crouched && z === "hi") z = "mid";                  // a crouching defender is never hit in the standing head zone
  return z;
}

export function zoneByHeight(up, hurtTop) {
  const f = up / hurtTop;
  return f >= 0.66 ? "hi" : f <= 0.33 ? "lo" : "mid";
}

/** [row, frame] for a stunned fighter: the flinch row for the zone it was hit in, else the old "hit" row. */
export function flinchPick(f, rows) {
  const want = FLINCH_ROW[f.hitZone];
  const name = want && rows[want] ? want : "hit";
  const n = rows[name]?.frames.length || 4;
  if (name === "hit" || n === 4) return [name, f.hitT < 0.09 ? 0 : f.hitT < 0.24 ? 1 : f.stun < 0.1 ? Math.min(3, n - 1) : Math.min(2, n - 1)];
  const k = f.hitT < 0.09 ? 0 : f.hitT < 0.24 ? 1 : f.stun < 0.1 ? n - 1 : Math.min(2, n - 2);
  return [name, Math.min(k, n - 1)];
}
