// Per-stage Christmas music (2026-12-24): streamed <audio> tracks routed through the
// existing music bus, so the music level and mute apply. Winter Backyard = Jingle Bells,
// Holiday House = We Wish You a Merry Christmas, Fireside Den = Carol of the Bells,
// menus = Silent Night music box. Each file plays its intro once, then loops
// loopStart..loopEnd with a manual loop-back. If a file cannot play, the old
// synthesized loops take over, so a missing file never means silence.
import manifest from "./stageMusicTracks.js";
import {
  playMusic as synthPlayMusic, stopSynthMusic as synthStopMusic, musicBus, audioContext, audioIsLive,
  isDeviceSilent, isMuted, onMuteChange, onAudioLive, onMusicStop, wakeAudio, setMenuTrackHook,
} from "./audio.js";

export const MUSIC_DIR = "/audio/music/";
export const MUSIC_TRACKS = Object.fromEntries(manifest.filter((t) => !t.spare).map((t) => [t.stageId, t]));
export const MENU_KEY = "menu";
const STAGE_FALLBACK = "village";

/** Track for a stage id; unknown stages (or a stage that fell back to the village art) get Jingle Bells. */
export function trackForStage(stageId) {
  return (stageId !== MENU_KEY && MUSIC_TRACKS[stageId]) || MUSIC_TRACKS[STAGE_FALLBACK];
}

/** Prefer .ogg (Vorbis); fall back to .m4a (AAC) when the browser cannot play Ogg. */
export function pickMusicFile(track, canPlayType) {
  const can = (type) => { try { return !!canPlayType?.(type); } catch { return false; } };
  if (can('audio/ogg; codecs="vorbis"') || can("audio/ogg")) return track.file;
  if (can('audio/mp4; codecs="mp4a.40.2"') || can("audio/mp4") || can("audio/aac")) return track.fileM4a || track.file;
  return track.file;
}
export function altMusicFile(track, chosen) {
  return chosen === track.file ? track.fileM4a : track.file;
}

/**
 * Manual loop-back: returns the time to seek to when playback reached loopEnd
 * (or the file ended), otherwise null. Overshoot past loopEnd is kept so the
 * loop stays on the beat.
 */
export function loopBackTime(currentTime, loopStart, loopEnd, ended = false, lead = 0.03) {
  if (!ended && !(currentTime >= loopEnd - lead)) return null;
  const span = loopEnd - loopStart;
  const over = Math.max(0, currentTime - loopEnd);
  return loopStart + (span > 0 ? over % span : 0);
}

// ------------------------------------------------------------------ players
const players = new Map(); // key -> { key, t, el, node, gain, failed, triedAlt, routed }
let current = null;        // key that should be audible (playing or paused)
let pausedByGame = false;
let pausedByHide = false;
let fallbackSynth = null;  // synth loop name used because the file failed
let ticker = 0;
let wrapTimer = 0;
let installed = false;

const canPlay = () => {
  if (typeof document === "undefined") return null;
  const probe = document.createElement("audio");
  return (type) => probe.canPlayType(type);
};

function player(key) {
  if (players.has(key)) return players.get(key);
  const t = key === MENU_KEY ? MUSIC_TRACKS[MENU_KEY] : trackForStage(key);
  if (!t || typeof Audio === "undefined") return null;
  const el = new Audio();
  const file = pickMusicFile(t, canPlay());
  el.preload = "auto";
  const p = { key, t, el, node: null, gain: null, failed: false, triedAlt: false, routed: false, file, blob: null };
  setSource(p, file);
  el.addEventListener("error", () => onError(p));
  el.addEventListener("ended", () => wrap(p, true));
  players.set(key, p);
  route(p);
  return p;
}

// Neither the Shield's loopback asset server nor Cloudflare's asset server answers Range
// requests, so a plain <audio src> is not seekable there and the loop-back seek is ignored.
// Fetch the whole (about 1 MB) file once and play it from a blob: URL, which is always seekable.
function setSource(p, file) {
  p.file = file;
  const url = MUSIC_DIR + file;
  if (typeof fetch !== "function" || typeof URL.createObjectURL !== "function") { p.el.src = url; return; }
  p.loading = fetch(url).then((r) => { if (!r.ok) throw new Error("HTTP " + r.status); return r.blob(); }).then((b) => {
    if (p.file !== file) return;
    if (p.blob) URL.revokeObjectURL(p.blob);
    p.blob = URL.createObjectURL(b);
    p.el.src = p.blob;
    if (current === p.key) sync();
  }).catch(() => { if (p.file === file) onError(p); });
}

function route(p) {
  if (p.routed) return true;
  const c = audioContext();
  if (!c || typeof c.createMediaElementSource !== "function") return false;
  try {
    p.node = c.createMediaElementSource(p.el);
    p.gain = c.createGain();
    p.gain.gain.value = 1;
    p.node.connect(p.gain).connect(musicBus());
    p.routed = true;
    return true;
  } catch { return false; }
}

function onError(p) {
  if (!p.triedAlt) {
    const alt = altMusicFile(p.t, p.file);
    if (alt && alt !== p.file) {
      p.triedAlt = true;
      setSource(p, alt);
      return;
    }
  }
  p.failed = true;
  if (current === p.key) sync();
}

function wrap(p, ended = false) {
  if (current !== p.key) return;
  const to = loopBackTime(p.el.currentTime, p.t.loopStart, p.t.loopEnd, ended);
  if (to === null) return;
  try { p.el.currentTime = to; } catch {}
  if (ended && shouldAudiblyPlay()) p.el.play()?.catch?.(() => {});
}

function tick() {
  if (!current) return;
  const p = players.get(current);
  if (!p) return;
  wrap(p, p.el.ended);
  const rem = p.t.loopEnd - p.el.currentTime;
  if (!wrapTimer && rem > 0.03 && rem <= 0.35) {
    wrapTimer = setTimeout(() => { wrapTimer = 0; if (current === p.key) wrap(p, p.el.ended); }, Math.max(10, Math.round((rem - 0.025) * 1000)));
  }
}
function startTicker() { if (!ticker) ticker = setInterval(tick, 250); }
function stopTicker() {
  if (ticker) { clearInterval(ticker); ticker = 0; }
  if (wrapTimer) { clearTimeout(wrapTimer); wrapTimer = 0; }
}

const shouldAudiblyPlay = () => !!current && !pausedByGame && !pausedByHide && !isMuted() && !isDeviceSilent();

function useFallback(key) {
  const name = key === MENU_KEY ? "title" : "fight";
  if (fallbackSynth === name) return;
  fallbackSynth = name;
  synthPlayMusic(name, { synth: true });
}
function clearFallback() {
  if (!fallbackSynth) return;
  fallbackSynth = null;
  synthStopMusic();
}

/** Bring the current track in line with pause / mute / visibility / unlock state. */
function sync() {
  if (!current || isDeviceSilent()) { stopTicker(); return; }
  const p = player(current);
  if (!p) return;
  if (p.failed) {
    try { p.el.pause(); } catch {}
    if (shouldAudiblyPlay()) useFallback(current); else if (fallbackSynth) synthStopMusic();
    return;
  }
  clearFallback();
  if (!shouldAudiblyPlay()) {
    if (!p.el.paused) p.el.pause();
    if (pausedByGame || pausedByHide || isMuted()) stopTicker();
    return;
  }
  wakeAudio();
  if (!audioIsLive() || !route(p)) return; // starts from onAudioLive once unlocked
  if (p.el.paused) {
    const r = p.el.play();
    r?.catch?.(() => {});
  }
  startTicker();
}

function fadeOutAndPause(p, fade = 0.2) {
  if (!p) return;
  const c = audioContext();
  if (p.gain && c && fade > 0 && !p.el.paused) {
    const g = p.gain.gain, now = c.currentTime;
    try {
      g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0.0001, now + fade);
    } catch {}
    setTimeout(() => { if (current !== p.key) { try { p.el.pause(); } catch {} } }, fade * 1000 + 30);
  } else {
    try { p.el.pause(); } catch {}
  }
}
function resetGain(p) {
  const c = audioContext();
  if (!p?.gain || !c) return;
  try { const g = p.gain.gain; g.cancelScheduledValues(c.currentTime); g.setValueAtTime(1, c.currentTime); } catch {}
}

function start(key, { restart }) {
  install();
  if (isDeviceSilent()) return;
  synthStopMusic(); fallbackSynth = null;
  if (current && current !== key) fadeOutAndPause(players.get(current));
  const p = player(key);
  if (!p) { current = key; useFallback(key); return; }
  const fresh = restart || current !== key;
  current = key;
  if (fresh) {
    pausedByGame = false;
    resetGain(p);
    try { p.el.currentTime = 0; } catch {}
  } else if (!pausedByGame) {
    resetGain(p);
  }
  sync();
}

// ------------------------------------------------------------------ public API
/** Start (from the intro) the carol for a stage. Restarts each round, like the old fight loop. */
export function playStageMusic(stageId) { start(trackForStage(stageId).stageId, { restart: true }); }
/** Silent Night for title / select / lobby screens; keeps playing across menu screens. */
export function playMenuTrack() { start(MENU_KEY, { restart: false }); }
/** Buffer a stage's track ahead of the fight (VS screen / match loading). */
export function preloadStageMusic(stageId) {
  install();
  if (isDeviceSilent()) return;
  const p = player(trackForStage(stageId).stageId);
  if (p && p.el.readyState === 0) { try { p.el.load(); } catch {} }
}
export function pauseStageMusic() {
  if (!current) { synthStopMusic(); return; }
  pausedByGame = true;
  sync();
}
export function resumeStageMusic() {
  if (!current) return;
  pausedByGame = false;
  const p = players.get(current);
  if (p) resetGain(p);
  sync();
}
/** Stop whatever file music is current (and forget it). */
export function stopStageMusic() {
  const p = current && players.get(current);
  current = null; pausedByGame = false;
  stopTicker();
  if (p) fadeOutAndPause(p);
  if (fallbackSynth) { fallbackSynth = null; synthStopMusic(); }
}

function install() {
  if (installed) return;
  installed = true;
  onAudioLive(() => sync());
  onMusicStop(() => stopStageMusic());
  setMenuTrackHook(() => playMenuTrack());
  onMuteChange(() => sync());
  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", () => {
      pausedByHide = !!document.hidden;
      sync();
    });
  }
  if (typeof window !== "undefined") {
    window.__jbMusic = Object.assign(() => ({
      current, pausedByGame, pausedByHide, fallbackSynth, muted: isMuted(), silent: isDeviceSilent(),
      context: audioContext()?.state ?? null,
      players: [...players.values()].map((p) => ({ key: p.key, src: p.el.currentSrc || p.el.src, t: p.el.currentTime, paused: p.el.paused, ended: p.el.ended, routed: p.routed, blob: !!p.blob, seekable: p.el.seekable.length ? p.el.seekable.end(0) : 0, failed: p.failed, ready: p.el.readyState })),
    }), { seek(key, t) { const p = players.get(key); if (p) p.el.currentTime = t; } });
  }
}
install();
