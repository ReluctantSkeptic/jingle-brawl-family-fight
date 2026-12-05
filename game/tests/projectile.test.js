// Projectile specials (Dec 5, FGDF-22): Roman's Laptop Hadouken runs on the generic, data-driven path
// (roster.js PROJECTILES -> game.js spawnProjectile). It travels, hits once with a pixel burst at the contact and
// disappears; since Dec 5 (t136u) it homes on its target and always hits; one live per fighter; balanced against the other specials.
import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile, stat } from "node:fs/promises";
import { Game, GROUND, LEFT } from "../src/game.js";
import { BY_ID, PROJECTILES } from "../src/roster.js";

const step = (g, s) => { for (let i = 0; i < Math.round(s * 60); i++) g.step(1 / 60); };
const projs = (g) => g.ents.filter((e) => e.kind === "projectile");
function duel(chars = ["roman", "remi"], xs = [500, 1400]) {
  const g = new Game({ getContext: () => ({}) }, {});
  g.startRound(chars.map((char, i) => ({ pid: "p" + i, name: char, char, team: i % 2 })));
  g.phase = "fight";
  chars.forEach((_, i) => { const f = g.get("p" + i); f.x = xs[i]; f.y = GROUND; f.vx = 0; f.inv = 0; });   // startRound orders by team
  return { g, a: g.get("p0"), b: g.get("p1") };
}
const P = BY_ID.roman.projectile;

test("Roman's special is a data-driven projectile with a dedicated sp row and its own strip", async () => {
  assert.equal(BY_ID.roman.specialFx, "projectile"); assert.equal(P, PROJECTILES.laptop);
  const index = JSON.parse(await readFile(new URL("../public/img/duel/index.json", import.meta.url)));
  for (const [id, f] of Object.entries(BY_ID)) {
    if (f.specialFx !== "projectile") continue;
    assert.ok(index.sp_rows?.includes(id), `${id}: dedicated sp row listed in index.json sp_rows`);
    assert.ok(index.fx?.[id]?.includes(f.projectile.sheet), `${id}: projectile strip preloaded with the fighter`);
    const meta = JSON.parse(await readFile(new URL(`../public/img/duel/${f.projectile.sheet}.json`, import.meta.url)));
    assert.equal(meta.version, 1); assert.ok(meta.frames.length >= 3 && meta.pivot.length === 2);
    assert.ok((await stat(new URL(`../public/img/duel/${f.projectile.sheet}.webp`, import.meta.url))).size > 500);
  }
  for (const id of ["esther", "elizabeth", "yuriy"]) assert.notEqual(BY_ID[id].specialFx, "projectile", "other fighters keep their specials");
});

test("release: nothing flies during the wind-up, one laptop leaves his hands at the release and travels toward the rival", () => {
  const { g, a } = duel();
  a.meter = 100; g.attack("p0", "sp", 1);
  assert.equal(a.meter, 0, "costs the full meter, like every special");
  step(g, P.startup - 0.05); assert.equal(projs(g).length, 0, "startup");
  step(g, 0.1);
  const [e] = projs(g); assert.ok(e, "released");
  assert.equal(e.owner, a); assert.equal(e.face, 1); assert.equal(e.y, GROUND - P.y);
  const x0 = e.x; step(g, 0.2); assert.ok(e.x - x0 > P.speed * 0.18, "flies at its speed");
});

test("hit: lands once for its damage with a pixel burst at the contact, then disappears", () => {
  const { g, a, b } = duel();
  a.meter = 100; g.attack("p0", "sp", 1);
  let burst = null, e = null;
  for (let i = 0; i < 120 && b.hp === 100; i++) { e = projs(g)[0] || e; g.step(1 / 60); }
  burst = g.parts.find((p) => p.type === "pburst");
  step(g, 1.5);
  assert.equal(b.hp, 100 - P.dmg, "exactly one hit");
  assert.equal(projs(g).length, 0, "gone after the hit"); assert.ok(e && e.t >= e.life, "the laptop itself was removed on contact");
  assert.ok(burst && Math.abs(burst.y - (GROUND - P.y)) < 2 && burst.x < b.x, "burst at the laptop's contact point");
  assert.ok(b.stun > 0 || b.hp === 100 - P.dmg);
  assert.ok(a.meter > 0 && b.meter > 0, "meter gain on hit follows the existing rule");
});

test("no double hit: in a 2v2 only the first enemy in its path is struck", () => {
  const { g } = duel(["roman", "remi", "yuriy", "paul"], [400, 900, 300, 1300]);
  const a = g.get("p0"), b = g.get("p1"), d = g.get("p3");
  a.meter = 100; g.attack("p0", "sp", 1); step(g, 2.5);
  assert.equal(b.hp, 100 - P.dmg); assert.equal(d.hp, 100, "the laptop stopped at the first rival");
});

test("thrown the wrong way it swings round and still hits once (it never leaves the arena)", () => {
  const { g, a, b } = duel(["roman", "remi"], [400, 1500]);
  a.meter = 100; g.attack("p0", "sp", -1); g.aim(a, -1); a.face = -1;
  step(g, P.startup + 0.02);
  const [e] = projs(g); assert.ok(e && e.face === -1, "thrown toward the wall");
  let minX = e.x; for (let i = 0; i < 300 && b.hp === 100; i++) { g.step(1 / 60); minX = Math.min(minX, e.x); }
  assert.equal(b.hp, 100 - P.dmg); assert.ok(minX > LEFT - 130, "stayed in the arena"); assert.equal(projs(g).length, 0);
});

test("one on screen per fighter: a second special is refused (meter kept) until the first is gone", () => {
  const { g, a } = duel(["roman", "remi"], [300, 1700]);
  a.meter = 100; g.attack("p0", "sp", 1); step(g, P.startup + P.recover + 0.05);
  assert.equal(projs(g).length, 1);
  a.meter = 100; g.attack("p0", "sp", 1);
  assert.equal(a.cast, null); assert.equal(a.meter, 100, "refused without spending meter");
  step(g, 3); assert.equal(projs(g).length, 0);
  g.attack("p0", "sp", 1); assert.ok(a.cast, "allowed again once it is gone");
});

test("fair: committed recovery after the throw, waits out invulnerability, damage in the other specials' range", () => {
  const { g, a, b } = duel(["roman", "remi"], [500, 1500]);
  a.meter = 100; g.attack("p0", "sp", 1); step(g, P.startup + 0.05);
  assert.ok(g.recovering(a)); g.attack("p0", "lp"); assert.equal(a.atk, null, "can't act during recovery");
  const x = a.x; g.setInput("p0", { r: true }); step(g, 0.1); assert.equal(a.x, x, "rooted during recovery"); g.setInput("p0", {});
  step(g, P.recover); assert.ok(!g.recovering(a)); g.attack("p0", "lp"); assert.ok(a.atk, "free again after recovery");
  const { g: g2, a: r, b: t } = duel();
  r.meter = 100; g2.attack("p0", "sp", 1); step(g2, P.startup + 0.02);
  t.inv = 1.5; step(g2, 1.2); assert.equal(t.hp, 100, "no hit while untouchable...");
  step(g2, 1.5); assert.equal(t.hp, 100 - P.dmg, "...it waits and connects once the rival can be hit");
  assert.ok(P.dmg >= 14 && P.dmg <= 18, "Esther 18 / Elizabeth 16 / present 14");
  assert.ok(P.speed >= 760 && P.speed <= 950, "between the snowman and the eggnog wave");
  assert.ok(P.startup >= 0.5 && P.recover >= 0.5);
  void b;
});
