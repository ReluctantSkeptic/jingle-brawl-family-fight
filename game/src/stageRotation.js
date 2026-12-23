// Festive stage rotation shared by menus and matches.
// Order: Fireside Den -> Holiday House -> Winter Village -> ...
import { STAGES } from "./stages.js";
import { pixelBackdrop } from "./pixelkit.js";

export const STAGE_ROTATION = ["fireside", "holiday-house", "village"]
  .map((id) => STAGES.findIndex((s) => s.id === id))
  .filter((i) => i >= 0);

// Bundled stills (work offline in the Shield APK). Holiday House is a native .hpx scene,
// so its menu still is a rendered frame saved as holiday-house-still.webp.
export const MENU_BACKDROPS = STAGE_ROTATION.map((i) => {
  const s = STAGES[i];
  return s.id === "holiday-house" ? "/img/stages/holiday-house-still.webp" : s.url;
});

const POS_KEY = "jb.stageRot.pos";
export function rotationStage(n) {
  return STAGE_ROTATION[((n % STAGE_ROTATION.length) + STAGE_ROTATION.length) % STAGE_ROTATION.length];
}

// Continuous rotation across page loads: each new tournament / arcade visit starts where the last one left off.
export function takeRotationStart(storage = globalThis.sessionStorage) {
  let n = 0;
  try { n = Number(storage?.getItem(POS_KEY)) || 0; } catch {}
  return ((n % STAGE_ROTATION.length) + STAGE_ROTATION.length) % STAGE_ROTATION.length;
}
export function saveRotationPos(n, storage = globalThis.sessionStorage) {
  try { storage?.setItem(POS_KEY, String(((n % STAGE_ROTATION.length) + STAGE_ROTATION.length) % STAGE_ROTATION.length)); } catch {}
}

// Crossfading menu backdrop: cycles the 3 festive stage stills every ~13 s with the same
// posterized, darkened pixel treatment as the old static backdrop.
export function rotatingBackdrop(canvas, { dark = 0.42, every = 13000, fade = 1600 } = {}) {
  if (!canvas) return null;
  const start = takeRotationStart();
  pixelBackdrop(canvas, MENU_BACKDROPS[start], { dark });
  canvas.dataset.backdrop = STAGES[rotationStage(start)].id;
  const next = canvas.cloneNode(false);
  next.removeAttribute("data-backdrop");
  next.classList.add("is-backdrop-next");
  next.style.opacity = "0";
  next.style.transition = `opacity ${fade}ms ease-in-out`;
  next.style.pointerEvents = "none";
  canvas.after(next);
  let i = start, busy = false;
  const advance = () => {
    if (busy || document.hidden) return;
    busy = true;
    const j = (i + 1) % MENU_BACKDROPS.length;
    pixelBackdrop(next, MENU_BACKDROPS[j], { dark });
    // wait a frame so the new pixels are painted before fading in
    requestAnimationFrame(() => requestAnimationFrame(() => { next.style.opacity = "1"; }));
    setTimeout(() => {
      pixelBackdrop(canvas, MENU_BACKDROPS[j], { dark });
      canvas.dataset.backdrop = STAGES[rotationStage(j)].id;
      next.style.transition = "none";
      next.style.opacity = "0";
      void next.offsetWidth;
      next.style.transition = `opacity ${fade}ms ease-in-out`;
      i = j;
      busy = false;
    }, fade + 80);
  };
  const timer = setInterval(advance, every);
  return { advance, stop: () => clearInterval(timer), get index() { return i; } };
}
