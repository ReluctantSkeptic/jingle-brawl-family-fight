let ac = null;
let resumeAudio = null;
const GESTURES = new Set(["click", "pointerdown", "pointerup", "keydown"]);

/** Call with the native trusted gesture. Network traffic never opens a context. */
export function unlockAudio(event) {
  if (!event?.isTrusted || !GESTURES.has(event.type) || event.repeat) return;
  try {
    if (!ac || ac.state === "closed") {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      ac = new Audio();
      resumeAudio = null;
    }
    if (ac.state === "running") return;
    if (!resumeAudio) {
      resumeAudio = Promise.resolve(ac.resume()).catch(() => {})
        .finally(() => { resumeAudio = null; });
    }
    return resumeAudio;
  } catch { /* Audio is optional, including on browsers that block playback. */ }
}
function tone(freq, dur, type = "square", vol = 0.12, slide = 0, delay = 0, attack = 0) {
  if (ac?.state !== "running") return;
  const t0 = ac.currentTime + delay;
  const o = ac.createOscillator(); const g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(attack ? 0.0001 : vol, t0);
  if (attack) g.gain.linearRampToValueAtTime(vol, t0 + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(dur, vol = 0.2, freq = 900) {
  if (ac?.state !== "running") return;
  const len = Math.floor(ac.sampleRate * dur); const buf = ac.createBuffer(1, len, ac.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buf; const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = freq;
  const g = ac.createGain(); g.gain.value = vol; src.connect(f).connect(g).connect(ac.destination); src.start();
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
  if (!Object.hasOwn(MENU_NOTES, kind)) return;
  const local = event !== undefined;
  if (local && (!event?.isTrusted || !GESTURES.has(event.type) || event.repeat)) return;

  function play() {
    if (ac?.state !== "running" || globalThis.document?.hidden) return;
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

export const sfx = {
  whoosh() { noise(0.12, 0.08, 2500); },
  hit(heavy) { noise(heavy ? 0.22 : 0.1, heavy ? 0.35 : 0.22, heavy ? 600 : 1200); tone(heavy ? 120 : 200, 0.12, "square", 0.08, -80); },
  ko() { tone(440, 0.18, "triangle", 0.15); tone(330, 0.18, "triangle", 0.15, 0, 0.18); tone(220, 0.4, "triangle", 0.15, -100, 0.36); },
  jingle() { [1318, 1318, 1318, 1568, 1046, 1174, 1318].forEach((f, i) => tone(f, 0.12, "triangle", 0.1, 0, i * 0.08)); },
  jump() { tone(300, 0.12, "square", 0.05, 300); },
  win() { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => tone(f, 0.2, "triangle", 0.13, 0, i * 0.14)); },
  bell() { tone(1568, 0.5, "sine", 0.12); tone(2093, 0.4, "sine", 0.06, 0, 0.02); },
};
