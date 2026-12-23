import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { Game, GROUND } from "../src/game.js";

const atlas = { meta: JSON.parse(readFileSync(new URL("../public/img/duel/esther.json", import.meta.url))) };
function setup() {
  const draws = [];
  const ctx = new Proxy({}, { get: (_, key) => key === "drawImage" ? (...a) => draws.push(a) : () => {} });
  const game = new Game({getContext: () => ctx}, { sprites: {esther: {complete:true, naturalWidth:768}} });
  game.startRound([{pid:"p", name:"Esther", char:"esther", team:0}]);
  game.phase = "fight";
  game.drawTag = () => {};
  return {game, f:game.get("p"), draws};
}
for (const hz of [30,60,120]) for (const side of [-1,1]) {
  test(`jump: ordered takeoff, tuck, and landing at ${hz} Hz, facing ${side}`, () => {
    const {game, f, draws} = setup();
    game.aim(f,side);
    game.jump(f.pid);
    const sequence = [];
    for (let tick = 0; tick<hz*2; tick++) {
      game.step(1/hz);
      const [row,cel] = game.atlasPick(f,atlas);
      if (row !== "jump") {
        assert.equal(row,"idle");
        assert.equal(f.y,GROUND);
        break;
      }
      if (sequence.at(-1) !== cel) sequence.push(cel);
      if (cel === 0 || cel === 4) assert.ok(GROUND-f.y <= 48, "planted art must stay near ground");
      assert.equal(f.face,side);
      game.drawFighter(f);
      assert.equal(draws.at(-1)[1], cel*96, "undecoded duel atlas uses the same jump phase on the legacy sheet");
      assert.equal(draws.at(-1)[2],3*104);
    }
    assert.deepEqual(sequence,[0,1,2,3,4]);
    assert.equal(f.y,GROUND);
  });
}
test("recoil, attacks, and KO still take priority over airborne art", () => {
  const {game,f} = setup();
  f.y = GROUND-200; f.vy = 350;
  f.stun = 0.2;
  assert.equal(game.atlasPick(f,atlas)[0],"hit");
  f.stun = 0; game.attack(f.pid,"lp");
  assert.equal(game.atlasPick(f,atlas)[0],"jp", "t215u: a punch in the air is the jump punch row");
  f.ko = true;
  assert.equal(game.atlasPick(f,atlas)[0],"fail");
});
