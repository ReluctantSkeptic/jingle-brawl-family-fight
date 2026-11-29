let ac = null;
export function unlockAudio() {
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); } catch { ac = null; }
}
function tone(freq, dur, type = "square", vol = 0.12, slide = 0, delay = 0) {
  if (!ac) return;
  const t0 = ac.currentTime + delay;
  const o = ac.createOscillator(); const g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ac.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noise(dur, vol = 0.2, freq = 900) {
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur); const buf = ac.createBuffer(1, len, ac.sampleRate); const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buf; const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = freq;
  const g = ac.createGain(); g.gain.value = vol; src.connect(f).connect(g).connect(ac.destination); src.start();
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
