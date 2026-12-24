import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, existsSync } from "node:fs";
import { trackForStage, pickMusicFile, altMusicFile, loopBackTime, MUSIC_TRACKS, MUSIC_DIR } from "../src/stageMusic.js";
import manifest from "../src/stageMusicTracks.js";
import { STAGES } from "../src/stages.js";

const shipped = JSON.parse(readFileSync(new URL("../public/audio/music/tracks.json", import.meta.url), "utf8"));

test("every stage has its own Christmas carol, unknown stages fall back to Jingle Bells", () => {
  assert.equal(trackForStage("village").file, "village_jingle_bells.ogg");
  assert.equal(trackForStage("holiday-house").file, "holiday_house_we_wish_you.ogg");
  assert.equal(trackForStage("fireside").file, "fireside_carol_of_the_bells.ogg");
  assert.equal(trackForStage("menu").file, "village_jingle_bells.ogg", "menu is not a stage");
  assert.equal(trackForStage(undefined).stageId, "village");
  assert.equal(trackForStage("nope").stageId, "village");
  assert.equal(MUSIC_TRACKS.menu.file, "menu_silent_night.ogg");
  const files = new Set(STAGES.map((s) => trackForStage(s.id).file));
  assert.equal(files.size, STAGES.length, "each stage gets a different song");
  for (const s of STAGES) assert.ok(MUSIC_TRACKS[s.id], `manifest covers stage ${s.id}`);
});

test("bundled manifest matches tracks.json and every ogg/m4a ships in public/audio/music", () => {
  assert.equal(MUSIC_DIR, "/audio/music/");
  assert.equal(manifest.length, shipped.length);
  for (const t of shipped) {
    const b = manifest.find((m) => m.stageId === t.stageId);
    for (const k of ["file", "fileM4a", "loopStart", "loopEnd"]) assert.equal(b[k], t[k], `${t.stageId}.${k}`);
    assert.equal(!!b.spare, !!t.spare);
    for (const f of [t.file, t.fileM4a]) assert.ok(existsSync(new URL("../public/audio/music/" + f, import.meta.url)), f);
    assert.ok(t.loopStart > 0 && t.loopEnd > t.loopStart);
  }
  assert.equal(manifest.filter((m) => m.spare).length, 2);
});

test("format pick prefers ogg and falls back to m4a", () => {
  const t = trackForStage("fireside");
  const only = (...ok) => (type) => (ok.some((o) => type.startsWith(o)) ? "probably" : "");
  assert.equal(pickMusicFile(t, only("audio/ogg", "audio/mp4")), t.file);
  assert.equal(pickMusicFile(t, only("audio/ogg")), t.file);
  assert.equal(pickMusicFile(t, only("audio/mp4")), t.fileM4a);
  assert.equal(pickMusicFile(t, () => ""), t.file);
  assert.equal(pickMusicFile(t, () => { throw new Error("x"); }), t.file);
  assert.equal(altMusicFile(t, t.file), t.fileM4a);
  assert.equal(altMusicFile(t, t.fileM4a), t.file);
});

test("loop-back returns to loopStart (keeping overshoot) only at loopEnd or ended", () => {
  const { loopStart, loopEnd } = trackForStage("village");
  assert.equal(loopBackTime(0, loopStart, loopEnd), null);
  assert.equal(loopBackTime(loopStart, loopStart, loopEnd), null);
  assert.equal(loopBackTime(loopEnd - 0.5, loopStart, loopEnd), null);
  assert.equal(loopBackTime(loopEnd - 0.01, loopStart, loopEnd), loopStart);
  assert.ok(Math.abs(loopBackTime(loopEnd + 0.2, loopStart, loopEnd) - (loopStart + 0.2)) < 1e-9);
  assert.equal(loopBackTime(loopEnd, loopStart, loopEnd, true), loopStart);
  assert.equal(loopBackTime(12, loopStart, loopEnd, true), loopStart, "ended early still loops back");
  // simulate playback across two wraps: never leaves [loopStart, loopEnd)
  let t = 0;
  for (let i = 0; i < 20000; i++) {
    t += 0.025;
    const to = loopBackTime(t, loopStart, loopEnd, t >= loopEnd);
    if (to !== null) t = to;
    if (t > loopStart) assert.ok(t < loopEnd + 0.03);
  }
  assert.ok(t >= loopStart);
});
