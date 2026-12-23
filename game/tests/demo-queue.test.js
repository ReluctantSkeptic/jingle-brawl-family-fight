import assert from "node:assert/strict";
import { test } from "node:test";
import { createPairQueue } from "../src/demoQueue.js";
import { rosterFor, FAMILY_IDS } from "../src/roster.js";

const ids = [...new Map(FAMILY_IDS.flatMap(rosterFor).map(c => [c.id, c])).values()].filter(c => c.art !== "placeholder").map(c => c.id).sort();

test("demo queue shows all 30 fighters before any repeats", () => {
  assert.equal(ids.length, 30);
  const next = createPairQueue(ids), seq = [];
  for (let i = 0; i < 15; i++) { const [a, b] = next(); assert.notEqual(a, b); seq.push(a, b); }
  assert.deepEqual([...new Set(seq.slice(0, 30))].sort(), ids);       // first 30 slots are 30 different fighters
  assert.deepEqual([...new Set(seq)].sort(), ids);
});

test("demo queue keeps covering the whole roster over many rounds, never pairing a fighter with itself", () => {
  for (const n of [2, 3, 5, 29]) {
    const sub = ids.slice(0, n), next = createPairQueue(sub), seen = new Set();
    for (let i = 0; i < 40; i++) { const [a, b] = next(); assert.notEqual(a, b); seen.add(a); seen.add(b); }
    assert.equal(seen.size, n);
  }
});
