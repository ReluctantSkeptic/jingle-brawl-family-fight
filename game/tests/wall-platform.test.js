import assert from "node:assert/strict";
import { test } from "node:test";
import { Game, GROUND, LEFT, RIGHT } from "../src/game.js";
import { STAGES } from "../src/stages.js";

const WALL = STAGES.find((s) => s.id === "village").geometry.wall;
function duel(stage = "village") {
  const g = new Game({ getContext: () => ({}) }, {});
  g.startRound([{ pid: "a", name: "A", char: "yuriy", team: 0 }, { pid: "b", name: "B", char: "harper", team: 1 }]);
  g.phase = "fight"; g.timer = 99;
  g.stageId = stage; g.stagePicked = true;
  const a = g.get("a"), b = g.get("b");
  return [g, a, b];
}
const run = (g, s) => { for (let i = 0; i < Math.round(s * 60); i++) g.step(1 / 60); };

test("Winter Backyard: walking right on the floor stops at the planter face", () => {
  const [g, a, b] = duel();
  a.x = 1400; b.x = 600;
  g.setInput("a", { r: true });
  run(g, 2);
  assert.ok(Math.abs(a.x - WALL.face) < 1, "stopped at the face (" + a.x + " vs " + WALL.face + ")");
  assert.equal(a.y, GROUND);
});

test("Winter Backyard: knockback into the planter stops at its face", () => {
  const [g, a, b] = duel();
  a.x = 1500; b.x = 1600; b.face = -1;
  g.hurt(b, 5, 700, 0, 0.4, a, true, null, 1);
  run(g, 0.6);
  assert.ok(b.x <= WALL.face + 0.5, "knocked fighter stays left of the face (" + b.x + ")");
  assert.ok(b.x > WALL.face - 80, "reached the face (" + b.x + ")");
});

test("Winter Backyard: jumping toward the wall lands on its snowy top and stands there", () => {
  const [g, a, b] = duel();
  a.x = WALL.face - 120; b.x = 600;
  g.jump("a"); g.setInput("a", { r: true });
  let landed = false;
  for (let i = 0; i < 120; i++) { g.step(1 / 60); if (a.plat) { landed = true; break; } }
  assert.ok(landed, "landed on the wall top");
  g.setInput("a", {});
  run(g, 0.3);
  assert.ok(a.plat, "still standing on top");
  assert.ok(Math.abs(a.y - g.wallTop(WALL, a.x)) < 0.5, "feet rest on the top");
  assert.ok(a.y < GROUND - 80, "top is above the floor");
  assert.ok(g.standing(a), "standing");
  g.setInput("a", { r: true }); run(g, 0.3); g.setInput("a", {});
  assert.ok(a.plat && a.x <= RIGHT);
  g.attack("a", "hp"); run(g, 0.6);
  assert.ok(a.plat, "attacking on top keeps standing there");
  g.setInput("a", { d: true }); run(g, 0.2);
  assert.ok(a.plat && g.crouching(a), "can crouch on top");
  g.setInput("a", {});
});

test("Winter Backyard: walking off the left end of the top drops to the floor", () => {
  const [g, a, b] = duel();
  a.x = WALL.x0 + 60; a.plat = true; a.y = g.wallTop(WALL, a.x); b.x = 500;
  g.setInput("a", { l: true });
  run(g, 1.2);
  g.setInput("a", {});
  assert.ok(!a.plat, "left the top");
  assert.equal(a.y, GROUND, "landed on the floor");
});

test("Winter Backyard: a fighter hit on top is knocked off with normal knockback", () => {
  const [g, a, b] = duel();
  b.x = WALL.face + 40; b.plat = true; b.y = g.wallTop(WALL, b.x);
  a.x = b.x - 90;
  g.hurt(b, 8, -560, 320, 0.45, a, true, null, -1);
  assert.ok(b.vy < 0, "launched upward");
  let airborne = false;
  for (let i = 0; i < 90; i++) { g.step(1 / 60); if (!b.plat && b.y < GROUND - 1) airborne = true; }
  assert.ok(airborne, "knocked off the top into the air");
  assert.ok(b.x < WALL.face + 40, "carried away by the knockback");
  // a hit that carries them past the left end of the top drops them to the floor
  b.x = WALL.x0 + 80; b.plat = true; b.y = g.wallTop(WALL, b.x); b.vx = 0; b.vy = 0; b.stun = 0; b.inv = 0;
  g.hurt(b, 8, -700, 300, 0.45, a, true, null, -1);
  run(g, 1.5);
  assert.ok(!b.plat, "off the top");
  assert.equal(b.y, GROUND, "landed on the floor");
});

test("Winter Backyard: a floor punch reaches the legs of a fighter on the near wall top", () => {
  const [g, a, b] = duel();
  b.x = WALL.face + 30; b.plat = true; b.y = g.wallTop(WALL, b.x);
  a.x = b.x - 110; a.face = 1;
  const hp = b.hp;
  g.attack("a", "hp");
  run(g, 0.6);
  assert.ok(b.hp < hp, "hit from the floor (" + hp + " -> " + b.hp + ")");
});

test("other stages keep the plain right arena wall", () => {
  for (const stage of ["holiday-house", "fireside"]) {
    const [g, a, b] = duel(stage);
    a.x = 1400; b.x = 600;
    g.setInput("a", { r: true });
    run(g, 2.5);
    assert.equal(a.x, RIGHT, stage);
    assert.equal(g.stageWall(), null);
  }
});
