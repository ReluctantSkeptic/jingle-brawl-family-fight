import assert from "node:assert/strict";
import { test } from "node:test";

const click = { type: "click", isTrusted: true };
const flush = () => new Promise(resolve => setImmediate(resolve));

async function setup(t) {
  const played = [];
  let now = 0;
  let opened = 0;
  let resumed = 0;
  let resolveResume;
  let rejectResume;
  let context;
  const param = events => ({
    setValueAtTime(value, time) { events.push([value, time]); },
    exponentialRampToValueAtTime(value, time) { events.push([value, time]); },
    linearRampToValueAtTime(value, time) { events.push([value, time]); },
  });
  class FakeAudioContext {
    constructor() {
      opened++;
      context = this;
      this.state = "suspended";
      this.destination = {};
      this.currentTime = 1;
    }
    resume() {
      resumed++;
      return new Promise((resolve, reject) => {
        resolveResume = () => { this.state = "running"; resolve(); };
        rejectResume = reject;
      });
    }
    createOscillator() {
      const data = { pitch: [], start: 0, gain: [] };
      return {
        frequency: param(data.pitch),
        connect(gain) { data.gain = gain.events; return gain; },
        start(time) { data.start = time; played.push(data); },
        stop() {},
      };
    }
    createGain() {
      const events = [];
      return { events, gain: param(events), connect() {} };
    }
  }
  const globals = { window: { AudioContext: FakeAudioContext }, document: { hidden: false }, performance: { now: () => now } };
  for (const [k, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, k);
    Object.defineProperty(globalThis, k, { configurable: true, value });
    t.after(() => {
      if (original) Object.defineProperty(globalThis, k, original);
      else delete globalThis[k];
    });
  }
  const audio = await import(`../src/audio.js?test=${encodeURIComponent(t.name)}`);
  return {
    ...audio, played,
    get opened() { return opened; },
    get resumed() { return resumed; },
    context: () => context,
    tick: amount => { now += amount; },
    allow: () => resolveResume(),
    reject: () => rejectResume(new Error("Browser blocked audio")),
    hide: () => { globals.document.hidden = true; },
  };
}

test("no context from remote, replay, fake clicks, or gameplay before a gesture", async (t) => {
  const a = await setup(t);
  a.unlockAudio();
  a.playMenuSound("focus");
  a.playMenuSound("confirm", { type: "click", isTrusted: false });
  a.playMenuSound("confirm", { type: "pointermove", isTrusted: true });
  a.unlockAudio({ type: "keydown", isTrusted: true, repeat: true });
  a.sfx.jump();
  assert.equal(a.opened, 0);
  assert.equal(a.played.length, 0);
});

test("first real click plays quiet rising notes after resume, without queuing remote cues", async (t) => {
  const a = await setup(t);
  a.playMenuSound("confirm", click);
  a.playMenuSound("focus");
  a.unlockAudio(click); // e.g. same gesture bubbling to the host listener
  assert.equal(a.opened, 1);
  assert.equal(a.resumed, 1);
  assert.equal(a.played.length, 0);
  a.allow();
  await flush();
  assert.deepEqual(a.played.map(n => n.pitch[0][0]), [659, 988]);
  assert.ok(a.played.every(n => n.gain.every(([v]) => v <= .04)));
  assert.ok(a.played[1].start > a.played[0].start);
  a.tick(100);
  a.sfx.jump();
  assert.equal(a.played.length, 3);
});

test("live host cues are throttled and cannot wake background or suspended audio", async (t) => {
  const a = await setup(t);
  a.unlockAudio(click);
  a.allow();
  await flush();
  a.playMenuSound("focus");
  a.tick(25);
  a.playMenuSound("focus"); // ignore frantic cursor scrubbing
  a.tick(25);
  a.playMenuSound("confirm"); // accept a distinct action after a recent focus
  assert.deepEqual(a.played.map(n => n.pitch[0][0]), [784, 659, 988]);
  a.tick(500);
  a.hide();
  a.playMenuSound("back");
  a.context().state = "suspended";
  a.playMenuSound("confirm");
  assert.equal(a.played.length, 3);
  assert.equal(a.resumed, 1);
});

test("blocked or slow resume never produces a stale menu cue and can retry", async (t) => {
  const a = await setup(t);
  a.playMenuSound("tap", click);
  a.reject();
  await flush();
  assert.equal(a.played.length, 0);
  a.playMenuSound("focus", click);
  a.tick(250);
  a.allow();
  await flush();
  assert.equal(a.resumed, 2);
  assert.equal(a.played.length, 0);
  a.playMenuSound("back", click);
  assert.deepEqual(a.played.map(n => n.pitch[0][0]), [587, 440]);
});
