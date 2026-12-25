// Family Tournament Arena: offline-first couch gamepad (and keyboard fallback)
// soccer-style knockout tournament for Stasyuk / Kibitskiy / All Families.
import { BY_ID, FAMILIES, FAMILY_IDS } from "./roster.js";
import { STAGES } from "./stages.js";
import { portraitUrl } from "./hatch.js";
import { SpritePreview } from "./spritePreview.js";
import { directionInput } from "./directionInput.js";
import { PadTracker, FIGHT_BUTTONS, BTN, isShoulderKey } from "./gamepad.js";
import { onShieldPad, setRemoteBackHandler, shieldOwnsStart } from "./shieldPad.js";
import { ArcadeHud } from "./arcadeHud.js";
import { mountBoard, wipe, PixelSnow, LightString, glyph, motionOK, UI, fitCanvas, onBoardScale, boardScale } from "./pixelkit.js";
import { mountHolidayMenuFx } from "./holidayMenuFx.js";
import { watchInputHintMode, isShieldApp } from "./inputHint.js";
import { createMenuStack } from "./menuEngine.js";
import { padEchoHeld, CONFIRM_KEYS, BACK_KEYS } from "./consoleNav.js";
import { menuButtonLetters } from "./gamepad.js";
import { rotatingBackdrop, STAGE_ROTATION, rotationStage, takeRotationStart, saveRotationPos } from "./stageRotation.js";
import { playMusic, playMenuSound, sfx, mountMuteToggle, showMuteToggle, unlockAudioFromGamepad } from "./audio.js";
import { playStageMusic, preloadStageMusic, pauseStageMusic, resumeStageMusic } from "./stageMusic.js";
import {
  createTournament,
  getCurrentMatch,
  getCurrentRound,
  recordTournamentMatch,
  canReshuffle,
  recordMatchResult,
  getStandings,
} from "./tournament.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const face = (id) => "/img/faces/" + id + ".webp";
const portrait3d = (id) => "/img/portraits3d/" + id + ".webp";
const STEP = 1 / 60;
const WINS = 1; // Tournament: one single fight decides each match (no best-of-3)
const TOURNAMENT_ROUND_TIME = 120; // seconds per tournament fight

// Optional per-fighter 3D portrait framing hook (object-position / scale tweaks if needed)
export const PORTRAIT_FRAMING = {};

function applyPortraitFraming(img, id) {
  const f = PORTRAIT_FRAMING[id];
  img.style.objectPosition = f?.pos || "50% 100%";
  img.style.transform = f?.scale ? ("scale(" + f.scale + ")") : "";
}

const STAGE_ORDER = STAGE_ROTATION;
const P1_KEYS = { a: "l", d: "r", s: "d", w: "jump", f: "lp", g: "hp", r: "lk", t: "hk", v: "sp" };
const P2_KEYS = { ArrowLeft: "l", ArrowRight: "r", ArrowDown: "d", ArrowUp: "jump", j: "lp", k: "hp", n: "lk", m: "hk", l: "sp" };
const ATTACKS = new Set(["lp", "hp", "lk", "hk", "sp"]);

// Giant sparkly Christmas snowflake SVGs for Controller 1 (Blue) & Controller 2 (Red)
function snowflakeSvg(side) {
  const isBlue = side === 0;
  const g1 = isBlue ? "#e0f2fe" : "#ffe4e6";
  const g2 = isBlue ? "#38bdf8" : "#fb7185";
  const g3 = isBlue ? "#0284c7" : "#dc2626";
  const stroke = isBlue ? "#0c4a6e" : "#7f1d1d";
  const gid = isBlue ? "sfBlue" : "sfRed";
  return '<svg class="tr-flake-svg" viewBox="0 0 120 120" aria-hidden="true">' +
    '<defs><radialGradient id="' + gid + '" cx="45%" cy="40%" r="60%">' +
    '<stop offset="0%" stop-color="' + g1 + '"/>' +
    '<stop offset="52%" stop-color="' + g2 + '"/>' +
    '<stop offset="100%" stop-color="' + g3 + '"/>' +
    '</radialGradient></defs>' +
    '<g stroke="' + stroke + '" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="0.65">' +
    '<path d="M60 12V108M18 36L102 84M102 36L18 84"/>' +
    '<path d="M48 24L60 36L72 24M48 96L60 84L72 96"/>' +
    '<path d="M24 52L39 48L35 33M96 68L81 72L85 87"/>' +
    '<path d="M85 33L81 48L96 52M35 87L39 72L24 68"/>' +
    '</g>' +
    '<g stroke="url(#' + gid + ')" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" fill="none">' +
    '<path d="M60 12V108M18 36L102 84M102 36L18 84"/>' +
    '<path d="M48 24L60 36L72 24M48 96L60 84L72 96"/>' +
    '<path d="M24 52L39 48L35 33M96 68L81 72L85 87"/>' +
    '<path d="M85 33L81 48L96 52M35 87L39 72L24 68"/>' +
    '<circle cx="60" cy="60" r="10" fill="url(#' + gid + ')" stroke="' + stroke + '" stroke-width="2"/>' +
    '</g>' +
    '<circle cx="60" cy="12" r="4" fill="#ffffff"/><circle cx="60" cy="108" r="4" fill="#ffffff"/>' +
    '<circle cx="18" cy="36" r="4" fill="#ffffff"/><circle cx="102" cy="84" r="4" fill="#ffffff"/>' +
    '<circle cx="102" cy="36" r="4" fill="#ffffff"/><circle cx="18" cy="84" r="4" fill="#ffffff"/>' +
    '<path class="tr-sparkle tr-sp1" d="M22 18L24 23L29 25L24 27L22 32L20 27L15 25L20 23Z" fill="#ffffff"/>' +
    '<path class="tr-sparkle tr-sp2" d="M98 16L99.5 20L103.5 21.5L99.5 23L98 27L96.5 23L92.5 21.5L96.5 20Z" fill="#ffffff"/>' +
    '<path class="tr-sparkle tr-sp3" d="M96 92L98 97L103 99L98 101L96 106L94 101L89 99L94 97Z" fill="#ffffff"/>' +
    '<path class="tr-sparkle tr-sp4" d="M24 94L25.5 97.5L29 99L25.5 100.5L24 104L22.5 100.5L19 99L22.5 97.5Z" fill="#ffffff"/>' +
    '</svg>';
}

export async function mountTournamentArena({ Game, loadFighter, unlockAudio = () => {} }) {
  const root = document.getElementById("app");
  document.body.className = "page-tourney";

  const params = new URLSearchParams(location.search);
  const rawFam = (params.get("family") || "stasyuk").toLowerCase();
  const familyId = (rawFam === "all" || FAMILY_IDS.includes(rawFam)) ? rawFam : "stasyuk";
  const famLabel = familyId === "all" ? "ALL FAMILIES" : (FAMILIES[familyId]?.name || familyId).toUpperCase();

  let state = createTournament({ familyId });
  let stageRot = takeRotationStart();
  let stageIdx = rotationStage(stageRot);
  let screen = "bracket"; // "bracket" | "fight" | "pause" | "champion"
  let paused = false;
  let roundNo = 0;
  let roundToken = 0;
  let activeMatch = null;
  let finishingMatch = false;
  let startingFight = false;
  let ready = [false, false];
  let launchTimer = 0;

  // Subclass Game so ArcadeHud owns the SINGLE top HUD, timer, combos, and callouts.
  // Suppresses legacy Game canvas HUD, overhead sprite life/name tags, and duplicate banners/results.
  class TournamentGame extends Game {
    hurt(...a) { const r = super.hurt(...a); this.pops = this.pops.filter((p) => p.text !== "K.O.!"); return r; }
    drawHud() {}
    drawTag() {}
    drawResult() {}
    drawCombos() {}
    drawBanner() {}
    drawVersus() {}
  }

  root.innerHTML = '<div class="px-stage tr-stage">' +
    '<main class="px-board tr" data-screen="bracket">' +
      '<div class="tr-bg" aria-hidden="true"><canvas class="tr-backdrop"></canvas><i class="tr-tint"></i></div>' +
      '<canvas class="tr-lights" aria-hidden="true"></canvas>' +
      '<canvas class="tr-snow" aria-hidden="true"></canvas>' +
      '<section class="tr-screen tr-bracket" aria-label="Tournament Bracket">' +
        '<header class="tr-hd">' +
          '<a class="tr-back px-plate" href="/#family" data-act="back-menu" tabindex="-1"><b>◀</b> MENU</a>' +
          '<h1 class="tr-title px-jy px-ol">' + esc(famLabel) + ' TOURNAMENT</h1>' +
          '<button type="button" class="tr-shufbtn px-plate" data-act="reshuffle" data-reshuffle-btn hidden tabindex="-1">RESHUFFLE</button>' +
        '</header>' +
        '<div class="tr-body">' +
          '<div class="tr-upnext">' +
            '<div class="tr-versus">' +
              '<div class="tr-fighter is-p1" data-p1-card>' +
                '<div class="tr-port"><img data-p1-img alt="" draggable="false"></div>' +
                '<b class="tr-pname px-jy px-ol" data-p1-name></b>' +
                '<button type="button" class="tr-ctrl is-blue" data-ready-btn="0" tabindex="-1" aria-label="Player 1 Ready">' +
                  '<span class="tr-flake" data-flake="0">' + snowflakeSvg(0) + '</span>' +
                  '<span class="tr-rstat" data-ready-label="0">' + glyph("OK", "pad") + '<b>PRESS ' + menuButtonLetters().confirm + '</b></span>' +
                '</button>' +
              '</div>' +
              '<div class="tr-vsmark" aria-hidden="true"><img src="' + UI + 'vs.png" alt="VS" draggable="false"></div>' +
              '<div class="tr-fighter is-p2" data-p2-card>' +
                '<div class="tr-port"><img data-p2-img alt="" draggable="false"></div>' +
                '<b class="tr-pname px-jy px-ol" data-p2-name></b>' +
                '<button type="button" class="tr-ctrl is-red" data-ready-btn="1" tabindex="-1" aria-label="Player 2 Ready">' +
                  '<span class="tr-flake" data-flake="1">' + snowflakeSvg(1) + '</span>' +
                  '<span class="tr-rstat" data-ready-label="1">' + glyph("OK", "pad") + '<b>PRESS ' + menuButtonLetters().confirm + '</b></span>' +
                '</button>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<aside class="tr-listpanel">' +
            '<div class="tr-list-hd"><b class="px-jy" data-list-title>UP NEXT</b></div>' +
            '<div class="tr-banner" data-special-banner hidden></div>' +
            '<ol class="tr-matches" data-matches></ol>' +
            '<div class="tr-byes" data-byes hidden></div>' +
          '</aside>' +
        '</div>' +
        '<footer class="tr-foot"><p class="px-prompts" data-hint-bar aria-hidden="true"></p></footer>' +
      '</section>' +
      '<section class="tr-fight" aria-label="Tournament Fight">' +
        '<div class="tr-view"><canvas class="tr-arena" width="1920" height="1080" aria-label="Jingle Brawl arena"></canvas></div>' +
        '<canvas class="tr-hudcv" aria-hidden="true"></canvas>' +
        '<div class="tr-callouts px-sr" aria-live="assertive"></div>' +
        '<button type="button" class="tr-pausebtn" data-act="pause" aria-label="Pause"><i></i><i></i></button>' +
      '</section>' +
      '<section class="tr-screen tr-pause" aria-label="Paused">' +
        '<div class="tr-pausebox px-frame">' +
          '<h2 class="px-title" data-t="PAUSED"><span>PAUSED</span></h2>' +
          '<p class="tr-pausematch" data-pause-match></p>' +
          '<div class="tr-pauseacts">' +
            '<button type="button" class="px-plate tr-pbtn" data-act="resume"><b class="px-jy">RESUME</b></button>' +
            '<button type="button" class="px-plate tr-pbtn" data-act="quit"><b class="px-jy">EXIT TOURNAMENT</b></button>' +
          '</div>' +
        '</div>' +
        '<p class="px-prompts" data-pause-hints aria-hidden="true"></p>' +
      '</section>' +
      '<section class="tr-screen tr-champion" aria-label="Family Champion">' +
        '<div class="tr-champbox px-frame">' +
          '<span class="tr-pill is-gold">🏆 FAMILY CHAMPION 🏆</span>' +
          '<h2 class="tr-champname px-jy px-ol" data-champ-name></h2>' +
          '<p class="tr-champsub" data-champ-sub></p>' +
          '<div class="tr-champstage"><img class="tr-champface" data-champ-face alt="" draggable="false"><canvas class="tr-champspr" width="320" height="260" aria-hidden="true"></canvas></div>' +
          '<p class="tr-champstats" data-champ-stats></p>' +
          '<div class="tr-champacts">' +
            '<button type="button" class="px-plate tr-cbtn" data-act="new-tourney"><b class="px-jy">NEW TOURNAMENT</b></button>' +
            '<a class="px-plate tr-cbtn" href="/#standings"><b class="px-jy">VIEW STANDINGS</b></a>' +
            '<a class="px-plate tr-cbtn" href="/#menu"><b class="px-jy">MAIN MENU</b></a>' +
          '</div>' +
        '</div>' +
        '<p class="px-prompts" data-champ-hints aria-hidden="true"></p>' +
      '</section>' +
      '<i class="tr-flash" aria-hidden="true"></i>' +
      '<div class="tr-quit" data-quit hidden role="dialog" aria-modal="true" aria-labelledby="tr-quit-h">' +
        '<div class="tr-quitbox px-frame">' +
          '<h2 class="tr-quit-h px-jy px-ol" id="tr-quit-h" data-quit-title></h2>' +
          '<div class="tr-quitacts">' +
            '<button type="button" class="px-plate tr-qbtn" data-quit-no></button>' +
            '<button type="button" class="px-plate tr-qbtn is-danger" data-quit-yes></button>' +
          '</div>' +
        '</div>' +
        '<p class="px-prompts" data-quit-hints aria-hidden="true"></p>' +
      '</div>' +
    '</main>' +
  '</div>';

  const $ = (s) => root.querySelector(s);
  const tr = $(".tr");
  mountBoard(tr);
  rotatingBackdrop($(".tr-backdrop"), { dark: 0.48 });
  new LightString($(".tr-lights"));
  new PixelSnow($(".tr-snow"), { count: 48 });
  mountHolidayMenuFx(tr, { isActive: () => tr.dataset.screen !== "fight" && tr.dataset.screen !== "pause", showGarland: false, showTopHalos: true, hearthGlow: true, cameoEnabled: true, safeMarginX: 42, cameoSide: "left", cameoX: 3, cameoSink: 6, sleighYMin: 22, sleighYRange: 16 });
  const champSpr = new SpritePreview($(".tr-champspr"), { scale: 3, face: 1 });
  fitCanvas($(".tr-champspr"));

  for (const type of ["pointerdown", "keydown"]) document.addEventListener(type, unlockAudio, { capture: true });
  playMusic("title");
  mountMuteToggle();

  const flash = (a = 0.6) => {
    if (!motionOK()) return;
    const f = $(".tr-flash");
    f.style.opacity = String(a);
    f.classList.remove("is-on");
    void f.offsetWidth;
    f.classList.add("is-on");
  };

  // ------------------------------------------------------------------ Game engine & single ArcadeHud
  const arenaCv = $(".tr-arena");
  const hudCv = $(".tr-hudcv");
  const hudDraw = new ArcadeHud(hudCv);
  const art = { sprites: {}, faces: {}, stage: null };
  const village = new Image();
  village.src = STAGES[0].url;
  const villageReady = village.decode().then(() => true, () => false);

  const game = new TournamentGame(arenaCv, art, {
    matchTarget: () => WINS,
    matchWinner: () => (game.score[0] >= WINS ? 0 : game.score[1] >= WINS ? 1 : -1),
    onRoundEnd: (winner) => onRoundOver(winner),
    roundTime: TOURNAMENT_ROUND_TIME,
  });
  hudDraw.hideStars = true; // single-fight matches: no best-of-3 round pips
  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");
  game.reduceStageMotion = () => reduceMotion.matches;

  const setHudScale = (bs = boardScale) => hudDraw.resize(bs?.k || 1);
  setHudScale();
  onBoardScale(setHudScale);

  function callout(text, kind = "round", ms = 1600, n = 1) {
    $(".tr-callouts").textContent = text;
    hudDraw.callout(kind, { text, ms, n });
  }

  // ------------------------------------------------------------------ Dual-A Ready-Up UI
  function renderReadyState() {
    const mode = tr.dataset.hint || "gamepad";
    for (let s = 0; s < 2; s++) {
      const card = $(s === 0 ? "[data-p1-card]" : "[data-p2-card]");
      const btn = $('[data-ready-btn="' + s + '"]');
      const lbl = $('[data-ready-label="' + s + '"]');
      const on = ready[s];
      card?.classList.toggle("is-ready", on);
      btn?.classList.toggle("is-ready", on);
      if (lbl) {
        if (mode === "touch") {
          lbl.innerHTML = on ? '<b class="is-ok">READY!</b>' : "<b>TAP READY</b>";
        } else if (mode === "keyboard") {
          lbl.innerHTML = on
            ? glyph("↵", "key") + '<b class="is-ok">READY!</b>'
            : glyph("↵", "key") + "<b>PRESS ENTER</b>";
        } else {
          lbl.innerHTML = on
            ? glyph("OK", "pad") + '<b class="is-ok">READY!</b>'
            : glyph("OK", "pad") + "<b>PRESS " + menuButtonLetters().confirm + "</b>";
        }
      }
    }
  }

  function armBracketLaunch({ doFlash = false } = {}) {
    if (screen !== "bracket" || quitOpen || startingFight || !ready[0] || !ready[1]) return;
    clearTimeout(launchTimer);
    if (doFlash) flash(0.5);
    launchTimer = setTimeout(() => {
      if (screen === "bracket" && !quitOpen && !startingFight && ready[0] && ready[1]) startNextFight();
    }, 240);
  }

  function setPlayerReady(slot, on = true) {
    if (screen !== "bracket" || startingFight) return;
    if (ready[slot] === on) return;
    ready[slot] = on;
    if (!on) clearTimeout(launchTimer);
    renderReadyState();
    renderBracketHints();
    playMenuSound(on ? "confirm" : "back");
    if (ready[0] && ready[1]) armBracketLaunch({ doFlash: true });
  }

  window.__tournament = {
    get state() { return state; },
    get game() { return game; },
    get screen() { return screen; },
    get ready() { return [...ready]; },
    setReady(slot, on = true) { setPlayerReady(slot, on); },
    startFight() { startNextFight(); },
    triggerWinBanner(side = 0) {
      if (!activeMatch) return;
      const c = BY_ID[side === 0 ? activeMatch.p1 : activeMatch.p2];
      callout((c?.name || "Winner") + " wins!", "rwin", 3000);
    },
    forceFinishMatch(winnerSide = 0, loserRounds = 0, winnerHpPct = 65) {
      if (screen !== "fight" || !activeMatch || finishingMatch) return false;
      game.score = winnerSide === 0 ? [WINS, loserRounds] : [loserRounds, WINS];
      const f = game.fighters.find((x) => x.team === winnerSide);
      if (f) f.hp = Math.round((f.maxHp || 100) * (winnerHpPct / 100));
      const l = game.fighters.find((x) => x.team === 1 - winnerSide);
      if (l) l.hp = 0;
      completeCurrentMatch(winnerSide);
      return true;
    },
  };

  function setScreen(next) {
    if (screen !== next) menus?.gate?.lockForScreenChange();
    screen = next;
    tr.dataset.screen = next;
    showMuteToggle(next !== "fight");
    if (next === "fight") champSpr.stop();
  }

  let currentHintMode = "gamepad";
  function renderHintRow(el, list) {
    if (!el) return;
    el.hidden = !list;
    el.innerHTML = list ? list.map(([g, label, kind]) => "<span>" + g.split(" ").map((x) => glyph(x, kind || "key")).join("") + "<b>" + label + "</b></span>").join("") : "";
  }
  function renderBracketHints(mode = currentHintMode) {
    const shuf = canReshuffle(state);
    const backLabel = (ready[0] || ready[1]) ? "UNREADY" : "QUIT";
    const bracketBar = mode === "touch" ? null : mode === "gamepad"
      ? [["OK", "READY", "pad"], ...(shuf ? [["NORTH", "RESHUFFLE", "pad"]] : []), ["BK", backLabel, "pad"]]
      : [["↵", "READY"], ...(shuf ? [["R", "RESHUFFLE"]] : []), ["ESC", backLabel]];
    renderHintRow($("[data-hint-bar]"), bracketBar);
  }
  function applyHints(mode = currentHintMode) {
    currentHintMode = mode;
    tr.dataset.hint = mode;
    const pauseBar = mode === "touch" ? null : mode === "gamepad"
      ? [["D-PAD", "MOVE", "pad"], ["OK", "OK", "pad"], ["BK", "RESUME", "pad"]]
      : [["▲ ▼", "SELECT"], ["↵", "OK"], ["ESC", "RESUME"]];
    const champBar = mode === "touch" ? null : mode === "gamepad"
      ? [["D-PAD", "MOVE", "pad"], ["OK", "OK", "pad"], ["BK", "QUIT", "pad"]]
      : [["◀ ▶", "SELECT"], ["↵", "OK"], ["ESC", "QUIT"]];
    const quitBar = mode === "touch" ? null : mode === "gamepad"
      ? [["D-PAD", "MOVE", "pad"], ["OK", "OK", "pad"], ["BK", "CANCEL", "pad"]]
      : [["◀ ▶ ▲ ▼", "SELECT"], ["↵", "OK"], ["ESC", "CANCEL"]];
    renderBracketHints(mode);
    renderHintRow($("[data-pause-hints]"), pauseBar);
    renderHintRow($("[data-champ-hints]"), champBar);
    renderHintRow($("[data-quit-hints]"), quitBar);
    renderReadyState();
  }
  watchInputHintMode(applyHints);

  function renderBracket() {
    clearTimeout(launchTimer);
    startingFight = false;
    ready = [false, false];
    if (state.status === "complete") {
      renderChampion();
      return;
    }
    const cur = getCurrentMatch(state);
    const round = getCurrentRound(state);
    if (!cur || !round) return;

    const c1 = BY_ID[cur.p1], c2 = BY_ID[cur.p2];
    const img1 = $("[data-p1-img]"), img2 = $("[data-p2-img]");
    img1.src = portrait3d(cur.p1);
    applyPortraitFraming(img1, cur.p1);
    $("[data-p1-name]").textContent = c1?.name || cur.p1;

    img2.src = portrait3d(cur.p2);
    applyPortraitFraming(img2, cur.p2);
    $("[data-p2-name]").textContent = c2?.name || cur.p2;

    const shufBtn = $("[data-reshuffle-btn]");
    if (shufBtn) {
      shufBtn.hidden = !canReshuffle(state);
      shufBtn.disabled = false;
    }

    $("[data-list-title]").textContent = round.number === 1 ? "UP NEXT" : round.name;

    const banner = $("[data-special-banner]");
    if (round.wildcardId) {
      const wc = BY_ID[round.wildcardId];
      banner.hidden = false;
      banner.className = "tr-banner is-wildcard";
      banner.innerHTML = "<span>★ WILDCARD:</span> <b>" + esc(wc?.name || round.wildcardId) + "</b>";
    } else if (round.kind === "playin") {
      banner.hidden = false;
      banner.className = "tr-banner is-playin";
      banner.innerHTML = "<span>⚡ PLAY-IN</span>";
    } else {
      banner.hidden = true;
    }

    const listEl = $("[data-matches]");
    listEl.innerHTML = round.matches.map((m, idx) => {
      const f1 = BY_ID[m.p1], f2 = BY_ID[m.p2];
      const isCur = idx === state.currentMatchIndex && !m.completed;
      const cls = m.completed ? "is-done" : isCur ? "is-next" : "is-wait";
      const p1Win = m.completed && m.winnerId === m.p1;
      const p2Win = m.completed && m.winnerId === m.p2;
      const score = m.completed
        ? '<span class="tr-mscore">' + (m.winnerId === m.p1 ? m.winnerRounds : m.loserRounds) + "-" + (m.winnerId === m.p2 ? m.winnerRounds : m.loserRounds) + "</span>"
        : "";
      return '<li class="tr-mrow ' + cls + '">' +
        '<span class="tr-mwho ' + (p1Win ? "is-win" : "") + '"><img src="' + face(m.p1) + '" alt="" draggable="false"><b>' + esc(f1?.name || m.p1) + "</b></span>" +
        '<i class="tr-mvs">' + (score || "vs") + "</i>" +
        '<span class="tr-mwho is-r ' + (p2Win ? "is-win" : "") + '"><b>' + esc(f2?.name || m.p2) + '</b><img src="' + face(m.p2) + '" alt="" draggable="false"></span>' +
        "</li>";
    }).join("");

    const activeRow = listEl.querySelector(".is-next");
    if (activeRow) activeRow.scrollIntoView({ block: "nearest" });

    const byesEl = $("[data-byes]");
    if (round.byeIds && round.byeIds.length > 0) {
      byesEl.hidden = false;
      byesEl.innerHTML = "<span>BYE:</span> " + round.byeIds.map((id) => '<b class="tr-byechip"><img src="' + face(id) + '" alt="" draggable="false">' + esc(BY_ID[id]?.name || id) + "</b>").join(" ");
    } else {
      byesEl.hidden = true;
    }

    renderReadyState();
    applyHints(currentHintMode);
    setScreen("bracket");
  }

  function renderChampion() {
    const cid = state.championId;
    const c = BY_ID[cid];
    const row = getStandings({ family: "all" }).find((r) => r.id === cid);
    $("[data-champ-name]").textContent = c?.name || cid;
    $("[data-champ-sub]").textContent = famLabel + " CHAMPION · " + state.rounds.length + " ROUNDS CONQUERED";
    $("[data-champ-face]").src = portraitUrl(cid);
    const titles = row?.titles ?? 1;
    const wins = row?.wins ?? 1;
    $("[data-champ-stats]").textContent = "🏆 " + titles + " TITLE" + (titles === 1 ? "" : "S") + " · " + wins + " CAREER WIN" + (wins === 1 ? "" : "S") + " · " + (row?.winPct ?? 100) + "% WIN RATE";

    setScreen("champion");
    champSpr.set(cid, "wave").then(() => {
      champSpr.play("wave", false);
      champSpr.start();
    });
    sfx.victory?.();
    openChampionMenu();
  }

  // ------------------------------------------------------------------ Fight lifecycle
  async function startNextFight() {
    const cur = getCurrentMatch(state);
    if (!cur || screen === "fight" || startingFight) return;
    startingFight = true;
    const shufBtn = $("[data-reshuffle-btn]");
    if (shufBtn) shufBtn.disabled = true;
    activeMatch = cur;
    finishingMatch = false;
    roundNo = 0;
    game.score = [0, 0];
    game.round = 0;

    try {
      const stageEntry = STAGES[stageIdx] || STAGES[0];
      preloadStageMusic(stageEntry.id);   // buffer this stage's carol while the match loads
      const stageReady = stageEntry.native
        ? game.houseBackdrop.prepare(stageEntry.url).ready
        : stageEntry.id === "fireside"
          ? game.fireside.prepare().ready
          : villageReady;

      await Promise.race([
        Promise.allSettled([
          loadFighter(cur.p1, art),
          loadFighter(cur.p2, art),
          villageReady,
          stageReady,
        ]),
        wait(6000),
      ]);

      if (quitOpen || screen !== "bracket") {
        startingFight = false;
        activeMatch = null;
        if (shufBtn) shufBtn.disabled = false;
        return;
      }

      art.stage = village;
      game.stageId = stageEntry.native && game.houseBackdrop.load?.decoded
        ? stageEntry.id
        : stageEntry.id === "fireside" && game.fireside.load?.decoded
          ? "fireside"
          : STAGES[0].id;
      game.stagePicked = true;
      game.stageClockStart = game.time;

      hudDraw.setFighters(BY_ID[cur.p1], BY_ID[cur.p2], face);
      playStageMusic(game.stageId);
      beginRound({ wipeIn: true });
    } catch (err) {
      startingFight = false;
      if (shufBtn) shufBtn.disabled = false;
      throw err;
    }
  }

  function beginRound({ wipeIn = false } = {}) {
    if (!activeMatch) return;
    const token = ++roundToken;
    roundNo++;
    clearControls();
    hudDraw.reset();

    const c1 = BY_ID[activeMatch.p1], c2 = BY_ID[activeMatch.p2];
    const start = () => {
      startingFight = false;
      const shufBtn = $("[data-reshuffle-btn]");
      if (shufBtn) shufBtn.disabled = false;
      if (quitOpen) return;
      game.startRound([
        { pid: "p1", char: activeMatch.p1, name: c1?.name || activeMatch.p1, team: 0 },
        { pid: "p2", char: activeMatch.p2, name: c2?.name || activeMatch.p2, team: 1 },
      ]);
      game.party = false;
      hudDraw.pair = ["p1", "p2"];
      paused = false;
      setScreen("fight");
      game.render();
      hudDraw.draw(game, 0);
    };
    if (wipeIn) wipe(tr, start); else start();

    // Single-fight match: no "Round N" banner.

    const watch = () => {
      if (token !== roundToken) return;
      if (game.phase === "fight") {
        callout("Fight!", "fight", 900);
        flash(0.3);
        return;
      }
      requestAnimationFrame(watch);
    };
    requestAnimationFrame(watch);
  }

  async function onRoundOver(winner) {
    if (!activeMatch || finishingMatch) return;
    const token = roundToken;
    clearControls();
    const reason = game.finishReason;
    const decided = game.score[0] >= WINS || game.score[1] >= WINS;

    if (reason === "ko") {
      flash(0.45);
      callout(winner < 0 ? "Double K.O." : "K.O.", winner < 0 ? "dko" : "ko", 1600);
    } else {
      callout("Time Over", "time", 1500);
    }
    await wait(1700);
    if (token !== roundToken || screen !== "fight") return;

    if (winner < 0) {
      callout("Draw Game", "draw", 1400);
      await wait(1500);
      if (token !== roundToken || screen !== "fight") return;
      return beginRound();
    }

    const winChar = BY_ID[winner === 0 ? activeMatch.p1 : activeMatch.p2];
    if (!decided) {
      callout((winChar?.name || "Winner") + " wins!", "rwin", 1400);
      await wait(1550);
      if (token !== roundToken || screen !== "fight") return;
      return beginRound({ wipeIn: true });
    }

    const champSide = game.score[0] >= WINS ? 0 : 1;
    const champChar = BY_ID[champSide === 0 ? activeMatch.p1 : activeMatch.p2];
    // Use rwin so ArcadeHud renders the winning person's actual name (no team labels!)
    callout((champChar?.name || "Winner") + " wins!", "rwin", 2000);
    await wait(2100);
    if (token !== roundToken || screen !== "fight") return;
    completeCurrentMatch(champSide);
  }

  function completeCurrentMatch(winnerSide) {
    if (!activeMatch || finishingMatch) return;
    finishingMatch = true;
    roundToken++;
    clearControls();

    const winnerId = winnerSide === 0 ? activeMatch.p1 : activeMatch.p2;
    const loserId = winnerSide === 0 ? activeMatch.p2 : activeMatch.p1;
    const winnerRounds = Math.max(WINS, game.score[winnerSide] || WINS);
    const loserRounds = Math.min(WINS - 1, game.score[1 - winnerSide] || 0);
    const wf = game.fighters.find((f) => f.team === winnerSide);
    const lf = game.fighters.find((f) => f.team === 1 - winnerSide);
    const winnerHpPct = wf ? Math.round((Math.max(0, wf.hp) / (wf.maxHp || 100)) * 100) : 50;
    const loserHpPct = lf ? Math.round((Math.max(0, lf.hp) / (lf.maxHp || 100)) * 100) : 0;

    recordMatchResult({ winnerId, loserId, isTitle: activeMatch.isFinal });
    recordTournamentMatch(state, { winnerId, winnerRounds, loserRounds, winnerHpPct, loserHpPct });

    // Rotate to next festive stage automatically in the background
    stageRot = (stageRot + 1) % STAGE_ORDER.length;
    stageIdx = rotationStage(stageRot);
    saveRotationPos(stageRot);
    activeMatch = null;
    playMusic("title");

    wipe(tr, () => renderBracket(), { color: state.status === "complete" ? "b" : "a" });
  }

  // ------------------------------------------------------------------ Unified menu stack
  const menus = createMenuStack({ onSound: (k) => playMenuSound(k) });
  const gate = menus.gate;
  menus.bindPointer(tr);

  function handlePauseAction(act) {
    if (act === "resume") { playMenuSound("confirm"); setPaused(false); return; }
    if (act === "quit") { openQuit(); }
  }

  function openChampionMenu() {
    const btns = [...tr.querySelectorAll(".tr-champion .tr-cbtn")];
    menus.replace({
      id: "champion",
      mode: "toggle",
      container: $(".tr-champion"),
      rows: [btns],
      initial: btns[0],
      onConfirm: (el) => {
        const act = el.dataset.act;
        if (act === "new-tourney") {
          playMenuSound("confirm");
          menus.clear({ lock: true });
          champSpr.stop();
          state = createTournament({ familyId });
          wipe(tr, () => renderBracket(), { color: "a" });
        } else if (act === "back-menu") {
          openQuit();
        } else if (el.getAttribute("href") === "/#menu") {
          openQuit();
        } else if (el.href) {
          playMenuSound("confirm");
          menus.lockNavigation();
          location.assign(el.href);
        }
      },
      onBack: () => openQuit(),
    });
  }

  function setPaused(on) {
    if (on && screen !== "fight") return;
    paused = on;
    clearControls();
    if (on) pauseStageMusic(); else resumeStageMusic();
    if (on) {
      const c1 = BY_ID[activeMatch?.p1], c2 = BY_ID[activeMatch?.p2];
      $("[data-pause-match]").textContent = c1 && c2 ? (c1.name + " vs " + c2.name) : "";
      setScreen("pause");
      const btns = [...tr.querySelectorAll(".tr-pause .tr-pbtn")];
      menus.replace({
        id: "pause",
        mode: "vertical",
        container: $(".tr-pause"),
        rows: btns.map((b) => [b]),
        initial: btns[0],
        onConfirm: (el) => handlePauseAction(el.dataset.act),
        onBack: () => { playMenuSound("back"); setPaused(false); },
      });
    } else {
      menus.clear({ lock: true });
      setScreen("fight");
      prevTime = undefined;
    }
  }

  // ------------------------------------------------------------------ single quit confirmation
  // One "ARE YOU SURE YOU WANT TO QUIT?" modal (NO, KEEP PLAYING selected first). It can only open
  // from the Pause menu's EXIT TOURNAMENT, the Bracket screen, or the Champion screen — never
  // directly from an active fight.
  let quitOpen = false;
  const QUIT = { title: "ARE YOU SURE YOU WANT TO QUIT?", no: "NO, KEEP PLAYING", yes: "YES, QUIT" };
  function paintQuit() {
    const box = $("[data-quit]");
    if (!quitOpen) { box.hidden = true; tr.classList.remove("is-quit"); return; }
    box.hidden = false; tr.classList.add("is-quit");
    box.dataset.step = "1";
    $("[data-quit-title]").textContent = QUIT.title;
    $("[data-quit-no]").innerHTML = '<b class="px-jy">' + QUIT.no + "</b>";
    $("[data-quit-yes]").innerHTML = '<b class="px-jy">' + QUIT.yes + "</b>";
  }
  function openQuit() {
    if (quitOpen || startingFight) return;
    if (screen === "fight" && !paused) return; // active battle: no quick quit
    clearTimeout(launchTimer);
    quitOpen = true; clearControls(); playMenuSound("back"); paintQuit();
    const noBtn = $("[data-quit-no]"), yesBtn = $("[data-quit-yes]");
    menus.push({
      id: "quit",
      mode: "toggle",
      container: $("[data-quit]"),
      rows: [[noBtn, yesBtn]],
      initial: noBtn,
      onConfirm: (el) => {
        if (el !== yesBtn) { cancelQuit(); return; }
        quitOpen = false;
        playMenuSound("confirm");
        menus.lockNavigation();
        location.assign("/#menu");
      },
      onBack: () => cancelQuit(),
    });
  }
  function cancelQuit() {
    if (!quitOpen) return;
    quitOpen = false; paintQuit(); playMenuSound("back");
    menus.pop();
    if (screen === "bracket" && !startingFight && ready[0] && ready[1]) {
      armBracketLaunch();
    }
  }
  // ------------------------------------------------------------------ Controls
  const p1Dir = directionInput((inp) => game.setInput("p1", inp));
  const p2Dir = directionInput((inp) => game.setInput("p2", inp));
  const pads = new PadTracker();

  function clearControls() {
    p1Dir.clear();
    p2Dir.clear();
    game.releaseInput("p1");
    game.releaseInput("p2");
  }

  function sendAction(pid, move) {
    if (screen !== "fight" || paused || quitOpen || game.phase !== "fight") return;
    if (move === "jump") game.jump(pid);
    else if (ATTACKS.has(move)) game.attack(pid, move);
  }

  function connectedPadTotal() { try { return Array.from(navigator.getGamepads?.() || []).filter((g) => g && g.connected !== false).length; } catch { return 0; } }
  function onKey(ev) {
    const down = ev.type === "keydown";
    const k = ev.key;
    const lk = k.length === 1 ? k.toLowerCase() : k;
    if (!down && CONFIRM_KEYS.has(k)) gate.noteConfirmRelease();
    // Hotfix: shoulders/triggers never pause or navigate menus; a key-only trigger fires special in a live fight.
    if (isShoulderKey(ev)) {
      ev.preventDefault();
      if (down && !ev.repeat && screen === "fight" && !paused && menus.size() === 0) {
        let list = [];
        try { list = Array.from(navigator.getGamepads?.() || []).filter((g) => g && g.connected !== false); } catch {}
        const seen = list.some((g) => [4, 5, 6, 7].some((i) => { const b = g.buttons?.[i]; return !!b && (b.pressed || b.value > 0.5); }));
        if (!seen && list.length <= 1) sendAction("p2", "sp");
      }
      return;
    }

    // Active top-of-stack menu/modal (Quit Step 1/2, Pause, Champion) ALWAYS owns input first!
    if (menus.size() > 0) {
      if (!down) { menus.handleKeyUp(ev); return; }
      if (screen === "pause" && !quitOpen && (k === "p" || k === "P")) { ev.preventDefault(); if (!ev.repeat) setPaused(false); return; }
      menus.handleKeyDown(ev);
      return;
    }

    if (screen === "fight") {
      // Active battle: Back / Escape / Android TV Back never pause, quit, or open the quit modal.
      if (k === "Escape" || k === "Backspace" || k === "BrowserBack" || k === "GoBack") { if (down) ev.preventDefault(); return; }
      if (down && (k === "p" || k === "P")) { ev.preventDefault(); if (!ev.repeat) setPaused(true); return; }
      const m1 = P1_KEYS[lk];
      const m2 = P2_KEYS[k] || P2_KEYS[lk];
      if (m1) {
        const isDir = m1 === "l" || m1 === "r" || m1 === "d";
        const src = "k1:" + (ev.code || k);
        if (isDir) { if (down) p1Dir.press(src, m1); else p1Dir.release(src); }
        else if (down && !ev.repeat) sendAction("p1", m1);
        ev.preventDefault();
        return;
      }
      if (m2) {
        const isDir = m2 === "l" || m2 === "r" || m2 === "d";
        const src = "k2:" + (ev.code || k);
        if (isDir) { if (down) p2Dir.press(src, m2); else p2Dir.release(src); }
        else if (down && !ev.repeat) sendAction("p2", m2);
        ev.preventDefault();
        return;
      }
      return;
    }

    if (!down) { menus.handleKeyUp(ev); return; }
    if (screen === "bracket") {
      if (padEchoHeld(k)) { ev.preventDefault(); return; }
      const isConfirm = CONFIRM_KEYS.has(k), isBack = BACK_KEYS.has(k);
      if ((isConfirm || isBack) && gate.nativeKey(ev, { source: "native" })) { ev.preventDefault(); return; }
      if (isBack) {
        ev.preventDefault();
        if (startingFight) return;
        if (ready[0] || ready[1]) { setPlayerReady(0, false); setPlayerReady(1, false); }
        else openQuit();
        return;
      }
      if (isConfirm) {
        ev.preventDefault();
        if (ev.repeat) return;
        if (!ready[0]) setPlayerReady(0, true);
        else if (!ready[1]) setPlayerReady(1, true);
        return;
      }
      if (lk === "r" && canReshuffle(state) && !startingFight) {
        if (gate.isNavigationLocked()) { ev.preventDefault(); return; }
        ev.preventDefault();
        playMenuSound("confirm");
        state = createTournament({ familyId });
        renderBracket();
      }
    }
  }

  addEventListener("keydown", onKey);
  addEventListener("keyup", onKey);
  addEventListener("blur", clearControls);

  // Non-menu toolbar clicks (ready buttons, HUD pause, bracket reshuffle/menu).
  // Ignored whenever a menu/modal is open on top of the stack.
  root.addEventListener("click", (e) => {
    if (menus.size() > 0) return;
    const rbtn = e.target.closest("[data-ready-btn]");
    if (rbtn && screen === "bracket") {
      unlockAudio(e);
      const slot = Number(rbtn.dataset.readyBtn);
      setPlayerReady(slot, !ready[slot]);
      return;
    }
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const act = btn.dataset.act;
    unlockAudio(e);
    if (act === "back-menu" || act === "quit") { e.preventDefault(); if (!startingFight) openQuit(); return; }
    if (act === "reshuffle" && canReshuffle(state) && !startingFight) {
      playMenuSound("confirm");
      state = createTournament({ familyId });
      renderBracket();
      return;
    }
    if (act === "pause") { setPaused(true); }
  });

  // TV remote Back (LG remote over HDMI-CEC -> wrapper). Fight -> pause -> quit question -> quit.
  function confirmQuit() {
    quitOpen = false;
    playMenuSound("confirm");
    menus.lockNavigation();
    location.assign("/#menu");
  }
  function remoteBack() {
    if (quitOpen) { confirmQuit(); return "handled"; }
    if (screen === "fight" && !paused) { setPaused(true); return "handled"; }
    if (screen === "pause") { openQuit(); return "handled"; }
    if (menus.size() > 0) { menus.handlePadEvent({ type: "down", index: 0, button: BTN.B, name: "B" }); return "handled"; }
    if (screen === "bracket") {
      if (startingFight) return "handled";
      if (ready[0] || ready[1]) { setPlayerReady(0, false); setPlayerReady(1, false); }
      else openQuit();
    }
    return "handled";
  }
  setRemoteBackHandler(remoteBack);

  // Shield wrapper: shoulders/triggers/Start are caught natively and arrive here (Chromium mislabels them).
  onShieldPad((ev) => {
    let list = [];
    try { list = navigator.getGamepads ? Array.from(navigator.getGamepads()) : []; } catch {}
    const padIndices = list.filter((g) => g && g.connected !== false).map((g) => g.index);
    const slotOf = (index) => { const slot = padIndices.indexOf(index); return padIndices.length >= 2 ? (slot === 0 ? "p1" : slot === 1 ? "p2" : null) : (slot === 0 || padIndices.length === 0 ? "p2" : null); };
    if (ev.type === "special") {
      if (!ev.down || menus.size() > 0) return;
      const pid = slotOf(ev.index);
      if (pid) { unlockAudioFromGamepad(); sendAction(pid, "sp"); }
      return;
    }
    if (ev.type === "pause") {
      unlockAudioFromGamepad();
      if (!ev.down) { gate.noteConfirmRelease(); return; }
      if (screen === "pause" && !quitOpen) { setPaused(false); return; }
      if (menus.size() > 0) { menus.handlePadEvent({ type: "down", index: ev.index, button: BTN.START, name: "START" }); return; }
      if (screen === "fight" && !paused) { setPaused(true); return; }
      if (screen === "bracket") {
        const slot = padIndices.indexOf(ev.index);
        if (padIndices.length >= 2 && (slot === 0 || slot === 1)) setPlayerReady(slot, true);
        else if (padIndices.length <= 1) setPlayerReady(ready[0] ? 1 : 0, true);
      }
    }
  });

  // ------------------------------------------------------------------ Live Snowflake Wiggle
  const flakeEls = [$('[data-flake="0"]'), $('[data-flake="1"]')];
  const flakeVel = [{ x: 0, y: 0 }, { x: 0, y: 0 }];

  function updateSnowflakeWiggle(connected, now) {
    for (let slot = 0; slot < 2; slot++) {
      const el = flakeEls[slot];
      if (!el) continue;
      const gp = connected[slot];
      let tx = 0, ty = 0, mag = 0;
      if (gp) {
        const ax = gp.axes || [];
        const lx = Math.abs(ax[0] || 0) > 0.14 ? (ax[0] || 0) : 0;
        const ly = Math.abs(ax[1] || 0) > 0.14 ? (ax[1] || 0) : 0;
        const rx = Math.abs(ax[2] || 0) > 0.14 ? (ax[2] || 0) : 0;
        const ry = Math.abs(ax[3] || 0) > 0.14 ? (ax[3] || 0) : 0;
        tx = Math.abs(lx) >= Math.abs(rx) ? lx : rx;
        ty = Math.abs(ly) >= Math.abs(ry) ? ly : ry;
        const b = gp.buttons || [];
        if (b[BTN.LEFT]?.pressed) tx = -1;
        else if (b[BTN.RIGHT]?.pressed) tx = 1;
        if (b[BTN.UP]?.pressed) ty = -1;
        else if (b[BTN.DOWN]?.pressed) ty = 1;
        mag = Math.min(1, Math.hypot(tx, ty));
      }
      flakeVel[slot].x += (tx - flakeVel[slot].x) * 0.35;
      flakeVel[slot].y += (ty - flakeVel[slot].y) * 0.35;
      const vx = flakeVel[slot].x, vy = flakeVel[slot].y;
      const active = Math.hypot(vx, vy) > 0.08;
      if (active) {
        const wiggleRot = vx * 26 + Math.sin(now * 0.028 + slot * 2) * mag * 14;
        const sc = 1 + mag * 0.18;
        el.style.transform = "translate(" + (vx * 16).toFixed(1) + "px, " + (vy * 12).toFixed(1) + "px) rotate(" + wiggleRot.toFixed(1) + "deg) scale(" + sc.toFixed(2) + ")";
        el.classList.add("is-wiggling");
      } else {
        el.style.transform = "";
        el.classList.remove("is-wiggling");
      }
    }
  }

  // ------------------------------------------------------------------ Main loop
  let prevTime, acc = 0;

  function loop(now) {
    if (!tr.isConnected) return;
    requestAnimationFrame(loop);

    let list = [];
    try { list = navigator.getGamepads ? Array.from(navigator.getGamepads()) : []; } catch {}
    const connected = list.filter((g) => g && g.connected !== false);

    if (screen === "bracket" && !quitOpen) updateSnowflakeWiggle(connected, now);

    const padIndices = connected.map((g) => g.index);
    const events = pads.poll(list, now / 1000).sort((a, b) => (a.type === "dir" ? 0 : 1) - (b.type === "dir" ? 0 : 1));
    for (const e of events) {
      // Shield wrapper owns controller Start (it arrives as a 'pause' event).
      if (e.button === BTN.START && shieldOwnsStart()) { if (e.type === "up") gate.noteConfirmRelease(); continue; }
      if (e.type !== "disconnect") gate.notePadActivity();
      if (e.type === "down" || e.type === "nav" || e.type === "dir") unlockAudioFromGamepad();
      // Active top-of-stack menu/modal ALWAYS owns gamepad input first!
      if (menus.size() > 0) {
        menus.handlePadEvent(e);
        continue;
      }
      if (e.type === "up" && (e.button === BTN.A || e.button === BTN.START)) {
        gate.noteConfirmRelease();
        continue;
      }
      if (screen === "fight" && !paused) {
        const slot = padIndices.indexOf(e.index);
        const pid = padIndices.length >= 2 ? (slot === 0 ? "p1" : slot === 1 ? "p2" : null) : (slot === 0 ? "p2" : null);
        if (!pid) continue;
        const dirCtrl = pid === "p1" ? p1Dir : p2Dir;
        // Only Start pauses an active battle; Back / B never pause or quit here.
        if (e.type === "down" && e.button === BTN.START) { setPaused(true); break; }
        if (e.type === "dir") {
          const dirKey = e.dir === "down" ? "d" : e.dir;
          const src = "pad:" + e.index + ":" + dirKey;
          if (e.dir === "up") { if (e.down) sendAction(pid, "jump"); }
          else if (e.down) dirCtrl.press(src, dirKey);
          else dirCtrl.release(src);
        } else if (e.type === "down") {
          const move = FIGHT_BUTTONS[e.button];
          if (move) sendAction(pid, move);
        }
      } else if (screen === "bracket") {
        const slot = padIndices.indexOf(e.index);
        if (e.type === "down") {
          if (e.button === BTN.A) {
            if (gate.padAction("confirm", { padId: e.index })) continue;
            if (padIndices.length >= 2 && (slot === 0 || slot === 1)) {
              setPlayerReady(slot, true);
            } else if (padIndices.length === 1) {
              setPlayerReady(ready[0] ? 1 : 0, true);
            }
          } else if (e.button === BTN.Y && canReshuffle(state) && !startingFight) {
            if (gate.padAction("reshuffle")) continue;
            playMenuSound("confirm");
            state = createTournament({ familyId });
            renderBracket();
          } else if (e.button === BTN.B || e.button === BTN.BACK) {
            if (gate.padAction("back")) continue;
            if (startingFight) continue;
            if (ready[0] || ready[1]) {
              if (slot === 0 && ready[0]) setPlayerReady(0, false);
              else if (slot === 1 && ready[1]) setPlayerReady(1, false);
              else { setPlayerReady(0, false); setPlayerReady(1, false); }
            } else {
              openQuit();
            }
          }
        }
      }
    }
    if (screen === "fight" && !paused) {
      if (prevTime === undefined) prevTime = now;
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;
      acc += dt;
      while (acc >= STEP) {
        game.step(STEP);
        acc -= STEP;
      }
      game.render();
      hudDraw.draw(game, dt);
    } else {
      prevTime = undefined;
      acc = 0;
    }
  }

  gate.lockForScreenChange();
  renderBracket();
  requestAnimationFrame(loop);
}
