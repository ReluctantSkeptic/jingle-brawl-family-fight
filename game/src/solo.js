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
import { ArcadeHud } from "./arcadeHud.js";
import { PadTracker, Seats, MAX_PLAYERS, FIGHT_BUTTONS, PAD_LEGEND, BTN, padSource, isPad, buildLineup, teamsReady, TEAM_SHORT, PORT_COLORS } from "./gamepad.js";
import { TEAMS } from "./roster.js";
import { playMusic, stopMusic, playMenuSound, sfx, mountMuteToggle, showMuteToggle } from "./audio.js";

const KEYS = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'jump', ' ': 'jump', a: 'lp', s: 'hp', z: 'lk', x: 'hk', c: 'sp' };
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

// Gentle CPU: slower reactions early, a little smarter up the ladder.
const CPU_LEVELS = [
  { think: 1.35, chain: 0, special: 0, jump: .03, dodge: .2 },
  { think: 1.2, chain: .1, special: .15, jump: .04, dodge: .3 },
  { think: 1.05, chain: .2, special: .22, jump: .05, dodge: .4 },
  { think: .95, chain: .28, special: .28, jump: .06, dodge: .5 },
  { think: .85, chain: .35, special: .32, jump: .07, dodge: .6 },
];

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
      <p class="arc-padhint" aria-label="1 to 4 players: press A or Start on a controller to join">1-4 PLAYERS · CONTROLLERS: PRESS ${glyph("A", "pad")} OR ${glyph("START", "pad")}</p>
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
      <p class="sel-stage" aria-hidden="true"><i>STAGE</i><b class="px-jy">${esc(STAGES[DEFAULT_STAGE].label)}</b></p>
      <button type="button" class="sel-go px-plate is-red" data-act="confirm" aria-label="Fight!"><b class="px-jy">FIGHT!</b></button>
      ${coarse ? "" : prompts([["◀ ▶ ▲ ▼", "MOVE"], ["↵", "SELECT"], ["ESC", "BACK"]])}
      <ol class="sel-join" aria-label="Players" aria-live="polite">${Array.from({ length: MAX_PLAYERS }, (_, i) => `<li class="sel-seat" data-seat="${i}"><i>${i + 1}P</i><b></b><em></em><span></span></li>`).join("")}</ol>
      <div class="sel-cpubtns"><button type="button" data-act="cpu-add" aria-label="Add CPU fighter">+ CPU</button><button type="button" data-act="cpu-del" aria-label="Remove CPU fighter">- CPU</button></div>
      ${prompts([["LB RB", "TEAM", "pad"], ["Y", "+CPU", "pad"], ["X", "-CPU", "pad"], ["LT", "CPU TEAM", "pad"]]).replace('class="px-prompts"', 'class="px-prompts sel-teamhelp sel-th-pad"')}
      ${prompts([["T", "TEAM"], ["C", "+CPU"], ["V", "-CPU"], ["Y", "CPU TEAM"]]).replace('class="px-prompts"', 'class="px-prompts sel-teamhelp sel-th-kb"')}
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
      <div class="arc-btns cont-btns"><button type="button" class="arc-btn px-plate is-hot" data-act="yes"><b class="px-jy">YES</b></button><button type="button" class="arc-btn px-plate" data-act="no"><b class="px-jy">NO</b></button></div>
      ${coarse ? "" : prompts([["↵", "CONTINUE"], ["ESC", "GIVE UP"]])}
      <div class="cont-over" aria-hidden="true">${img("w_gameover")}</div>
    </section>

    <section class="arc-screen arc-results" aria-labelledby="res-h">
      <i class="res-bg px-stripes" aria-hidden="true"></i>
      <h2 id="res-h" class="res-h"><img alt="Arcade Clear!" draggable="false"><b class="res-vs px-jy"></b></h2>
      <div class="res-hero" aria-hidden="true"><i class="res-spot"></i><canvas></canvas><p class="res-who"><b class="px-jy"></b><span></span></p></div>
      <div class="res-rank" aria-label="Rank"><span>RANK</span><img alt="" draggable="false"></div>
      <dl class="res-stats"></dl>
      <div class="arc-btns res-btns"><button type="button" class="arc-btn px-plate is-hot" data-act="again"><b class="px-jy">PLAY AGAIN</b></button><button type="button" class="arc-btn px-plate" data-act="reselect"><b class="px-jy">NEW FIGHTER</b></button><a class="arc-btn px-plate" href="/#menu"><b class="px-jy">MENU</b></a></div>
    </section>

    <section class="arc-screen arc-pause" aria-labelledby="pause-h">
      <h2 id="pause-h" class="pause-h px-title" data-t="Paused"><span>Paused</span></h2>
      <div class="arc-btns is-col"><button type="button" class="arc-btn px-plate is-hot" data-act="resume"><b class="px-jy">RESUME</b></button><button type="button" class="arc-btn px-plate" data-act="restart"><b class="px-jy">RESTART</b></button><button type="button" class="arc-btn px-plate" data-act="reselect"><b class="px-jy">NEW FIGHTER</b></button><a class="arc-btn px-plate" href="/#menu"><b class="px-jy">QUIT</b></a></div>
    </section>
    <aside class="arc-guide arc-xbox" aria-hidden="true">
      <h3>CONTROLLER</h3>
      <ul>
        <li><i class="xb xb-x">X</i><b>JAB</b></li>
        <li><i class="xb xb-y">Y</i><b>BIG PUNCH</b></li>
        <li><i class="xb xb-a">A</i><b>KICK</b></li>
        <li><i class="xb xb-b">B</i><b>BIG KICK</b></li>
        <li><i class="xb xb-t">RB</i><i class="xb xb-t">RT</i><b>SPECIAL</b></li>
        <li><i class="xb xb-t">LB</i><i class="xb xb-t">▲</i><b>JUMP</b></li>
        <li><i class="xb xb-t">L STICK</i><b>MOVE</b></li>
        <li><i class="xb xb-t">START</i><b>PAUSE</b></li>
      </ul>
    </aside>
    <aside class="arc-guide arc-legend" aria-hidden="true">
      <h3>KEYBOARD</h3>
      <ul>
        ${[["◀ ▶", "MOVE"], ["▲", "JUMP"], ["A", "JAB"], ["Z", "KICK"], ["S", "BIG P"], ["X", "BIG K"], ["C", "SP"], ["P", "PAUSE"]].map(([g, t]) => `<li>${g.split(" ").map((x) => `<i class="xb xb-t">${glyph(x)}</i>`).join("")}<b>${t}</b></li>`).join("")}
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
    else if (name === 'fight') { if (game?.phase === 'intro' || game?.phase === 'fight') playMusic('fight'); }
    else if (name === 'results') { if (stats.cleared) sfx.win(); else sfx.gameOver(); stopMusic(); }
    else stopMusic(); // continue countdown, pause
  };
  const setScreen = (name) => { const was = arc.dataset.screen; arc.dataset.screen = name; if (name !== 'fight' && name !== 'pause') arc.classList.remove('is-intro'); arc.scrollTop = arc.scrollLeft = 0; if (was !== name) musicFor(name); };
  const go = (name, swap = () => {}, color) => wipe(arc, () => { swap(); setScreen(name); }, { color });
  const touchSeen = () => { if (arc.dataset.touch !== "1") arc.dataset.touch = "1"; };
  const kick = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };
  addEventListener('touchstart', touchSeen, { passive: true, once: true });
  arc.addEventListener('scroll', () => { arc.scrollTop = arc.scrollLeft = 0; });

  // ------------------------------------------------------------------ board
  const snow = new PixelSnow($('.arc-snow'), { count: 60 });
  const hudDraw = new ArcadeHud(hudCv);
  onBoardScale((bs) => { hudDraw.resize(bs.k); if (arc.dataset.screen === 'fight') syncHud(0); });
  const board = mountBoard(arc, { onChange: (o, w, h) => { snow.resize(w, h); hudDraw.layout(o); if (arc.dataset.screen === 'select') requestAnimationFrame(() => moveCursor(cursor, { sound: false })); } });
  pixelBackdrop($('.arc-backdrop'), "/img/stage.webp", { dark: 0.55 });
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
  const seats = new Seats(MAX_PLAYERS), padT = new PadTracker();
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
    tiles.forEach((t, k) => { t.classList.toggle('is-p1', k === cursor); t.setAttribute('aria-selected', String(k === cursor)); });
    const c = charAt(cursor);
    paintPlate('.sel-p1', c);
    $('.sel-p1').classList.toggle('is-random', !c);
    kick($('.sel-p1'), 'is-swap');
    if (c) p1Big.set(c.id, 'idle'); else { p1Big.art = null; p1Big.draw(0); }
    if (document.activeElement !== tiles[cursor] && arc.dataset.screen === 'select') tiles[cursor].focus({ preventScroll: true });
    if (sound) playMenuSound('focus');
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
    if (!seats.count) seats.join('kb', { soft: true });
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
  const pointerSeat = () => { const k = kbSeat(); return k >= 0 ? k : seats.count === 1 ? 0 : -1; };
  const seatDevice = (i) => { const src = seats.at(i)?.source; return !src ? '' : isPad(src) ? 'PAD ' + (Number(src.slice(4)) + 1) : 'KEYS'; };
  const seatCursor = (i) => (i === 0 ? cursor : seatSel[i]?.cursor ?? 0);
  const seatLocked = (i) => (i === 0 ? p0Locked : !!seatSel[i]?.locked);
  const randomChar = () => { const pool = SOLO_ROSTER.filter((x) => x.art !== 'placeholder'); return pool[Math.floor(Math.random() * pool.length)]; };
  let toastT = 0;
  function toast(text, ms = 2200) { msg.textContent = text; clearTimeout(toastT); toastT = setTimeout(() => { if (msg.textContent === text) msg.textContent = ''; }, ms); }
  function syncSeatSel() {
    for (let i = 1; i < MAX_PLAYERS; i++) {
      if (i < seats.count) seatSel[i] ||= { cursor: (cursor + i * 3) % tiles.length, locked: false, char: null };
      else seatSel[i] = null;
    }
  }
  function stepCursor(cur, dir) {
    const n = cols();
    const delta = { l: -1, r: 1, up: -n, down: n }[dir];
    let i = cur + delta;
    if (i < 0) i += Math.ceil(tiles.length / n) * n;
    if (i >= tiles.length) i = delta > 0 && Math.abs(delta) > 1 ? i % n : i % tiles.length;
    return Math.min(i, tiles.length - 1);
  }
  function seatTo(i, k, { sound = true } = {}) {
    if (i === 0) return moveCursor(k, { sound });
    syncSeatSel(); seatSel[i].cursor = (k + tiles.length) % tiles.length;
    if (sound) playMenuSound('focus');
    paintSeats();
  }
  function seatMove(i, dir) { if (!seatLocked(i)) seatTo(i, stepCursor(seatCursor(i), dir)); }
  function joinSeat(source) {
    const had = seats.has(source);
    const i = seats.join(source);
    if (i < 0) { toast(`${MAX_PLAYERS} PLAYERS MAX`); return -1; }
    if (!had) { sfx.coin(); toast(`${seats.at(i).port}P JOINED`); }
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
    for (let i = 1; i < MAX_PLAYERS; i++) seatSel[i] = rows[i] || null;
    if (rows[0]) { p0Locked = rows[0].locked; p0Char = rows[0].char; if (k === 0) cursor = rows[0].cursor; }
    if (!seats.count) { seats.join('kb', { soft: true }); p0Locked = false; p0Char = null; }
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
    const freePorts = [1, 2, 3, 4].filter((p) => !seats.list.some((x) => x.port === p));
    const p0 = seats.at(0)?.port || 1;
    arc.dataset.p0 = String(p0);
    $('.sel-p1 .sel-badge').textContent = `${p0}P`; $('.sel-p1 .sel-badge').style.background = PORT_COLORS[p0 - 1];
    $$('.sel-seat').forEach((li, i) => {
      const seat = seats.at(i), cpu = !seat ? seats.cpus[i - seats.count] : null, entry = seat || cpu;
      li.dataset.seat = String(seat ? seat.port - 1 : cpu ? 9 : (freePorts[i - seats.total] || 1) - 1);
      li.classList.toggle('is-on', !!entry); li.classList.toggle('is-cpu', !!cpu);
      li.classList.toggle('is-ready', !!cpu || (!!seat && seatLocked(i))); li.classList.toggle('is-off', !!seat && !seat.connected);
      li.dataset.team = entry ? String(entry.team) : '';
      const c = seat ? charAt(seatCursor(i)) : cpu ? BY_ID[cpu.char] : null;
      li.querySelector('i').textContent = cpu ? 'CPU' : seat ? `${seat.port}P` : `${freePorts[i - seats.total] || '-'}P`;
      li.querySelector('b').textContent = !entry ? (seats.full ? '-' : 'PRESS A') : seat && !seat.connected ? 'RECONNECT' : seat && seatLocked(i) ? 'READY!' : c ? c.name : 'RANDOM';
      li.querySelector('em').textContent = entry ? TEAM_SHORT[entry.team] : '';
      li.querySelector('span').textContent = seat ? seatDevice(i) : cpu ? 'CPU' : 'TO JOIN';
      li.title = entry ? `${cpu ? 'CPU' : `${seat.port}P · ${seatDevice(i)}`} · Team ${TEAMS[entry.team].short} (click to switch${seat && !seat.connected ? '; its controller is unplugged' : ''})` : 'Press A on a controller to join';
    });
    $('[data-act=cpu-add]').disabled = seats.full; $('[data-act=cpu-del]').disabled = !seats.cpus.length;
    paint2P();
  }
  // ---- team + CPU controls (any human seat; pads: LB/RB, Y, X, LT; keyboard: T, C, V, Y)
  function setTeam(i, t) {
    const s = seats.at(i);
    if (selectLocked || !s || seatLocked(i) || s.team === t) return;
    s.team = t; playMenuSound('focus'); toast(`${s.port}P · TEAM ${TEAMS[t].short.toUpperCase()}`, 1200); paintSeats();
  }
  function addCpu(i) {
    if (selectLocked || arc.dataset.screen !== 'select') return;
    const taken = new Set([...seats.list.map((_, k) => charAt(seatCursor(k))?.id), ...seats.cpus.map((c) => c.char)]);
    const pool = SOLO_ROSTER.filter((c) => c.art !== 'placeholder' && c.id !== 'ally_b');
    const fresh = pool.filter((c) => !taken.has(c.id));
    const pick = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length ? fresh : pool).length)];
    const mine = seats.at(i)?.team ?? 0;
    const k = seats.addCpu(pick.id, 1 - mine);
    if (k < 0) { toast(`${MAX_PLAYERS} FIGHTERS MAX`); return; }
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
      panel.querySelector('.sel-badge').textContent = 'CPU';
      panel.classList.remove('is-picked', 'is-random'); cpuBig.art = null; cpuBig.draw(0);
      paintPlate('.sel-cpu', null); panel.querySelector('.sel-name').textContent = 'CPU'; panel.querySelector('.sel-title').textContent = `${LADDER} rivals await`;
      return;
    }
    tiles.forEach((t) => t.classList.remove('is-cpu'));
    // 2P when a second person is in; otherwise the first CPU you added.
    const human = seats.count > 1, c = human ? charAt(seatSel[1].cursor) : BY_ID[seats.cpus[0].char], id = (human ? '2P:' : 'CPU:') + (c ? c.id : '');
    const rb = panel.querySelector('.sel-badge');
    rb.textContent = human ? `${seats.at(1).port}P` : 'CPU'; rb.style.background = human ? PORT_COLORS[seats.at(1).port - 1] : '';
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
    if (!teamsReady(lobbyEntries())) {
      // Everyone is on one team: nobody can fight yet. Unlock this player so they can switch.
      if (i === 0) { p0Locked = false; p0Char = null; } else { seatSel[i].locked = false; seatSel[i].char = null; }
      playMenuSound('back'); toast('NEED A FIGHTER ON EACH TEAM · SWITCH TEAM OR ADD CPU', 3500); paintSeats();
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
  // Click a row of the player list to switch that fighter's team.
  $$('.sel-seat').forEach((li, i) => li.addEventListener('click', () => {
    if (selectLocked || arc.dataset.screen !== 'select') return;
    if (i < seats.count && !seats.at(i).connected) { toast(`${seats.at(i).port}P LEFT`); dropSeat(seats.at(i).source); paintSeats(); }
    else if (i < seats.count) setTeam(i, 1 - seats.at(i).team);
    else if (seats.cpus[i - seats.count]) { const c = seats.cpus[i - seats.count]; c.team = 1 - c.team; playMenuSound('focus'); paintSeats(); }
  }));
  async function lockVersus() {
    selectLocked = true; clearInterval(cpuRoam); clearInterval(selTimer); grid.classList.add('is-locked'); arc.classList.add('is-locked');
    // Locked seats play (an unplugged one stands in place until its controller comes back);
    // an unplugged seat that never locked sits this match out but keeps its number.
    const humans = seats.list.map((s, i) => ({ s, i })).filter(({ i }) => seatLocked(i))
      .map(({ s, i }) => ({ char: (i === 0 ? p0Char : seatSel[i].char).id, team: s.team, port: s.port, seat: i }));
    lineup = buildLineup(humans, seats.cpus);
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
  async function versus(before = () => {}) {
    const token = ++vsToken;
    const vsMode = mode === 'versus';
    const rival = vsMode ? BY_ID[sideOfLineup(1)[0].char] : ladder[stage];
    const stageEntry = STAGES[(vsMode ? rematches : stage) % 2 === 0 ? DEFAULT_STAGE : 0];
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
    const stageReady = stageEntry.native ? game.houseBackdrop.prepare(stageEntry.url).ready : villageReady;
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
    game.stageId = stageEntry.native && game.houseBackdrop.load?.decoded ? stageEntry.id : STAGES[0].id;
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
    }).then(() => $('[data-act=again]').focus({ preventScroll: true }));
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
    paused = on;
    clearControls();
    if (on) { setScreen('pause'); $('[data-act=resume]').focus({ preventScroll: true }); }
    else { setScreen('fight'); previous = undefined; }
  }

  // ------------------------------------------------------------------ CPU
  const makeAi = (pid) => ({
    wait: .6, want: 150, chain: null,
    reset() { this.wait = .7; this.want = 150; this.chain = null; this.specialCheck = 1.5; },
    step(dt) {
      if (game.phase !== 'fight') return;
      const cpu = game.get(pid), p = cpu && game.nearestEnemy(cpu);
      if (!p || !cpu || p.ko || cpu.ko) { game.releaseInput(pid); return; }
      const L = CPU_LEVELS[Math.min(mode === 'versus' ? 2 : stage, CPU_LEVELS.length - 1)];
      const dx = p.x - cpu.x, dist = Math.abs(dx), side = Math.sign(dx) || cpu.face;
      this.wait -= dt; this.specialCheck -= dt;
      // the jump rule (FGDF-25): a special coming along the floor can only be jumped; roll once per incoming special, at ~230 px
      const inc = game.incomingSpecial(cpu);
      if (inc < 230) { if (!this.dodgeRolled) { this.dodgeRolled = true; if (Math.random() < L.dodge && !cpu.cast && !cpu.mode) { game.releaseInput(pid); game.jump(pid); return; } } }
      else this.dodgeRolled = false;
      if (this.chain && cpu.atk && cpu.atk.hit.size) { game.attack(pid, this.chain); this.chain = null; }
      if (cpu.atk || cpu.stun > 0 || cpu.mode || cpu.cast) { if (cpu.stun > 0) game.releaseInput(pid); return; }
      if (cpu.meter >= 100 && L.special && this.specialCheck <= 0) {
        this.specialCheck = 1;
        if (Math.random() < L.special && dist > 300) {   // every special crosses the screen (jump rule): fire it from range
          game.releaseInput(pid); game.aim(cpu, side); game.attack(pid, 'sp', side); return; }
      }
      const go = dist > this.want;
      game.setInput(pid, { l: go && dx < 0, r: go && dx > 0 });
      if (go || this.wait > 0) return;
      game.releaseInput(pid);
      game.aim(cpu, side);
      if (Math.random() < L.jump) game.jump(pid);
      const r = Math.random();
      const move = dist < 135 ? (r < .45 ? 'lp' : r < .8 ? 'lk' : 'hp') : (r < .55 ? 'lk' : 'hk');
      game.attack(pid, move, side);
      this.chain = Math.random() < L.chain ? (move === 'lp' ? 'lk' : move === 'lk' ? 'hk' : null) : null;
      this.wait = L.think * (.75 + Math.random() * .5);
      this.want = 135 + Math.random() * 40;
    },
  });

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
      if (move === 'l' || move === 'r') arrows.release(`pointer:${ev.pointerId}`);
      button.classList.toggle('pressed', (move === 'l' || move === 'r') && arrows.has(move));
    };
    button.addEventListener('pointerdown', (ev) => {
      if (ev.button !== 0 || arc.dataset.screen !== 'fight') return;
      ev.preventDefault(); unlockAudio(ev);
      button.setPointerCapture?.(ev.pointerId); button.classList.add('pressed');
      if (ev.pointerType === 'touch') { touchSeen(); navigator.vibrate?.(8); }
      if (move === 'l' || move === 'r') arrows.press(`pointer:${ev.pointerId}`, move);
      else { action(move); if (move !== 'jump') setTimeout(() => { if (!arrows.has(move)) button.classList.remove('pressed'); }, 110); }
    });
    for (const e of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(e, stop);
    button.addEventListener('click', (ev) => { if (ev.detail === 0) action(move); });
    button.addEventListener('contextmenu', (ev) => ev.preventDefault());
  }

  function onKey(ev) {
    const screen = arc.dataset.screen;
    const k = ev.key;
    const down = ev.type === 'keydown';
    if (screen === 'fight') {
      const move = KEYS[k.length === 1 ? k.toLowerCase() : k];
      if (down && (k === 'Escape' || k === 'p' || k === 'P' || k === 'Enter')) { ev.preventDefault(); pause(true); return; }
      if (!move) return;
      const direction = move === 'l' || move === 'r';
      const source = 'key:' + (ev.code || k);
      if (!down && direction) { arrows.release(source); return; }
      ev.preventDefault();
      if (!down || ev.repeat) return;
      unlockAudio(ev);
      if (direction) arrows.press(source, move); else action(move);
      return;
    }
    if (!down) return;
    if (screen === 'title' && (k === 'Enter' || k === ' ')) { ev.preventDefault(); unlockAudio(ev); seats.join('kb'); startFromTitle(); return; }
    if (screen === 'title' && k === 'Escape') { location.assign('/#menu'); return; }
    if (screen === 'select') {
      if (selectLocked) return;
      const dir = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'up', ArrowDown: 'down' }[k];
      const ok = k === 'Enter' || k === ' ' || k === 'a' || k === 'A';
      const back = k === 'Escape' || k === 'Backspace';
      const extra = { t: 'team', c: 'add', v: 'del', y: 'flip' }[k.length === 1 ? k.toLowerCase() : ''];
      if (!dir && !ok && !back && !extra) return;
      ev.preventDefault();
      let i = kbSeat();
      if (i < 0) {
        // Pads already hold the seats: Enter joins the keyboard as the next player.
        if (ok) { unlockAudio(ev); joinSeat('kb'); }
        return;
      }
      seats.join('kb'); // the keyboard is in use, so it is no longer a soft placeholder
      if (extra === 'team') setTeam(i, 1 - seats.at(i).team);
      else if (extra === 'add') addCpu(i); else if (extra === 'del') removeCpu(); else if (extra === 'flip') flipCpu();
      else if (dir) seatMove(i, dir); else if (ok) seatConfirm(i, ev); else seatBack(i);
      return;
    }
    if (screen === 'vs' && (k === 'Enter' || k === ' ')) { ev.preventDefault(); vsSkip?.(); return; }
    if (screen === 'cont' && (k === 'Enter' || k === ' ')) { ev.preventDefault(); if (document.activeElement?.dataset?.act !== 'no') continueYes(); else continueNo(); return; }
    if (screen === 'cont' && k === 'Escape') { ev.preventDefault(); continueNo(); return; }
    if (screen === 'pause' && (k === 'Escape' || k === 'p' || k === 'P')) { ev.preventDefault(); pause(false); return; }
  }
  function backToTitle() { playMenuSound('back'); clearInterval(cpuRoam); clearInterval(selTimer); seats.clearCpus(); wipe(arc, () => { setScreen('title'); p1Big.stop(); cpuBig.stop(); $('[data-act=start]').focus({ preventScroll: true }); }, { color: 'b' }); }
  addEventListener('keydown', onKey);
  addEventListener('keyup', onKey);
  addEventListener('blur', clearControls);
  $('.arc-vs').addEventListener('pointerdown', () => vsSkip?.());

  root.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'back') { e.preventDefault(); backToTitle(); return; }
    unlockAudio(e);
    if (act === 'start') startFromTitle();
    else if (act === 'cpu-add') addCpu(Math.max(0, pointerSeat()));
    else if (act === 'cpu-del') removeCpu();
    else if (act === 'confirm') { const ps = pointerSeat(); if (ps >= 0) seatConfirm(ps, e); }
    else if (act === 'yes') continueYes();
    else if (act === 'no') continueNo();
    else if (act === 'again' && mode === 'versus') rematch();
    else if (act === 'again') { stage = 0; buildLadder(); Object.assign(stats, { wins: 0, rounds: 0, lost: 0, perfects: 0, best: 0, specials: 0, cleared: false, continues: 0, started: performance.now() }); versus(() => resSpr.stop()); }
    else if (act === 'reselect') { resSpr.stop(); roundToken++; paused = false; arc.classList.remove('is-fighting'); game.phase = 'idle'; enterSelect(); }
    else if (act === 'pause') pause(true);
    else if (act === 'resume') pause(false);
    else if (act === 'restart') { paused = false; roundToken++; game.phase = 'idle'; startMatch(rival); }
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
  function pollPads(now) {
    // Browsers stop reporting pads to a window that is not focused. That is not an unplug: hold the
    // last state, so alt-tabbing never drops anybody's seat.
    if (!document.hasFocus()) return;
    let list = [];
    try { list = navigator.getGamepads ? Array.from(navigator.getGamepads()) : []; } catch { list = []; }
    for (const e of padT.poll(list, now / 1000)) onPad(e);
  }
  // Held stick / d-pad -> walking, re-read every frame so a direction held across
  // a round start or an unpause keeps walking.
  function syncPadDirs() {
    for (const seat of seats.list) {
      if (!isPad(seat.source)) continue;
      const st = padT.state(Number(seat.source.slice(4)));
      const d = padDir(seat.source), want = st?.l ? 'l' : st?.r ? 'r' : null;
      if (want) d.press('stick', want); else d.release('stick');
    }
  }
  function onPad(e) {
    const source = padSource(e.index), screen = arc.dataset.screen;
    let i = seats.indexOf(source);
    if (e.type === 'connect') {
      arc.classList.add('pad-seen');
      if (i >= 0) { seats.setConnected(source, true); toast(`${seats.at(i).port}P CONTROLLER BACK`); }
      else if (screen === 'select' || screen === 'title') {
        const gone = seats.list.find((x) => !x.connected);
        toast(gone ? `CONTROLLER CONNECTED · PRESS A TO TAKE ${gone.port}P` : seats.full ? 'CONTROLLER CONNECTED · 4 PLAYERS MAX' : 'CONTROLLER CONNECTED · PRESS A TO JOIN');
      }
      paintSeats();
      return;
    }
    if (e.type === 'disconnect') {
      padArrows.get(source)?.clear();
      if (i < 0) return;
      // The seat, its number, team and fighter all stay. Nobody else is renumbered and nothing
      // is removed; the same pad (or a new pad pressing A) takes the seat back.
      seats.setConnected(source, false); toast(`${seats.at(i).port}P CONTROLLER UNPLUGGED · PRESS A ON A PAD TO TAKE IT BACK`, 5000); paintSeats();
      if (screen === 'fight' && livePid(i)) pause(true);
      return;
    }
    if (e.type === 'up') return;
    if (i < 0) {
      // A or START on a pad without a seat asks to join.
      if (e.type !== 'down' || (e.button !== BTN.A && e.button !== BTN.START)) return;
      // A replacement (or re-indexed) pad takes over an unplugged seat before anyone new is added.
      const back = seats.claim(source);
      if (back >= 0) {
        for (const k of [...padArrows.keys()]) if (!seats.has(k)) { padArrows.get(k).clear(); padArrows.delete(k); }
        toast(`${seats.at(back).port}P CONTROLLER BACK`, 3000); sfx.coin(); paintSeats();
        return;
      }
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
    if (e.type === 'down' && (e.button === BTN.START || e.button === BTN.BACK)) { if (livePid(i)) pause(true); return; }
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
    if (screen === 'select' && down) {
      // Teams and CPUs: LB/L1 Candy Cane, RB/R1 Evergreen, Y/triangle add CPU, X/square remove CPU, LT/L2 switch the newest CPU's team.
      if (e.button === BTN.LB) return setTeam(i, 0);
      if (e.button === BTN.RB) return setTeam(i, 1);
      if (e.button === BTN.Y) return addCpu(i);
      if (e.button === BTN.X) return removeCpu();
      if (e.button === BTN.LT) return flipCpu();
    }
    if (!nav && !ok && !back) return;
    if (screen === 'title') { if (ok) startFromTitle(); else if (back) location.assign('/#menu'); return; }
    if (screen === 'select') { if (nav) seatMove(i, nav); else if (ok) seatConfirm(i, null); else seatBack(i); return; }
    if (screen === 'vs') { if (ok) vsSkip?.(); return; }
    if (screen === 'pause' && (back || (down && e.button === BTN.START))) { pause(false); return; }
    if (screen === 'cont' && back) { continueNo(); return; }
    // Continue, pause and results: the d-pad moves over the buttons, A presses one.
    const btns = $$(`.arc-${screen} .arc-btn`);
    if (!btns.length) return;
    let k = btns.indexOf(document.activeElement);
    if (nav) { k = (k + (nav === 'up' || nav === 'l' ? -1 : 1) + btns.length) % btns.length; btns[k].focus({ preventScroll: true }); playMenuSound('focus'); return; }
    if (ok) (btns[k] || btns[0]).click();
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
  window.__solo = { game, setStage(n) { stage = Math.max(0, Math.min(LADDER - 1, n | 0)); stats.wins = stage; }, get state() { return { screen: arc.dataset.screen, player: player?.id, ladder: ladder.map((c) => c.id), stage, stats: { ...stats }, mode, players: seats.list.map((x) => ({ source: x.source, soft: !!x.soft, connected: x.connected, port: x.port, team: x.team })), lineup: lineup.map((l) => ({ ...l })), cpus: seats.cpus.map((c) => ({ ...c })), teams: [...seats.list, ...seats.cpus].map((x) => x.team), cursors: seats.list.map((_, i) => ({ cursor: seatCursor(i), locked: seatLocked(i) })) }; } };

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
  const fromMenu = /[?&]arcade\b/.test(location.search);
  if (fromMenu) enterSelect({ instant: true }); else { titleOn(); setScreen('title'); kick($('.arc-logo'), 'is-slam'); $('[data-act=start]').focus({ preventScroll: true }); }
}
