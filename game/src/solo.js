// ARCADE: title -> select -> VS -> best of 3 -> next CPU (5-fighter ladder)
// or continue -> ending card. With a second local player (keyboard and/or gamepads,
// see gamepad.js) or any added CPU, select becomes a local versus lobby: up to 4
// fighters, each human or CPU picks Team Candy Cane or Team Evergreen, a match needs
// a fighter on each team. One person alone, no CPU added, is still the CPU ladder. Runs fully client side; uses the shared engine.
// The whole front end sits on the fixed arcade board (pixelkit.js): 960x540,
// or 540x960 on portrait phones, scaled as one piece.
import { directionInput } from "./directionInput.js";
import { BY_ID, FAMILIES, FAMILY_ROSTERS } from "./roster.js";
import { STAGES, DEFAULT_STAGE } from "./stages.js";
import { portraitUrl } from "./hatch.js";
import { SpritePreview } from "./spritePreview.js";
import { mountBoard, wipe, PixelSnow, PixelRays, pixelBackdrop, prompts, glyph, motionOK, UI, fontsReady, preloadUi, fitCanvas, onBoardScale } from "./pixelkit.js";
import { mountHolidayMenuFx } from "./holidayMenuFx.js";
import { ArcadeHud } from "./arcadeHud.js";
import { makeCpu } from "./cpu.js";
import { PadTracker, Seats, FIGHT_BUTTONS, PAD_LEGEND, BTN, padSource, isPad, buildLineup, teamsReady, TEAM_SHORT, PORT_COLORS, menuButtonLetters, isShoulderKey } from "./gamepad.js";
import { onShieldPad, setRemoteBackHandler, shieldOwnsStart } from "./shieldPad.js";
import { isShieldApp, watchInputHintMode, resolvePadLabel } from "./inputHint.js";
import { createInputGate, stepGrid, NAV_KEYS, CONFIRM_KEYS, BACK_KEYS, padEchoHeld, isPadKey } from "./consoleNav.js";
import { createMenuStack } from "./menuEngine.js";
import { TEAMS } from "./roster.js";
import { playMusic, stopMusic, playMenuSound, sfx, mountMuteToggle, showMuteToggle, unlockAudioFromGamepad } from "./audio.js";
import { preloadStageMusic, pauseStageMusic, resumeStageMusic } from "./stageMusic.js";
import { recordMatchResult } from "./tournament.js";
import { rotatingBackdrop } from "./stageRotation.js";


const KEYS = { ArrowLeft: 'l', ArrowRight: 'r', ArrowDown: 'd', ArrowUp: 'jump', ' ': 'jump', a: 'lp', s: 'hp', z: 'lk', x: 'hk', c: 'sp' };   // t215u: hold down = crouch
const STEP = 1 / 60;
const LADDER = 5, WINS = 2, CONTINUE_FROM = 9, SELECT_TIME = 99;
const attacks = new Set(['lp', 'hp', 'lk', 'hk', 'sp']);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Every fighter the multiplayer fight can render, once, in party order.
export const SOLO_ROSTER = [...new Set([...FAMILY_ROSTERS.stasyuk, ...FAMILY_ROSTERS.kibitskiy])].map((id) => BY_ID[id]).filter(Boolean);
const dupes = new Set(SOLO_ROSTER.map((c) => c.name).filter((n, i, a) => a.indexOf(n) !== i));
const familyOf = (c) => c.families.length > 1 ? "Both families" : FAMILIES[c.families[0]]?.short + " family";
const subtitle = (c) => (c.title && c.title !== "Coming Soon" ? c.title : familyOf(c));
const tagFor = (c) => dupes.has(c.name) ? (FAMILIES[c.families[0]]?.short || "") : "";
const famClass = (c) => c.families.length > 1 ? "is-both" : c.families[0] === "kibitskiy" ? "is-kb" : "is-st";

// CPU brain: weighted moods (rush, poke, retreat, camp, block), see cpu.js (t195u).

async function loadSheet(root) {
  let attempt = 0;
  for (;;) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    const n = attempt++;
    link.href = '/solo.css' + (n ? '?retry=' + n : '');
    const ok = new Promise((resolve) => {
      let timer;
      const done = (v) => { clearTimeout(timer); resolve(v); };
      link.onload = () => done(true); link.onerror = () => done(false);
      timer = setTimeout(() => done(false), 8000);
    });
    document.head.append(link);
    if (await ok) return;
    link.remove();
    root.innerHTML = '<main style="padding:1rem;color:#fff"><p>Could not load the 1P screen.</p><button type="button">Retry</button> <a href="/" style="color:#ffd24a">Home</a></main>';
    await new Promise((r) => root.querySelector('button').addEventListener('click', r, { once: true }));
    root.replaceChildren();
  }
}

function tile(c, i) {
  const tag = tagFor(c);
  return `<button type="button" class="sel-tile ${famClass(c)}${c.art === "placeholder" ? " is-soon" : ""}" data-id="${c.id}" data-i="${i}" role="option" aria-selected="false" aria-label="${esc(c.name)}${tag ? " (" + esc(tag) + ")" : ""}">
    <img src="${portraitUrl(c.id)}" alt="" draggable="false" decoding="async" loading="${i < 12 ? "eager" : "lazy"}">${tag ? `<em>${esc(tag.slice(0, 2).toUpperCase())}</em>` : ""}
  </button>`;
}
const img = (name, cls = "", alt = "") => `<img class="${cls}" src="${UI}${name}.png" alt="${alt}" draggable="false">`;
const padBtn = (control, row, label, aria, cls = "") => `<button type="button" data-control="${control}" class="pad-b ${cls}" style="--row:${row}"${aria ? ` aria-label="${aria}"` : ""}><b>${label}</b></button>`;
const faceBtn = (pos) => { const lbl = resolvePadLabel(pos); return `<i class="xb xb-${lbl.toLowerCase()}" data-pad-face="${pos}">${lbl}</i>`; };

const ARCADE_MAX = 2; // Arcade: P1 vs CPU, or P1 vs P2
export async function mountSolo({ Game, loadFighter, unlockAudio = () => {} }) {
  const root = document.getElementById('app');
  document.body.className = 'page-solo';
  await loadSheet(root);
  const coarse = matchMedia('(pointer: coarse)').matches;
  root.innerHTML = `<div class="px-stage arc-stage">
  <main class="px-board arc" data-screen="title" data-touch="${coarse ? 1 : 0}">
    <div class="arc-bg" aria-hidden="true"><canvas class="arc-backdrop"></canvas><i class="arc-tint"></i></div>
    <canvas class="arc-snow" aria-hidden="true"></canvas>

    <section class="arc-screen arc-title" aria-label="Arcade mode">
      <canvas class="arc-rays" aria-hidden="true"></canvas>
      <canvas class="arc-tspr arc-tspr-l" aria-hidden="true"></canvas><canvas class="arc-tspr arc-tspr-r" aria-hidden="true"></canvas>
      <h1 class="arc-logo" aria-label="Jingle Brawl Arcade Mode">${img("logo", "arc-logo-img")}<span class="arc-mode" aria-hidden="true">ARCADE MODE</span></h1>
      <button type="button" class="arc-press" data-act="start"><span class="px-blink">${coarse ? "TAP TO START" : "PRESS START"}</span></button>
      <p class="arc-padhint" aria-label="1 player versus CPU, or 2 players: press the confirm button on a controller to join">1P VS CPU · OR 2 PLAYERS · PRESS ${glyph("OK", "pad")} TO JOIN</p>
      <p class="px-prompts title-hints" data-solo-hints="title" aria-hidden="true"></p>
      <a class="arc-home px-plate" href="/#menu"><b>◀</b> MENU</a>
      <p class="arc-copy" aria-hidden="true">©2026 STASYUK FAMILY</p>
    </section>

    <section class="arc-screen arc-select" aria-labelledby="sel-h">
      <i class="sel-bg px-stripes" aria-hidden="true"></i>
      <header class="sel-head">
        <a class="arc-home px-plate" href="/#menu" data-act="back"><b>◀</b> BACK</a>
        <h2 id="sel-h" class="px-title" data-t="Select your fighter"><span>Select your fighter</span></h2>
        <div class="sel-timer px-frame" aria-hidden="true"><b class="px-jy">99</b></div>
      </header>
      <div class="sel-p sel-p1">
        <span class="sel-badge">1P</span>
        <i class="sel-floor" aria-hidden="true"></i>
        <canvas class="sel-big" aria-hidden="true"></canvas>
        <div class="sel-plate"><b class="sel-name px-jy"></b><span class="sel-title"></span><span class="sel-special"><i>SP</i><em></em></span></div>
      </div>
      <div class="sel-p sel-cpu">
        <span class="sel-badge">CPU</span>
        <i class="sel-floor" aria-hidden="true"></i>
        <canvas class="sel-big" aria-hidden="true"></canvas>
        <div class="sel-mystery" aria-hidden="true">?</div>
        <div class="sel-plate"><b class="sel-name px-jy">CPU</b><span class="sel-title">5 rivals await</span></div>
      </div>
      <div class="sel-grid" role="listbox" aria-label="Fighters">${SOLO_ROSTER.map(tile).join("")}<button type="button" class="sel-tile sel-random" data-id="random" role="option" aria-label="Random fighter"><span aria-hidden="true">?</span></button></div>
      <button type="button" class="sel-stage" data-act="stage" aria-label="Change stage"><i>STAGE ◀▶</i><b class="px-jy">${esc(STAGES[DEFAULT_STAGE].label)}</b></button>
      <button type="button" class="sel-go px-plate is-red" data-act="confirm" aria-label="Fight!"><b class="px-jy">FIGHT!</b></button>
      <p class="px-prompts sel-hints" data-solo-hints="select" aria-hidden="true"></p>
      <ol class="sel-join" aria-label="Players" aria-live="polite">${Array.from({ length: ARCADE_MAX }, (_, i) => `<li class="sel-seat" data-seat="${i}"><i>${i + 1}P</i><b></b><em></em><span></span></li>`).join("")}</ol>
      <i class="sel-lock" aria-hidden="true"></i>
    </section>

    <section class="arc-screen arc-vs" aria-live="polite" aria-label="Versus">
      <div class="vs-half vs-hl" aria-hidden="true"><i class="vs-lines"></i></div>
      <div class="vs-half vs-hr" aria-hidden="true"><i class="vs-lines"></i></div>
      <i class="vs-seam" aria-hidden="true"></i>
      <p class="vs-stage"></p>
      <div class="vs-side vs-l"><img class="vs-face" alt="" draggable="false"><canvas aria-hidden="true"></canvas><div class="vs-name"><b class="px-jy"></b><span></span></div></div>
      <div class="vs-side vs-r"><img class="vs-face" alt="" draggable="false"><canvas aria-hidden="true"></canvas><div class="vs-name"><b class="px-jy"></b><span></span></div></div>
      <div class="vs-mark" aria-hidden="true">${img("vs")}</div>
      <ol class="vs-ladder" aria-label="Ladder"></ol>
    </section>

    <section class="arc-fight" aria-label="Fight">
      <div class="arc-view">
        <canvas class="arc-arena" width="1920" height="1080" aria-label="Jingle Brawl arena"></canvas>
      </div>
      <canvas class="arc-hudcv" aria-hidden="true"></canvas>
      <div class="arc-hud px-sr" aria-hidden="true">
        <div class="hud-side" data-side="p1"><b class="hud-name"></b></div>
        <div class="hud-mid"><b class="hud-time">99</b><span class="hud-round">Round 1</span></div>
        <div class="hud-side" data-side="cpu"><b class="hud-name"></b></div>
      </div>
      <div class="arc-callouts px-sr" aria-live="assertive"></div>
      <button type="button" class="arc-pausebtn" data-act="pause" aria-label="Pause"><i></i><i></i></button>
      <div class="arc-pad" aria-label="Game controls">
        <div class="pad-face" aria-hidden="true">${img("logo", "pad-logo")}<i class="pad-grill"></i><i class="pad-grill"></i></div>
        <div class="pad-move">
          ${padBtn("l", 5, "◀", "Move left", "pad-l")}
          ${padBtn("jump", 5, "▲", "Jump", "pad-j")}
          ${padBtn("r", 5, "▶", "Move right", "pad-r")}
          ${padBtn("d", 5, "▼", "Crouch", "pad-d")}
        </div>
        <div class="pad-hit">
          ${padBtn("lp", 1, "JAB", "", "pad-lp")}
          ${padBtn("hp", 0, "BIG P", "Big punch", "pad-hp")}
          ${padBtn("lk", 3, "KICK", "", "pad-lk")}
          ${padBtn("hk", 2, "BIG K", "Big kick", "pad-hk")}
          <button type="button" data-control="sp" class="pad-b pad-sp" style="--row:4" aria-label="Special"><i class="pad-ring"></i><b>SP</b></button>
        </div>
      </div>
      <i class="arc-flash" aria-hidden="true"></i>
    </section>

    <section class="arc-screen arc-cont" aria-labelledby="cont-h">
      <i class="cont-vig" aria-hidden="true"></i>
      <canvas class="cont-spr" aria-hidden="true"></canvas>
      <h2 id="cont-h" class="cont-h" aria-label="Continue?">${img("w_continue")}</h2>
      <div class="cont-num" aria-hidden="true"><img class="cont-digit" alt="" draggable="false"></div>
      <b class="cont-n px-sr" aria-live="polite">9</b>
      <ol class="cont-pips" aria-hidden="true">${"<li></li>".repeat(CONTINUE_FROM + 1)}</ol>
      <div class="arc-btns cont-btns"><button type="button" class="arc-btn px-plate" data-act="yes"><b class="px-jy">YES</b></button><button type="button" class="arc-btn px-plate" data-act="no"><b class="px-jy">NO</b></button></div>
      <p class="px-prompts cont-hints" data-solo-hints="cont" aria-hidden="true"></p>
      <div class="cont-over" aria-hidden="true">${img("w_gameover")}</div>
    </section>

    <section class="arc-screen arc-results" aria-labelledby="res-h">
      <i class="res-bg px-stripes" aria-hidden="true"></i>
      <h2 id="res-h" class="res-h"><img alt="Arcade Clear!" draggable="false"><b class="res-vs px-jy"></b></h2>
      <div class="res-hero" aria-hidden="true"><i class="res-spot"></i><canvas></canvas><p class="res-who"><b class="px-jy"></b><span></span></p></div>
      <div class="res-rank" aria-label="Rank"><span>RANK</span><img alt="" draggable="false"></div>
      <dl class="res-stats"></dl>
      <div class="arc-btns res-btns"><button type="button" class="arc-btn px-plate" data-act="again"><b class="px-jy">PLAY AGAIN</b></button><button type="button" class="arc-btn px-plate" data-act="reselect"><b class="px-jy">NEW FIGHTER</b></button><a class="arc-btn px-plate" href="/#menu"><b class="px-jy">MENU</b></a></div>
      <p class="px-prompts res-hints" data-solo-hints="results" aria-hidden="true"></p>
    </section>

    <section class="arc-screen arc-pause" aria-labelledby="pause-h">
      <h2 id="pause-h" class="pause-h px-title" data-t="Paused"><span>Paused</span></h2>
      <div class="arc-btns is-col"><button type="button" class="arc-btn px-plate" data-act="resume"><b class="px-jy">RESUME</b></button><button type="button" class="arc-btn px-plate" data-act="restart"><b class="px-jy">RESTART</b></button><button type="button" class="arc-btn px-plate" data-act="reselect"><b class="px-jy">NEW FIGHTER</b></button><button type="button" class="arc-btn px-plate" data-act="quit"><b class="px-jy">QUIT</b></button></div>
      <p class="px-prompts pause-hints" data-solo-hints="pause" aria-hidden="true"></p>
    </section>
    <div class="arc-quit" data-quit hidden role="dialog" aria-modal="true" aria-labelledby="arc-quit-h">
      <div class="arc-quitbox px-frame">
        <h2 class="arc-quit-h px-jy px-ol" id="arc-quit-h">QUIT TO MENU?</h2>
        <div class="arc-quitacts"><button type="button" class="px-plate arc-qbtn" data-quit-no><b class="px-jy">NO, KEEP PLAYING</b></button><button type="button" class="px-plate arc-qbtn is-danger" data-quit-yes><b class="px-jy">YES, QUIT</b></button></div>
      </div>
    </div>
    <aside class="arc-guide arc-xbox" aria-hidden="true">
      <h3>CONTROLLER</h3>
      <ul>
        <!-- Positional tokens resolved to the printed letters of the connected pad (inputHint.js resolvePadLabel).
             SN30 Pro / Shield X-Input: Y (left) Jab, X (top) Big Punch, A (bottom) Kick, B (right) Big Kick. Real Xbox pad: X left, Y top. -->
        <li>${faceBtn("WEST")}<b>JAB</b></li>
        <li>${faceBtn("NORTH")}<b>BIG PUNCH</b></li>
        <li>${faceBtn("SOUTH")}<b>KICK</b></li>
        <li>${faceBtn("EAST")}<b>BIG KICK</b></li>
        <li><i class="xb xb-t">L1</i><i class="xb xb-t">L2</i><i class="xb xb-t">R1</i><i class="xb xb-t">R2</i><b>SPECIAL</b></li>
        <li><i class="xb xb-t">▲</i><b>JUMP</b></li>
        <li><i class="xb xb-t">▼</i><b>CROUCH</b></li>
        <li><i class="xb xb-t">L STICK</i><b>MOVE</b></li>
        <li><i class="xb xb-t">START</i><b>PAUSE</b></li>
      </ul>
    </aside>
    <aside class="arc-guide arc-legend" aria-hidden="true">
      <h3>KEYBOARD</h3>
      <ul>
        ${[["◀ ▶", "MOVE"], ["▲", "JUMP"], ["▼", "CROUCH"], ["A", "JAB"], ["S", "BIG PUNCH"], ["Z", "KICK"], ["X", "BIG KICK"], ["C", "SPECIAL"], ["P", "PAUSE"]].map(([g, t]) => `<li>${g.split(" ").map((x) => `<i class="xb xb-t">${glyph(x)}</i>`).join("")}<b>${t}</b></li>`).join("")}
      </ul>
    </aside>
    <i class="px-flashbox arc-wflash" aria-hidden="true"></i>
    <p class="arc-msg" role="status"></p>
  </main>
</div>`;

  const $ = (s) => root.querySelector(s);
  const $$ = (s) => [...root.querySelectorAll(s)];
  const arc = $('.arc'), canvas = $('.arc-arena'), callouts = $('.arc-callouts'), msg = $('.arc-msg');
  const hudCv = $('.arc-hudcv');
  // Music follows the screen; the fight loop itself starts with each round (game.js).
  const musicFor = (name) => {
    showMuteToggle(name !== 'fight');
    if (name === 'title' || name === 'select') playMusic(name);
    else if (name === 'vs') { sfx.vs(); stopMusic(); }
    else if (name === 'fight') { if (game?.phase === 'intro' || game?.phase === 'fight') resumeStageMusic(); }   // back from pause: continue the stage carol
    else if (name === 'results') { if (stats.cleared) sfx.win(); else sfx.gameOver(); stopMusic(); }
    else if (name === 'pause') pauseStageMusic();   // pause keeps the spot; resume continues it
    else stopMusic(); // continue countdown
  };
  const setScreen = (name) => {
    const was = arc.dataset.screen;
    arc.dataset.screen = name;
    if (name !== 'fight' && name !== 'pause') arc.classList.remove('is-intro');
    arc.scrollTop = arc.scrollLeft = 0;
    $('[data-act=start]')?.classList.toggle('is-selected', name === 'title');
    if (tiles) tiles.forEach((t, k) => t.classList.toggle('is-selected', name === 'select' && k === cursor));
    if (was !== name) {
      clearTimeout(toastT); msg.textContent = '';
      musicFor(name); gate.lockForScreenChange(); syncSoloMenu(name);
    }
    if (name === 'select') prefetchStage();
  };
  // audit 2026-12-15: the Holiday House (2 MB) starts downloading while the player picks, not at the VS screen, so slow phones
  // get it for the first round instead of the village fallback.
  const prefetchStage = () => setTimeout(() => { try { game.houseBackdrop.prepare(STAGES[DEFAULT_STAGE].url); } catch { /* the VS screen loads it */ } }, 1200);
  const go = (name, swap = () => {}, color) => wipe(arc, () => { swap(); setScreen(name); }, { color });
  const touchSeen = () => { if (arc.dataset.touch !== "1") arc.dataset.touch = "1"; };
  const kick = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
  addEventListener('touchstart', touchSeen, { passive: true, once: true });
  arc.addEventListener('scroll', () => { arc.scrollTop = arc.scrollLeft = 0; });

  // ------------------------------------------------------------------ board
  const snow = new PixelSnow($('.arc-snow'), { count: 60 });
  const holidayFx = mountHolidayMenuFx(arc, { isActive: () => arc.dataset.screen === 'title' || arc.dataset.screen === 'select' || arc.dataset.screen === 'results', showGarland: true, showTopHalos: false, hearthGlow: false, cameoEnabled: true, safeMarginX: 40, cameoSide: 'right', cameoX: 356, cameoSink: 4, sleighYMin: 18, sleighYRange: 14 });
  const hudDraw = new ArcadeHud(hudCv);
  onBoardScale((bs) => { hudDraw.resize(bs.k); if (arc.dataset.screen === 'fight') syncHud(0); });
  const board = mountBoard(arc, { onChange: (o, w, h) => { snow.resize(w, h); hudDraw.layout(o); if (arc.dataset.screen === 'select') requestAnimationFrame(() => moveCursor(cursor, { sound: false })); } });
  rotatingBackdrop($('.arc-backdrop'), { dark: 0.55 });
  new PixelRays($('.arc-rays'), { size: 420, n: 22, alpha: 1 });
  preloadUi(["vs", "w_continue", "w_gameover", "w_clear", "rank_S", "rank_A", "rank_B", "rank_C", ...Array.from({ length: 10 }, (_, i) => "d_" + i)]);

  // ------------------------------------------------------------------ game + art
  class SoloGame extends Game {
    // The pixel HUD owns the K.O. call; keep the engine's comic pops (POW!, BONK!) but not a second K.O.
    hurt(...a) { const r = super.hurt(...a); this.pops = this.pops.filter((p) => p.text !== "K.O.!"); return r; }
    // 1P and 2P use the pixel HUD; 3-4 fighters use the party team bars and name tags.
    drawHud() { if (this.party) super.drawHud(); }
    drawTag(...a) { if (this.party) super.drawTag(...a); }
    drawResult() {} drawCombos() {}
    drawBanner() {} drawVersus() {}
  }
  const art = { sprites: {}, poses: {}, faces: {}, stage: null };
  const village = new Image(); village.src = STAGES[0].url;
  let villageReady = village.decode().then(() => true).catch(() => false), stageRetry = 0;
  const stats = { wins: 0, rounds: 0, lost: 0, perfects: 0, best: 0, specials: 0, started: 0, cleared: false, continues: 0 };
  let player = null, ladder = [], stage = 0;
  // Local players. mode "ladder" = 1P vs the CPU ladder; "versus" = 2-4 players.
  const seats = new Seats(ARCADE_MAX), padT = new PadTracker();
  let mode = 'ladder', lineup = [], rematches = 0, challenger = false, vsToken = 0, ais = [];
  const seatSel = []; // seats 1-3 on select: { cursor, locked, char }; seat 0 uses cursor / p0Locked / p0Char
  let p0Locked = false, p0Char = null, p2Shown;
  const sideOf = (pid) => game.get(pid)?.team ?? -1;
  const isCpu = (pid) => typeof pid === 'string' && pid.startsWith('cpu');
  const hooks = {
    onCombo: (pid, n) => { const side = sideOf(pid); if (side >= 0) hudDraw.combo(side, n); if (pid === 'human' || (mode === 'versus' && !isCpu(pid))) stats.best = Math.max(stats.best, n); },
    matchTarget: () => WINS,
    onSpecial: (f) => { if (f.pid === 'human') stats.specials++; },
    onHit: (_v, _d, _a, heavy) => { if (heavy) flash(.22); },
    onRoundEnd: (w) => roundOver(w),
  };
  const game = new SoloGame(canvas, art, hooks);
  game.reduceStageMotion = () => !motionOK();

  // ------------------------------------------------------------------ HUD (canvas + a text mirror for tests / screen readers)
  const hudName = { p1: $('.hud-side[data-side=p1] .hud-name'), cpu: $('.hud-side[data-side=cpu] .hud-name') };
  const time = $('.hud-time'), roundLabel = $('.hud-round');
  const specialBtn = $('[data-control=sp]'), ring = $('.pad-ring');
  function setHudFighters(p, c) {
    hudName.p1.textContent = p.name; hudName.cpu.textContent = c.name;
    hudDraw.setFighters(p, c, portraitUrl);
  }
  function syncHud(dt) {
    hudDraw.draw(game, dt);
    const t = String(Math.max(0, Math.ceil(game.timer)));
    if (time.textContent !== t) time.textContent = t;
    const m = Math.round(game.get('human')?.meter || 0);
    const lock = game.phase !== 'fight' || m < 100;
    if (specialBtn.disabled !== lock) specialBtn.disabled = lock;
    ring.style.setProperty('--m', m);
    specialBtn.classList.toggle('is-ready', m >= 100);
  }
  function flash(strength = .6) {
    const f = $('.arc-flash'); f.style.setProperty('--a', strength);
    f.classList.remove('is-on'); void f.offsetWidth; f.classList.add('is-on');
  }
  function bigFlash() { kick($('.arc-wflash'), 'is-on'); }
  function callout(text, kind, ms = 1400, n = 1) {
    hudDraw.callout(kind, { text, ms, n });
    const el = document.createElement('div');
    el.className = 'co co-' + kind; el.textContent = text;
    callouts.append(el);
    setTimeout(() => el.remove(), ms + 80);
    if (kind === 'fight' || kind === 'ko' || kind === 'win') bigFlash();
    if (kind === 'ko' && motionOK()) kick(arc, 'is-shake');
    return el;
  }
  function clearCallouts() { callouts.replaceChildren(); hudDraw.clearCalls(); }

  // ------------------------------------------------------------------ select
  const tiles = $$('.sel-tile'), grid = $('.sel-grid');
  const p1Big = new SpritePreview($('.sel-p1 .sel-big'), { scale: 3, face: 1 });
  const cpuBig = new SpritePreview($('.sel-cpu .sel-big'), { scale: 3, face: -1 });
  fitCanvas($('.sel-p1 .sel-big')); fitCanvas($('.sel-cpu .sel-big'));
  let cursor = 0, cpuCursor = 5, selectLocked = false, cpuRoam = 0, selTimer = 0, selLeft = SELECT_TIME;
  function cols() { return getComputedStyle(grid).gridTemplateColumns.split(' ').length || 1; }
  function charAt(i) { const id = tiles[i]?.dataset.id; return id && id !== 'random' ? BY_ID[id] : null; }
  function paintPlate(sel, c) {
    const box = $(sel);
    box.querySelector('.sel-name').textContent = c ? c.name : 'Random';
    box.querySelector('.sel-title').textContent = c ? subtitle(c) + (dupes.has(c.name) ? ` · ${familyOf(c)}` : '') : '???';
    const sp = box.querySelector('.sel-special em'); if (sp) { sp.textContent = c ? c.special : '???'; box.querySelector('.sel-special').hidden = !!c && c.special === c.title; }
  }
  function moveCursor(i, { sound = true } = {}) {
    cursor = (i + tiles.length) % tiles.length;
    const onSel = arc.dataset.screen === 'select';
    tiles.forEach((t, k) => { t.classList.toggle('is-p1', k === cursor); t.classList.toggle('is-selected', onSel && k === cursor); t.setAttribute('aria-selected', String(k === cursor)); });
    const c = charAt(cursor);
    paintPlate('.sel-p1', c);
    $('.sel-p1').classList.toggle('is-random', !c);
    kick($('.sel-p1'), 'is-swap');
    if (c) p1Big.set(c.id, 'idle'); else { p1Big.art = null; p1Big.draw(0); }
    if (document.activeElement !== tiles[cursor] && arc.dataset.screen === 'select') tiles[cursor].focus({ preventScroll: true });
    if (sound) {
      playMenuSound('focus');
      if (onSel && tiles[cursor]) {
        const t = tiles[cursor];
        const col = cursor % 11;
        const row = Math.floor(cursor / 11);
        holidayFx.emitSparkle(216 + col * 50 + 24, 70 + row * 50 + 24, '#38bdf8', 10);
      }
    }
    paintSeats();
  }
  function moveCpu(i) {
    cpuCursor = (i + tiles.length) % tiles.length;
    tiles.forEach((t, k) => t.classList.toggle('is-cpu', k === cpuCursor));
  }
  function paintTimer() {
    const b = $('.sel-timer b'); b.textContent = String(Math.max(0, selLeft)).padStart(2, '0');
    $('.sel-timer').classList.toggle('is-low', selLeft <= 10);
    if (selLeft <= 10) kick(b, 'is-tick');
  }
  function prepSelect() {
    selectLocked = false; clearInterval(cpuRoam); clearInterval(selTimer);
    $('.sel-cpu').classList.remove('is-picked'); cpuBig.art = null; cpuBig.draw(0);
    paintPlate('.sel-cpu', null); $('.sel-cpu .sel-name').textContent = 'CPU'; $('.sel-cpu .sel-title').textContent = `${LADDER} rivals await`;
    grid.classList.remove('is-locked'); arc.classList.remove('is-locked');
    p1Big.start(); cpuBig.start();
    selLeft = SELECT_TIME; paintTimer();
    p0Locked = false; p0Char = null; p2Shown = undefined;
    for (const row of seatSel) if (row) { row.locked = false; row.char = null; }
    $('.sel-cpu .sel-badge').textContent = 'CPU';
  }
  function enterSelect({ instant = false } = {}) {
    vsToken++;
    ensureP1Seat();
    const run = () => {
      prepSelect();
      setScreen('select');
      moveCursor(player ? Math.max(0, tiles.findIndex((t) => t.dataset.id === player.id)) : cursor);
      if (!multi()) moveCpu(Math.floor(Math.random() * SOLO_ROSTER.length));
      cpuRoam = setInterval(() => { if (!selectLocked && !multi()) moveCpu(Math.floor(Math.random() * SOLO_ROSTER.length)); }, 1500);
      paintSeats();
      selTimer = setInterval(() => {
        if (selectLocked || arc.dataset.screen !== 'select' || document.hidden) return;
        selLeft--; paintTimer();
        if (selLeft <= 0) { clearInterval(selTimer); if (multi()) { ensureTeams(); for (let i = 0; i < seats.count; i++) if (!seatLocked(i) && seats.at(i).connected) seatConfirm(i, null); } else confirmSelect(null); }
      }, 1000);
    };
    if (instant) run(); else wipe(arc, run);
  }
  async function confirmSelect(e) {
    if (selectLocked || arc.dataset.screen !== 'select') return;
    if (e) unlockAudio(e);
    sfx.lock();
    mode = 'ladder'; lineup = [];
    selectLocked = true; clearInterval(cpuRoam); clearInterval(selTimer); grid.classList.add('is-locked'); arc.classList.add('is-locked');
    let c = charAt(cursor);
    if (!c) { const pool = SOLO_ROSTER.filter((x) => x.art !== 'placeholder'); c = pool[Math.floor(Math.random() * pool.length)]; moveCursor(tiles.findIndex((t) => t.dataset.id === c.id), { sound: false }); }
    player = c;
    tiles[cursor].classList.add('is-chosen');
    kick($('.sel-p1'), 'is-lock'); kick($('.sel-lock'), 'is-on');
    p1Big.play('wave', true);
    buildLadder();
    Object.assign(stats, { wins: 0, rounds: 0, lost: 0, perfects: 0, best: 0, specials: 0, cleared: false, continues: 0, started: performance.now() });
    stage = 0;
    for (const id of [player.id, ladder[0].id]) loadFighter(id, art);
    // CPU roulette lands on the first rival.
    const target = tiles.findIndex((t) => t.dataset.id === ladder[0].id);
    const steps = motionOK() ? 14 : 1;
    for (let k = 0; k < steps; k++) { moveCpu(k === steps - 1 ? target : Math.floor(Math.random() * SOLO_ROSTER.length)); await wait(40 + k * k * 2.2); }
    $('.sel-cpu').classList.add('is-picked'); kick($('.sel-cpu'), 'is-lock');
    paintPlate('.sel-cpu', ladder[0]);
    cpuBig.set(ladder[0].id, 'idle');
    await wait(700);
    tiles[cursor].classList.remove('is-chosen');
    versus(() => { p1Big.stop(); cpuBig.stop(); });
  }
  function buildLadder() {
    const pool = shuffle(SOLO_ROSTER.filter((c) => c.id !== player.id && c.art !== 'placeholder' && c.id !== 'ally_b'));
    const boss = player.id === 'grandpa' ? BY_ID.yuriy : BY_ID.grandpa;
    ladder = [...pool.filter((c) => c.id !== boss.id).slice(0, LADDER - 1), boss];
  }
  tiles.forEach((t, i) => {
    t.addEventListener('pointerenter', (e) => { const s = pointerSeat(); if (e.pointerType === 'mouse' && s >= 0 && !selectLocked && !seatLocked(s) && seatCursor(s) !== i) seatTo(s, i); });
    t.addEventListener('click', (e) => {
      const s = pointerSeat();
      if (selectLocked || s < 0 || seatLocked(s)) return;
      if (seatCursor(s) === i) seatConfirm(s, e); else seatTo(s, i);
    });
  });

  // ------------------------------------------------------------------ local players on select
  // Keyboard, mouse and touch are one seat ("kb"); each gamepad is its own seat.
  const multi = () => seats.total > 1;
  const kbSeat = () => seats.indexOf('kb');
  const onTv = isShieldApp();
  const PLACEHOLDERS = new Set(['tv', 'kb']);
  const isPlaceholder = (seat) => !!seat && seat.soft && PLACEHOLDERS.has(seat.source);
  // Arcade always shows a P1 slot. On the Shield / Android TV nobody plays on a keyboard, so the
  // placeholder is "tv" (waiting for controller 1) and never a keyboard seat that could steal P1.
  function ensureP1Seat() {
    if (seats.count) return;
    seats.join(onTv ? 'tv' : 'kb', { soft: true });
    seats.setTeam(onTv ? 'tv' : 'kb', 0);
  }
  // A real keyboard key (not the Enter/arrow echo Android TV sends for a gamepad button).
  const realKeyboard = (ev) => !onTv && !isPadKey(ev) && !gate.padsActive(700);
  const gate = createInputGate();
  const menus = createMenuStack({ gate, onSound: (k) => playMenuSound(k) });
  menus.bindPointer(arc);
  function activateSoloMenuBtn(el) {
    if (!el) return;
    const act = el.dataset.act;
    if (act === 'yes') { continueYes(); return; }
    if (act === 'no') { continueNo(); return; }
    if (act === 'resume') { pause(false); return; }
    if (act === 'restart') { paused = false; roundToken++; game.phase = 'idle'; startMatch(rival); return; }
    if (act === 'again' && mode === 'versus') { rematch(); return; }
    if (act === 'again') { stage = 0; buildLadder(); Object.assign(stats, { wins: 0, rounds: 0, lost: 0, perfects: 0, best: 0, specials: 0, cleared: false, continues: 0, started: performance.now() }); versus(() => resSpr.stop()); return; }
    if (act === 'reselect') { resSpr.stop(); roundToken++; paused = false; arc.classList.remove('is-fighting'); game.phase = 'idle'; enterSelect(); return; }
    if (act === 'quit') { openQuit(); return; }
    if (el.href) { menus.lockNavigation(); location.assign(el.href); }
  }
  function syncSoloMenu(name) {
    if (name === 'pause') {
      const btns = $$('.arc-pause .arc-btn');
      menus.replace({ id: 'pause', mode: 'vertical', container: $('.arc-pause'), rows: btns.map((b) => [b]), initial: btns[0], onConfirm: activateSoloMenuBtn, onBack: () => pause(false) });
    } else if (name === 'cont') {
      const btns = $$('.arc-cont .arc-btn');
      menus.replace({ id: 'cont', mode: 'toggle', container: $('.arc-cont'), rows: [btns], initial: btns[0], onConfirm: activateSoloMenuBtn, onBack: () => continueNo() });
    } else if (name === 'results') {
      const btns = $$('.arc-results .arc-btn');
      menus.replace({ id: 'results', mode: 'toggle', container: $('.arc-results'), rows: [btns], initial: btns[0], onConfirm: activateSoloMenuBtn, onBack: () => { menus.lockNavigation(); location.assign('/#menu'); } });
    } else {
      menus.clear({ lock: true });
    }
  }
  const pointerSeat = () => { const k = kbSeat(); return k >= 0 ? k : seats.count === 1 ? 0 : -1; };
  const padCount = () => { try { return Array.from(navigator.getGamepads?.() || []).filter((g) => g && g.connected !== false).length; } catch { return 0; } };
  const P1_BLUE = '#2e8bff', P2_RED = '#ff2e48';
  const seatDevice = (i) => {
    const seat = seats.at(i), src = seat?.source;
    if (!src) return '';
    if (isPad(src)) return 'CONTROLLER ' + (Number(src.slice(4)) + 1);
    if (src === 'tv' || (seat.soft && (onTv || padCount() > 0))) return 'CONTROLLER 1';
    return seat.soft ? 'PRESS START' : 'KEYBOARD';
  };
  const seatCursor = (i) => (i === 0 ? cursor : seatSel[i]?.cursor ?? 0);
  const seatLocked = (i) => (i === 0 ? p0Locked : !!seatSel[i]?.locked);
  const randomChar = () => { const pool = SOLO_ROSTER.filter((x) => x.art !== 'placeholder'); return pool[Math.floor(Math.random() * pool.length)]; };
  let toastT = 0;
  function toast(text, ms = 2200) { msg.textContent = text; clearTimeout(toastT); toastT = setTimeout(() => { if (msg.textContent === text) msg.textContent = ''; }, ms); }
  function syncSeatSel() {
    for (let i = 1; i < ARCADE_MAX; i++) {
      if (i < seats.count) seatSel[i] ||= { cursor: (cursor + i * 3) % tiles.length, locked: false, char: null };
      else seatSel[i] = null;
    }
  }
  function stepCursor(cur, dir) { return stepGrid(cur, dir, cols(), tiles.length); }
  function seatTo(i, k, { sound = true } = {}) {
    if (i === 0) return moveCursor(k, { sound });
    syncSeatSel(); seatSel[i].cursor = (k + tiles.length) % tiles.length;
    if (sound) playMenuSound('focus');
    paintSeats();
  }
  function seatMove(i, dir) { if (!seatLocked(i)) seatTo(i, stepCursor(seatCursor(i), dir)); }
  function joinSeat(source) {
    const had = seats.has(source);
    if (!had && isPad(source) && isPlaceholder(seats.at(0))) {
      // Controller 1 becomes P1 (never P2/P3 behind a ghost keyboard seat).
      const was = seats.at(0).source;
      seats.leave(was);
      seats.join(source);
      seats.setTeam(source, 0);
      sfx.coin(); toast('P1 CONTROLLER READY');
      syncSeatSel(); paintSeats();
      return 0;
    }
    if (!had && seats.full) { toast('2 PLAYERS MAX'); return -1; }
    const i = seats.join(source);
    if (i < 0) { toast('2 PLAYERS MAX'); return -1; }
    seats.setTeam(source, i === 0 ? 0 : 1);
    if (!had) { sfx.coin(); toast(i === 1 ? 'P2 JOINED · 2 PLAYERS' : `${seats.at(i).port}P JOINED`); }
    syncSeatSel(); paintSeats();
    return i;
  }
  function dropSeat(source, { paint = true } = {}) {
    const k = seats.indexOf(source);
    if (k < 0) return;
    const rows = seats.list.map((_, i) => ({ cursor: seatCursor(i), locked: seatLocked(i), char: i === 0 ? p0Char : seatSel[i]?.char ?? null }));
    rows.splice(k, 1);
    seats.leave(source);
    padArrows.get(source)?.clear();
    for (let i = 1; i < ARCADE_MAX; i++) seatSel[i] = rows[i] || null;
    if (rows[0]) { p0Locked = rows[0].locked; p0Char = rows[0].char; if (k === 0) cursor = rows[0].cursor; }
    if (!seats.count) { ensureP1Seat(); p0Locked = false; p0Char = null; }
    if (seats.at(0)) seats.at(0).team = 0;
    if (seats.at(1)) seats.at(1).team = 1;
    if (paint && arc.dataset.screen === 'select') { moveCursor(cursor, { sound: false }); if (!multi()) moveCpu(cpuCursor); }
  }
  function paintSeats() {
    arc.classList.toggle('has-pad', seats.list.some((x) => isPad(x.source)) || padT.indices.length > 0);
    if (!tiles) return;
    syncSeatSel();
    const many = multi();
    arc.classList.toggle('is-multi', many);
    arc.classList.toggle('has-kb', seats.has('kb') || seats.count <= 1);
    tiles.forEach((t, k) => {
      let mk = t.querySelector('.sel-mk');
      const on = [];
      for (let i = 1; i < seats.count; i++) if (seatSel[i].cursor === k) on.push(i);
      if (!on.length) { mk?.remove(); return; }
      if (!mk) { mk = document.createElement('span'); mk.className = 'sel-mk'; mk.setAttribute('aria-hidden', 'true'); t.append(mk); }
      mk.dataset.seat = String(seats.at(on[0]).port);
      mk.innerHTML = on.map((i) => `<i class="mk-p${seats.at(i).port}${seatLocked(i) ? ' is-ready' : ''}">${seats.at(i).port}P</i>`).join('');
    });
    // Humans first, then CPUs, then empty slots.
    const p0 = 1;
    arc.dataset.p0 = '0';
    $('.sel-p1 .sel-badge').textContent = 'P1'; $('.sel-p1 .sel-badge').style.background = P1_BLUE;
    const twoP = seats.count > 1;
    const strip = $$('.sel-seat');
    strip.forEach((li, i) => {
      li.dataset.team = '';
      li.querySelector('em').textContent = '';
      if (i === 0) {
        const seat = seats.at(0);
        li.dataset.seat = '0';
        li.classList.add('is-on'); li.classList.remove('is-cpu');
        li.classList.toggle('is-ready', !!seat && seatLocked(0));
        li.classList.toggle('is-off', !!seat && !seat.connected);
        li.querySelector('i').textContent = 'P1';
        const c = charAt(cursor);
        li.querySelector('b').textContent = seat && !seat.connected ? 'RECONNECT' : seatLocked(0) ? 'READY!' : c ? c.name : 'RANDOM';
        li.querySelector('span').textContent = seatDevice(0);
        li.title = 'P1 · ' + seatDevice(0);
      } else {
        const seat = seats.at(1);
        li.dataset.seat = '1';
        li.classList.toggle('is-on', !!seat); li.classList.toggle('is-cpu', !seat);
        li.classList.toggle('is-ready', !seat || seatLocked(1));
        li.classList.toggle('is-off', !!seat && !seat.connected);
        li.querySelector('i').textContent = seat ? 'P2' : 'CPU';
        if (seat) {
          const c = charAt(seatCursor(1));
          li.querySelector('b').textContent = !seat.connected ? 'RECONNECT' : seatLocked(1) ? 'READY!' : c ? c.name : 'RANDOM';
          li.querySelector('span').textContent = seatDevice(1);
        } else {
          const hint = arc.dataset.hint;
          if (hint === 'touch') {
            li.querySelector('b').textContent = 'CPU OPPONENT';
            li.querySelector('span').textContent = '';
          } else if (hint === 'keyboard') {
            li.querySelector('b').textContent = '2P: PLUG IN CONTROLLER';
            li.querySelector('span').textContent = '';
          } else {
            li.querySelector('b').textContent = 'PRESS ' + menuButtonLetters().confirm + ' TO JOIN';
            li.querySelector('span').textContent = 'CONTROLLER 2';
          }
        }
        li.title = seat
          ? 'P2 · ' + seatDevice(1)
          : arc.dataset.hint === 'touch'
            ? 'CPU opponent'
            : arc.dataset.hint === 'keyboard'
              ? 'CPU · plug in a controller to join as P2'
              : 'CPU · press the confirm button on controller 2 to join as P2';
      }
    });
    arc.classList.toggle('is-2p', twoP);
    paint2P();
  }
  // ---- CPU helpers (P1 is always team 0, P2 is always team 1)
  function addCpu(i) {
    if (selectLocked || arc.dataset.screen !== 'select') return;
    const taken = new Set([...seats.list.map((_, k) => charAt(seatCursor(k))?.id), ...seats.cpus.map((c) => c.char)]);
    const pool = SOLO_ROSTER.filter((c) => c.art !== 'placeholder' && c.id !== 'ally_b');
    const fresh = pool.filter((c) => !taken.has(c.id));
    const pick = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length ? fresh : pool).length)];
    const mine = seats.at(i)?.team ?? 0;
    const k = seats.addCpu(pick.id, 1 - mine);
    if (k < 0) { toast(`2 FIGHTERS MAX`); return; }
    loadFighter(pick.id, art);
    sfx.coin(); toast(`CPU ADDED · ${pick.name.toUpperCase()} · ${TEAMS[seats.cpus[k].team].short.toUpperCase()}`);
    paintSeats();
  }
  function removeCpu() {
    if (selectLocked || arc.dataset.screen !== 'select') return;
    if (!seats.removeCpu()) { toast('NO CPU TO REMOVE'); return; }
    playMenuSound('back'); toast('CPU REMOVED'); paintSeats();
  }
  function flipCpu() {
    if (selectLocked || arc.dataset.screen !== 'select') return;
    if (!seats.flipCpu()) { toast('NO CPU TO SWITCH'); return; }
    playMenuSound('focus'); toast(`CPU · TEAM ${TEAMS[seats.cpus.at(-1).team].short.toUpperCase()}`, 1200); paintSeats();
  }
  // Fighters only on one side cannot play: say so, and on the timer move the newest entry over.
  // Fighters that will play: seats that are plugged in or already locked, plus CPUs.
  const lobbyEntries = () => [...seats.list.filter((s, k) => s.connected || seatLocked(k)), ...seats.cpus];
  function ensureTeams() {
    const all = lobbyEntries();
    if (all.length < 2 || teamsReady(all)) return;
    const last = seats.cpus.at(-1) || seats.list.at(-1);
    last.team = 1 - last.team; paintSeats();
    toast('TEAMS EVENED OUT', 2000);
  }
  // With 2+ players the right-hand panel shows 2P instead of the CPU.
  function paint2P() {
    const panel = $('.sel-cpu');
    if (!multi()) {
      if (p2Shown === undefined) return;
      p2Shown = undefined;
      const cb = panel.querySelector('.sel-badge'); cb.textContent = 'CPU'; cb.style.background = '';
      panel.classList.remove('is-picked', 'is-random'); cpuBig.art = null; cpuBig.draw(0);
      paintPlate('.sel-cpu', null); panel.querySelector('.sel-name').textContent = 'CPU'; panel.querySelector('.sel-title').textContent = `${LADDER} rivals await`;
      return;
    }
    tiles.forEach((t) => t.classList.remove('is-cpu'));
    // 2P when a second person is in; otherwise the first CPU you added.
    const human = seats.count > 1, c = human ? charAt(seatSel[1].cursor) : BY_ID[seats.cpus[0].char], id = (human ? '2P:' : 'CPU:') + (c ? c.id : '');
    const rb = panel.querySelector('.sel-badge');
    rb.textContent = human ? 'P2' : 'CPU'; rb.style.background = human ? P2_RED : '';
    panel.classList.add('is-picked');
    panel.classList.toggle('is-random', !c);
    if (p2Shown === id) return;
    p2Shown = id;
    paintPlate('.sel-cpu', c);
    kick(panel, 'is-lock');
    if (c) cpuBig.set(c.id, 'idle'); else { cpuBig.art = null; cpuBig.draw(0); }
  }
  function seatConfirm(i, e) {
    if (selectLocked || arc.dataset.screen !== 'select') return;
    if (!multi()) return confirmSelect(e);
    if (seatLocked(i)) return;
    if (e) unlockAudio(e);
    sfx.lock();
    let c = charAt(seatCursor(i));
    if (!c) { c = randomChar(); seatTo(i, tiles.findIndex((t) => t.dataset.id === c.id), { sound: false }); }
    if (i === 0) { p0Locked = true; p0Char = c; kick($('.sel-p1'), 'is-lock'); p1Big.play('wave', true); }
    else { seatSel[i].locked = true; seatSel[i].char = c; if (i === 1) cpuBig.play('wave', true); }
    paintSeats();
    if (!seats.list.every((s, k) => seatLocked(k) || !s.connected)) return;
    if (!teamsReady(lobbyEntries())) ensureTeams();
    if (!teamsReady(lobbyEntries())) {
      if (i === 0) { p0Locked = false; p0Char = null; const cur = charAt(cursor); if (cur) p1Big.set(cur.id, 'idle'); }
      else { seatSel[i].locked = false; seatSel[i].char = null; if (i === 1) { p2Shown = undefined; } }
      paintSeats();
      toast('NEED A FIGHTER ON EACH TEAM · PLUG A CONTROLLER BACK IN', 2800);
      return;
    }
    lockVersus();
  }
  function seatBack(i) {
    if (selectLocked || arc.dataset.screen !== 'select') return;
    if (seatLocked(i)) {
      if (i === 0) { p0Locked = false; p0Char = null; const c = charAt(cursor); if (c) p1Big.set(c.id, 'idle'); }
      else { seatSel[i].locked = false; seatSel[i].char = null; if (i === 1) { p2Shown = undefined; } }
      playMenuSound('back'); paintSeats(); return;
    }
    if (i === 0) return backToTitle();
    playMenuSound('back'); toast(`${seats.at(i).port}P LEFT`); dropSeat(seats.at(i).source); paintSeats();
  }
  // Click a disconnected seat row to clear it (P1 is always team 0, P2 is always team 1).
  $$('.sel-seat').forEach((li, i) => li.addEventListener('click', () => {
    if (selectLocked || arc.dataset.screen !== 'select') return;
    if (i < seats.count && !seats.at(i).connected) { toast(`${seats.at(i).port}P LEFT`); dropSeat(seats.at(i).source); paintSeats(); }
  }));
  async function lockVersus() {
    // Locked seats play (an unplugged one stands in place until its controller comes back);
    // an unplugged seat that never locked sits this match out but keeps its number.
    const humans = seats.list.map((s, i) => ({ s, i })).filter(({ i }) => seatLocked(i))
      .map(({ s, i }) => ({ char: (i === 0 ? p0Char : seatSel[i].char).id, team: s.team, port: s.port, seat: i }));
    const nextLineup = buildLineup(humans, seats.cpus);
    if (!teamsReady(nextLineup)) return false;
    selectLocked = true; clearInterval(cpuRoam); clearInterval(selTimer); grid.classList.add('is-locked'); arc.classList.add('is-locked');
    lineup = nextLineup;
    player = BY_ID[lineup.find((l) => l.team === 0).char]; // left side of the VS card and HUD
    mode = 'versus'; stage = 0; rematches = 0;
    Object.assign(stats, { wins: 0, rounds: 0, lost: 0, perfects: 0, best: 0, specials: 0, cleared: false, continues: 0, started: performance.now() });
    for (const l of lineup) loadFighter(l.char, art);
    kick($('.sel-lock'), 'is-on');
    await wait(900);
    versus(() => { p1Big.stop(); cpuBig.stop(); });
  }

  // ------------------------------------------------------------------ versus
  const vsL = new SpritePreview($('.vs-l canvas'), { scale: 3, face: 1 });
  const vsR = new SpritePreview($('.vs-r canvas'), { scale: 3, face: -1 });
  fitCanvas($('.vs-l canvas')); fitCanvas($('.vs-r canvas'));
  let vsSkip = null;
  const sideOfLineup = (t) => lineup.filter((l) => l.team === t);
  const sideName = (t) => (lineup.length > 2 ? TEAMS[t].short : BY_ID[sideOfLineup(t)[0]?.char]?.name || TEAMS[t].short);
  const seatTag = (l) => (l.cpu ? 'CPU' : `${l.port}P`);
  const FIRESIDE_STAGE = STAGES.findIndex((s) => s.id === 'fireside');
  const STAGE_CHOICES = [DEFAULT_STAGE, ...(FIRESIDE_STAGE >= 0 ? [FIRESIDE_STAGE] : []), 0, -1];
  let stageChoiceIdx = STAGE_CHOICES.length - 1; // default Auto (All): rotates Holiday House -> Fireside Den -> Winter Village
  function currentStageLabel() {
    const pick = STAGE_CHOICES[stageChoiceIdx];
    return pick < 0 ? 'Auto (All)' : STAGES[pick].label;
  }
  function paintStage() {
    const b = $('.sel-stage b');
    if (b) b.textContent = currentStageLabel();
  }
  function cycleStage(dir = 1) {
    if (selectLocked || arc.dataset.screen !== 'select') return;
    stageChoiceIdx = (stageChoiceIdx + dir + STAGE_CHOICES.length) % STAGE_CHOICES.length;
    paintStage();
    playMenuSound('focus');
    toast(`STAGE · ${currentStageLabel().toUpperCase()}`, 1400);
  }
  paintStage(); // show the default Auto (All) choice on first paint
  function pickStageEntry(vsMode) {
    const pick = STAGE_CHOICES[stageChoiceIdx];
    if (pick >= 0) return STAGES[pick];
    const autoPool = [DEFAULT_STAGE, ...(FIRESIDE_STAGE >= 0 ? [FIRESIDE_STAGE] : []), 0];
    return STAGES[autoPool[(vsMode ? rematches : stage) % autoPool.length]];
  }
  async function versus(before = () => {}) {
    const token = ++vsToken;
    const vsMode = mode === 'versus';
    const rival = vsMode ? BY_ID[sideOfLineup(1)[0].char] : ladder[stage];
    const stageEntry = pickStageEntry(vsMode);
    const fill = () => {
      before();
      clearCallouts();
      arc.classList.remove('is-fighting', 'is-locked');
      $('.vs-stage').innerHTML = `<i>${stage === LADDER - 1 ? 'FINAL STAGE' : `STAGE ${stage + 1}/${LADDER}`}</i><b class="px-jy">${esc(stageEntry.label)}</b>`;
      $('.vs-l .vs-name b').textContent = player.name; $('.vs-l .vs-name span').textContent = subtitle(player);
      $('.vs-r .vs-name b').textContent = rival.name; $('.vs-r .vs-name span').textContent = (stage === LADDER - 1 ? 'Boss · ' : '') + subtitle(rival);
      $('.vs-l .vs-face').src = portraitUrl(player.id); $('.vs-r .vs-face').src = portraitUrl(rival.id);
      $('.vs-ladder').innerHTML = ladder.map((c, i) => `<li class="${i < stage ? 'is-beat' : i === stage ? 'is-now' : ''}"><img src="${portraitUrl(c.id)}" alt="${esc(c.name)}" draggable="false"><span>${i === LADDER - 1 ? 'B' : i + 1}</span></li>`).join("");
      vsL.start(); vsR.start();
      vsL.set(player.id, 'idle'); vsR.set(rival.id, 'idle');
      if (vsMode) {
        const names = (t) => sideOfLineup(t).map((l) => BY_ID[l.char].name).join(' & ');
        const tags = (t) => TEAMS[t].short + ' · ' + sideOfLineup(t).map(seatTag).join(' & ');
        $('.vs-stage').innerHTML = `<i>${lineup.length > 2 ? 'TEAM BATTLE' : 'VERSUS'}</i><b class="px-jy">${esc(stageEntry.label)}</b>`;
        $('.vs-l .vs-name b').textContent = names(0); $('.vs-l .vs-name span').textContent = tags(0);
        $('.vs-r .vs-name b').textContent = names(1); $('.vs-r .vs-name span').textContent = tags(1);
        $('.vs-ladder').innerHTML = '';
      }
      const box = $('.arc-vs'); box.classList.remove('is-in'); void box.offsetWidth; box.classList.add('is-in');
    };
    await go('vs', fill, 'b');
    setTimeout(() => { if (arc.dataset.screen === 'vs' && motionOK()) { kick(arc, 'is-shake'); bigFlash(); } }, 640);
    preloadStageMusic(stageEntry.id);   // buffer this stage's carol during the VS screen
    const stageReady = stageEntry.native ? game.houseBackdrop.prepare(stageEntry.url).ready : stageEntry.id === 'fireside' ? game.fireside.prepare().ready : villageReady;
    const ids = vsMode ? lineup.map((l) => l.char) : [player.id, rival.id];
    const loads = Promise.race([Promise.allSettled([...ids.map((id) => loadFighter(id, art)), villageReady, stageReady]), wait(6000)]);
    const minTime = wait(motionOK() ? 2500 : 900);
    const skip = new Promise((r) => { vsSkip = r; });
    await loads;
    await Promise.race([minTime, skip.then(() => wait(0))]);
    vsSkip = null;
    if (token !== vsToken) return;
    if (!(await villageReady)) { msg.textContent = 'Could not load the arena. Retrying…'; villageReady = new Promise((res) => { const im = new Image(); im.src = STAGES[0].url + '?retry=' + (++stageRetry); im.decode().then(() => { village.src = im.src; res(true); }).catch(() => res(false)); }); await villageReady; }
    msg.textContent = '';
    art.stage = village;
    game.stageId = stageEntry.native && game.houseBackdrop.load?.decoded ? stageEntry.id : stageEntry.id === 'fireside' && game.fireside.load?.decoded ? 'fireside' : STAGES[0].id; game.stagePicked = true;
    game.stageClockStart = game.time;
    if (token !== vsToken) return;
    startMatch(rival, () => { vsL.stop(); vsR.stop(); });
  }

  // ------------------------------------------------------------------ match flow
  let rival = null, roundNo = 0, roundToken = 0, paused = false;
  function startMatch(r, before = () => {}) {
    rival = r; roundNo = 0;
    game.score = [0, 0]; game.round = 0;
    setHudFighters(player, rival);
    nextRound({ wipeIn: true, before });
  }
  function nextRound({ wipeIn = false, before = () => {} } = {}) {
    const token = ++roundToken;
    roundNo++;
    clearControls();
    clearCallouts();
    hudDraw.reset();
    const begin = () => {
      before();
      const party = mode === 'versus' && lineup.length > 2;
      game.startRound(mode === 'versus'
        ? lineup.map((l) => ({ pid: l.pid, char: l.char, team: l.team, name: BY_ID[l.char].name }))
        : [{ pid: 'human', char: player.id, name: player.name, team: 0 }, { pid: 'cpu', char: rival.id, name: rival.name, team: 1 }]);
      game.party = party;
      arc.classList.add('is-intro');
      hudDraw.pair = mode === 'versus' ? (party ? null : [0, 1].map((t) => lineup.find((l) => l.team === t).pid)) : ['human', 'cpu'];
      ais = (mode === 'versus' ? lineup.filter((l) => l.cpu).map((l) => l.pid) : ['cpu']).map(makeAi);
      for (const a of ais) a.reset();
      setScreen('fight');
      arc.classList.add('is-fighting');
      arc.classList.toggle('is-first', stage === 0 && roundNo === 1);
      game.render(); syncHud(0);
    };
    if (wipeIn) wipe(arc, begin); else begin();
    const final = game.score[0] === WINS - 1 && game.score[1] === WINS - 1;
    roundLabel.textContent = final ? 'Final round' : `Round ${roundNo}`;
    setTimeout(() => { if (token === roundToken) callout(final ? 'Final Round' : `Round ${roundNo}`, final ? 'final' : 'round', 1700, roundNo); }, wipeIn ? 520 : 250);
    watchFight(token);
  }
  function watchFight(token) {
    const tick = () => {
      if (token !== roundToken) return;
      if (game.phase === 'fight') { arc.classList.remove('is-intro'); callout('Fight!', 'fight', 950); flash(.35); return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  async function roundOver(winner) {
    const token = roundToken;
    clearControls();
    const reason = game.finishReason;
    const vsMode = mode === 'versus';
    const decided = game.score[0] >= WINS || game.score[1] >= WINS;
    if (!vsMode) { if (winner === 0) stats.rounds++; else if (winner === 1) stats.lost++; }
    if (reason === 'ko') { flash(.45); callout(winner < 0 ? 'Double K.O.' : 'K.O.', winner < 0 ? 'dko' : 'ko', 1700); }
    else callout('Time Over', 'time', 1600);
    await wait(1850); if (token !== roundToken) return;
    const squad = winner >= 0 ? game.fighters.filter((f) => f.team === winner) : [];
    if (squad.length && squad.every((f) => f.hp >= f.maxHp)) { if (winner === 0 || vsMode) stats.perfects++; callout('Perfect', 'perfect', 1500); await wait(1500); if (token !== roundToken) return; }
    if (winner < 0) { callout('Draw Game', 'draw', 1500); await wait(1600); if (token !== roundToken) return; return nextRound(); }
    if (!decided) {
      if (vsMode) callout(`${sideName(winner)} wins`, 'rwin', 1500);
      else callout(winner === 0 ? `${player.name} wins` : `${rival.name} wins`, winner === 0 ? 'rwin' : 'rlose', 1500);
      await wait(1700); if (token !== roundToken) return;
      return nextRound({ wipeIn: true });
    }
    const won = game.score[0] >= WINS;
    if (vsMode) {
      const champ = won ? 0 : 1;
      callout(`${sideName(champ)} wins!`, 'rwin', 2400);
      await wait(2600); if (token !== roundToken) return;
      return versusResults(champ);
    }
    callout(won ? 'You Win!' : 'You Lose', won ? 'win' : 'lose', 2400);
    await wait(2600); if (token !== roundToken) return;
    if (won) {
      recordMatchResult({ winnerId: player.id, loserId: rival?.id || null });
      stats.wins++;
      if (stage >= LADDER - 1) { stats.cleared = true; return results(); }
      stage++;
      return versus();
    }
    continueScreen();
  }

  // ------------------------------------------------------------------ continue
  const contSpr = new SpritePreview($('.cont-spr'), { scale: 3, face: 1 });
  fitCanvas($('.cont-spr'));
  let contTimer = 0, contN = 0;
  function paintCont() {
    $('.cont-n').textContent = contN;
    const d = $('.cont-digit'); d.src = `${UI}d_${Math.max(0, contN)}.png`; kick($('.cont-num'), 'is-tick');
    $$('.cont-pips li').forEach((li, i) => li.classList.toggle('is-on', i < contN + 1));
  }
  function continueScreen() {
    go('cont', () => {
      arc.classList.remove('is-fighting');
      $('.arc-cont').classList.remove('is-over');
      contN = CONTINUE_FROM; paintCont();
      contSpr.set(player.id, 'fail'); contSpr.play('fail', true); contSpr.start();
    }).then(() => $('[data-act=yes]').focus({ preventScroll: true }));
    clearInterval(contTimer);
    contTimer = setInterval(() => {
      if (arc.dataset.screen !== 'cont') return;
      contN--; paintCont();
      if (contN <= 0) {
        clearInterval(contTimer);
        setTimeout(() => { if (arc.dataset.screen === 'cont') $('.arc-cont').classList.add('is-over'); }, 500);
        setTimeout(() => { if (arc.dataset.screen === 'cont') results(); }, 2300);
      }
    }, 1000);
  }
  function continueYes() { clearInterval(contTimer); stats.continues++; versus(() => contSpr.stop()); }
  function continueNo() {
    clearInterval(contTimer);
    const box = $('.arc-cont');
    if (!box.classList.contains('is-over') && motionOK()) { box.classList.add('is-over'); setTimeout(() => { if (arc.dataset.screen === 'cont') results(); }, 1300); }
    else results();
  }

  // ------------------------------------------------------------------ results (ending card)
  const resSpr = new SpritePreview($('.res-hero canvas'), { scale: 3, face: 1 });
  fitCanvas($('.res-hero canvas'));
  function rankOf() {
    if (stats.cleared) return stats.lost === 0 && !stats.continues ? 'S' : stats.continues === 0 && stats.lost <= 2 ? 'A' : 'B';
    return stats.wins >= 2 ? 'B' : 'C';
  }
  function results() {
    clearInterval(contTimer);
    go('results', () => {
      contSpr.stop();
      arc.classList.remove('is-fighting');
      const box = $('.arc-results'); box.classList.toggle('is-clear', stats.cleared); box.classList.remove('is-versus');
      const h = box.querySelector('.res-h img'); h.src = `${UI}${stats.cleared ? 'w_clear' : 'w_gameover'}.png`; h.alt = stats.cleared ? 'Arcade Clear!' : 'Game Over';
      box.querySelector('.res-who b').textContent = player.name;
      box.querySelector('.res-who span').textContent = stats.cleared ? 'Champion of Christmas' : subtitle(player);
      const rank = rankOf();
      const r = box.querySelector('.res-rank img'); r.src = `${UI}rank_${rank}.png`; r.alt = rank; box.querySelector('.res-rank').dataset.rank = rank;
      resSpr.set(player.id, stats.cleared ? 'wave' : 'fail'); resSpr.play(stats.cleared ? 'wave' : 'fail', !stats.cleared); resSpr.start();
      const secs = Math.round((performance.now() - stats.started) / 1000);
      const rows = [
        ['RIVALS', `${stats.wins}/${LADDER}`],
        ['BEST COMBO', stats.best >= 2 ? `${stats.best}` : '-', stats.best >= 2 ? 'HITS' : ''],
        ['TIME', `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`],
      ];
      if (stats.perfects) rows.splice(2, 0, ['PERFECT', String(stats.perfects)]);
      box.querySelector('.res-stats').innerHTML = rows.map(([k, v, u], i) => `<div style="--k:${i}"><dt>${k}</dt><dd class="px-jy">${v}${u ? `<small>${u}</small>` : ''}</dd></div>`).join("");
      box.classList.remove('is-in'); void box.offsetWidth; box.classList.add('is-in');
    });
  }

  // Local versus: winning side, score, best combo, time. PLAY AGAIN = rematch.
  function versusResults(win) {
    clearInterval(contTimer);
    stats.cleared = true;
    const score = [game.score[0], game.score[1]];
    go('results', () => {
      arc.classList.remove('is-fighting');
      const box = $('.arc-results'); box.classList.add('is-clear', 'is-versus');
      const champs = sideOfLineup(win);
      const losers = sideOfLineup(1 - win);
      for (const ch of champs) { if (!ch.cpu) recordMatchResult({ winnerId: ch.char, loserId: losers[0]?.char || null }); }
      box.querySelector('.res-vs').textContent = `${sideName(win)} wins!`;
      box.querySelector('.res-who b').textContent = champs.map((l) => BY_ID[l.char].name).join(' & ');
      box.querySelector('.res-who span').textContent = (lineup.length > 2 ? TEAMS[win].name + ' · ' : '') + champs.map(seatTag).join(' & ');
      resSpr.set(champs[0].char, 'wave'); resSpr.play('wave', false); resSpr.start();
      const secs = Math.round((performance.now() - stats.started) / 1000);
      const rows = [
        ['SCORE', `${score[win]}-${score[1 - win]}`],
        ['BEST COMBO', stats.best >= 2 ? `${stats.best}` : '-', stats.best >= 2 ? 'HITS' : ''],
        ['TIME', `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`],
      ];
      box.querySelector('.res-stats').innerHTML = rows.map(([k, v, u], i) => `<div style="--k:${i}"><dt>${k}</dt><dd class="px-jy">${v}${u ? `<small>${u}</small>` : ''}</dd></div>`).join("");
      box.classList.remove('is-in'); void box.offsetWidth; box.classList.add('is-in');
    }).then(() => $('[data-act=again]').focus({ preventScroll: true }));
  }
  function rematch() {
    // Someone joined or left since the lock-in: pick again with everyone.
    const same = seats.count === lineup.filter((l) => !l.cpu).length && seats.cpus.length === lineup.filter((l) => l.cpu).length
      && seats.list.every((s, i) => s.connected && s.team === lineup.find((l) => l.seat === i)?.team);
    if (!same) { resSpr.stop(); enterSelect(); return; }
    rematches++;
    Object.assign(stats, { best: 0, perfects: 0, specials: 0, cleared: false, started: performance.now() });
    versus(() => resSpr.stop());
  }

  // ------------------------------------------------------------------ pause
  function pause(on) {
    if (on && (arc.dataset.screen !== 'fight')) return;
    if (!on && quitOpen) { quitOpen = false; $('.arc-quit').hidden = true; }
    paused = on;
    clearControls();
    if (on) { setScreen('pause'); }
    else { setScreen('fight'); previous = undefined; }
  }

  // ------------------------------------------------------------------ single quit confirmation
  // Pause > QUIT asks once ("QUIT TO MENU?", NO selected first). Never opens straight from a live fight.
  let quitOpen = false;
  function openQuit() {
    if (quitOpen || arc.dataset.screen !== 'pause') return;
    quitOpen = true; clearControls(); playMenuSound('back');
    $('.arc-quit').hidden = false;
    const noBtn = $('[data-quit-no]'), yesBtn = $('[data-quit-yes]');
    menus.push({
      id: 'quit', mode: 'toggle', container: $('.arc-quit'), rows: [[noBtn, yesBtn]], initial: noBtn,
      onConfirm: (el) => { if (el !== yesBtn) { cancelQuit(); return; } quitOpen = false; playMenuSound('confirm'); menus.lockNavigation(); location.assign('/#menu'); },
      onBack: () => cancelQuit(),
    });
  }
  function cancelQuit() {
    if (!quitOpen) return;
    quitOpen = false; $('.arc-quit').hidden = true; playMenuSound('back'); menus.pop();
  }
  function confirmQuit() {
    quitOpen = false; playMenuSound('confirm'); menus.lockNavigation(); location.assign('/#menu');
  }

  // Controller Start (wrapper or Gamepad API): pauses a live fight, closes the pause menu, and on the
  // quit question acts as OK. Works whichever controller pressed it, seated or not.
  function startPressed() {
    const screen = arc.dataset.screen;
    if (quitOpen) { menus.handlePadEvent({ type: 'down', index: 0, button: BTN.A, name: 'A' }); return; }
    if (screen === 'pause') { pause(false); return; }
    if (screen === 'fight' && !paused) { pause(true); return; }
    onPad({ type: 'down', index: startMenuIndex(), button: BTN.START, name: 'START' });
  }
  function startMenuIndex() {
    const s = seats.list.find((x) => isPad(x.source) && x.connected);
    return s ? Number(s.source.slice(4)) : 0;
  }

  // TV remote Back (LG remote over HDMI-CEC -> wrapper). Fight -> pause -> "Quit to menu?" -> quit.
  function remoteBack() {
    const screen = arc.dataset.screen;
    if (quitOpen) { confirmQuit(); return 'handled'; }
    if (screen === 'fight' && !paused) { pause(true); return 'handled'; }
    if (screen === 'pause') { openQuit(); return 'handled'; }
    if (menus.size() > 0) { menus.handlePadEvent({ type: 'down', index: 0, button: BTN.B, name: 'B' }); return 'handled'; }
    if (screen === 'title') { playMenuSound('back'); menus.lockNavigation(); location.assign('/#menu'); return 'handled'; }
    if (screen === 'select') { seatBack(0); return 'handled'; }
    return 'handled';   // VS card: nothing to go back to
  }
  setRemoteBackHandler(remoteBack);

  // ------------------------------------------------------------------ CPU
  const makeAi = (pid) => makeCpu(game, pid, () => (mode === 'versus' ? 2 : stage));

  // ------------------------------------------------------------------ controls
  // Seat -> fighter in the current match (late joiners have none until the next select).
  const livePid = (i) => (i < 0 ? null : mode === 'versus' ? lineup.find((l) => l.seat === i)?.pid ?? null : i === 0 ? 'human' : null);
  // Keyboard and the touch pad drive the keyboard seat, or 1P when nobody else plays.
  const kbPid = () => { const k = kbSeat(); return k >= 0 ? livePid(k) : mode === 'ladder' ? 'human' : null; };
  const arrows = directionInput((input) => { const pid = kbPid(); if (pid) game.setInput(pid, input); });
  const padArrows = new Map();
  function padDir(source) {
    let d = padArrows.get(source);
    if (!d) { d = directionInput((input) => { const pid = livePid(seats.indexOf(source)); if (pid) game.setInput(pid, input); }); padArrows.set(source, d); }
    return d;
  }
  function clearControls() {
    arrows.clear(); for (const d of padArrows.values()) d.clear();
    game.releaseInput('human');
    for (const f of game.fighters) if (!isCpu(f.pid)) game.releaseInput(f.pid);
    for (const b of root.querySelectorAll('.arc-pad .pressed')) b.classList.remove('pressed');
  }
  function action(move, pid = kbPid()) {
    if (!pid || game.phase !== 'fight' || paused) return;
    if (move === 'jump') game.jump(pid);
    else if (attacks.has(move)) game.attack(pid, move);
  }
  for (const button of $$('[data-control]')) {
    const move = button.dataset.control;
    const stop = (ev) => {
      if (move === 'l' || move === 'r' || move === 'd') arrows.release(`pointer:${ev.pointerId}`);
      button.classList.toggle('pressed', (move === 'l' || move === 'r' || move === 'd') && arrows.has(move));
    };
    button.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || arc.dataset.screen !== 'fight') return;
      ev.preventDefault(); unlockAudio(ev);
      button.setPointerCapture?.(ev.pointerId); button.classList.add('pressed');
      if (ev.pointerType === 'touch') { touchSeen(); navigator.vibrate?.(8); }
      if (move === 'l' || move === 'r' || move === 'd') arrows.press(`pointer:${ev.pointerId}`, move);
      else { action(move); if (move !== 'jump') setTimeout(() => { if (!arrows.has(move)) button.classList.remove('pressed'); }, 110); }
    });
    for (const e of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(e, stop);
    button.addEventListener('click', (ev) => { if (ev.detail === 0) action(move); });
    button.addEventListener('contextmenu', (ev) => ev.preventDefault());
  }

  const shoulderDown = (b) => !!b && (typeof b === 'object' ? b.pressed || b.value > 0.5 : b > 0.5);
  function shoulderSeenByPad() {
    try { return Array.from(navigator.getGamepads?.() || []).some((g) => g && [4, 5, 6, 7].some((i) => shoulderDown(g.buttons?.[i]))); } catch { return false; }
  }
  function shoulderKeySpecial() {
    const pads = seats.list.filter((s) => isPad(s.source) && s.connected);
    if (pads.length === 1) { const pid = livePid(seats.list.indexOf(pads[0])); if (pid) action('sp', pid); }
  }
  function onKey(ev) {
    const screen = arc.dataset.screen;
    const k = ev.key;
    const down = ev.type === 'keydown';
    if (!down && CONFIRM_KEYS.has(k)) gate.noteConfirmRelease();
    // Hotfix: shoulder/trigger keys never pause, confirm, or go back. In a live fight a trigger key
    // that the Gamepad API did not already report fires that pad's special (meter rules apply).
    if (isShoulderKey(ev)) {
      ev.preventDefault();
      if (down && !ev.repeat && screen === 'fight' && !paused && menus.size() === 0 && !shoulderSeenByPad()) shoulderKeySpecial();
      return;
    }
    if (menus.size() > 0) {
      if (!down) { menus.handleKeyUp(ev); return; }
      if (screen === 'pause' && !quitOpen && (k === 'p' || k === 'P')) { ev.preventDefault(); if (!ev.repeat) pause(false); return; }
      menus.handleKeyDown(ev);
      return;
    }
    if (screen === 'fight') {
      const move = KEYS[k.length === 1 ? k.toLowerCase() : k];
      // Active battle: Back / Escape / Android TV Back never pause, quit, or leave. Start (P) pauses.
      if (BACK_KEYS.has(k)) { if (down) ev.preventDefault(); return; }
      if (down && (k === 'p' || k === 'P')) { ev.preventDefault(); if (!ev.repeat) pause(true); return; }
      if (!move) return;
      const direction = move === 'l' || move === 'r' || move === 'd';
      const source = 'key:' + (ev.code || k);
      if (!down && direction) { arrows.release(source); return; }
      ev.preventDefault();
      if (!down || ev.repeat) return;
      unlockAudio(ev);
      if (direction) arrows.press(source, move); else action(move);
      return;
    }
    if (!down) { if (CONFIRM_KEYS.has(k)) gate.noteConfirmRelease(); return; }
    {
      const isNav = !!NAV_KEYS[k] || CONFIRM_KEYS.has(k) || BACK_KEYS.has(k);
      if (isNav && (padEchoHeld(ev.key) ? true : gate.nativeKey(ev, { source: 'native' }))) { ev.preventDefault(); return; }
    }
    if (screen === 'title' && (k === 'Enter' || k === ' ')) { ev.preventDefault(); unlockAudio(ev); if (realKeyboard(ev) && !seats.count) seats.join('kb'); startFromTitle(); return; }
    if (screen === 'title' && BACK_KEYS.has(k)) { ev.preventDefault(); playMenuSound('back'); menus.lockNavigation(); location.assign('/#menu'); return; }
    if (screen === 'select') {
      if (selectLocked) return;
      const dir = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'up', ArrowDown: 'down' }[k];
      const ok = k === 'Enter' || k === ' ' || k === 'a' || k === 'A';
      const back = BACK_KEYS.has(k);
      const extra = k.length === 1 && k.toLowerCase() === 's' ? 'stage' : '';
      if (!dir && !ok && !back && !extra) return;
      ev.preventDefault();
      let i = kbSeat();
      if (i < 0) {
        // Pads hold the seats. Only a real keyboard may join as the other player (never on TV, never a pad echo).
        if (ok && realKeyboard(ev) && !seats.full) { unlockAudio(ev); joinSeat('kb'); }
        else if (dir || ok || back) { const s0 = 0; if (dir) seatMove(s0, dir); else if (ok) seatConfirm(s0, ev); else seatBack(s0); }
        return;
      }
      if (realKeyboard(ev)) seats.join('kb'); // the keyboard is in use, so it is no longer a soft placeholder
      if (extra === 'stage') cycleStage(1);
      else if (dir) seatMove(i, dir); else if (ok) seatConfirm(i, ev); else seatBack(i);
      return;
    }
    if (screen === 'vs' && (k === 'Enter' || k === ' ')) { ev.preventDefault(); vsSkip?.(); return; }
  }
  const fromMenu = /[?&]arcade\b/.test(location.search);
  function backToTitle() {
    playMenuSound('back'); clearInterval(cpuRoam); clearInterval(selTimer); seats.clearCpus();
    if (fromMenu) { menus.lockNavigation(); location.assign('/#menu'); return; }
    wipe(arc, () => { setScreen('title'); p1Big.stop(); cpuBig.stop(); $('[data-act=start]').focus({ preventScroll: true }); }, { color: 'b' });
  }
  addEventListener('keydown', onKey);
  addEventListener('keyup', onKey);
  addEventListener('blur', clearControls);
  $('.arc-vs').addEventListener('pointerdown', () => vsSkip?.());

  root.addEventListener('click', (e) => {
    if (menus.size() > 0) return;
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'back') { e.preventDefault(); backToTitle(); return; }
    unlockAudio(e);
    if (act === 'start') startFromTitle();
    else if (act === 'stage') cycleStage(1);
    else if (act === 'confirm') { const ps = pointerSeat(); if (ps >= 0) seatConfirm(ps, e); }
    else if (act === 'pause') pause(true);
  });

  // Single-mode hints: keyboard on PC, gamepad buttons on Shield/controllers, nothing on touch.
  const SOLO_HINTS = {
    title: { keyboard: [["↵", "START"], ["ESC", "MENU"]], gamepad: [["OK", "START", "pad"], ["BK", "MENU", "pad"]] },
    select: { keyboard: [["◀ ▶ ▲ ▼", "MOVE"], ["↵", "SELECT"], ["S", "STAGE"], ["ESC", "BACK"]], gamepad: [["D-PAD", "MOVE", "pad"], ["OK", "SELECT", "pad"], ["BK", "BACK", "pad"]] },
    cont: { keyboard: [["↵", "CONTINUE"], ["ESC", "GIVE UP"]], gamepad: [["OK", "CONTINUE", "pad"], ["BK", "GIVE UP", "pad"]] },
    pause: { keyboard: [["▲ ▼", "SELECT"], ["↵", "OK"], ["ESC", "RESUME"]], gamepad: [["D-PAD", "MOVE", "pad"], ["OK", "OK", "pad"], ["BK", "RESUME", "pad"]] },
    results: { keyboard: [["◀ ▶", "SELECT"], ["↵", "OK"], ["ESC", "MENU"]], gamepad: [["D-PAD", "MOVE", "pad"], ["OK", "OK", "pad"], ["BK", "MENU", "pad"]] },
  };
  watchInputHintMode((mode) => {
    arc.dataset.hint = mode;
    for (const el of root.querySelectorAll("[data-solo-hints]")) {
      const list = SOLO_HINTS[el.dataset.soloHints]?.[mode];
      el.hidden = !list;
      el.innerHTML = list ? list.map(([g, label, kind]) => `<span>${g.split(" ").map((x) => glyph(x, kind || "key")).join("")}<b>${label}</b></span>`).join("") : "";
    }
    for (const el of root.querySelectorAll("[data-pad-face]")) {
      const lbl = resolvePadLabel(el.dataset.padFace);
      el.textContent = lbl;
      el.className = `xb xb-${lbl.toLowerCase()}`;
    }
    const padHint = $(".arc-padhint");
    if (padHint) {
      padHint.innerHTML = mode === "gamepad"
        ? `1P VS CPU · OR 2 PLAYERS · PRESS ${glyph("OK", "pad")} TO JOIN`
        : "1P VS CPU · OR PLUG IN CONTROLLERS FOR 2P";
    }
    if (arc.dataset.screen === 'select') paintSeats();
  });

  // ------------------------------------------------------------------ gamepads
  function startFromTitle() {
    if (arc.dataset.screen !== 'title') return;
    sfx.coin(); bigFlash(); enterSelect();
  }
  function newChallenger() {
    if (challenger) return;
    challenger = true;
    roundToken++; vsToken++; clearInterval(contTimer); clearControls();
    callout('New challenger!', 'challenger', 1800);
    toast('HERE COMES A NEW CHALLENGER!', 2000);
    setTimeout(() => { challenger = false; paused = false; resSpr.stop(); contSpr.stop(); arc.classList.remove('is-fighting'); game.phase = 'idle'; enterSelect(); }, 1700);
  }
  // Shield wrapper: shoulders/triggers/Start are caught natively and arrive here (Chromium mislabels them).
  onShieldPad((ev) => {
    if (ev.type === 'special') {
      if (!ev.down) return;
      const screen = arc.dataset.screen;
      if (screen !== 'fight' || paused || menus.size() > 0) return;   // menus: shoulders/triggers do nothing
      const i = seats.indexOf(padSource(ev.index));
      const pid = i >= 0 && seats.at(i).connected ? livePid(i) : null;
      if (pid) { unlockAudioFromGamepad(); action('sp', pid); }
      else shoulderKeySpecial();   // pad not matched to a seat: only act when exactly one pad plays
      return;
    }
    if (ev.type === 'pause') {
      if (!ev.down) { gate.noteConfirmRelease(); return; }
      unlockAudioFromGamepad();
      startPressed();
    }
  });

  function pollPads(now) {
    // Browsers stop reporting pads to a window that is not focused. That is not an unplug: hold the
    // last state, so alt-tabbing never drops anybody's seat.
    if (!document.hasFocus()) return;
    let list = [];
    try { list = navigator.getGamepads ? Array.from(navigator.getGamepads()) : []; } catch { list = []; }
    const events = padT.poll(list, now / 1000);
    // polish 2p: hold the sticks before the buttons, so down + punch pressed on one frame is the uppercut (not a standing jab).
    if (arc.dataset.screen === 'fight' && !paused) syncPadDirs();
    for (const e of events) {
      if (e.type === 'down' || e.type === 'nav' || e.type === 'dir') unlockAudioFromGamepad();
      // Shield wrapper owns controller Start (it arrives as a 'pause' event above).
      if (e.button === BTN.START && shieldOwnsStart()) { if (e.type === 'up') gate.noteConfirmRelease(); continue; }
      onPad(e);
    }
  }
  // Held stick / d-pad -> walking, re-read every frame so a direction held across
  // a round start or an unpause keeps walking.
  function syncPadDirs() {
    for (const seat of seats.list) {
      if (!isPad(seat.source)) continue;
      const st = padT.state(Number(seat.source.slice(4)));
      const d = padDir(seat.source), want = st?.l ? 'l' : st?.r ? 'r' : null;
      if (want) d.press('stick', want); else d.release('stick');
      if (st?.down) d.press('stick-down', 'd'); else d.release('stick-down');   // t215u: d-pad / stick down = crouch
    }
  }
  function reclaimSeat(source) {
    const back = seats.claim(source);
    if (back < 0) return false;
    for (const k of [...padArrows.keys()]) if (!seats.has(k)) { padArrows.get(k).clear(); padArrows.delete(k); }
    toast(`${seats.at(back).port}P CONTROLLER BACK`, 3000); sfx.coin(); paintSeats();
    return true;
  }
  function onPad(e) {
    const source = padSource(e.index), screen = arc.dataset.screen;
    if (e.type !== 'disconnect') gate.notePadActivity();
    if (e.type === 'up' && (e.button === BTN.A || e.button === BTN.START)) gate.noteConfirmRelease();
    let i = seats.indexOf(source);
    if (e.type === 'connect') {
      arc.classList.add('pad-seen');
      if (i >= 0) { seats.setConnected(source, true); toast(`${seats.at(i).port}P CONTROLLER BACK`); }
      else if (screen === 'select' || screen === 'title') {
        const gone = seats.list.find((x) => !x.connected);
        if (gone) toast(`CONTROLLER CONNECTED · PRESS ${menuButtonLetters().confirm} TO TAKE IT BACK`);
        else if (seats.full) toast('CONTROLLER CONNECTED · 2 PLAYERS MAX');
      }
      paintSeats();
      return;
    }
    if (e.type === 'disconnect') {
      padArrows.get(source)?.clear();
      if (i < 0) return;
      // The seat, its number, team and fighter all stay. Nobody else is renumbered and nothing
      // is removed; the same pad (or a new pad pressing A) takes the seat back.
      seats.setConnected(source, false); toast(`P${i + 1} CONTROLLER UNPLUGGED · PRESS ${menuButtonLetters().confirm} ON A PAD TO TAKE IT BACK`, 5000); paintSeats();
      if (screen === 'fight' && livePid(i)) pause(true);
      return;
    }
    if (menus.size() > 0) {
      if (screen === 'pause' && !quitOpen && e.type === 'down' && e.button === BTN.START) { pause(false); return; }
      if (i < 0 && e.type === 'down' && (e.button === BTN.A || e.button === BTN.START) && seats.list.some((s) => !s.connected && !s.soft)) {
        if (gate.padAction('confirm', { padId: e.index })) return;
        if (reclaimSeat(source)) return;
      }
      if (screen === 'pause' && e.type === 'down' && e.button === BTN.START) { pause(false); return; }
      menus.handlePadEvent(e);
      return;
    }
    if (screen !== 'fight') {
      if (e.type === 'nav' && gate.padAction('nav:' + e.dir, { padId: e.index })) return;
      if (e.type === 'down' && (e.button === BTN.A || e.button === BTN.START) && gate.padAction('confirm', { padId: e.index })) return;
      if (e.type === 'down' && (e.button === BTN.B || e.button === BTN.BACK) && gate.padAction('back', { padId: e.index })) return;
    }
    if (e.type === 'up') return;
    // Any controller's Start pauses a live fight, even one that holds no seat.
    if (screen === 'fight' && e.type === 'down' && e.button === BTN.START) { pause(true); return; }
    if (i < 0) {
      // Allow an unassigned controller on non-fight menu screens (Title, Select) to trigger Back
      // cleanly without forcing it to join first (Pause, Results, Continue go through menus above).
      if (screen !== 'fight' && e.type === 'down' && (e.button === BTN.B || e.button === BTN.BACK)) {
        if (screen === 'title') { playMenuSound('back'); menus.lockNavigation(); location.assign('/#menu'); }
        else if (screen === 'select') seatBack(0);
        return;
      }
      // On Arcade select, allow an unassigned controller pressing D-pad or stage switch (LB/RB/LT/RT)
      // to claim an open seat (e.g. placeholder P1) and apply the action on the very first press.
      // Shoulders/triggers (LB/RB/LT/RT) do nothing in menus: only D-pad/stick, A and B act there.
      if (screen === 'select' && !selectLocked && e.type === 'nav') {
        // A replacement pad takes back an unplugged seat (e.g. P1) before it can join as a new player.
        if (seats.list.some((s) => !s.connected && !s.soft) && reclaimSeat(source)) {
          i = seats.indexOf(source);
          if (i >= 0) seatMove(i, e.dir);
          return;
        }
        if (isPlaceholder(seats.at(0)) || !seats.full) {
          i = joinSeat(source);
          if (i >= 0) seatMove(i, e.dir);
        }
        return;
      }
      // A or START on a pad without a seat asks to join.
      if (e.type !== 'down' || (e.button !== BTN.A && e.button !== BTN.START)) return;
      // A replacement (or re-indexed) pad takes over an unplugged seat before anyone new is added.
      if (reclaimSeat(source)) return;
      if (screen === 'title') { if (joinSeat(source) >= 0) startFromTitle(); return; }
      if (screen === 'select') { if (!selectLocked) joinSeat(source); return; }
      i = joinSeat(source);
      if (i < 0) return;
      // A stray press never aborts a fight in progress: from pause, the continue screen or the results
      // card it starts a new lobby with everyone; otherwise the new player waits for the next match.
      if (mode === 'ladder' && ['cont', 'pause', 'results'].includes(screen)) newChallenger();
      else toast(`${seats.at(i).port}P JOINS NEXT MATCH · PAUSE > NEW FIGHTER TO PLAY NOW`, 3500);
      return;
    }
    if (!seats.at(i).connected) { seats.setConnected(source, true); paintSeats(); }
    if (screen === 'fight' && !paused) { padFight(i, e); return; }
    padMenu(i, e, screen);
  }
  function padFight(i, e) {
    // Only Start pauses an active battle; Back never pauses or quits here.
    if (e.type === 'down' && e.button === BTN.START) { pause(true); return; }
    const pid = livePid(i);
    if (!pid) return;
    if (e.type === 'dir' && e.dir === 'up' && e.down) action('jump', pid);
    else if (e.type === 'down' && FIGHT_BUTTONS[e.button]) action(FIGHT_BUTTONS[e.button], pid);
  }
  function padMenu(i, e, screen) {
    const nav = e.type === 'nav' ? e.dir : null;
    const down = e.type === 'down';
    const ok = down && (e.button === BTN.A || e.button === BTN.START);
    const back = down && (e.button === BTN.B || e.button === BTN.BACK);
    if (!nav && !ok && !back) return;
    if (screen === 'title') { if (ok) startFromTitle(); else if (back) { playMenuSound('back'); menus.lockNavigation(); location.assign('/#menu'); } return; }
    if (screen === 'select') { if (nav) seatMove(i, nav); else if (ok) seatConfirm(i, null); else seatBack(i); return; }
    if (screen === 'vs') { if (ok) vsSkip?.(); return; }

  }

  // ------------------------------------------------------------------ loop
  let previous, acc = 0, alive = true, raf = 0;
  function frame(now) {
    if (!alive) return;
    pollPads(now);
    const dt = previous === undefined || document.hidden ? 0 : Math.min(.1, (now - previous) / 1000);
    previous = now;
    const live = arc.dataset.screen === 'fight' && !paused;
    if (live) {
      syncPadDirs();
      acc += dt;
      while (acc >= STEP) { for (const a of ais) a.step(STEP); game.step(STEP); acc -= STEP; }
      game.render();
      syncHud(dt);
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { clearControls(); for (const f of game.fighters) if (isCpu(f.pid)) game.releaseInput(f.pid); if (arc.dataset.screen === 'fight') pause(true); } previous = undefined; acc = 0; });
  addEventListener('pagehide', (e) => { clearControls(); previous = undefined; acc = 0; if (!e.persisted) { alive = false; cancelAnimationFrame(raf); } });

  // Debug/test hook (read-only state, plus a fast-forward for automated checks).
  window.__solo = { game, ais: () => ais, cycleStage, get stagePick() { return STAGE_CHOICES[stageChoiceIdx]; }, setStage(n) { stage = Math.max(0, Math.min(LADDER - 1, n | 0)); stats.wins = stage; }, get state() { return { screen: arc.dataset.screen, player: player?.id, ladder: ladder.map((c) => c.id), stage, stats: { ...stats }, mode, players: seats.list.map((x) => ({ source: x.source, soft: !!x.soft, connected: x.connected, port: x.port, team: x.team })), lineup: lineup.map((l) => ({ ...l })), cpus: seats.cpus.map((c) => ({ ...c })), teams: [...seats.list, ...seats.cpus].map((x) => x.team), cursors: seats.list.map((_, i) => ({ cursor: seatCursor(i), locked: seatLocked(i) })) }; } };

  // Two random rivals square off on the title card.
  const titlePool = shuffle(SOLO_ROSTER.filter((c) => c.art !== 'placeholder' && c.id !== 'ally_b'));
  const titleSpr = [new SpritePreview($('.arc-tspr-l'), { scale: 2, face: 1 }), new SpritePreview($('.arc-tspr-r'), { scale: 2, face: -1 })];
  fitCanvas($('.arc-tspr-l')); fitCanvas($('.arc-tspr-r'));
  const titleOn = () => { titleSpr.forEach((t, i) => { t.set(titlePool[i].id); t.start(); }); };
  const titleOff = () => titleSpr.forEach((t) => t.stop());
  new MutationObserver(() => { if (arc.dataset.screen === 'title') { titleOn(); kick($('.arc-logo'), 'is-slam'); } else titleOff(); }).observe(arc, { attributes: true, attributeFilter: ['data-screen'] });
  fontsReady.then(() => { if (arc.dataset.screen === 'fight') syncHud(0); });
  void board;

  mountMuteToggle();
  if (fromMenu) enterSelect({ instant: true }); else { titleOn(); setScreen('title'); musicFor('title'); kick($('.arc-logo'), 'is-slam'); $('[data-act=start]').focus({ preventScroll: true }); }
  // musicFor('title') above: the initial screen is already 'title', so setScreen skips musicFor
}
