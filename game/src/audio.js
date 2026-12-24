// Jingle Brawl audio: all sound is synthesized here with WebAudio, no samples.
// Music is an original chiptune score driven by a small look-ahead step
// sequencer; SFX are short layered voices. Nothing opens or resumes an
// AudioContext without a trusted user gesture, and phones used as
// controllers never make sound (see silenceDevice).
let ac = null;
let resumeAudio = null;
let deviceSilent = false;
let bus = null; // { master, music, sfx } for the live context
const GESTURES = new Set(["click", "pointerdown", "pointerup", "keydown"]);
const MUTE_KEY = "jb.muted";
let muted = false;
try { muted = globalThis.localStorage?.getItem(MUTE_KEY) === "1"; } catch { /* storage is optional */ }
const muteListeners = new Set();

/** Phones are controllers: they stay silent and never open an AudioContext. */
export function silenceDevice() { deviceSilent = true; stopMusic(); }

function openAndResume() {
  try {
    if (!ac || ac.state === "closed") {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      ac = new Audio();
      bus = null;
      resumeAudio = null;
    }
    if (ac.state === "running") { startWanted(); return; }
    if (!resumeAudio) {
      resumeAudio = Promise.resolve(ac.resume()).then(startWanted, () => {})
        .finally(() => { resumeAudio = null; });
    }
    return resumeAudio;
  } catch { /* Audio is optional, including on browsers that block playback. */ }
}

/** Call with the native trusted gesture. Network traffic never opens a context. */
export function unlockAudio(event) {
  if (deviceSilent || !event?.isTrusted || !GESTURES.has(event.type) || event.repeat) return;
  return openAndResume();
}

/** Gamepad input (and Shield TV WebView with mediaPlaybackRequiresUserGesture=false)
 *  does not emit DOM click/keydown events; call this on real gamepad activity. */
export function unlockAudioFromGamepad() {
  if (deviceSilent) return;
  return openAndResume();
}

const live = () => !deviceSilent && !muted && ac?.state === "running";

// ------------------------------------------------------------------ mixing
// master -> destination; music is mixed well under SFX.
const LEVEL = { master: 0.9, music: 0.32, sfx: 1 };
function mix(c) {
  const g = (v) => { const n = c.createGain(); n.gain.value = v; return n; };
  const master = g(muted ? 0 : LEVEL.master), music = g(LEVEL.music), sfx = g(LEVEL.sfx);
  let out = c.destination;
  if (typeof c.createDynamicsCompressor === "function") {
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
    comp.connect(out); out = comp;
  }
  master.connect(out); music.connect(master); sfx.connect(master);
  return { master, music, sfx };
}
const sfxOut = () => (bus ||= mix(ac)).sfx;
const musicOut = () => (bus ||= mix(ac)).music;

const noiseBuffers = new WeakMap();
function noiseBuffer(c) {
  let buf = noiseBuffers.get(c);
  if (!buf) {
    buf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseBuffers.set(c, buf);
  }
  return buf;
}

// ------------------------------------------------------------------ voices
// Context-agnostic so the same score renders live or into an OfflineAudioContext.
function osc(c, out, t0, freq, dur, type = "square", vol = 0.1, slide = 0, attack = 0, sustain = 0) {
  const o = c.createOscillator(); const g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(attack ? 0.0001 : vol, t0);
  if (attack) g.gain.linearRampToValueAtTime(vol, t0 + attack);
  if (sustain) g.gain.setValueAtTime(vol, t0 + Math.max(attack, dur * sustain));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(out); o.start(t0); o.stop(t0 + dur + 0.02);
}
function hiss(c, out, t0, dur, vol, type, freq, freqTo = 0, q = 0.8) {
  const src = c.createBufferSource(); src.buffer = noiseBuffer(c);
  const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
  if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t0 + dur);
  const g = c.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f).connect(g).connect(out);
  src.start(t0, Math.random() * 0.5, dur + 0.02);
}
const kick = (c, o, t, v = 0.55) => osc(c, o, t, 150, 0.13, "sine", v, -110);
const snare = (c, o, t, v = 0.22) => { hiss(c, o, t, 0.12, v, "bandpass", 1900, 0, 0.7); osc(c, o, t, 200, 0.07, "triangle", v * 0.6, -70); };
const hat = (c, o, t, v = 0.06) => hiss(c, o, t, 0.035, v, "highpass", 7500);
const sleigh = (c, o, t, v = 0.09) => { hiss(c, o, t, 0.06, v, "bandpass", 9500, 0, 2.5); hiss(c, o, t + 0.022, 0.05, v * 0.6, "bandpass", 11000, 0, 2.5); };

// ------------------------------------------------------------------ score
const PC = { C: 0, "C#": 1, Db: 1, D: 2, "D#": 3, Eb: 3, E: 4, F: 5, "F#": 6, Gb: 6, G: 7, "G#": 8, Ab: 8, A: 9, "A#": 10, Bb: 10, B: 11 };
const midi = (name) => { const m = /^([A-G][#b]?)(-?\d)$/.exec(name); return 12 * (Number(m[2]) + 1) + PC[m[1]]; };
const hz = (m) => 440 * 2 ** ((m - 69) / 12);
function chords(src) { // "Em" -> root pitch class and triad intervals
  return src.trim().split(/\s+/).map((ch) => { const m = /^([A-G][#b]?)(m?)$/.exec(ch); return { root: PC[m[1]], tri: m[2] ? [0, 3, 7] : [0, 4, 7] }; });
}
function line(src) { // "A4:2 -:2 D5:4 | ..." in 16th steps
  const out = new Map(); let step = 0;
  for (const tok of src.trim().split(/\s+/)) {
    if (tok === "|") continue;
    const [n, len] = tok.split(":"); const l = Number(len);
    if (n !== "-") out.set(step, { m: midi(n), len: l });
    step += l;
  }
  return { notes: out, steps: step };
}
// Original melodies written for Jingle Brawl.
const TRACKS = {
  title: { // D major, bright and bouncy
    bpm: 120, lead: "square", leadVol: 0.07, arp: 0.02,
    chords: chords("D Bm G A D F#m G A G A F#m Bm G A D D"),
    melody: line(`A4:2 D5:2 F#5:2 A5:4 F#5:2 A5:2 B5:2 | A5:4 F#5:2 D5:2 B4:4 D5:4 | G5:3 F#5:1 E5:2 D5:2 B4:4 D5:2 E5:2 | E5:6 C#5:2 A4:8
      A4:2 D5:2 F#5:2 A5:4 B5:2 A5:2 F#5:2 | C#6:4 A5:2 F#5:2 C#5:4 F#5:4 | G5:2 B5:2 D6:4 B5:2 G5:2 E5:2 F#5:2 | E5:4 A5:4 C#6:4 E6:4
      D6:4 B5:2 G5:2 B5:2 D6:2 B5:4 | C#6:4 A5:2 E5:2 A5:2 C#6:2 E6:4 | C#6:3 A5:1 F#5:4 A5:2 C#6:2 A5:4 | B5:8 F#5:4 D5:4
      G5:2 A5:2 B5:4 D6:2 B5:2 G5:4 | A5:2 B5:2 C#6:4 E6:2 C#6:2 A5:4 | D6:6 A5:2 F#5:4 A5:4 | D6:12 -:4`),
    drums: { k: "x.......x.......", s: "....x.......x...", h: "..x...x...x...x.", b: "x.x.x.x.x.x.x.x." },
    bass: "x...x.x.x...x.x.",
  },
  select: { // G major, light music-box over soft bells
    bpm: 112, lead: "triangle", leadVol: 0.12, arp: 0.014, octaveUpOnRepeat: true, passes: 2,
    chords: chords("G Em C D G Em C D"),
    melody: line(`B4:2 D5:2 G5:4 F#5:2 G5:2 A5:4 | G5:2 E5:2 B4:4 -:4 E5:4 | E5:2 G5:2 C6:4 B5:2 A5:2 G5:4 | F#5:4 A5:4 D5:8
      B4:2 D5:2 G5:4 B5:2 A5:2 G5:4 | E5:4 G5:2 B5:2 E6:8 | C6:2 B5:2 A5:2 G5:2 E5:4 C5:4 | D5:2 E5:2 F#5:2 A5:2 G5:8`),
    drums: { k: "x.......x.......", s: "............x...", h: "", b: "x...x...x...x..." },
    bass: "x.......x...x...",
  },
  fight: { // E minor, driving arcade fight theme with an arp breakdown
    bpm: 160, lead: "square", leadVol: 0.065, arp: 0.022,
    chords: chords("Em Em C D Em Em C B Am Am Em Em C D B B Em C D B Em C D B"),
    melody: line(`E5:2 -:1 E5:1 G5:2 E5:2 B5:3 A5:1 G5:2 F#5:2 | E5:2 D5:2 E5:4 -:2 B4:2 D5:2 E5:2 | G5:2 -:1 G5:1 A5:2 G5:2 E5:3 G5:1 C6:4 | B5:2 A5:2 F#5:2 D5:2 A5:4 F#5:4
      E5:2 -:1 E5:1 G5:2 E5:2 B5:3 A5:1 G5:2 B5:2 | E6:4 D6:2 B5:2 G5:4 E5:4 | C6:2 B5:2 A5:2 G5:2 E5:2 G5:2 C6:4 | B5:4 D#6:4 F#6:4 B5:4
      A5:3 C6:1 E6:4 D6:2 C6:2 B5:2 A5:2 | E5:2 A5:2 C6:4 B5:4 A5:4 | G5:3 B5:1 E6:4 D6:2 B5:2 G5:2 B5:2 | E6:8 B5:4 G5:4
      C6:2 E6:2 G6:4 E6:2 C6:2 G5:4 | D6:2 F#6:2 A6:4 F#6:2 D6:2 A5:4 | B5:2 D#6:2 F#6:4 D#6:2 B5:2 F#5:4 | B5:4 -:4 B4:2 D#5:2 F#5:2 A5:2
      -:128`),
    drums: { k: "x...x...x...x.x.", s: "....x.......x...", h: "x.x.x.x.x.x.x.x.", b: "..x...x...x...x." },
    bass: "x.xxx.xxx.xxx.xx",
    leadBars: 16, // after this the lead rests and the arp steps forward
  },
};
for (const t of Object.values(TRACKS)) {
  t.steps = Math.max(t.chords.length * 16, t.melody.steps) * (t.passes || 1);
  t.loopSeconds = t.steps * 60 / t.bpm / 4;
}

function step(c, out, t, i, time) {
  const spb = 60 / t.bpm / 4, s = i % 16, bar = Math.floor(i / 16) % t.chords.length;
  const ch = t.chords[bar], pass = Math.floor(i / (t.chords.length * 16));
  const d = t.drums;
  if (d.k[s] === "x") kick(c, out, time);
  if (d.s[s] === "x") snare(c, out, time);
  if (d.h[s] === "x") hat(c, out, time, s % 4 === 0 ? 0.07 : 0.045);
  if (d.b[s] === "x") sleigh(c, out, time, s % 8 === 0 ? 0.1 : 0.07);
  if (t.bass[s] === "x") {
    const up = s % 4 === 2; // octave pops on the off-beats
    osc(c, out, time, hz(36 + ch.root + (up ? 12 : 0)), spb * (up ? 0.9 : 1.8), "triangle", 0.32, 0, 0.004, 0.6);
    osc(c, out, time, hz(36 + ch.root + (up ? 12 : 0)), spb * 0.7, "square", 0.035);
  }
  const breakdown = t.leadBars && bar >= t.leadBars;
  if (t.arp) {
    const tone = [...ch.tri, 12][s % 4];
    osc(c, out, time, hz(60 + ch.root + tone + (breakdown && s >= 8 ? 12 : 0)), spb * 0.8, "square", breakdown ? t.arp * 2 : t.arp);
  }
  const n = t.melody.notes.get(i % (t.melody.steps || 1));
  if (n && !breakdown) {
    const m = n.m + (t.octaveUpOnRepeat && pass % 2 ? 12 : 0), dur = n.len * spb;
    osc(c, out, time, hz(m), dur * 0.95, t.lead, t.leadVol, 0, 0.006, 0.55);
    osc(c, out, time + spb * 3, hz(m), Math.min(dur, spb * 3), t.lead, t.leadVol * 0.25, 0, 0.006); // slap echo
  }
}

// ------------------------------------------------------------------ sequencer
const AHEAD = 0.3, PUMP_MS = 60;
let wanted = null; // track the screen asked for; starts once audio is live
let seq = null;    // { name, i, next, timer }
function pump() {
  if (!seq || !live()) return;
  const t = TRACKS[seq.name], spb = 60 / t.bpm / 4, out = musicOut();
  if (seq.next < ac.currentTime - 0.1) seq.next = ac.currentTime + 0.05; // tab was asleep: don't burst
  while (seq.next < ac.currentTime + AHEAD) {
    step(ac, out, t, seq.i, seq.next);
    seq.i = (seq.i + 1) % t.steps; seq.next += spb;
  }
}
const liveHooks = new Set();
/** File music (stageMusic.js) retries playback whenever the context is running. */
export function onAudioLive(fn) { liveHooks.add(fn); }
function notifyLive() { if (ac?.state === "running") for (const fn of liveHooks) { try { fn(); } catch {} } }

function startWanted() {
  notifyLive();
  if (!wanted || !live() || seq?.name === wanted) return;
  halt();
  seq = { name: wanted, i: 0, next: ac.currentTime + 0.08, timer: setInterval(pump, PUMP_MS) };
  pump();
}
function halt() { if (seq) clearInterval(seq.timer); seq = null; }

/** Ask for a loop ("title", "select", "fight"). It starts after the first gesture. */
export function playMusic(name, { synth = false } = {}) {
  if (!Object.hasOwn(TRACKS, name) || deviceSilent) return;
  // synth:true = the file-music fallback asking for the old synthesized loop; it must not be routed back to the file track.
  if (!synth && (name === "title" || name === "select") && menuTrackHook) {
    wanted = null; halt();
    if (globalThis.window?.ShieldBridge) openAndResume();
    menuTrackHook();
    return;
  }
  if (wanted === name && seq?.name === name) return;
  wanted = name;
  if (globalThis.window?.ShieldBridge) openAndResume();
  startWanted();
}
/** Stop only the synthesized sequencer (used by the file-music fallback, which must not stop itself). */
export function stopSynthMusic() { wanted = null; halt(); }
export function stopMusic() { wanted = null; halt(); for (const fn of stopHooks) { try { fn(); } catch {} } }
const stopHooks = new Set();
/** File music registers here so stopMusic() and the KO/win/VS/game-over stingers stop it too. */
export function onMusicStop(fn) { stopHooks.add(fn); }

// Hooks for streamed file music (stageMusic.js): same music bus, context and mute state.
export const musicBus = () => (ac ? musicOut() : null);
export const audioContext = () => ac;
export const audioIsLive = () => live();
export const isDeviceSilent = () => deviceSilent;
/** Shield WebView: open/resume the context the same way playMusic does. */
export function wakeAudio() { if (!deviceSilent && globalThis.window?.ShieldBridge) return openAndResume(); }
let menuTrackHook = null;
/** Route "title"/"select" to the Silent Night menu file (stageMusic.js). */
export function setMenuTrackHook(fn) { menuTrackHook = fn; }

// ------------------------------------------------------------------ mute
export const isMuted = () => muted;
export function setMuted(on) {
  muted = !!on;
  try { globalThis.localStorage?.setItem(MUTE_KEY, muted ? "1" : "0"); } catch {}
  if (bus) bus.master.gain.value = muted ? 0 : LEVEL.master;
  if (muted) halt(); else startWanted();
  for (const fn of muteListeners) fn(muted);
}
export function onMuteChange(fn) { muteListeners.add(fn); }
export const toggleMuted = () => setMuted(!muted);

const ICON_ON = '<svg viewBox="0 0 16 16" width="18" height="18" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="M2 6h3l4-3v10L5 10H2z"/><path fill="currentColor" d="M11 5h1v6h-1zM13 3h1v10h-1z"/></svg>';
const ICON_OFF = '<svg viewBox="0 0 16 16" width="18" height="18" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="M2 6h3l4-3v10L5 10H2z"/><path fill="currentColor" d="M11 6h1v1h-1zM12 7h1v1h-1zM13 8h1v1h-1zM14 9h1v1h-1zM14 6h1v1h-1zM13 7h1v1h-1zM12 8h1v1h-1zM11 9h1v1h-1z"/></svg>';
let keyBound = false;
/** Hide the speaker during fights so it never covers the HUD (M still works). */
export function showMuteToggle(on) { const b = globalThis.document?.querySelector(".jb-mute"); if (b) b.style.visibility = on ? "" : "hidden"; }
/** A small speaker toggle (and the M key) for the TV/host and 1P screens. */
export function mountMuteToggle(parent = document.body) {
  if (deviceSilent || document.querySelector(".jb-mute")) return;
  const b = document.createElement("button");
  b.type = "button"; b.className = "jb-mute";
  const big = globalThis.matchMedia?.("(pointer: coarse)").matches ? 44 : 34;   // polish 2p: a thumb-size target on phones
  b.style.cssText = "position:fixed;left:10px;bottom:10px;z-index:9999;width:" + big + "px;height:" + big + "px;display:grid;place-items:center;padding:0;border:2px solid #fff6;border-radius:6px;background:#0b1530cc;color:#fff;cursor:pointer;opacity:.75";
  const paint = () => { b.innerHTML = muted ? ICON_OFF : ICON_ON; b.setAttribute("aria-pressed", String(muted)); b.setAttribute("aria-label", muted ? "Sound off (M)" : "Sound on (M)"); b.title = b.getAttribute("aria-label"); };
  b.addEventListener("click", (e) => { e.stopPropagation(); unlockAudio(e); toggleMuted(); });
  muteListeners.add(paint); paint();
  parent.appendChild(b);
  if (!keyBound) {
    keyBound = true;
    addEventListener("keydown", (e) => {
      if ((e.key !== "m" && e.key !== "M") || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || "") || e.target?.isContentEditable) return;
      unlockAudio(e); toggleMuted();
    }, true);
  }
}

// ------------------------------------------------------------------ SFX
function tone(freq, dur, type = "square", vol = 0.12, slide = 0, delay = 0, attack = 0) {
  if (!live()) return;
  osc(ac, sfxOut(), ac.currentTime + delay, freq, dur, type, vol, slide, attack);
}
function noise(dur, vol = 0.2, freq = 900, type = "lowpass", freqTo = 0, delay = 0, q = 0.8) {
  if (!live()) return;
  hiss(ac, sfxOut(), ac.currentTime + delay, dur, vol, type, freq, freqTo, q);
}
// Generously below combat volume. A rapid run of remote cursor movements
// should read as a single tap, not a noisy sequence on the TV.
const MENU_NOTES = {
  tap:     [[587, 0.045, 0.033, 0]],
  focus:   [[784, 0.043, 0.035, 0]],
  confirm: [[659, 0.054, 0.04, 0], [988, 0.083, 0.038, 0.052]],
  back:    [[587, 0.064, 0.035, 0], [440, 0.07, 0.024, 0.039]],
};
let previousMenuTime = -Infinity;
let previousMenuKind = "";
let lastLocalRequest = 0;

/** Pass a native event for local input; omit it for a live remote menu action. */
export function playMenuSound(kind, event) {
  if (!Object.hasOwn(MENU_NOTES, kind) || deviceSilent) return;
  const local = event !== undefined;
  if (local && (!event?.isTrusted || !GESTURES.has(event.type) || event.repeat)) return;

  function play() {
    if (!live() || globalThis.document?.hidden) return;
    const now = performance.now();
    const elapsed = now - previousMenuTime;
    if (elapsed < 22 || (kind === previousMenuKind && elapsed < (kind === "focus" ? 95 : 65))) return;
    previousMenuTime = now;
    previousMenuKind = kind;
    for (const [note, duration, volume, delay] of MENU_NOTES[kind]) {
      tone(note, duration, "triangle", volume, 0, delay, 0.005);
    }
  }

  if (local) {
    const request = ++lastLocalRequest, began = performance.now();
    const ready = unlockAudio(event);
    if (ac?.state === "running") play();
    // Play the first gesture after a successful resume, but don't let a
    // browser play deferred navigation noises when the menu is long gone.
    else ready?.then(() => {
      if (request === lastLocalRequest && performance.now() - began < 235) play();
    });
  } else play(); // socket traffic cannot wake/resume a context
}

// For cues on the very first gesture: play right after the context resumes.
const soon = (fn) => (...a) => { if (live()) fn(...a); else resumeAudio?.then(() => { if (live()) fn(...a); }); };
const stinger = (fn) => (...a) => { if (live()) { stopMusic(); fn(...a); } };
let lastCombo = 0;
export const sfx = {
  whoosh() { noise(0.13, 0.07, 700, "bandpass", 3200, 0, 1.2); },
  /** heavy = big hit; dmg separates a jab from a kick. */
  hit(heavy, dmg = 0) {
    if (heavy) {
      noise(0.26, 0.36, 900, "lowpass", 200); noise(0.05, 0.2, 3000, "highpass");
      tone(110, 0.24, "sine", 0.32, -75); tone(150, 0.14, "square", 0.08, -100);
    } else if (dmg >= 6) {
      noise(0.13, 0.27, 1600, "lowpass", 500); tone(190, 0.1, "square", 0.08, -110); tone(90, 0.1, "sine", 0.18, -40);
    } else {
      noise(0.07, 0.2, 2600, "lowpass", 900); tone(280, 0.06, "square", 0.06, -140);
    }
  },
  block() { noise(0.06, 0.16, 2400, "bandpass", 0, 0, 3); tone(620, 0.05, "square", 0.05, -200); },
  combo(n) {
    const now = performance.now(); if (now - lastCombo < 40) return; lastCombo = now;
    tone(880 * 2 ** (Math.min(n, 12) / 12), 0.05, "square", 0.045, 0, 0, 0.003);
  },
  specialReady() { [1568, 1976, 2349, 3136].forEach((f, i) => tone(f, 0.12, "sine", 0.06, 0, i * 0.05)); noise(0.2, 0.05, 9000, "bandpass", 0, 0.05, 2); },
  timer(urgent) { tone(urgent ? 1320 : 990, 0.06, "square", 0.05); if (urgent) tone(1320, 0.06, "square", 0.04, 0, 0.09); },
  round() { tone(196, 0.18, "square", 0.08, -60); noise(0.15, 0.08, 5000, "bandpass", 0, 0, 1); tone(784, 0.25, "triangle", 0.08, 0, 0.05); },
  /** FIGHT! */
  bell() {
    noise(0.45, 0.2, 6000, "lowpass", 1500); tone(70, 0.3, "sine", 0.35, -30);
    for (const f of [392, 587, 784]) tone(f, 0.32, "square", 0.045, 0, 0.02);
    tone(1568, 0.5, "sine", 0.08, 0, 0.02);
  },
  /** special move: original rising sparkle with sleigh bells */
  jingle() { [988, 1319, 1568, 1976, 2637].forEach((f, i) => tone(f, 0.12, "triangle", 0.08, 0, i * 0.045)); noise(0.35, 0.09, 9500, "bandpass", 0, 0, 2.5); },
  /** Grandma KB's Power Chord: a big acoustic strum (a fast arpeggio of plucks) */
  strum() { [196, 247, 294, 392, 494, 587].forEach((f, i) => tone(f, 0.45, "triangle", 0.07, 0, i * 0.028)); noise(0.08, 0.06, 3200, "bandpass", 0, 0, 1.5); },
  /** a guitar string snapping: a cartoon BOING */
  boing() { tone(140, 0.5, "sine", 0.22, 380); tone(280, 0.45, "triangle", 0.1, 700, 0.02); noise(0.06, 0.1, 5000, "highpass"); },
  /** Grandpa's Special Delivery: the hauler's reversing beep, his two-finger whistle, and the car's silly horn */
  beep() { tone(1000, 0.11, "square", 0.06); },
  whistle() { tone(1800, 0.5, "sine", 0.1, 900, 0, 0.02); tone(1830, 0.5, "sine", 0.05, 900, 0.01); },
  honk() { tone(311, 0.3, "sawtooth", 0.08); tone(392, 0.3, "sawtooth", 0.07, -40, 0.01); tone(311, 0.22, "sawtooth", 0.08, 40, 0.36); },
  /** Yuriy's Mission-Critical Prompt: a keyboard clack */
  clack() { noise(0.025, 0.07, 4200, "highpass"); tone(1500 + Math.random() * 500, 0.02, "square", 0.025); },
  jump() { tone(300, 0.12, "square", 0.05, 300); },
  lock: soon(() => { tone(523, 0.07, "square", 0.06); tone(1046, 0.12, "square", 0.05, 0, 0.05); noise(0.05, 0.08, 4000, "highpass"); }),
  coin: soon(() => { [1175, 1568, 2093].forEach((f, i) => tone(f, i === 2 ? 0.28 : 0.06, "square", 0.05, 0, i * 0.06)); noise(0.25, 0.06, 9500, "bandpass", 0, 0.1, 2.5); }),
  /** stingers: stop the loop, then play */
  vs: stinger(() => {
    tone(55, 0.5, "sine", 0.4, -15); noise(0.6, 0.18, 5000, "lowpass", 600);
    for (const [f, d] of [[82, 0], [123, 0], [165, 0], [165, 0.22], [247, 0.22], [330, 0.22]]) tone(f, 0.5, "square", 0.05, f * 0.06, d);
  }),
  ko: stinger(() => {
    noise(0.7, 0.22, 4000, "lowpass", 300); tone(60, 0.5, "sine", 0.4, -25);
    [659, 494, 330, 165].forEach((f, i) => tone(f, i === 3 ? 0.6 : 0.2, "square", 0.06, i === 3 ? -60 : 0, 0.12 + i * 0.16));
  }),
  win: stinger(() => {
    [[392, 0], [523, 0.12], [659, 0.24], [784, 0.36], [659, 0.54], [784, 0.66]].forEach(([f, d]) => tone(f, 0.16, "square", 0.06, 0, d));
    for (const f of [523, 659, 784, 1046]) tone(f, 0.9, "square", 0.04, 0, 0.84);
    noise(0.8, 0.08, 9500, "bandpass", 0, 0.84, 2.5); tone(65, 0.4, "sine", 0.3, -20, 0.84);
  }),
  gameOver: stinger(() => {
    [[440, 0], [349, 0.3], [294, 0.6]].forEach(([f, d]) => tone(f, 0.28, "triangle", 0.12, 0, d));
    tone(277, 1.2, "square", 0.05, -40, 0.9); tone(110, 1.2, "triangle", 0.2, -20, 0.9);
  }),
};

// ------------------------------------------------------------------ preview
/** Render a loop offline (for audits); returns an AudioBuffer. Browser only. */
export async function renderMusic(name, seconds = 0, sampleRate = 44100) {
  const t = TRACKS[name], len = seconds || t.loopSeconds;
  const c = new OfflineAudioContext(2, Math.ceil((len + 0.5) * sampleRate), sampleRate);
  const out = mix(c).music;
  const spb = 60 / t.bpm / 4;
  for (let i = 0, time = 0.05; time < len; i++, time += spb) step(c, out, t, i % t.steps, time);
  return c.startRendering();
}
export const MUSIC = Object.fromEntries(Object.entries(TRACKS).map(([k, t]) => [k, { bpm: t.bpm, seconds: t.loopSeconds }]));
