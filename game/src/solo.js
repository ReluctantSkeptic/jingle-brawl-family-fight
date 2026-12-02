// ARCADE 1P: title -> select -> VS -> best of 3 -> next CPU (5-fighter ladder)
// or continue -> final results. Runs fully client side; uses the shared engine.
import { directionInput } from "./directionInput.js";
import { BY_ID, FAMILIES, FAMILY_ROSTERS } from "./roster.js";
import { STAGES } from "./stages.js";
import { portraitUrl } from "./hatch.js";
import { SpritePreview } from "./spritePreview.js";

const KEYS = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'jump', ' ': 'jump', a: 'lp', s: 'hp', z: 'lk', x: 'hk', c: 'sp' };
const STEP = 1 / 60;
const LADDER = 5, WINS = 2, CONTINUE_FROM = 9;
const attacks = new Set(['lp', 'hp', 'lk', 'hk', 'sp']);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const motionOK = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;

// Every fighter the multiplayer fight can render, once, in party order.
export const SOLO_ROSTER = [...new Set([...FAMILY_ROSTERS.stasyuk, ...FAMILY_ROSTERS.kibitskiy])].map((id) => BY_ID[id]).filter(Boolean);
const dupes = new Set(SOLO_ROSTER.map((c) => c.name).filter((n, i, a) => a.indexOf(n) !== i));
const familyOf = (c) => c.families.length > 1 ? "Both families" : FAMILIES[c.families[0]]?.short + " family";
const subtitle = (c) => (c.title && c.title !== "Coming Soon" ? c.title : familyOf(c));
const plateName = (c) => dupes.has(c.name) ? `${c.name}` : c.name;
const tagFor = (c) => dupes.has(c.name) ? (FAMILIES[c.families[0]]?.short || "") : "";

// Gentle CPU: slower reactions early, a little smarter up the ladder.
const CPU_LEVELS = [
  { think: 1.35, chain: 0, special: 0, jump: .03, label: "Easy" },
  { think: 1.2, chain: .1, special: .15, jump: .04, label: "Easy" },
  { think: 1.05, chain: .2, special: .22, jump: .05, label: "Normal" },
  { think: .95, chain: .28, special: .28, jump: .06, label: "Normal" },
  { think: .85, chain: .35, special: .32, jump: .07, label: "Boss" },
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
  return `<button type="button" class="sel-tile${c.art === "placeholder" ? " is-soon" : ""}" data-id="${c.id}" data-i="${i}" role="option" aria-selected="false" aria-label="${esc(c.name)}${tag ? " (" + esc(tag) + ")" : ""}">
    <img src="${portraitUrl(c.id)}" alt="" draggable="false" decoding="async" loading="${i < 12 ? "eager" : "lazy"}">
    <b>${esc(c.name)}</b>${tag ? `<em>${esc(tag)}</em>` : ""}
  </button>`;
}

function callText(text) {
  return `<span class="co-ex" aria-hidden="true">${esc(text)}</span><span class="co-fg">${esc(text)}</span>`;
}

function hudSide(side) {
  return `<div class="hud-side" data-side="${side}">
    <div class="hud-face"><img alt="" draggable="false"></div>
    <div class="hud-bar"><i class="hud-lag"></i><i class="hud-hp"></i><i class="hud-gloss"></i></div>
    <div class="hud-plate"><b class="hud-name"></b><span class="hud-pips"><i></i><i></i></span></div>
    <div class="hud-sp"><i></i><span>Special</span></div>
    <div class="hud-combo" aria-live="polite"><b></b><span>Hits</span><em></em></div>
  </div>`;
}

export async function mountSolo({ Game, loadFighter, unlockAudio = () => {} }) {
  const root = document.getElementById('app');
  document.body.className = 'page-solo';
  await loadSheet(root);
  const coarse = matchMedia('(pointer: coarse)').matches;
  root.innerHTML = `<main class="arc" data-screen="title" data-touch="${coarse ? 1 : 0}">
    <div class="arc-bg" aria-hidden="true"><i class="arc-bg-img"></i><i class="arc-rays"></i><i class="arc-shade"></i></div>
    <div class="arc-snow" aria-hidden="true">${Array.from({ length: 30 }, (_, i) => `<b style="--x:${(i * 37) % 100};--d:${7 + (i % 6)};--s:${3 + (i % 4) * 2};--delay:${-(i * .81).toFixed(2)}"></b>`).join("")}</div>

    <section class="arc-screen arc-title" aria-label="Arcade mode">
      <h1 class="arc-logo"><span class="arc-l1">Jingle Brawl</span><span class="arc-l2">Arcade Mode</span></h1>
      <p class="arc-sub">5 rivals · best of 3 rounds · 1 player vs CPU</p>
      <button type="button" class="arc-press" data-act="start"><span>${coarse ? "Tap to start" : "Press start"}</span></button>
      <a class="arc-home" href="/#menu"><i aria-hidden="true">◀</i> Main menu</a>
      <canvas class="arc-tspr arc-tspr-l" aria-hidden="true"></canvas><canvas class="arc-tspr arc-tspr-r" aria-hidden="true"></canvas>
    </section>

    <section class="arc-screen arc-select" aria-labelledby="sel-h">
      <header class="sel-head">
        <a class="arc-home" href="/#menu" data-act="back"><i aria-hidden="true">◀</i> Back</a>
        <h2 id="sel-h"><span>Select your fighter</span></h2>
        <span class="sel-count">${SOLO_ROSTER.length} fighters</span>
      </header>
      <div class="sel-p sel-p1">
        <span class="sel-badge">1P</span>
        <canvas class="sel-big" aria-hidden="true"></canvas>
        <div class="sel-plate"><b class="sel-name"></b><span class="sel-title"></span><span class="sel-special"><i>Special</i><em></em></span></div>
      </div>
      <div class="sel-p sel-cpu">
        <span class="sel-badge">CPU</span>
        <canvas class="sel-big" aria-hidden="true"></canvas>
        <div class="sel-mystery" aria-hidden="true">?</div>
        <div class="sel-plate"><b class="sel-name">CPU</b><span class="sel-title">5 rivals await</span></div>
      </div>
      <div class="sel-grid" role="listbox" aria-label="Fighters">${SOLO_ROSTER.map(tile).join("")}<button type="button" class="sel-tile sel-random" data-id="random" role="option" aria-label="Random fighter"><span aria-hidden="true">?</span><b>Random</b></button></div>
      <footer class="sel-foot">
        <p class="arc-keys">${coarse ? "Tap a fighter · tap again or press FIGHT" : "<span><kbd>←</kbd><kbd>→</kbd><kbd>↑</kbd><kbd>↓</kbd> Move</span><span><kbd>Enter</kbd> Select</span><span><kbd>Esc</kbd> Back</span>"}</p>
        <button type="button" class="sel-go" data-act="confirm">Fight! <i aria-hidden="true">▶</i></button>
      </footer>
    </section>

    <section class="arc-screen arc-vs" aria-live="polite" aria-label="Versus">
      <p class="vs-stage"></p>
      <div class="vs-side vs-l"><canvas aria-hidden="true"></canvas><div class="vs-name"><b></b><span></span></div></div>
      <div class="vs-side vs-r"><canvas aria-hidden="true"></canvas><div class="vs-name"><b></b><span></span></div></div>
      <div class="vs-mark" aria-hidden="true">${callText("VS")}</div>
      <ol class="vs-ladder" aria-label="Ladder"></ol>
      <p class="vs-tip"></p>
    </section>

    <section class="arc-fight" aria-label="Fight">
      <div class="arc-view">
        <canvas width="1920" height="1080" aria-label="Jingle Brawl arena"></canvas>
        <div class="arc-hud" aria-hidden="true">
          ${hudSide("p1")}
          <div class="hud-mid"><b class="hud-time">99</b><span class="hud-round">Round 1</span></div>
          ${hudSide("cpu")}
        </div>
        <div class="arc-callouts" aria-live="assertive"></div>
        <button type="button" class="arc-pausebtn" data-act="pause" aria-label="Pause"><i></i><i></i></button>
        <i class="arc-flash" aria-hidden="true"></i>
      </div>
      <p class="arc-tipbar" aria-hidden="true"><span>Jab</span><i>▶</i><span>Kick</span><i>▶</i><span>Big Kick</span><em>= combo!</em></p>
      <div class="arc-pad" aria-label="Game controls">
        <div class="pad-move">
          <button type="button" data-control="l" aria-label="Move left"><i class="pad-arrow"></i></button>
          <button type="button" data-control="jump" aria-label="Jump"><i class="pad-arrow"></i><span>Jump</span></button>
          <button type="button" data-control="r" aria-label="Move right"><i class="pad-arrow"></i></button>
        </div>
        <div class="pad-hit">
          <button type="button" data-control="lp" class="pad-lp"><b>Jab</b></button>
          <button type="button" data-control="hp" class="pad-hp" aria-label="Big punch"><b>Big<br>Punch</b></button>
          <button type="button" data-control="lk" class="pad-lk"><b>Kick</b></button>
          <button type="button" data-control="hk" class="pad-hk" aria-label="Big kick"><b>Big<br>Kick</b></button>
          <button type="button" data-control="sp" class="pad-sp" aria-label="Special"><i class="pad-ring"></i><b>Special</b></button>
        </div>
      </div>
      <p class="arc-legend" aria-hidden="true"><span><kbd>←</kbd><kbd>→</kbd> Move</span><span><kbd>↑</kbd> Jump</span><span><kbd>A</kbd> Jab</span><span><kbd>Z</kbd> Kick</span><span><kbd>S</kbd> Big Punch</span><span><kbd>X</kbd> Big Kick</span><span><kbd>C</kbd> Special</span><span><kbd>Esc</kbd> Pause</span></p>
    </section>

    <section class="arc-screen arc-cont" aria-labelledby="cont-h">
      <canvas class="cont-spr" aria-hidden="true"></canvas>
      <h2 id="cont-h" class="cont-h">${callText("Continue?")}</h2>
      <b class="cont-n" aria-live="polite">9</b>
      <div class="arc-btns"><button type="button" class="arc-btn is-main" data-act="yes">Yes, rematch</button><button type="button" class="arc-btn" data-act="no">No</button></div>
    </section>

    <section class="arc-screen arc-results" aria-labelledby="res-h">
      <h2 id="res-h" class="res-h">${callText("Arcade Clear!")}</h2>
      <div class="res-body">
        <figure class="res-art"><img alt="" draggable="false"><canvas aria-hidden="true"></canvas><figcaption></figcaption></figure>
        <dl class="res-stats"></dl>
      </div>
      <div class="arc-btns"><button type="button" class="arc-btn is-main" data-act="again">Play again</button><button type="button" class="arc-btn" data-act="reselect">Change fighter</button><a class="arc-btn" href="/#menu">Main menu</a></div>
    </section>

    <section class="arc-screen arc-pause" aria-labelledby="pause-h">
      <h2 id="pause-h" class="pause-h">Paused</h2>
      <div class="arc-btns is-col"><button type="button" class="arc-btn is-main" data-act="resume">Resume</button><button type="button" class="arc-btn" data-act="restart">Restart match</button><button type="button" class="arc-btn" data-act="reselect">Change fighter</button><a class="arc-btn" href="/#menu">Quit to menu</a></div>
    </section>
    <p class="arc-msg" role="status"></p>
  </main>`;

  const $ = (s) => root.querySelector(s);
  const $$ = (s) => [...root.querySelectorAll(s)];
  const arc = $('.arc'), canvas = $('.arc-view canvas'), view = $('.arc-view'), callouts = $('.arc-callouts'), msg = $('.arc-msg');
  const setScreen = (name) => { arc.dataset.screen = name; };
  const touchSeen = () => { if (arc.dataset.touch !== "1") arc.dataset.touch = "1"; };
  addEventListener('touchstart', touchSeen, { passive: true, once: true });

  // ------------------------------------------------------------------ game + art
  class SoloGame extends Game {
    drawHud() {} drawTag() {} drawResult() {} drawCombos() {}
    drawBanner() {} drawVersus() {}
  }
  const art = { sprites: {}, poses: {}, faces: {}, stage: null };
  const village = new Image(); village.src = STAGES[0].url;
  let villageReady = village.decode().then(() => true).catch(() => false), stageRetry = 0;
  const stats = { wins: 0, rounds: 0, lost: 0, perfects: 0, best: 0, specials: 0, started: 0, cleared: false };
  let player = null, ladder = [], stage = 0;
  let slow = 0;
  const hooks = {
    onCombo: (pid, n) => { const side = pid === 'human' ? 'p1' : pid === 'cpu' ? 'cpu' : null; if (side) showCombo(side, n); if (pid === 'human') stats.best = Math.max(stats.best, n); },
    onSpecial: (f) => { if (f.pid === 'human') stats.specials++; },
    onHit: (_v, _d, _a, heavy) => { if (heavy) flash(.25); },
    onRoundEnd: (w) => roundOver(w),
  };
  const game = new SoloGame(canvas, art, hooks);
  game.reduceStageMotion = () => !motionOK();

  // ------------------------------------------------------------------ HUD
  const hud = Object.fromEntries(['p1', 'cpu'].map((side) => {
    const el = $(`.hud-side[data-side=${side}]`);
    return [side, { el, face: el.querySelector('.hud-face img'), hp: el.querySelector('.hud-hp'), lag: el.querySelector('.hud-lag'), name: el.querySelector('.hud-name'),
      pips: [...el.querySelectorAll('.hud-pips i')], sp: el.querySelector('.hud-sp i'), spBox: el.querySelector('.hud-sp'), combo: el.querySelector('.hud-combo'), last: {} }];
  }));
  const time = $('.hud-time'), roundLabel = $('.hud-round');
  const specialBtn = $('[data-control=sp]'), ring = $('.pad-ring');
  function setHudFighters(p, c) {
    hud.p1.face.src = portraitUrl(p.id); hud.p1.name.textContent = p.name;
    hud.cpu.face.src = portraitUrl(c.id); hud.cpu.name.textContent = c.name;
  }
  function syncHud() {
    for (const [side, pid, team] of [['p1', 'human', 0], ['cpu', 'cpu', 1]]) {
      const h = hud[side], f = game.get(pid); if (!f) continue;
      const hp = Math.max(0, f.hp / f.maxHp), lag = Math.max(hp, game.hpLag[team]);
      const meter = Math.round(f.meter);
      if (h.last.hp !== hp) { h.hp.style.transform = `scaleX(${hp})`; h.el.classList.toggle('is-low', hp > 0 && hp < .25); h.last.hp = hp; }
      if (h.last.lag !== lag) { h.lag.style.transform = `scaleX(${lag})`; h.last.lag = lag; }
      if (h.last.m !== meter) { h.sp.style.transform = `scaleX(${meter / 100})`; h.spBox.classList.toggle('is-full', meter >= 100); h.last.m = meter; }
      const wins = game.score[team];
      if (h.last.w !== wins) { h.pips.forEach((p, i) => p.classList.toggle('is-won', i < wins)); h.last.w = wins; }
    }
    const t = String(Math.max(0, Math.ceil(game.timer)));
    if (time.textContent !== t) { time.textContent = t; time.classList.toggle('is-low', +t <= 10); }
    const m = Math.round(game.get('human')?.meter || 0);
    const lock = game.phase !== 'fight' || m < 100;
    if (specialBtn.disabled !== lock) specialBtn.disabled = lock;
    ring.style.setProperty('--m', m);
    specialBtn.classList.toggle('is-ready', m >= 100);
  }
  const comboTimers = {};
  function showCombo(side, n) {
    const el = hud[side].combo;
    el.querySelector('b').textContent = n;
    el.querySelector('em').textContent = n >= 5 ? 'Awesome!' : n === 4 ? 'Great!' : n === 3 ? 'Nice!' : '';
    el.classList.remove('is-on'); void el.offsetWidth; el.classList.add('is-on');
    clearTimeout(comboTimers[side]); comboTimers[side] = setTimeout(() => el.classList.remove('is-on'), 1300);
  }
  function flash(strength = .6) {
    const f = $('.arc-flash'); f.style.setProperty('--a', strength);
    f.classList.remove('is-on'); void f.offsetWidth; f.classList.add('is-on');
  }
  function callout(text, kind, ms = 1400) {
    const el = document.createElement('div');
    el.className = 'co co-' + kind; el.style.setProperty('--ms', ms + 'ms');
    el.innerHTML = callText(text);
    callouts.append(el);
    setTimeout(() => el.remove(), ms + 80);
    return el;
  }
  function clearCallouts() { callouts.replaceChildren(); }

  // ------------------------------------------------------------------ select
  const tiles = $$('.sel-tile'), grid = $('.sel-grid');
  const p1Big = new SpritePreview($('.sel-p1 .sel-big'), { scale: 3, face: 1 });
  const cpuBig = new SpritePreview($('.sel-cpu .sel-big'), { scale: 3, face: -1 });
  let cursor = 0, cpuCursor = 5, selectLocked = false, cpuRoam = 0;
  function cols() { return getComputedStyle(grid).gridTemplateColumns.split(' ').length || 1; }
  function charAt(i) { const id = tiles[i]?.dataset.id; return id && id !== 'random' ? BY_ID[id] : null; }
  function paintPlate(sel, c) {
    const box = $(sel);
    box.querySelector('.sel-name').textContent = c ? plateName(c) : 'Random';
    box.querySelector('.sel-title').textContent = c ? subtitle(c) + (dupes.has(c.name) ? ` · ${familyOf(c)}` : '') : 'Let fate decide';
    const sp = box.querySelector('.sel-special em'); if (sp) sp.textContent = c ? c.special : '???';
  }
  function moveCursor(i, { sound = true } = {}) {
    cursor = (i + tiles.length) % tiles.length;
    tiles.forEach((t, k) => { t.classList.toggle('is-p1', k === cursor); t.setAttribute('aria-selected', String(k === cursor)); });
    const c = charAt(cursor);
    paintPlate('.sel-p1', c);
    $('.sel-p1').classList.toggle('is-random', !c);
    $('.sel-p1').classList.remove('is-swap'); void $('.sel-p1').offsetWidth; $('.sel-p1').classList.add('is-swap');
    if (c) p1Big.set(c.id, 'idle'); else { p1Big.art = null; p1Big.draw(0); }
    if (document.activeElement !== tiles[cursor] && arc.dataset.screen === 'select') tiles[cursor].focus({ preventScroll: true });
    tiles[cursor].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    void sound;
  }
  function moveCpu(i) {
    cpuCursor = (i + tiles.length) % tiles.length;
    tiles.forEach((t, k) => t.classList.toggle('is-cpu', k === cpuCursor));
  }
  function enterSelect() {
    selectLocked = false; clearInterval(cpuRoam);
    setScreen('select');
    $('.sel-cpu').classList.remove('is-picked'); cpuBig.art = null; cpuBig.draw(0);
    paintPlate('.sel-cpu', null); $('.sel-cpu .sel-name').textContent = 'CPU'; $('.sel-cpu .sel-title').textContent = `${LADDER} rivals await`;
    grid.classList.remove('is-locked');
    p1Big.start(); cpuBig.start();
    moveCursor(player ? Math.max(0, tiles.findIndex((t) => t.dataset.id === player.id)) : cursor);
    moveCpu(Math.floor(Math.random() * SOLO_ROSTER.length));
    cpuRoam = setInterval(() => { if (!selectLocked) moveCpu(Math.floor(Math.random() * SOLO_ROSTER.length)); }, 1500);
  }
  async function confirmSelect(e) {
    if (selectLocked || arc.dataset.screen !== 'select') return;
    unlockAudio(e);
    selectLocked = true; clearInterval(cpuRoam); grid.classList.add('is-locked');
    let c = charAt(cursor);
    if (!c) { const pool = SOLO_ROSTER.filter((x) => x.art !== 'placeholder'); c = pool[Math.floor(Math.random() * pool.length)]; moveCursor(tiles.findIndex((t) => t.dataset.id === c.id), { sound: false }); }
    player = c;
    tiles[cursor].classList.add('is-chosen');
    p1Big.play('wave', true);
    buildLadder();
    stats.wins = stats.rounds = stats.lost = stats.perfects = stats.best = stats.specials = 0; stats.cleared = false; stats.started = performance.now();
    stage = 0;
    for (const id of [player.id, ladder[0].id]) loadFighter(id, art);
    // CPU roulette lands on the first rival.
    const target = tiles.findIndex((t) => t.dataset.id === ladder[0].id);
    const steps = motionOK() ? 14 : 1;
    for (let k = 0; k < steps; k++) { moveCpu(k === steps - 1 ? target : Math.floor(Math.random() * SOLO_ROSTER.length)); await wait(40 + k * k * 2.2); }
    $('.sel-cpu').classList.add('is-picked');
    paintPlate('.sel-cpu', ladder[0]);
    cpuBig.set(ladder[0].id, 'idle');
    await wait(650);
    tiles[cursor].classList.remove('is-chosen');
    p1Big.stop(); cpuBig.stop();
    versus();
  }
  function buildLadder() {
    const pool = shuffle(SOLO_ROSTER.filter((c) => c.id !== player.id && c.art !== 'placeholder' && c.id !== 'ally_b'));
    const boss = player.id === 'grandpa' ? BY_ID.yuriy : BY_ID.grandpa;
    ladder = [...pool.filter((c) => c.id !== boss.id).slice(0, LADDER - 1), boss];
  }
  tiles.forEach((t, i) => {
    t.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !selectLocked && cursor !== i) moveCursor(i); });
    t.addEventListener('click', (e) => {
      if (selectLocked) return;
      if (cursor === i && (e.detail !== 0 || true)) confirmSelect(e); else moveCursor(i);
    });
  });

  // ------------------------------------------------------------------ versus
  const vsL = new SpritePreview($('.vs-l canvas'), { scale: 4, face: 1 });
  const vsR = new SpritePreview($('.vs-r canvas'), { scale: 4, face: -1 });
  let vsSkip = null;
  async function versus() {
    const rival = ladder[stage];
    clearCallouts();
    setScreen('vs');
    const box = $('.arc-vs'); box.classList.remove('is-in'); void box.offsetWidth; box.classList.add('is-in');
    $('.vs-stage').textContent = stage === LADDER - 1 ? 'Final stage' : `Stage ${stage + 1} / ${LADDER}`;
    $('.vs-l .vs-name b').textContent = player.name; $('.vs-l .vs-name span').textContent = subtitle(player);
    $('.vs-r .vs-name b').textContent = rival.name; $('.vs-r .vs-name span').textContent = (stage === LADDER - 1 ? 'Boss · ' : '') + subtitle(rival);
    $('.vs-ladder').innerHTML = ladder.map((c, i) => `<li class="${i < stage ? 'is-beat' : i === stage ? 'is-now' : ''}"><img src="${portraitUrl(c.id)}" alt="${esc(c.name)}" draggable="false"><span>${i === LADDER - 1 ? 'Boss' : i + 1}</span></li>`).join("");
    $('.vs-tip').textContent = coarse ? 'Tap JAB → KICK → BIG KICK for a combo!' : 'Combo tip: A → Z → X  (Jab → Kick → Big Kick)';
    vsL.start(); vsR.start();
    vsL.set(player.id, 'idle'); vsR.set(rival.id, 'idle');
    const stageEntry = STAGES[stage % 2 === 1 ? 1 : 0];
    const stageReady = stageEntry.native ? game.houseBackdrop.prepare(stageEntry.url).ready : villageReady;
    const loads = Promise.race([Promise.allSettled([loadFighter(player.id, art), loadFighter(rival.id, art), villageReady, stageReady]), wait(6000)]);
    const minTime = wait(motionOK() ? 2600 : 900);
    const skip = new Promise((r) => { vsSkip = r; });
    await loads;
    await Promise.race([minTime, skip.then(() => wait(0))]);
    vsSkip = null;
    vsL.stop(); vsR.stop();
    if (!(await villageReady)) { msg.textContent = 'Could not load the arena. Retrying…'; villageReady = new Promise((res) => { const im = new Image(); im.src = STAGES[0].url + '?retry=' + (++stageRetry); im.decode().then(() => { village.src = im.src; res(true); }).catch(() => res(false)); }); await villageReady; }
    msg.textContent = '';
    art.stage = village;
    game.stageId = stageEntry.native && game.houseBackdrop.load?.decoded ? stageEntry.id : STAGES[0].id;
    game.stageClockStart = game.time;
    startMatch(rival);
  }

  // ------------------------------------------------------------------ match flow
  let rival = null, roundNo = 0, roundToken = 0, paused = false;
  function startMatch(r) {
    rival = r; roundNo = 0;
    game.score = [0, 0]; game.round = 0;
    setHudFighters(player, rival);
    nextRound();
  }
  function nextRound() {
    const token = ++roundToken;
    roundNo++;
    clearControls();
    clearCallouts();
    game.startRound([{ pid: 'human', char: player.id, name: player.name, team: 0 }, { pid: 'cpu', char: rival.id, name: rival.name, team: 1 }]);
    for (const h of Object.values(hud)) h.last = {};
    ai.reset();
    setScreen('fight');
    arc.classList.add('is-fighting');
    const final = game.score[0] === WINS - 1 && game.score[1] === WINS - 1;
    roundLabel.textContent = final ? 'Final round' : `Round ${roundNo}`;
    syncHud();
    setTimeout(() => { if (token === roundToken) callout(final ? 'Final Round' : `Round ${roundNo}`, 'round', 1700); }, 250);
    watchFight(token);
  }
  function watchFight(token) {
    const tick = () => {
      if (token !== roundToken) return;
      if (game.phase === 'fight') { callout('Fight!', 'fight', 900); flash(.35); return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  async function roundOver(winner) {
    const token = roundToken;
    clearControls();
    const reason = game.finishReason;
    const me = game.get('human'), cpu = game.get('cpu');
    const decided = game.score[0] >= WINS || game.score[1] >= WINS;
    if (winner === 0) stats.rounds++; else if (winner === 1) stats.lost++;
    if (reason === 'ko') {
      slow = motionOK() ? 1.1 : 0; flash(.8);
      callout(winner < 0 ? 'Double K.O.' : 'K.O.', 'ko', 1600);
    } else callout('Time Over', 'time', 1600);
    await wait(1750); if (token !== roundToken) return;
    const winnerF = winner === 0 ? me : winner === 1 ? cpu : null;
    if (winnerF && winnerF.hp >= winnerF.maxHp) { if (winner === 0) stats.perfects++; callout('Perfect', 'perfect', 1500); await wait(1500); if (token !== roundToken) return; }
    if (winner < 0) { callout('Draw Game', 'draw', 1500); await wait(1600); if (token !== roundToken) return; return nextRound(); }
    if (!decided) {
      callout(winner === 0 ? `${player.name} wins` : `${rival.name} wins`, winner === 0 ? 'rwin' : 'rlose', 1500);
      await wait(1700); if (token !== roundToken) return;
      return nextRound();
    }
    const won = game.score[0] >= WINS;
    callout(won ? 'You Win!' : 'You Lose', won ? 'win' : 'lose', 2300);
    await wait(2500); if (token !== roundToken) return;
    arc.classList.remove('is-fighting');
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
  let contTimer = 0, contN = 0;
  function continueScreen() {
    setScreen('cont');
    contN = CONTINUE_FROM;
    $('.cont-n').textContent = contN;
    contSpr.set(player.id, 'fail'); contSpr.play('fail', true); contSpr.start();
    $('[data-act=yes]').focus({ preventScroll: true });
    clearInterval(contTimer);
    contTimer = setInterval(() => {
      contN--;
      const n = $('.cont-n'); n.textContent = contN; n.classList.remove('is-tick'); void n.offsetWidth; n.classList.add('is-tick');
      if (contN <= 0) { clearInterval(contTimer); setTimeout(() => { if (arc.dataset.screen === 'cont') results(); }, 700); }
    }, 1000);
  }
  function continueYes() { clearInterval(contTimer); contSpr.stop(); versus(); }
  function continueNo() { clearInterval(contTimer); contSpr.stop(); results(); }

  // ------------------------------------------------------------------ results
  const resSpr = new SpritePreview($('.res-art canvas'), { scale: 3, face: 1 });
  function results() {
    clearInterval(contTimer); contSpr.stop();
    arc.classList.remove('is-fighting');
    setScreen('results');
    const box = $('.arc-results'); box.classList.toggle('is-clear', stats.cleared);
    box.querySelector('.res-h').innerHTML = callText(stats.cleared ? 'Arcade Clear!' : 'Game Over');
    const img = box.querySelector('.res-art img');
    img.src = `/img/win/${player.id}.webp`;
    box.querySelector('.res-art figcaption').innerHTML = `<b>${esc(player.name)}</b><span>${esc(stats.cleared ? 'Champion of Christmas' : subtitle(player))}</span>`;
    resSpr.set(player.id, stats.cleared ? 'wave' : 'fail'); resSpr.play(stats.cleared ? 'wave' : 'fail', !stats.cleared); resSpr.start();
    const secs = Math.round((performance.now() - stats.started) / 1000);
    const rows = [
      ['Rivals defeated', `${stats.wins} / ${LADDER}`],
      ['Rounds won', stats.rounds],
      ['Perfect rounds', stats.perfects],
      ['Best combo', stats.best >= 2 ? `${stats.best} hits` : '—'],
      ['Specials used', stats.specials],
      ['Play time', `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`],
    ];
    box.querySelector('.res-stats').innerHTML = rows.map(([k, v], i) => `<div style="--k:${i}"><dt>${k}</dt><dd>${v}</dd></div>`).join("");
    box.classList.remove('is-in'); void box.offsetWidth; box.classList.add('is-in');
    box.querySelector('[data-act=again]').focus({ preventScroll: true });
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
  const ai = {
    wait: .6, want: 150, chain: null,
    reset() { this.wait = .7; this.want = 150; this.chain = null; this.specialCheck = 1.5; },
    step(dt) {
      if (game.phase !== 'fight' || game.flash) return;
      const p = game.get('human'), cpu = game.get('cpu');
      if (!p || !cpu || p.ko || cpu.ko) { game.releaseInput('cpu'); return; }
      const L = CPU_LEVELS[Math.min(stage, CPU_LEVELS.length - 1)];
      const dx = p.x - cpu.x, dist = Math.abs(dx), side = Math.sign(dx) || cpu.face;
      this.wait -= dt; this.specialCheck -= dt;
      if (this.chain && cpu.atk && cpu.atk.hit.size) { game.attack('cpu', this.chain); this.chain = null; }
      if (cpu.atk || cpu.stun > 0 || cpu.mode) { if (cpu.stun > 0) game.releaseInput('cpu'); return; }
      if (cpu.meter >= 100 && L.special && this.specialCheck <= 0) {
        this.specialCheck = 1;
        if (Math.random() < L.special && dist < 900) { game.releaseInput('cpu'); game.aim(cpu, side); game.attack('cpu', 'sp', side); return; }
      }
      const go = dist > this.want;
      game.setInput('cpu', { l: go && dx < 0, r: go && dx > 0 });
      if (go || this.wait > 0) return;
      game.releaseInput('cpu');
      game.aim(cpu, side);
      if (Math.random() < L.jump) game.jump('cpu');
      const r = Math.random();
      const move = dist < 135 ? (r < .45 ? 'lp' : r < .8 ? 'lk' : 'hp') : (r < .55 ? 'lk' : 'hk');
      game.attack('cpu', move, side);
      this.chain = Math.random() < L.chain ? (move === 'lp' ? 'lk' : move === 'lk' ? 'hk' : null) : null;
      this.wait = L.think * (.75 + Math.random() * .5);
      this.want = 135 + Math.random() * 40;
    },
  };

  // ------------------------------------------------------------------ controls
  const arrows = directionInput((input) => game.setInput('human', input));
  const pressed = new Set();
  function clearControls() {
    arrows.clear(); game.releaseInput('human');
    for (const b of root.querySelectorAll('.arc-pad .pressed')) b.classList.remove('pressed');
  }
  function action(move) {
    if (game.phase !== 'fight' || paused) return;
    if (move === 'jump') game.jump('human');
    else if (attacks.has(move)) game.attack('human', move);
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
      else action(move);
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
    if (screen === 'title' && (k === 'Enter' || k === ' ')) { ev.preventDefault(); unlockAudio(ev); enterSelect(); return; }
    if (screen === 'title' && k === 'Escape') { location.assign('/#menu'); return; }
    if (screen === 'select') {
      if (selectLocked) return;
      const n = cols();
      const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n }[k];
      if (delta) { ev.preventDefault(); let i = cursor + delta; if (i < 0) i += Math.ceil(tiles.length / n) * n; if (i >= tiles.length) i = delta > 0 && Math.abs(delta) > 1 ? i % n : i % tiles.length; moveCursor(Math.min(i, tiles.length - 1)); return; }
      if (k === 'Enter' || k === ' ' || k === 'a' || k === 'A') { ev.preventDefault(); confirmSelect(ev); return; }
      if (k === 'Escape' || k === 'Backspace') { ev.preventDefault(); setScreen('title'); p1Big.stop(); cpuBig.stop(); clearInterval(cpuRoam); $('[data-act=start]').focus({ preventScroll: true }); return; }
    }
    if (screen === 'vs' && (k === 'Enter' || k === ' ')) { ev.preventDefault(); vsSkip?.(); return; }
    if (screen === 'pause' && (k === 'Escape' || k === 'p' || k === 'P')) { ev.preventDefault(); pause(false); return; }
  }
  addEventListener('keydown', onKey);
  addEventListener('keyup', onKey);
  addEventListener('blur', clearControls);
  $('.arc-vs').addEventListener('pointerdown', () => vsSkip?.());

  root.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act) return;
    if (act === 'back') { e.preventDefault(); setScreen('title'); p1Big.stop(); cpuBig.stop(); clearInterval(cpuRoam); return; }
    unlockAudio(e);
    if (act === 'start') enterSelect();
    else if (act === 'confirm') confirmSelect(e);
    else if (act === 'yes') continueYes();
    else if (act === 'no') continueNo();
    else if (act === 'again') { resSpr.stop(); stage = 0; buildLadder(); Object.assign(stats, { wins: 0, rounds: 0, lost: 0, perfects: 0, best: 0, specials: 0, cleared: false, started: performance.now() }); versus(); }
    else if (act === 'reselect') { resSpr.stop(); roundToken++; paused = false; arc.classList.remove('is-fighting'); game.phase = 'idle'; enterSelect(); }
    else if (act === 'pause') pause(true);
    else if (act === 'resume') pause(false);
    else if (act === 'restart') { paused = false; roundToken++; game.phase = 'idle'; startMatch(rival); }
  });

  // ------------------------------------------------------------------ loop
  let previous, acc = 0, alive = true, raf = 0;
  function frame(now) {
    if (!alive) return;
    let dt = previous === undefined || document.hidden ? 0 : Math.min(.1, (now - previous) / 1000);
    previous = now;
    const live = arc.dataset.screen === 'fight' && !paused;
    if (live) {
      if (slow > 0) { slow -= dt; dt *= .3; }
      acc += dt;
      while (acc >= STEP) { ai.step(STEP); game.step(STEP); acc -= STEP; }
      game.render();
      syncHud();
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { clearControls(); game.releaseInput('cpu'); if (arc.dataset.screen === 'fight') pause(true); } previous = undefined; acc = 0; });
  addEventListener('pagehide', (e) => { clearControls(); previous = undefined; acc = 0; if (!e.persisted) { alive = false; cancelAnimationFrame(raf); } });

  // Debug/test hook (read-only state, plus a fast-forward for automated checks).
  window.__solo = { game, setStage(n) { stage = Math.max(0, Math.min(LADDER - 1, n | 0)); stats.wins = stage; }, get state() { return { screen: arc.dataset.screen, player: player?.id, ladder: ladder.map((c) => c.id), stage, stats: { ...stats } }; } };

  // Two random rivals square off on the title card.
  const titlePool = shuffle(SOLO_ROSTER.filter((c) => c.art !== 'placeholder' && c.id !== 'ally_b'));
  const titleSpr = [new SpritePreview($('.arc-tspr-l'), { scale: 3, face: 1 }), new SpritePreview($('.arc-tspr-r'), { scale: 3, face: -1 })];
  const titleOn = () => { titleSpr.forEach((t, i) => { t.set(titlePool[i].id); t.start(); }); };
  const titleOff = () => titleSpr.forEach((t) => t.stop());
  new MutationObserver(() => { if (arc.dataset.screen === 'title') titleOn(); else titleOff(); }).observe(arc, { attributes: true, attributeFilter: ['data-screen'] });

  const fromMenu = /[?&]arcade\b/.test(location.search);
  if (fromMenu) enterSelect(); else { titleOn(); setScreen('title'); $('[data-act=start]').focus({ preventScroll: true }); }
}
