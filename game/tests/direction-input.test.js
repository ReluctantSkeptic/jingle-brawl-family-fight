import test from "node:test";
import assert from "node:assert/strict";
import { directionInput } from "../src/directionInput.js";
import { drawFightFrame } from "../src/fightAtlas.js";

test("overlapping arrows send an ordered aim only on a new press", () => {
  const packets = [], input = directionInput(p => packets.push(p));
  input.press("touch:1", "r");
  input.press("key:ArrowLeft", "l");
  input.press("key:ArrowLeft", "l"); // keyboard repeat
  input.release("key:ArrowLeft");
  input.release("touch:1");
  assert.deepEqual(packets, [
    { l: false, r: true, d: false, aim: 1 },
    { l: true, r: true, d: false, aim: -1 },
    { l: false, r: true, d: false },
    { l: false, r: false, d: false },
  ]);
});

test("same-arrow pointers remain independent and blur clears held input without turning", () => {
  const packets = [], input = directionInput(p => packets.push(p));
  input.press(1, "l");
  input.press(2, "l");
  input.release(1);
  assert.equal(input.has("l"), true);
  input.clear();
  input.release(2); // late lostpointercapture
  assert.deepEqual(packets.slice(-2), [{ l:true, r:false, d:false }, { l:false, r:false, d:false }]);
});

test("t215u: down is held like an arrow (crouch) and never turns the fighter", () => {
  const packets = [], input = directionInput(p => packets.push(p));
  input.press("key:ArrowDown", "d");
  input.press("key:ArrowRight", "r");
  input.release("key:ArrowDown");
  assert.deepEqual(packets, [
    { l: false, r: false, d: true },
    { l: false, r: true, d: true, aim: 1 },
    { l: false, r: true, d: false },
  ]);
  assert.equal(input.has("d"), false);
});

test("native direction atlases draw the authored side without mirroring", () => {
  const left={x:1,y:2,w:7,h:8,ox:3,oy:4},right={...left,x:21};
  const directions={left:{run:{frames:[left]}},right:{run:{frames:[right]}}};
  const atlas={img:{},meta:{pivot:[3,4],directions}};
  const draws=[];
  const ctx={save(){},restore(){},drawImage(_,x){draws.push(x);},scale(){assert.fail("native rows are never mirrored");}};
  drawFightFrame(ctx,atlas,"run",0,-1);drawFightFrame(ctx,atlas,"run",0,1);
  assert.deepEqual(draws,[1,21]);
});
