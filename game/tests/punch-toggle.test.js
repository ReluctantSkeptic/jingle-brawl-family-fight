import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "../src/game.js";
import { MOVES } from "../src/roster.js";
import { loadAll } from "./_atlasNode.js";

const players = [
  { pid: "a", name: "Paul", char: "paul", team: 0 },
  { pid: "b", name: "Mars", char: "mars", team: 1 },
];

function fight() {
  const game = new Game({ getContext: () => ({}) }, {});
  game.startRound(players);
  game.phase = "fight";
  const a = game.get("a"), b = game.get("b");
  a.x = 400; b.x = 1200; // far apart so whiffed punches run full clean timing without hitstop
  return game;
}

function runMove(g, pid, move, at) {
  const f = g.get(pid);
  g.attack(pid, move);
  assert.ok(f.atk, `${move} should start an attack`);
  const animMove = f.atk.animMove;
  const moveName = f.atk.move;
  const moveSpec = f.atk.m;
  const pickedRow = at ? g.atlasPick(f, at)[0] : null;
  let frames = 0;
  while (f.atk && frames < 120) {
    g.step(1 / 60);
    frames++;
  }
  assert.equal(f.atk, null, `${move} should finish recovery`);
  return { animMove, moveName, moveSpec, pickedRow, frames };
}

test("repeated lp presses alternate lp -> hp -> lp -> hp while keeping lp fast duration and stats", async () => {
  const { fa } = await loadAll();
  const at = fa.fightAtlas("paul");
  const g = fight();
  const seq = [1, 2, 3, 4].map(() => runMove(g, "a", "lp", at));
  assert.deepEqual(seq.map((s) => s.animMove), ["lp", "hp", "lp", "hp"]);
  assert.deepEqual(seq.map((s) => s.pickedRow), ["lp", "hp", "lp", "hp"]);
  for (const s of seq) {
    assert.equal(s.moveName, "lp");
    assert.equal(s.moveSpec, MOVES.lp);
  }
  // All 4 lp punches share the exact same fast frame duration
  assert.equal(new Set(seq.map((s) => s.frames)).size, 1);
});

test("repeated hp presses alternate hp -> lp -> hp -> lp while keeping hp slow duration and stats", async () => {
  const { fa } = await loadAll();
  const at = fa.fightAtlas("paul");
  const g = fight();
  const seq = [1, 2, 3, 4].map(() => runMove(g, "a", "hp", at));
  assert.deepEqual(seq.map((s) => s.animMove), ["hp", "lp", "hp", "lp"]);
  assert.deepEqual(seq.map((s) => s.pickedRow), ["hp", "lp", "hp", "lp"]);
  for (const s of seq) {
    assert.equal(s.moveName, "hp");
    assert.equal(s.moveSpec, MOVES.hp);
  }
  assert.equal(new Set(seq.map((s) => s.frames)).size, 1);

  // Confirm hp is strictly slower than lp even when hp renders the lp sprite and lp renders the hp sprite
  const g2 = fight();
  const fastLp = runMove(g2, "a", "lp", at);
  const fastHpSprite = runMove(g2, "a", "lp", at);
  assert.equal(fastLp.animMove, "lp");
  assert.equal(fastHpSprite.animMove, "hp");
  assert.ok(fastHpSprite.frames < seq[1].frames, "fast lp using hp sprite must still be faster than slow hp using lp sprite");
});

test("mixing lp and hp always toggles to the opposite punch sprite of the previous punch", async () => {
  const { fa } = await loadAll();
  const at = fa.fightAtlas("mars");
  const g = fight();
  // lp -> hp -> lp -> lp should produce visual rows: lp -> hp -> lp -> hp
  const r1 = ["lp", "hp", "lp", "lp"].map((m) => runMove(g, "a", m, at));
  assert.deepEqual(r1.map((s) => s.animMove), ["lp", "hp", "lp", "hp"]);
  assert.deepEqual(r1.map((s) => s.pickedRow), ["lp", "hp", "lp", "hp"]);
  assert.deepEqual(r1.map((s) => s.moveName), ["lp", "hp", "lp", "lp"]);

  // Non-punch kick does not disturb punch toggle
  const kick = runMove(g, "a", "lk", at);
  assert.equal(kick.animMove, "lk");
  assert.equal(kick.pickedRow, "lk");

  // Next punch (even hp!) toggles from last punch ("hp") -> "lp"
  const afterKick = runMove(g, "a", "hp", at);
  assert.equal(afterKick.animMove, "lp");
  assert.equal(afterKick.pickedRow, "lp");
  assert.equal(afterKick.moveName, "hp");
});

test("round reset cleanly resets punch toggle state", () => {
  const g = fight();
  const first = runMove(g, "a", "lp");
  assert.equal(first.animMove, "lp");
  assert.equal(g.get("a").lastPunchAnim, "lp");

  // Start a fresh round: toggle state resets to null so first hp starts on hp
  g.startRound(players);
  g.phase = "fight";
  g.get("a").x = 400; g.get("b").x = 1200;
  assert.equal(g.get("a").lastPunchAnim, null);
  const nextRoundFirst = runMove(g, "a", "hp");
  assert.equal(nextRoundFirst.animMove, "hp");
});
