import assert from "node:assert/strict";
import { test } from "node:test";
import { Game } from "../src/game.js";

const players = [{ pid: "a", name: "Alex", char: "nora", team: 0 }, { pid: "b", name: "Sam", char: "ares", team: 1 }];

function fight() {
  const game = new Game({ getContext: () => ({}) }, {});
  game.startRound(players);
  game.phase = "fight";
  return game;
}

test("delayed snowballs follow the fight clock and expire when a new round starts", () => {
  const g = fight();
  g.doSpecial(g.get("a"));
  g.special(g.get("b"));
  for (let i = 0; i < 40; i++) g.step(1 / 60);
  assert.equal(g.ents.some(e => e.kind === "snowball"), false);
  for (let i = 0; i < 28; i++) g.step(1 / 60);
  assert.ok(g.ents.some(e => e.kind === "snowball"));
  g.startRound(players);
  for (let i = 0; i < 250; i++) g.step(1 / 60);
  assert.equal(g.ents.length, 0);
});

test("a charged move keeps its caster's fighter and a competing input keeps its meter", () => {
  const g = fight(), a = g.get("a"), b = g.get("b");
  a.meter = b.meter = 100;
  g.attack("b", "sp");
  g.attack("a", "sp");
  b.char = "mars";
  assert.equal(a.meter, 100);
  for (let i = 0; i < 52; i++) g.step(1 / 60);
  assert.ok(g.ents.some(e => e.kind === "fruitcake"));
});
