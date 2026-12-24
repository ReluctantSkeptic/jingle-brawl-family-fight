// CPU brain (t195u). A behavior picker with weighted MOODS that change every 1-3 s:
//   rush    aggressive rushdown: closes in, attacks fast and chains
//   poke    the old steady approach-and-hit
//   retreat backs off and JUMPS AWAY when the rival gets close
//   camp    hangs back near the far wall and throws the special from range
//   block   stands its ground and guards the rival's punches and kicks, then counter-pokes
// Stinky (t197u, Aura's Diaper Blowout): for the stink's ~2 s it stumbles about at random instead.
// t215u air / low moves, used now and then without making it more aggressive: some swings are crouch attacks (low kick /
// uppercut, `low`), it sometimes ducks a rival's punch or kick by holding down (`duck`) and may counter from the crouch, and a
// jump-in sometimes ends in a jump punch / jump kick on the way down (`airAtk`).
// Every level uses its special sometimes (stage 1 too) and jumps incoming specials sometimes (the jump rule).
// Higher levels lean on rush, react faster, chain more and dodge more. Stage 1 stays slow and beatable for kids.
// Pure logic over the Game API (get, nearestEnemy, setInput, releaseInput, aim, attack, jump, guard, incomingSpecial) so it runs in node tests.
import { LEFT, RIGHT, GROUND } from "./game.js";

export const CPU_MOODS = ["rush", "poke", "retreat", "camp", "block"];
// think: seconds between normal attacks; react: seconds before it answers the rival's attack (guard / counter);
// special: chance per check (once a second) to throw a full meter; dodge: chance to jump an incoming special;
// mood: [min, max] seconds a mood lasts; moods: weights for the picker.
export const CPU_LEVELS = [
  { think: 1.35, react: 0.5, chain: 0.05, special: 0.3, dodge: 0.25, jumpIn: 0.02, low: 0.12, duck: 0.12, airAtk: 0.35, mood: [2, 3], moods: { rush: 1, poke: 5, retreat: 2, camp: 1.5, block: 0.8 } },
  { think: 1.15, react: 0.4, chain: 0.12, special: 0.38, dodge: 0.33, jumpIn: 0.04, low: 0.14, duck: 0.16, airAtk: 0.42, mood: [1.7, 3], moods: { rush: 2, poke: 4, retreat: 2, camp: 1.5, block: 1 } },
  { think: 1.0, react: 0.3, chain: 0.22, special: 0.45, dodge: 0.42, jumpIn: 0.06, low: 0.16, duck: 0.2, airAtk: 0.5, mood: [1.4, 2.6], moods: { rush: 3, poke: 3, retreat: 1.6, camp: 1.4, block: 1.2 } },
  { think: 0.85, react: 0.22, chain: 0.32, special: 0.52, dodge: 0.52, jumpIn: 0.08, low: 0.18, duck: 0.24, airAtk: 0.58, mood: [1.2, 2.4], moods: { rush: 4, poke: 2.4, retreat: 1.3, camp: 1.3, block: 1.4 } },
  { think: 0.72, react: 0.15, chain: 0.42, special: 0.6, dodge: 0.62, jumpIn: 0.1, low: 0.2, duck: 0.28, airAtk: 0.65, mood: [1, 2.2], moods: { rush: 5, poke: 2, retreat: 1.1, camp: 1.2, block: 1.6 } },
];

export function pickMood(L, rng = Math.random, not = null) {
  const list = CPU_MOODS.filter((m) => m !== not && L.moods[m] > 0);
  const total = list.reduce((s, m) => s + L.moods[m], 0);
  let r = rng() * total;
  for (const m of list) { r -= L.moods[m]; if (r < 0) return m; }
  return list[list.length - 1];
}

export function makeCpu(game, pid, level = () => 0, rng = Math.random) {
  const ai = {
    mood: "poke", moodT: 0, duckT: 0, airPlan: false, counter: false, wait: 0.6, want: 150, chain: null, specialCheck: 1.5, dodgeRolled: false, seenAtk: null, reactT: 0, moods: [],
    L() { return CPU_LEVELS[Math.max(0, Math.min(CPU_LEVELS.length - 1, level() | 0))]; },
    setMood(m) { const L = this.L(); this.mood = m; this.moodT = L.mood[0] + rng() * (L.mood[1] - L.mood[0]); this.moods.push(m); if (m !== "block") game.guard?.(pid, false); },
    reset() { this.duckT = 0; this.airPlan = false; this.wait = 0.7; this.want = 150; this.chain = null; this.specialCheck = 1.5; this.dodgeRolled = false; this.seenAtk = null; this.setMood(pickMood(this.L(), rng)); },
    fireSpecial(cpu, side, dist, odds) {
      if (cpu.meter < 100 || this.specialCheck > 0) return false;
      this.specialCheck = 1;
      if (dist > 300 && rng() < odds) { game.guard?.(pid, false); game.releaseInput(pid); game.aim(cpu, side); game.attack(pid, "sp", side); return true; }   // every special crosses the screen (jump rule): fire it from range
      return false;
    },
    swing(cpu, dist, side, L, fast) {
      game.releaseInput(pid); game.aim(cpu, side);
      if (dist < 175 && rng() < L.low) { this.lowAttack(dist); this.wait = L.think * (0.8 + rng() * 0.5); this.want = 130 + rng() * 40; return; }
      const r = rng();
      const move = dist < 135 ? (r < 0.45 ? "lp" : r < 0.8 ? "lk" : "hp") : (r < 0.55 ? "lk" : "hk");
      game.attack(pid, move, side);
      this.chain = rng() < Math.min(0.9, L.chain * (fast ? 1.8 : 1)) ? (move === "lp" ? "lk" : move === "lk" ? "hk" : null) : null;
      this.wait = L.think * (fast ? 0.55 : 1) * (0.75 + rng() * 0.5);
      this.want = 130 + rng() * 40;
    },
    // t215u: hold down and throw the uppercut (close) or the low kick; the next move() lets go of down
    lowAttack(dist) { this.chain = null; game.setInput(pid, { l: false, r: false, d: true }); game.attack(pid, dist < 120 && rng() < 0.5 ? "lp" : "lk"); },
    jumpIn() { game.jump(pid); this.airPlan = rng() < this.L().airAtk; },
    step(dt) {
      if (game.phase !== "fight") return;
      const cpu = game.get(pid), p = cpu && game.nearestEnemy(cpu);
      if (!p || !cpu || p.ko || cpu.ko) { game.guard?.(pid, false); game.releaseInput(pid); return; }
      const L = this.L();
      const dx = p.x - cpu.x, dist = Math.abs(dx), side = Math.sign(dx) || cpu.face;
      this.wait -= dt; this.specialCheck -= dt; this.moodT -= dt;
      if (this.moodT <= 0) this.setMood(pickMood(L, rng, this.mood));
      // the jump rule (FGDF-25): a special coming along the floor can only be jumped; roll once per incoming special, at ~230 px
      const inc = game.incomingSpecial(cpu);
      if (inc < 230) { if (!this.dodgeRolled) { this.dodgeRolled = true; if (rng() < L.dodge && !cpu.cast && !cpu.mode) { game.guard?.(pid, false); game.releaseInput(pid); game.jump(pid); return; } } }
      else this.dodgeRolled = false;
      if (this.chain && cpu.atk && cpu.atk.hit.size) { game.attack(pid, this.chain); this.chain = null; }
      if (cpu.atk || cpu.stun > 0 || cpu.mode || cpu.cast) { if (cpu.stun > 0) { game.releaseInput(pid); this.duckT = 0; } return; }
      // t215u: a planned jump attack fires on the way down, once the rival is in reach
      if (cpu.y < GROUND - 1 && !cpu.plat) { if (this.airPlan && cpu.vy > -150 && dist < 200 && cpu.y > GROUND - 230) { this.airPlan = false; game.attack(pid, rng() < 0.5 ? "lk" : "lp"); } }
      else this.airPlan = false;
      // t215u: ducking (holding down); when it ends, sometimes a crouch attack while still down
      if (this.duckT > 0 && cpu.stinkT > 0) { this.duckT = 0; game.releaseInput(pid); }
      if (this.duckT > 0) {
        this.duckT -= dt; game.aim(cpu, side);
        if (this.duckT <= 0) { if (dist < 170 && rng() < 0.6) this.lowAttack(dist); else game.releaseInput(pid); }
        else game.setInput(pid, { l: false, r: false, d: true });
        return;
      }
      // t197u: stinky (Aura's Diaper Blowout): no plan for the stink's ~2 s, it stumbles about at random (its stick is reversed too)
      if (cpu.stinkT > 0) {
        game.guard?.(pid, false); this.chain = null; this.stumbleT = (this.stumbleT || 0) - dt;
        if (this.stumbleT <= 0) { this.stumbleT = 0.18 + rng() * 0.3; const r = rng(); game.setInput(pid, { l: r < 0.42, r: r > 0.58 }); if (rng() < 0.18 && cpu.y >= GROUND - 1) game.jump(pid); }
        return;
      }
      // the rival just started a punch or kick: the reaction clock starts
      if (p.atk && p.atk !== this.seenAtk) {
        this.seenAtk = p.atk; this.reactT = L.react * (0.8 + rng() * 0.4);
        // t215u: duck a standing punch / kick now and then (after a human-ish reaction delay it may come too late; that is fine)
        if (this.mood !== "retreat" && this.mood !== "camp" && dist < 240 && !p.atk.m.low && !p.atk.m.air && p.y >= GROUND - 1 && cpu.y >= GROUND - 1 && rng() < L.duck) { game.guard?.(pid, false); this.chain = null; this.duckT = L.react + 0.3 + rng() * 0.3; game.releaseInput(pid); game.setInput(pid, { l: false, r: false, d: true }); return; }
      }
      if (!p.atk) this.seenAtk = null;
      this.reactT -= dt;
      const air = cpu.y < GROUND - 1 && !cpu.plat;
      const wall = game.stageWall?.();
      const rWall = wall ? Math.min(RIGHT, wall.face) : RIGHT;
      const toWall = (dir) => (dir > 0 ? (cpu.plat ? RIGHT : rWall) - cpu.x : cpu.x - LEFT);
      const move = (dir) => game.setInput(pid, { l: dir < 0, r: dir > 0 });
      // Winter Backyard planter: on the floor below a rival standing on the wall top, jump up onto it (or wait below);
      // never keep walking into the planter face.
      if (wall && !air) {
        const towardWall = side > 0;
        if (!cpu.plat && p.plat && towardWall && cpu.x > wall.face - 300 && rng() < 3.2 * dt) { game.guard?.(pid, false); move(1); game.jump(pid); this.airPlan = rng() < 0.5; return; }
        if (!cpu.plat && towardWall && rWall - cpu.x < 30 && p.x > rWall - 10 && rng() < 2.5 * dt) { game.guard?.(pid, false); move(1); game.jump(pid); return; }
        if (cpu.plat && !p.plat && rng() < 0.9 * dt) { move(p.x < cpu.x ? -1 : 1); return; }   // rival dropped down: follow off the end
      }

      if (this.mood === "block") {   // guard up while the rival is near; right after the rival's swing ends, drop it and counter-poke (after the reaction delay)
        if (this.fireSpecial(cpu, side, dist, L.special * 0.5)) return;
        if (dist > 260) { game.guard?.(pid, false); move(side); return; }   // walk in to guarding range
        game.releaseInput(pid); game.aim(cpu, side);
        if (p.atk) { this.counter = true; this.reactT = Math.max(this.reactT, 0); game.guard?.(pid, true); return; }
        if (this.counter && this.reactT <= 0 && dist < 190) { this.counter = false; game.guard?.(pid, false); this.swing(cpu, dist, side, L, false); return; }
        if (!this.counter && this.wait <= -L.think) { game.guard?.(pid, false); if (dist < 190) this.swing(cpu, dist, side, L, false); return; }   // pokes now and then on its own too
        game.guard?.(pid, true);
        return;
      }
      if (this.mood === "retreat") {
        if (this.fireSpecial(cpu, side, dist, L.special)) return;
        if (toWall(-side) < 90) { this.setMood(rng() < 0.5 ? "rush" : "poke"); return; }   // cornered: fight out
        move(-side);
        if (!air && dist < 320 && rng() < 2.2 * dt) game.jump(pid);   // jump away
        return;
      }
      if (this.mood === "camp") {
        const wall = dx > 0 ? -1 : 1;   // the wall behind it
        if (this.fireSpecial(cpu, side, dist, Math.min(1, L.special * 2.2))) return;
        if (dist < 170) {   // rival came in: poke them or jump out over them
          if (rng() < 1.2 * dt && !air) { move(side); this.jumpIn(); return; }
          if (this.wait <= 0) { this.swing(cpu, dist, side, L, false); return; }
          game.releaseInput(pid); game.aim(cpu, side); return;
        }
        if (toWall(wall) > 110) { move(wall); return; }
        game.releaseInput(pid); game.aim(cpu, side); return;
      }
      // rush / poke
      const fast = this.mood === "rush";
      if (this.fireSpecial(cpu, side, dist, L.special * (fast ? 0.7 : 1))) return;
      const want = fast ? Math.min(this.want, 140) : this.want;
      const go = dist > want;
      move(go ? side : 0);
      if (fast && go && !air && dist > 240 && dist < 420 && rng() < L.jumpIn * 10 * dt) this.jumpIn();   // jump in (sometimes with a jump attack on the way down)
      if (go || this.wait > 0) return;
      this.swing(cpu, dist, side, L, fast);
    },
  };
  ai.setMood("poke");
  return ai;
}
