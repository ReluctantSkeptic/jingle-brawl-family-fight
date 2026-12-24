import {mountSolo} from "./solo.js";
import { mountDemo } from "./demo.js";
import { mountHome } from "./home.js";
import { mountTournamentArena } from "./tournamentArena.js";
import { STAGE_ROTATION, rotationStage, takeRotationStart, saveRotationPos } from "./stageRotation.js";
import { createTournament, getCurrentMatch, getCurrentRound, recordTournamentMatch, canReshuffle, recordMatchResult } from "./tournament.js";
import qrcode from "qrcode-generator";
import { FAMILIES, FAMILY_IDS, BY_ID, TEAMS, MOVES, rosterFor, isFamily, inFamily } from "./roster.js";
import { Game, W, H } from "./game.js";
import { STAGES, DEFAULT_STAGE } from "./stages.js";
import { connect } from "./net.js";
import { fightAtlas, preloadFightAtlas } from "./fightAtlas.js";
import { unlockAudio, unlockAudioFromGamepad, playMenuSound, playMusic, sfx, mountMuteToggle, showMuteToggle, silenceDevice } from "./audio.js";
import "./stageMusic.js";   // registers the Silent Night menu track + per-stage carols
import { preloadStageMusic, stopStageMusic } from "./stageMusic.js";
import { PadTracker } from "./gamepad.js";
import { createMenuStack } from "./menuEngine.js";
import { BACK_KEYS } from "./consoleNav.js";
import { LightString, PixelSnow, prompts } from "./pixelkit.js";
import { watchInputHintMode } from "./inputHint.js";
import { PICKER_PALETTE } from "./pickerPalette.js";
import {
  portraitUrl, prefetchAtlas,
  startActionCycle, stopActionCycle, PLAYER_COLORS,
} from "./hatch.js";

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const app = document.getElementById("app");
const face = (id) => `/img/faces/${id}.webp`;

function setText(el, value) { if (el.textContent !== value) el.textContent = value; }

function wakeLock() { try { navigator.wakeLock && navigator.wakeLock.request("screen").catch(() => {}); } catch {} }

function connectionStatus(connected, code) {
  const replaced = code === 4000, full = code === 4002;
  document.body.classList.toggle("offline", !connected && !replaced && !full);
  if (!replaced && !full) return;
  const dialog = document.createElement("dialog");
  dialog.innerHTML = `<p>${full ? "All eight controller spots are taken." : "This game is open in another tab."}</p>
    <button class="btn btn-gold">${full ? "Try again" : "Use this tab"}</button>`;
  document.body.append(dialog);
  dialog.oncancel = (event) => event.preventDefault();
  dialog.querySelector("button").onclick = () => location.reload();
  dialog.showModal();
}

const LIGHTS = `<div class="lights" aria-hidden="true">${Array.from({ length: 26 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</div>`;
const SNOW = `<div class="snow" aria-hidden="true">${Array.from({ length: 40 }, (_, i) => `<b style="--x:${(i * 37) % 100};--d:${6 + (i % 7)};--s:${4 + (i % 5) * 2};--delay:${-(i * 0.7)}"></b>`).join("")}</div>`;

const pixel = (type) => `<img class="pixel-icon" src="/img/ui/${type}.svg" width="20" height="20" alt="" aria-hidden="true">`;

async function startHost(familyId, { tournament = false } = {}) {
  const buttons = app.querySelectorAll(".family-btn, .ts-fam");
  for (const button of buttons) button.disabled = true;
  try {
    const res = await fetch(`/api/new?family=${encodeURIComponent(familyId)}`);
    const room = await res.json();
    if (res.ok && room.code) { location.href = `/host/${room.code}${tournament ? "?tournament=1" : ""}`; return true; }
  } catch {}
  for (const button of buttons) button.disabled = false;
  if (location.hostname === "127.0.0.1" || location.hostname === "localhost" || window.ShieldBridge) {
    location.hash = "#offline";
    return false;
  }
  alert("Could not open a room. Please try again.");
  return false;
}

// --------------------------------------------------------------------------- landing
function landing() {
  mountHome({ root: app, startHost, sound: playMenuSound, loadFighter: preloadFighter });
  app.querySelector(".ts-press")?.addEventListener("click", () => sfx.coin());
  for (const type of ["pointerdown", "keydown"]) document.addEventListener(type, unlockAudio, { capture: true });
  playMusic("title"); // begins after the first gesture
  mountMuteToggle();
}

async function loadFamily(code) {
  let message = `Room ${code} wasn't found. Check the four letters on the TV.`;
  let retry = false;
  try {
    const response = await fetch(`/api/room/${code}`);
    if (!response.ok) throw new Error("Room lookup failed");
    const { family } = await response.json();
    if (isFamily(family)) return family;
  } catch {
    message = `Couldn't reach room ${code}. Check your connection and try again.`;
    retry = true;
  }
  app.innerHTML = `${SNOW}<main class="phone-pick"><h1 class="logo tiny"><span>Jingle</span><span>Brawl</span></h1>
    <p class="room">${esc(message)}</p>
    ${retry ? '<button class="btn btn-gold" id="retry">Try again</button>' : ""}
    <a class="btn btn-ghost" href="/">Home</a></main>`;
  if (retry) $("#retry").onclick = () => location.reload();
  return null;
}

function loadImage(url) {
  const image = new Image();
  image.src = url;
  return image;
}

function loadFallbackFighter(id, images) {
  // Reuse the clean picker sheet if a real fight sheet is late or unavailable.
  if (!images.sprites[id]) prefetchAtlas(id).then(image => {
    if (image) images.sprites[id] ||= image;
  });
}

async function preloadFighter(id, images) {
  images.faces[id] ||= loadImage(face(id));
  if (!await preloadFightAtlas(id)) { const img = await prefetchAtlas(id); if (img) images.sprites[id] ||= img; }
}

function tileHtml(c, { eager = false, extraClass = "", pressed = null } = {}) {
  const soon = c.art === "placeholder";
  const { bg, shade, accent, ink } = PICKER_PALETTE[c.id] || { bg: "#394a6d", shade: "#242b43", accent: "#a3b6dc", ink: "#fff6dd" };
  const phase = [...c.id].reduce((sum, ch, i) => sum + ch.charCodeAt(0) * (i + 1), 0) % 30;
  const action = pressed === null ? `div role="listitem"` : `button type="button" aria-pressed="${pressed}"`;
  return `<${action} class="char-tile ${extraClass} ${soon ? "soon" : ""}" data-id="${c.id}" style="--portrait-bg:${bg};--portrait-shade:${shade};--portrait-accent:${accent};--portrait-ink:${ink};--portrait-phase:-${phase}s">
    <div class="tile-art"><img class="tile-portrait" src="${portraitUrl(c.id)}" width="480" height="640" alt="" loading="${eager ? "eager" : "lazy"}" decoding="async" draggable="false" /></div>
    ${soon ? `<em class="soon-tag">Photo soon</em>` : ""}
    <b>${esc(c.name)}</b>
    <div class="tile-cursors"></div>
  </${pressed === null ? "div" : "button"}>`;
}

function emptyFeat(slot) {
  const col = PLAYER_COLORS[slot % PLAYER_COLORS.length];
  return `<article class="feat empty" data-empty="${slot}" style="--pc:${col.color};--pcd:${col.dark}">
    <div class="feat-stage" aria-hidden="true"><div class="feat-spr-slot"></div></div>
  </article>`;
}

function featHtml(p, slot) {
  const col = PLAYER_COLORS[slot % PLAYER_COLORS.length];
  const c = p.char ? BY_ID[p.char] : null;
  const team = p.ready && (p.team === 0 || p.team === 1) ? TEAMS[p.team] : null;
  return `<article class="feat ${p.ready ? "is-ready" : ""} ${team ? `team-${team.id}` : ""}" data-pid="${esc(p.pid)}" data-char="${esc(p.char || "")}" data-slot="${slot}" style="--pc:${col.color};--pcd:${col.dark}">
    <header class="feat-hd">
      <span class="plabel">${col.label}</span>
      <div class="feat-who">
        <b>${esc(p.name || c?.name || "Fighter")}</b>
        ${c && p.name && p.name !== c.name ? `<small>as ${esc(c.name)}</small>` : ""}
      </div>
      ${team ? `<em class="team-pill">${esc(team.short)}</em>` : `<em class="team-pill picking">${p.sitting ? "WATCHING" : p.needsChoice ? "WHO’S NEXT?" : "SELECTING"}</em>`}
    </header>
    <div class="feat-stage">
      <div class="feat-spr-slot"></div>
      <span class="action-name"></span>
    </div>
    <p class="feat-special">${c ? `${esc(c.special)}` : "Pick a fighter on your phone"}</p>
      <div class="ready-stamp">READY!</div>
  </article>`;
}

function colSignature(arr) {
  return arr.map((p) => (p ? `${p.pid}:${p.char || ""}:${p.ready ? 1 : 0}:${p.team}:${p.name || ""}:${!!p.sitting}:${!!p.needsChoice}` : "empty")).join("|");
}

function paintFeatCol(el, arr, fallbackSlot, scale) {
  const sig = colSignature(arr);
  if (el.dataset.sig === sig) return;
  el.dataset.sig = sig;
  for (const ch of [...el.children]) stopActionCycle(ch);
  el.innerHTML = arr.map((p) => (p ? featHtml(p, p.slot) : emptyFeat(fallbackSlot))).join("");
  for (const p of arr) {
    if (!p || !p.char) continue;
    const panel = el.querySelector(`[data-pid="${CSS.escape(p.pid)}"]`);
    if (panel) startActionCycle(panel, p.char, scale, {
      offset: (p.slot % 4) * 200, face: el.classList.contains("right") ? -1 : 1,
      readyUntil: p.ready ? p.readyUntil : 0,
    });
  }
}

// --------------------------------------------------------------------------- host
async function host(code) {
  document.body.className = "page-host";
  wakeLock();
  app.innerHTML = `${LIGHTS}${SNOW}<main class="landing"><p class="tag">Opening the family lobby…</p></main>`;
  const familyId = await loadFamily(code);
  if (!familyId) return;
  const family = FAMILIES[familyId];
  const ROSTER = rosterFor(familyId);
  window.__family = familyId;
  window.__roster = ROSTER;

  const joinUrl = `${location.origin}/join/${code}`;
  const crispSvg = (svg) => svg.replace("<svg ", '<svg shape-rendering="crispEdges" ');
  const qr = qrcode(0, "M"); qr.addData(joinUrl); qr.make();
  const qrSvg = crispSvg(qr.createSvgTag({ cellSize: 8, margin: 16, scalable: true }));
  const cornerQrSvg = crispSvg(qr.createSvgTag({ cellSize: 3, margin: 12, scalable: true })); // 4-module white quiet zone
  const players = new Map();
  let phase = "lobby";
  let lastWinner = null, replayRound = false;
  const tourneyMode = new URLSearchParams(location.search).get("tournament") === "1";
  let tourney = tourneyMode ? createTournament({ familyId }) : null;
  const seriesKey = "jb.firstToTwo." + code;
  let firstToTwo = tourneyMode;
  if (!tourneyMode) { try { firstToTwo = sessionStorage.getItem(seriesKey) === "on"; } catch {} }
  const champion = () => !firstToTwo ? null : game.score[0] >= 2 ? 0 : game.score[1] >= 2 ? 1 : null;
  const nextRoundName = (round, done) => done ? "New match" : "Start round " + (round + 1);
  const hasTwoTeams = (list) => list.some(p => p.team === 0) && list.some(p => p.team === 1);
  const missingSide = (list) => firstToTwo && !hasTwoTeams(list);
  // One ticket per completed round. A cached selection must never silently
  // volunteer the previous player after the phone changes hands.
  let turn = "";
  const returning = new Set();
  // Preferences, not reservations. A phone keeps its badge across reconnects;
  // a newcomer can still take any vacant seat when all badges have been used.
  const lastSeats = new Map(), seatsKey = `jb.seats.${code}`;
  try {
    for (const [id, seat] of JSON.parse(sessionStorage.getItem(seatsKey)) || [])
      if (Number.isInteger(seat) && PLAYER_COLORS[seat]) lastSeats.set(id, seat);
  } catch { /* Badges are still stable while this TV page is open. */ }
  const needsTurn = (p) => phase === "lobby" && returning.has(p.pid) && !p.ready && !p.sitting;
  const waitingTurns = () => [...players.values()].filter(needsTurn);
  const breakKey = `jb.intermission.${code}`;
  function saveBreak(interrupted = false) {
    turn = Array.from(crypto.getRandomValues(new Uint32Array(2))).join("-");
    try { sessionStorage.setItem(breakKey, JSON.stringify({
      turn, round: game.round, score: game.score, winner: lastWinner, pids: [...returning], interrupted,
    })); } catch { /* Storage may be disabled; the live host still tracks turns. */ }
  }
  function recoverBreak() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(breakKey));
      if (!saved?.turn || !Number.isInteger(saved.round) || !Array.isArray(saved.score) || !Array.isArray(saved.pids)) return;
      turn = saved.turn; game.round = saved.round; game.score = saved.score; lastWinner = saved.winner;
      replayRound = saved.interrupted === true;
      for (const id of saved.pids) returning.add(id);
    } catch { /* A missing or invalid checkpoint is a fresh lobby. */ }
  }


  const cols = ROSTER.length <= 15 ? 5 : 6;
  const stageKey = `jb.arena.${code}`;
  let stageIndex = DEFAULT_STAGE;
  try { const stored = STAGES.findIndex(stage => stage.id === sessionStorage.getItem(stageKey)); if (stored >= 0) stageIndex = stored; }
  catch { /* stage selection is usable without session storage */ }
  // Phone tournament: stages rotate automatically (Fireside Den -> Holiday House -> Winter Village) from match to match.
  // The host's arena button cycles AUTO -> each stage; a manual pick lasts for that match only.
  let hostStageRot = tourneyMode ? takeRotationStart() : 0;
  let hostStageManual = false;
  if (tourneyMode) stageIndex = rotationStage(hostStageRot);
  const stageButtonLabel = () => (tourneyMode && !hostStageManual ? "Auto · " : "") + STAGES[stageIndex].label;
  function advanceHostStage() {
    if (!tourneyMode) return;
    hostStageRot = (hostStageRot + 1) % STAGE_ROTATION.length;
    hostStageManual = false;
    stageIndex = rotationStage(hostStageRot);
    saveRotationPos(hostStageRot);
    setText($("#stagePick span"), stageButtonLabel());
    $("#stagePick").setAttribute("aria-label", "Arena: " + stageButtonLabel() + ". Choose next arena");
    paintArenaPreview();
  }
  const initTitle = tourneyMode ? "FAMILY TOURNAMENT" : "PLAYER SELECT";
  app.innerHTML = `
  <div class="host">
    <section class="lobby select-screen retro-select" id="lobby">
      <canvas class="host-lights" aria-hidden="true"></canvas>
      <canvas class="host-snow" aria-hidden="true"></canvas>
          <div class="cabinet-window" aria-hidden="true">
            <canvas width="1376" height="768"></canvas><span class="cabinet-versus" hidden>VS</span>
          </div>
      <header class="select-top">
        <div class="select-brand">
          <a class="host-back px-plate" id="hostBack" href="/#family"><b>◀</b> BACK</a>
          <img class="host-logo" src="/img/ui/px/logo.png" alt="Jingle Brawl" draggable="false" />
        </div>
        <div class="select-room px-frame" aria-label="Join this room from a phone">
          <div class="select-room-meta">
            <span class="select-room-eyebrow">SCAN TO JOIN</span>
            <span class="join-caption">${esc(family.name)}</span>
            <b class="select-room-code px-jy px-ol">${code}</b>
            <p class="url">${esc(joinUrl.replace(/^https?:\/\//, ""))}</p>
          </div>
          <div class="qr mini">
            <div class="qr-quiet">${qrSvg}</div>
          </div>
        </div>
      </header>
      <div class="select-body">
        <div class="featured-col left" id="feat-left"></div>
        <div class="select-mid">
          <div class="select-title">
            <h2 class="choose px-title" data-t="${initTitle}"><span>${initTitle}</span></h2>
          </div>
          ${tourneyMode ? '<div class="tourney-host-bar px-frame" id="tourneyBanner"></div>' : ""}
          <div class="char-grid cols-${cols}" id="char-grid" role="list" aria-label="Fighter roster">${ROSTER.map((c) => tileHtml(c, { eager: true })).join("")}</div>
        </div>
        <div class="featured-col right" id="feat-right"></div>
      </div>
      <div class="select-dock">
        <div class="result" id="result"></div>
        <div class="lobby-actions">
          <button class="dock-btn px-plate" id="stagePick" type="button" title="Change arena" aria-label="Arena: ${STAGES[stageIndex].label}. Choose next arena">
            ${pixel("arena")} <span>${tourneyMode ? "Auto · " : ""}${STAGES[stageIndex].label}</span>
          </button>
          <button class="dock-btn px-plate" type="button" id="seriesMode" aria-pressed="${firstToTwo ? "true" : "false"}">FIRST TO 2</button>
          <button class="dock-btn dock-start px-plate is-red" id="start" type="button"><b class="px-jy">START THE BRAWL!</b></button>
          <button class="dock-btn px-plate" id="fs" type="button">${pixel("screen")} <span>FULL SCREEN</span></button>
        </div>
        <p class="hint" id="hint">Scan to join.</p>
        <div class="host-prompts" id="hostPrompts" aria-hidden="true"></div>
      </div>
    </section>
    <section class="arena hidden" id="arena"><canvas id="cv" width="${W}" height="${H}"></canvas>
      <div class="corner-qr" aria-label="Join room ${code}">
        <div class="corner-qr-box">${cornerQrSvg}</div>
        <span class="corner-qr-code px-jy px-ol">${code}</span>
      </div>
    </section>
  </div>`;

  const lobbyEl = $("#lobby");
  new LightString($(".host-lights"));
  const hostSnow = new PixelSnow($(".host-snow"), { count: 48 });
  hostSnow.resize(960, 540);
  const fsBtn = $("#fs");
  if (fsBtn) fsBtn.hidden = !!window.ShieldBridge || !document.documentElement.requestFullscreen;

  function setChooseTitle(text) {
    const h = $(".select-title .choose");
    if (!h) return;
    if (h.dataset.t !== text) h.dataset.t = text;
    const sp = h.querySelector("span");
    if (sp) setText(sp, text);
    else setText(h, text);
  }

  const stageLoads = new Map();
  function loadStage(entry) {
    if (entry.native) return game.houseBackdrop.prepare(entry.url);
    if (stageLoads.has(entry.id)) return stageLoads.get(entry.id);
    const image = new Image();
    image.decoding = "async";
    image.src = entry.url;
    const load = { image, decoded: false };
    load.ready = image.decode().then(() => (load.decoded = true), () => false);
    stageLoads.set(entry.id, load);
    load.ready.then(ok => { if (!ok) stageLoads.delete(entry.id); });
    return load;
  }

  const originalStage = loadStage(STAGES[0]);
  const images = { sprites: {}, faces: {}, stage: originalStage.image };


  const cv = $("#cv");
  const game = new Game(cv, images, {
    onHit: (victim, _damage, attacker, heavy) => {
      if (victim) net.send({ t: "to", pid: victim, msg: { t: "buzz", heavy } });
      if (attacker) net.send({ t: "to", pid: attacker, msg: { t: "landed", heavy } });
    },
    matchWinner: champion,
    matchTarget: () => firstToTwo ? 2 : 0,
    onRoundEnd: (win) => {
      lastWinner = win;
      const ch = champion();
      if (ch === 0 || ch === 1 || (!firstToTwo && (win === 0 || win === 1))) {
        const winSide = firstToTwo ? ch : win;
        const winners = game.fighters.filter((f) => f.team === winSide);
        const losers = game.fighters.filter((f) => f.team === 1 - winSide);
        const isFinal = !!(tourney && getCurrentMatch(tourney)?.isFinal);
        for (const wf of winners) {
          recordMatchResult({ winnerId: wf.char, loserId: losers[0]?.char || null, isTitle: isFinal });
        }
        if (tourney && tourney.status === "active" && firstToTwo && (ch === 0 || ch === 1)) {
          const cur = getCurrentMatch(tourney);
          if (cur) {
            const wId = ch === 0 ? cur.p1 : cur.p2;
            const wf = winners[0];
            const lf = losers[0];
            recordTournamentMatch(tourney, {
              winnerId: wId,
              winnerRounds: Math.max(2, game.score[ch] || 2),
              loserRounds: Math.min(1, game.score[1 - ch] || 0),
              winnerHpPct: wf ? Math.round((Math.max(0, wf.hp) / (wf.maxHp || 100)) * 100) : 50,
              loserHpPct: lf ? Math.round((Math.max(0, lf.hp) / (lf.maxHp || 100)) * 100) : 0,
            });
          }
        }
      }
      saveBreak(); setTimeout(() => backToLobby(), 6000); broadcast();
    },
  });
  const preview = $(".cabinet-window canvas"), previewCtx = preview.getContext("2d");
  function paintArenaPreview() {
    const selected = STAGES[stageIndex];
    if (preview.dataset.stage !== selected.id) {
      previewCtx.clearRect(0, 0, preview.width, preview.height);
      delete preview.dataset.stage;
    }
    const entry = loadStage(selected);
    entry.ready.then(() => {
      if (STAGES[stageIndex] !== selected || !entry.decoded) return;
      previewCtx.imageSmoothingEnabled = false;
      if (selected.native) game.houseBackdrop.draw(previewCtx, null, 0, preview.width, preview.height, true);
      else previewCtx.drawImage(entry.image, 0, 0, preview.width, preview.height);
      preview.dataset.stage = selected.id;
    });
  }
  paintArenaPreview();
  const stageMotionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  game.reduceStageMotion = () => stageMotionPreference.matches;
  recoverBreak();
  const net = connect(`/ws/${code}?role=host`, onMsg, (ok, reason) => {
    connectionStatus(ok, reason);
    if (!ok) for (const p of players.values()) game.releaseInput(p.pid);
  });
  window.__game = game; window.__players = players;

  function ensurePlayer(pid) {
    let p = players.get(pid);
    if (!p) {
      const used = new Set([...players.values()].map((player) => player.slot));
      const remembered = lastSeats.get(pid), previous = new Set(lastSeats.values());
      let slot = remembered !== undefined && !used.has(remembered) ? remembered :
        PLAYER_COLORS.findIndex((_, i) => !used.has(i) && !previous.has(i));
      if (slot < 0) slot = PLAYER_COLORS.findIndex((_, i) => !used.has(i));
      for (const [oldPid, oldSlot] of lastSeats) if (oldSlot === slot) lastSeats.delete(oldPid);
      lastSeats.set(pid, slot); // at most eight entries; no effect on readiness
      try { sessionStorage.setItem(seatsKey, JSON.stringify([...lastSeats])); } catch {}
      p = { pid, name: "", char: null, team: null, online: true, ready: false, slot };
      players.set(pid, p);
    }
    return p;
  }

  function onMsg(m) {
    const pid = m.pid;
    if (m.t === "welcome") {
      if (m.pids) {
        for (const id of players.keys()) if (!m.pids.includes(id)) players.delete(id);
        for (const id of m.pids) ensurePlayer(id);
      }
      renderLobby(); broadcast(); return;
    }
    if (m.t === "hello") { ensurePlayer(pid); game.releaseInput(pid); renderLobby(); broadcast(); return; }
    if (m.t === "bye" || m.t === "leave") {
      players.delete(pid); game.releaseInput(pid); renderLobby(); broadcast(); return;
    }
    if (m.t === "focus" || m.t === "join") {
      const p = ensurePlayer(pid);
      const gated = phase === "lobby" && returning.has(pid);
      // Late welcome/reconnect replays can restore the portrait, but never
      // make a returning handset ready until its current holder opts in.
      if (m.t === "join" && (!inFamily(m.char, familyId) || ![0, 1].includes(m.team))) return;
      const oldChar = p.char, oldTeam = p.team, wasReady = p.ready;
      const tCur = tourney && tourney.status === "active" ? getCurrentMatch(tourney) : null;
      if (tCur && m.t === "join" && p.slot < 2) {
        p.char = p.slot === 0 ? tCur.p1 : tCur.p2;
        p.name = BY_ID[p.char]?.name || "";
        p.team = p.slot;
      } else {
        p.char = inFamily(m.char, familyId) ? m.char : null;
        p.name = BY_ID[p.char]?.name || "";
        p.team = m.t === "join" ? m.team : null;
      }
      p.ready = m.t === "join" && (!gated || m.turn === turn);
      p.sitting = m.t === "focus" && m.sitting === true && (!gated || m.turn === turn);
      if (p.ready) {
        preloadFighter(p.char, images);
        const fighter = game.get(pid);
        if (fighter && phase === "fight" && ["intro", "fight"].includes(game.phase)) {
          fighter.char = p.char; fighter.name = p.name; // never change sides or reset HP mid-round
        }
      } else game.releaseInput(pid);
      if (phase === "lobby" && p.char) {
        if (m.cue === "focus" && m.t === "focus" && oldChar !== p.char) playMenuSound("focus");
        if (m.cue === "confirm" && p.ready && (!wasReady || oldTeam !== p.team || oldChar !== p.char)) {
          p.readyUntil = performance.now() + 720;
          sfx.lock();
        }
      }
      renderLobby(); broadcast(); return;
    }
    if (!players.get(pid)?.ready) return;
    if (m.t === "start") { startFight(); return; }
    if (phase !== "fight" || game.phase !== "fight" || !game.get(pid) || game.get(pid).ko) return;
    if (m.t === "in") game.setInput(pid, m);
    else if (m.t === "jump") game.jump(pid);
    else if (m.t === "atk") game.attack(pid, m.a);
  }

  function readyRoster() { return [...players.values()].filter((p) => p.online && p.ready && p.char && (p.team === 0 || p.team === 1)); }

  function renderLobby() {
    const online = [...players.values()].filter((p) => p.online);
    const left = [];
    const right = [];
    for (const p of online) {
      p.needsChoice = needsTurn(p) && !!p.char && p.team !== null;
      const side = (p.team === 0 || p.team === 1) ? (p.team === 0 ? "L" : "R") : (p.slot % 2 === 0 ? "L" : "R");
      (side === "L" ? left : right).push(p);
    }
    paintFeatCol($("#feat-left"), left.length ? left : [null], 0, 3);
    paintFeatCol($("#feat-right"), right.length ? right : [null], 1, 3);

    const byChar = new Map();
    for (const p of online) {
      if (!p.char) continue;
      if (!byChar.has(p.char)) byChar.set(p.char, []);
      byChar.get(p.char).push(p);
    }
    for (const tile of document.querySelectorAll("#char-grid .char-tile")) {
      const here = byChar.get(tile.dataset.id) || [];
      tile.classList.toggle("is-picked", here.length > 0);
      const box = tile.querySelector(".tile-cursors");
      if (!box) continue;
      box.innerHTML = here.map((p) => {
        const col = PLAYER_COLORS[p.slot % PLAYER_COLORS.length];
        return `<span class="cursor ${p.ready ? "ready" : ""}" style="--pc:${col.color}"><i>${col.label}</i></span>`;
      }).join("");
    }

    const ready = readyRoster();
    $(".cabinet-versus").hidden = !hasTwoTeams(ready);
    const picking = online.filter((p) => !p.ready && !p.sitting);
    const pending = waitingTurns();
    const done = champion() !== null;
    const mode = $("#seriesMode");
    mode.hidden = tourneyMode || game.round > 0 || replayRound;
    mode.disabled = starting;
    mode.setAttribute("aria-pressed", String(firstToTwo));
    $("#start").disabled = starting || ready.length === 0 || pending.length > 0 || missingSide(ready);
    $("#stagePick").disabled = starting;
    setChooseTitle(done ? "NEXT MATCH" : replayRound ? "RESTART ROUND" : turn ? "NEXT ROUND" : tourneyMode ? "FAMILY TOURNAMENT" : "PLAYER SELECT");
    setText($("#start b"), (starting ? "Loading fighters..." : replayRound ? "Restart round " + (game.round + 1) : turn ? nextRoundName(game.round, done) : firstToTwo ? "Start match" : "Start the Brawl!").toUpperCase());
    if (phase === "lobby" && hostMenus.size() > 0) hostMenus.refresh({ animate: false, focus: false });
    $("#hint").textContent = pending.length
      ? `On ${pending.map(p => PLAYER_COLORS[p.slot].label).join(", ")}: choose who plays next.`
      : missingSide(ready) ? "First to 2 needs a player on each team."
      : ready.length ? `${ready.length} ready${picking.length ? `, ${picking.length} still picking` : ""}.`
      : picking.length ? "Choosing fighters." : "Scan to join.";

    if (lastWinner !== null && game.round > 0) {
      const mvp = game.fighters.filter((f) => !f.dummy).sort((a, b) => b.kos * 100 + b.dmgDealt - (a.kos * 100 + a.dmgDealt))[0];
      const resultTitle = lastWinner < 0 ? "It's a draw!" : TEAMS[lastWinner].name + (done ? " wins the match!" : " wins!");
      const seriesScore = firstToTwo ? '<p class="series-score">Candy Cane <b>' + game.score[0] + '</b> : <b>' + game.score[1] + '</b> Evergreen</p>' : "";
      $("#result").innerHTML = `<div class="res ${lastWinner >= 0 ? "team-" + lastWinner : ""}">
        ${mvp && mvp.char ? `<img src="/img/win/${mvp.char}.webp" alt="" />` : ""}
        <div><h2>${resultTitle}</h2>${seriesScore}
        ${mvp ? `<p>MVP: <b>${esc(mvp.name)}</b> — ${mvp.kos} KO${mvp.kos === 1 ? "" : "s"}, ${Math.round(mvp.dmgDealt)} damage</p>` : ""}</div></div>`;
    } else $("#result").replaceChildren();
  }

  let lastLive;
  function broadcast(onlyChanges = false) {
    const live = phase === "fight" ? game.snapshot() : [];
    const signature = JSON.stringify([game.phase, live]);
    if (onlyChanges && signature === lastLive) return;
    lastLive = signature;
    net.send({ t: "state", phase, turn, gphase: game.phase, round: game.round, score: game.score, firstToTwo, replayRound, champion: champion(), needsTeams: missingSide(readyRoster()), winner: lastWinner, finish: game.finishReason, family: familyId, live,
      players: [...players.values()].map((p) => ({ pid: p.pid, name: p.name, char: p.char, team: p.team, online: p.online, ready: !!p.ready, sitting: !!p.sitting, needsTurn: needsTurn(p), slot: p.slot })) });
  }
  let frame, stateTimer, last, acc, starting = false;

  async function startFight() {
    if (phase === "fight" || starting) return;
    const list = readyRoster();
    if (!list.length || waitingTurns().length || missingSide(list)) return;
    const signature = (roster) => JSON.stringify(roster.map(p => [p.pid, p.char, p.team]));
    const requested = signature(list), ids = [...new Set(list.map(p => p.char))];
    const stage = STAGES[stageIndex], backdrop = loadStage(stage);
    starting = true; renderLobby(); sfx.vs();
    preloadStageMusic(STAGES[stageIndex]?.id);   // buffer the stage carol while the VS beat loads fighters
    let timeout;
    try {
      // Drawing and contact use the same decoded sheet from the very first frame.
      // Don't strand the party if a sheet is missing or the TV has a slow link.
      await Promise.race([
        Promise.all([...ids.map(id => preloadFighter(id, images)), backdrop.ready]),
        new Promise(resolve => { timeout = setTimeout(resolve, 3500); }),
      ]);
    } finally {
      clearTimeout(timeout); starting = false;
    }
    if (phase === "fight" || waitingTurns().length || requested !== signature(readyRoster())) {
      renderLobby(); return;
    }
    for (const id of ids) if (!fightAtlas(id)) loadFallbackFighter(id, images);
    const stageReady = backdrop.decoded;
    images.stage = stageReady ? backdrop.image : originalStage.image;
    game.stageId = stageReady ? stage.id : STAGES[0].id; game.stagePicked = true;
    $("#arena").dataset.stage = game.stageId;
    game.stageClockStart = game.time;
    if (champion() !== null) { game.round = 0; game.score = [0, 0]; }
    phase = "fight"; lastWinner = null; replayRound = false;
    hostMenus.clear({ lock: true });
    returning.clear();
    for (const p of list) returning.add(p.pid);
    // Checkpoint completed rounds and reserve a fresh ticket. Refreshing the TV
    // restarts the interrupted round, never its score or the old seat consent.
    if (firstToTwo) saveBreak(true);
    else { try { sessionStorage.removeItem(breakKey); } catch {} }
    $("#lobby").classList.add("hidden"); $("#arena").classList.remove("hidden"); showMuteToggle(false);
    last = performance.now(); acc = 0;
    frame = requestAnimationFrame(loop);
    stateTimer = setInterval(() => broadcast(true), 150);
    game.startRound(list.map((p) => ({ pid: p.pid, name: p.name, char: p.char, team: p.team })));
    broadcast();
  }
  function renderTourneyBanner() {
    const el = $("#tourneyBanner");
    if (!el || !tourney) return;
    if (tourney.status === "complete") {
      const c = BY_ID[tourney.championId];
      el.innerHTML = `<span class="thb-pill">🏆 FAMILY CHAMPION</span><img class="thb-face" src="${face(tourney.championId)}" alt=""><b class="px-jy px-ol">${esc(c?.name || tourney.championId)}</b><span class="thb-acts"><button type="button" class="thb-btn px-plate is-red" id="thbNew">NEW BRACKET</button><a class="thb-btn px-plate" href="/#standings">STANDINGS</a></span>`;
      if (phase === "lobby" && hostMenus.size() > 0) hostMenus.refresh({ animate: false, focus: false });
      return;
    }
    const cur = getCurrentMatch(tourney);
    const rd = getCurrentRound(tourney);
    if (!cur || !rd) return;
    const c1 = BY_ID[cur.p1], c2 = BY_ID[cur.p2];
    const wcTag = rd.wildcardId ? ` · ★ WILDCARD: ${esc(BY_ID[rd.wildcardId]?.name || rd.wildcardId)}` : "";
    el.innerHTML = `<span class="thb-pill">${esc(rd.name)} · M${cur.matchIndex + 1}/${cur.totalInRound}${wcTag}</span>` +
      `<span class="thb-vs"><img class="thb-face" src="${face(cur.p1)}" alt=""><b class="px-jy px-ol">${esc(c1?.name || cur.p1)}</b><em>VS</em><img class="thb-face" src="${face(cur.p2)}" alt=""><b class="px-jy px-ol">${esc(c2?.name || cur.p2)}</b></span>` +
      `<span class="thb-acts">${canReshuffle(tourney) ? '<button type="button" class="thb-btn px-plate" id="thbShuf">RESHUFFLE</button>' : ""}<a class="thb-btn px-plate" href="/tournament?family=${encodeURIComponent(familyId)}&input=gamepads">USE GAMEPADS</a></span>`;
    if (phase === "lobby" && hostMenus.size() > 0) hostMenus.refresh({ animate: false, focus: false });
  }
  function cycleHostStage(e) {
    if (phase !== "lobby" || starting) return;
    playMenuSound("focus", e);
    if (tourneyMode) {
      const seq = [null, ...STAGE_ROTATION];
      const cur = hostStageManual ? Math.max(0, seq.indexOf(stageIndex)) : 0;
      const pick = seq[(cur + 1) % seq.length];
      hostStageManual = pick !== null;
      stageIndex = hostStageManual ? pick : rotationStage(hostStageRot);
    } else {
      // Arena cycle keeps the original order first (Holiday House -> Winter Village), then any added stage (Fireside Den).
      const order = [DEFAULT_STAGE, ...STAGES.map((_, i) => i).filter(i => i !== DEFAULT_STAGE)];
      stageIndex = order[(order.indexOf(stageIndex) + 1) % order.length];
    }
    setText($("#stagePick span"), stageButtonLabel());
    $("#stagePick").setAttribute("aria-label", "Arena: " + stageButtonLabel() + ". Choose next arena");
    try { sessionStorage.setItem(stageKey, STAGES[stageIndex].id); } catch {}
    paintArenaPreview();
  }
  function toggleSeriesMode(e) {
    if (phase !== "lobby" || starting || tourneyMode || game.round > 0 || replayRound) return;
    firstToTwo = !firstToTwo;
    try { sessionStorage.setItem(seriesKey, firstToTwo ? "on" : "off"); } catch {}
    playMenuSound("focus", e); renderLobby(); broadcast();
  }

  // Unified menuEngine + keyboard + gamepad navigation for /host/:CODE
  const hostMenus = createMenuStack({ onSound: (k) => playMenuSound(k) });
  hostMenus.bindPointer(lobbyEl);
  function getHostRows() {
    const rows = [[$("#hostBack")]];
    if (tourneyMode) {
      const bannerBtns = [...lobbyEl.querySelectorAll("#tourneyBanner button, #tourneyBanner a")];
      if (bannerBtns.length) rows.push(bannerBtns);
    }
    rows.push([$("#stagePick"), $("#seriesMode"), $("#start"), $("#fs")]);
    return rows;
  }
  function activateHostItem(el, meta) {
    if (!el || hostMenus.gate.isNavigationLocked()) return;
    if (el.id === "hostBack") {
      playMenuSound("back", meta?.event);
      hostMenus.lockNavigation();
      location.assign("/#family");
      return;
    }
    if (el.tagName === "A" && el.href) {
      playMenuSound("confirm", meta?.event);
      hostMenus.lockNavigation();
      location.assign(el.href);
      return;
    }
    if (el.id === "stagePick") { cycleHostStage(meta?.event); return; }
    if (el.id === "seriesMode") { toggleSeriesMode(meta?.event); return; }
    if (el.id === "start") { playMenuSound("confirm", meta?.event); startFight(); return; }
    if (el.id === "fs") { playMenuSound("tap", meta?.event); document.documentElement.requestFullscreen?.().catch(() => {}); return; }
    if (el.id === "thbShuf" || el.id === "thbNew") {
      playMenuSound("confirm", meta?.event);
      tourney = createTournament({ familyId });
      returning.clear();
      for (const p of players.values()) {
        const hadAssignment = p.ready || p.char !== null || p.team !== null || p.sitting;
        p.char = null;
        p.name = "";
        p.team = null;
        p.ready = false;
        p.sitting = false;
        game.releaseInput(p.pid);
        if (hadAssignment) net.send({ t: "to", pid: p.pid, msg: { t: "reselect" } });
      }
      renderTourneyBanner();
      renderLobby();
      broadcast();
      hostMenus.refresh({ animate: false, focus: true });
    }
  }
  function mountHostMenu({ silent = false } = {}) {
    hostMenus.replace({
      id: "host-lobby",
      container: lobbyEl,
      getRows: getHostRows,
      initial: () => (!$("#start").disabled ? $("#start") : $("#stagePick")),
      onConfirm: activateHostItem,
      onBack: () => {
        if (phase !== "lobby") return;
        playMenuSound("back");
        hostMenus.lockNavigation();
        location.assign("/#family");
      },
    }, { lock: true, silent });
  }
  watchInputHintMode((mode) => {
    const el = $("#hostPrompts");
    if (!el) return;
    if (mode === "touch") {
      el.hidden = true;
      el.innerHTML = "";
    } else if (mode === "gamepad") {
      el.hidden = false;
      el.innerHTML = prompts([["D-PAD", "MOVE", "pad"], ["OK", "OK", "pad"], ["BK", "BACK", "pad"]]);
    } else {
      el.hidden = false;
      el.innerHTML = prompts([["◀ ▶ ▲ ▼", "SELECT"], ["↵", "OK"], ["ESC", "BACK"]]);
    }
  });
  addEventListener("keydown", (e) => {
    if (phase !== "lobby") {
      if (BACK_KEYS.has(e.key)) e.preventDefault();
      return;
    }
    hostMenus.handleKeyDown(e);
  });
  addEventListener("keyup", (e) => hostMenus.handleKeyUp(e));
  const hostPads = new PadTracker();
  const hostPadLoop = (now) => {
    if (!lobbyEl.isConnected) return;
    if (phase === "lobby" && document.hasFocus()) {
      let list = [];
      try { list = navigator.getGamepads ? Array.from(navigator.getGamepads()) : []; } catch { list = []; }
      for (const e of hostPads.poll(list, now / 1000)) {
        if (e.type === "down" || e.type === "nav" || e.type === "dir") unlockAudioFromGamepad();
        hostMenus.handlePadEvent(e);
      }
    }
    requestAnimationFrame(hostPadLoop);
  };
  requestAnimationFrame(hostPadLoop);

  renderTourneyBanner();
  function backToLobby() {
    cancelAnimationFrame(frame); clearInterval(stateTimer);
    phase = "lobby"; game.phase = "idle";
    advanceHostStage();
    renderTourneyBanner();
    for (const p of players.values()) {
      if (returning.has(p.pid)) { p.ready = false; p.sitting = false; game.releaseInput(p.pid); }
    }
    $("#arena").classList.add("hidden"); $("#lobby").classList.remove("hidden");
    stopStageMusic();   // a match that ended without a K.O. stinger
    playMusic("select"); showMuteToggle(true);   // menu carol again (the lobby used to stay silent after a K.O.)
    renderLobby(); mountHostMenu(); broadcast();
  }
  for (const type of ["click", "pointerdown", "keydown"]) document.addEventListener(type, unlockAudio, { capture: true });
  playMusic("select"); mountMuteToggle();

  function fit() {
    const s = Math.min(innerWidth / W, innerHeight / H);
    cv.style.width = `${W * s}px`; cv.style.height = `${H * s}px`;
  }
  addEventListener("resize", fit); fit();

  function loop(now) {
    acc += Math.min(0.1, (now - last) / 1000); last = now;
    const step = 1 / 60;
    while (acc >= step) { game.step(step); acc -= step; }
    game.render();
    frame = requestAnimationFrame(loop);
  }
  renderLobby();
  mountHostMenu({ silent: true });
}

// --------------------------------------------------------------------------- phone
async function phone(code) {
  silenceDevice(); // phones are controllers: no audio at all
  document.body.className = "page-phone";
  app.innerHTML = `${SNOW}<main class="phone-pick"><h1 class="logo tiny"><span>Jingle</span><span>Brawl</span></h1><p class="room">Opening room <b>${code}</b>…</p></main>`;
  const familyId = await loadFamily(code);
  if (!familyId) return;
  const family = FAMILIES[familyId];
  const ROSTER = rosterFor(familyId);
  window.__family = familyId;
  window.__roster = ROSTER;
  let pid = localStorage.getItem("jb.pid");
  if (!pid) { pid = Math.random().toString(36).slice(2, 10); localStorage.setItem("jb.pid", pid); }
  const profileKey = `jb.player.${code}`;
  let saved;
  try { saved = JSON.parse(localStorage.getItem(profileKey)); } catch {}
  if (!saved && localStorage.getItem("jb.room") === code) {
    saved = { char: localStorage.getItem("jb.char"), team: localStorage.getItem("jb.team") };
  }
  const char = inFamily(saved?.char, familyId) ? saved.char : null;
  const me = { char, team: char && [0, 1, "0", "1"].includes(saved?.team) ? Number(saved.team) : null };
  me.turn = String(saved?.turn || "");
  me.sitting = saved?.sitting === true;
  let state = null, view = "pick", impactFeedback;
  const self = () => state?.players?.find(p => p.pid === pid);
  const liveSelf = () => state?.live?.find(p => p.pid === pid);
  const canFight = () => view === "pad" && state?.phase === "fight" && state.gphase === "fight" && !!liveSelf() && !liveSelf().ko && !!self()?.ready;
  const badge = (label) => `<p class="mode-badge"><i aria-hidden="true"></i><span id="modeLabel">${label}</span><b class="seat-label"></b></p>`;
  function updateSeat() {
    const label = $(".seat-label"), p = self();
    if (label) setText(label, p && PLAYER_COLORS[p.slot] ? PLAYER_COLORS[p.slot].label : "");
  }
  function newPlayer(e) {
    if (e) playMenuSound("tap", e);
    releaseKeys();
    Object.assign(me, { char: null, team: null, sitting: false, turn: state?.turn || "" });
    saveSelection(); renderPick(); scrollTo(0, 0);
  }
  function sitOut(e) {
    if (!state || state.phase !== "lobby") return;
    if (e) playMenuSound("back", e);
    releaseKeys();
    Object.assign(me, { char: null, team: null, sitting: true, turn: state.turn || "" });
    saveSelection(); renderBench(); scrollTo(0, 0);
  }
  function renderBench() {
    stopActionCycle($("#phone-feat"));
    view = "bench";
    app.innerHTML = `<main class="phone-team seat-bench">${badge("WATCHING")}
      <h2>Cheer from the sidelines!</h2><p>This phone is sitting out. You can pick a fighter for the next round any time.</p>
      <button id="rejoin" class="btn btn-gold">Pick a fighter</button></main>`;
    updateSeat();
    $("#rejoin").onclick = newPlayer;
  }
  function refreshPickHelp() {
    const help = $("#pickHelp"), sit = $("#pickSit");
    if (help) {
      const note = state?.phase === "fight" ? (liveSelf() ? "This phone keeps its spot." : "Picking for the next round.") : "";
      setText(help, note);
      help.hidden = !note;
    }
    if (sit) sit.hidden = !(state?.phase === "lobby" && self()?.needsTurn);
  }
  const keys = { l: false, r: false, d: false };   // t215u: d = hold down to crouch
  const net = connect(`/ws/${code}?role=player&pid=${encodeURIComponent(pid)}`, onMsg, (ok, reason) => {
    connectionStatus(ok, reason);
    if (!ok) { releaseKeys(); receiveState(null); }
  });

  function syncSelection(cue) {
    net.send({ t: me.team === null ? "focus" : "join", ...me, ready: me.team !== null, cue });
  }
  function saveSelection(cue) {
    localStorage.setItem(profileKey, JSON.stringify(me));
    syncSelection(cue);
  }
  function receiveState(next) {
    state = next;
    if (view === "pad") updatePad();
    if (view === "team") updateTeams();
    updateSeat(); refreshPickHelp();
  }
  function sendKeys() { net.send({ t: "in", ...keys }); }
  function releaseKeys() {
    if (keys.l || keys.r || keys.d) { keys.l = keys.r = keys.d = false; sendKeys(); }
    for (const button of app.querySelectorAll(".controls .on")) button.classList.remove("on");
  }
  addEventListener("blur", releaseKeys);
  document.addEventListener("visibilitychange", () => { if (document.hidden) releaseKeys(); });

  function onMsg(m) {
    if (m.t === "state") receiveState(m);
    else if (m.t === "welcome") syncSelection();
    else if (m.t === "buzz" || m.t === "landed") {
      if (view !== "pad" || state?.phase !== "fight" || !liveSelf()) return;
      const landed = m.t === "landed";
      const el = landed ? $(".pad-top img") : $(".pad");
      const color = landed ? "#ffcf33" : "#ff5568";
      impactFeedback?.cancel();
      const inset = landed ? "" : "inset ";
      impactFeedback = el.animate([{ boxShadow: `${inset}0 0 0 ${m.heavy ? 6 : 3}px ${color}` }, { boxShadow: "none" }],
        { duration: m.heavy ? 210 : 130 });
      navigator.vibrate?.(landed ? (m.heavy ? 28 : 12) : (m.heavy ? 50 : 30));
    }
    else if (m.t === "reselect") { if (state?.phase === "lobby" || view !== "pick") newPlayer(); }
    else if (m.t === "hostgone") { releaseKeys(); receiveState(null); }
  }

  function paintPhoneFeat(root, charId) {
    const box = $("#phone-feat", root);
    if (!box) return;
    const c = BY_ID[charId];
    if (!c) { box.classList.add("empty"); box.innerHTML = ""; return; }
    box.classList.remove("empty");
    box.innerHTML = `<div class="feat-stage phone">
      <div class="feat-spr-slot"></div>
      <span class="action-name"></span>
    </div>
    <div class="phone-feat-meta"><b>${esc(c.name)}</b><span>${esc(c.special)}</span></div>`;
    startActionCycle(box, charId, 2);
  }

  function renderPick() {
    stopActionCycle($("#phone-feat"));
    view = "pick";
    app.innerHTML = `<main class="phone-pick retro-picker">${LIGHTS}${SNOW}
      ${badge("MENU")}
      <p class="room"><span class="family-tag family-${familyId}">${esc(family.name)}</span> <b aria-label="Room code ${code}">${code}</b></p>
      <h2>Player select</h2><p class="menu-help" id="pickHelp" hidden></p>
      <div class="pick-grid">${ROSTER.map((c, i) => tileHtml(c, { eager: i < 8, extraClass: `pick${me.char === c.id ? " sel" : ""}`, pressed: me.char === c.id })).join("")}</div>
      <div class="pick-bar">
        <div class="phone-feat ${me.char ? "" : "empty"}" id="phone-feat"></div>
        <button type="button" class="text-btn" id="pickSit" hidden>Sit this round out</button>
        <button class="btn btn-gold big" id="choose" ${me.char ? "" : "disabled"}>${me.char ? `Choose ${esc(BY_ID[me.char].name)}` : "Tap a fighter"}</button>
      </div>
    </main>`;
    updateSeat(); refreshPickHelp(); $("#pickSit").onclick = sitOut;
    if (me.char) paintPhoneFeat(app, me.char);
    app.querySelectorAll(".pick").forEach((b) => (b.onclick = (e) => {
      if (me.char === b.dataset.id) return;
      playMenuSound("focus", e);
      me.char = b.dataset.id;
      app.querySelectorAll(".pick").forEach((x) => {
        x.classList.toggle("sel", x === b);
        x.setAttribute("aria-pressed", x === b);
      });
      const btn = $("#choose");
      btn.disabled = false;
      btn.textContent = `Choose ${BY_ID[me.char].name}`;
      paintPhoneFeat(app, me.char);
      // A selected portrait under the sticky confirmation strip should remain in view.
      requestAnimationFrame(() => {
        const rail = $(".retro-picker .pick-bar");
        if (!b.isConnected || !rail) return;
        const tile = b.getBoundingClientRect(), footer = rail.getBoundingClientRect();
        if (footer.top > 0 && tile.right > footer.left && tile.left < footer.right && tile.bottom > footer.top) {
          scrollBy(0, tile.bottom - footer.top + 3);
        }
      });
      saveSelection("focus");
    }));
    $("#choose").onclick = (e) => { if (me.char) { playMenuSound("confirm", e); renderTeam(); } };
  }

  function renderTeam() {
    stopActionCycle($("#phone-feat"));
    view = "team";
    const c = BY_ID[me.char];
    app.innerHTML = `${SNOW}<main class="phone-team">
      ${badge("MENU")}
      <div class="phone-feat" id="phone-feat"></div>
      <p class="spdesc">${esc(c.desc)}</p>
      <h2>Choose your team</h2>
      <p id="team-note" hidden></p>
      <div class="team-pick">${TEAMS.map((t) => `<button class="tbtn team-${t.id}" data-t="${t.id}">${pixel(t.id === 0 ? "cane" : "fir")}<b>${t.name}</b><small></small></button>`).join("")}</div>
      <button class="btn btn-ghost" id="back">${pixel("back")} Different fighter</button>
    </main>`;
    paintPhoneFeat(app, me.char);
    updateSeat(); updateTeams();
    app.querySelectorAll(".tbtn").forEach((b) => (b.onclick = (e) => { playMenuSound("confirm", e); me.team = Number(b.dataset.t); me.turn = state?.turn || ""; me.sitting = false; saveSelection("confirm"); renderPad(); scrollTo(0, 0); }));
    $("#back").onclick = (e) => { playMenuSound("back", e); renderPick(); };
  }

  function updateTeams() {
    const live = state?.live?.find((p) => p.pid === pid);
    const note = $("#team-note");
    note.hidden = !TEAMS[live?.team];
    if (!note.hidden) note.textContent = `You're on ${TEAMS[live.team].name} this round. A team change starts next round.`;
    for (const button of app.querySelectorAll(".tbtn")) {
      const count = (state?.players || []).filter((p) => p.pid !== pid && p.ready && p.online && p.team === Number(button.dataset.t)).length;
      const label = `${count} player${count === 1 ? "" : "s"}`;
      if (button.lastElementChild.textContent !== label) button.lastElementChild.textContent = label;
    }
  }

  function renderPad() {
    stopActionCycle($("#phone-feat"));
    view = "pad"; wakeLock();
    const c = BY_ID[me.char]; const t = TEAMS[me.team];
    app.innerHTML = `<main class="pad team-${me.team}" data-mode="menu">
      ${badge("MENU · LOBBY")}
      <header class="pad-top">
        <img src="${face(c.id)}" alt="" />
        <div class="who"><b>${esc(c.name)}</b><span>${t.name}</span>
          <div class="bars"><i class="hp"><em id="hp" style="width:100%"></em></i><i class="mt"><em id="mt" style="width:30%"></em></i></div></div>
        <button class="btn btn-ghost sm" id="change">Switch player</button>
      </header>
      <div class="status" id="status" role="status">Connecting.</div>
      <p class="pad-series" id="padSeries" hidden></p>
      <section class="pad-menu" id="menuPanel">
        <h2 id="menuTitle"></h2><p id="menuHelp"></p>
        <div class="turn-actions" id="turnActions" hidden>
          <button id="passTurn" class="btn btn-gold">Pick a new fighter</button>
          <button id="keepTurn" class="btn btn-ghost">Keep my fighter</button>
          <button id="sitTurn" class="text-btn">Sit this round out</button>
        </div>
        <button class="btn btn-gold start hidden" id="startBtn">Start round 1</button>
      </section>
      <div class="controls" id="controls" hidden inert>
        <div class="dpad" role="group" aria-label="Move">
          <button class="k left" data-k="l" aria-label="Left">${pixel("back")}<b>Left</b></button>
          <button class="k up" data-j="1" aria-label="Jump">${pixel("jump")}<b>Jump</b></button>
          <button class="k right" data-k="r" aria-label="Right">${pixel("forward")}<b>Right</b></button>
          <button class="k down" data-k="d" aria-label="Crouch">${pixel("jump")}<b>Crouch</b></button>
        </div>
        <button class="special" id="sp" data-a="sp"><span class="fill" id="spfill"></span><b>SPECIAL</b><small>${esc(c.special)}</small></button>
        <div class="atk" role="group" aria-label="Attack">
          ${["lp", "hp", "lk", "hk"].map((a) => `<button class="a a-${a}" data-a="${a}">${pixel(a.endsWith("p") ? "mitten" : "boot")}<b>${MOVES[a].label}</b></button>`).join("")}
        </div>
      </div>
    </main>`;
    const press = (el, down) => {
      if (down && !canFight()) return;
      el.classList.toggle("on", down);
      if (el.dataset.k) { keys[el.dataset.k] = down; sendKeys(); }
      else if (down && el.dataset.j) net.send({ t: "jump" });
      else if (down && el.dataset.a) { net.send({ t: "atk", a: el.dataset.a }); try { navigator.vibrate && navigator.vibrate(12); } catch {} }
    };
    app.querySelectorAll("[data-k],[data-j],[data-a]").forEach((el) => {
      el.addEventListener("pointerdown", (e) => { e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch {} press(el, true); });
      const up = (e) => { e.preventDefault(); if (el.classList.contains("on")) press(el, false); };
      el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up); el.addEventListener("lostpointercapture", up);
      el.addEventListener("contextmenu", (e) => e.preventDefault());
      // Enter/Space mirror a finger press, including held movement.
      el.addEventListener("keydown", e => { if (["Enter", " "].includes(e.key)) { e.preventDefault(); if (!e.repeat) press(el, true); } });
      el.addEventListener("keyup", e => { if (["Enter", " "].includes(e.key)) { e.preventDefault(); press(el, false); } });
      el.addEventListener("blur", () => { if (el.classList.contains("on")) press(el, false); });
    });
    $("#change").onclick = () => {
      if (!state || state.gphase === "over") return;
      if (canFight()) {
        const prompt = document.createElement("dialog");
        prompt.className = "swap-dialog";
        prompt.innerHTML = `<h2>Switch during this fight?</h2><p>The new player takes over this fighter’s health and team.</p>
          <button class="btn btn-gold" id="stayInFight" autofocus>Keep playing</button>
          <button class="btn btn-ghost" id="switchNow">Switch player</button>`;
        releaseKeys();
        app.append(prompt); prompt.showModal();
        prompt.onclose = () => prompt.remove();
        $("#stayInFight").onclick = () => prompt.close();
        $("#switchNow").onclick = () => { prompt.close(); if (state?.gphase !== "over") newPlayer(); };
      } else newPlayer();
    };
    $("#passTurn").onclick = newPlayer;
    $("#keepTurn").onclick = (e) => {
      if (!state?.turn || state.phase !== "lobby") return;
      playMenuSound("confirm", e);
      me.turn = state.turn; saveSelection("confirm"); updatePad();
    };
    $("#sitTurn").onclick = sitOut;
    $("#startBtn").onclick = (e) => {
      if (state?.phase === "lobby" && self()?.ready && !state.needsTeams && !state.players.some(p => p.needsTurn)) { playMenuSound("confirm", e); net.send({ t: "start" }); }
    };
    updatePad();
  }

  function updatePad() {
    const s = $("#status"); if (!s) return;
    const startBtn = $("#startBtn");
    const meLive = state?.live?.find((p) => p.pid === pid);
    const team = meLive?.team ?? me.team;
    const fighter = BY_ID[meLive?.char || me.char];
    const img = $(".pad-top img");
    if (img.getAttribute("src") !== face(fighter.id)) img.src = face(fighter.id);
    setText($(".who b"), fighter.name);
    setText($(".who span"), TEAMS[team].name + (team !== me.team ? ` · ${TEAMS[me.team].short} next round` : ""));
    $(".pad").classList.toggle("team-0", team === 0);
    $(".pad").classList.toggle("team-1", team === 1);
    setText($("#sp small"), fighter.special);
    const ready = (state?.players || []).filter(p => p.online && p.ready);
    const pending = (state?.players || []).filter(p => p.needsTurn);
    const mine = self(), inLobby = state?.phase === "lobby";
    // The TV, not cached phone storage, decides whether this seat still owes
    // a choice (including a picker finishing during the results animation).
    const handoff = !!(inLobby && mine?.needsTurn);
    const active = canFight();
    const mode = active ? "fight" : handoff ? "handoff" : "menu";
    const pad = $(".pad"), controls = $("#controls");
    if (!active && !controls.hidden) releaseKeys();
    pad.dataset.mode = mode;
    controls.hidden = !active; controls.inert = !active;
    if (!active) $(".swap-dialog[open]")?.close();
    $("#menuPanel").hidden = active;
    $(".bars").hidden = !active;
    $("#turnActions").hidden = !handoff;
    $("#change").hidden = !state || handoff || state.gphase === "over" || (state.phase === "fight" && (!meLive || meLive.ko || state.gphase !== "fight"));
    startBtn.classList.toggle("hidden", !inLobby || !mine?.ready);
    const matchOver = state?.champion === 0 || state?.champion === 1;
    const series = $("#padSeries");
    series.hidden = !state?.firstToTwo || active;
    if (state?.firstToTwo && !active) setText(series, "Candy Cane " + state.score[0] + " : " + state.score[1] + " Evergreen");
    startBtn.disabled = pending.length > 0 || !!state?.needsTeams;
    setText(startBtn, matchOver ? "New match" : state?.replayRound ? "Restart round " + (state.round + 1) : state?.firstToTwo && !state.round ? "Start match" : "Start round " + ((state?.round || 0) + 1));
    const label = active ? `IN GAME · ROUND ${state.round}` : handoff ? (matchOver ? "NEXT MATCH · HANDOFF" : "NEXT ROUND · HANDOFF") :
      !state ? "CONNECTING" : inLobby ? "MENU · LOBBY" : state.gphase === "over" ? (matchOver ? "MATCH OVER" : "ROUND OVER") :
      !meLive || meLive.ko ? "WATCHING" : `GET READY · ROUND ${state.round}`;
    setText($("#modeLabel"), label); updateSeat();
    let status = "", title = "", help = "";
    if (!state) { title = "Waiting for the TV"; help = "Keep this phone open. Your buttons will appear when the fight starts."; }
    else if (inLobby && handoff) {
      status = state.winner == null ? "" : state.winner < 0 ? "Round " + state.round + ": draw!" : TEAMS[state.winner].short + " won round " + state.round + "!";
      if (matchOver) status = TEAMS[state.champion].short + " won the match!";
      if (state.replayRound) status = "TV reconnected. Restart round " + (state.round + 1) + ".";
      title = "Who’s playing next?";
      help = "Pass the phone or keep it. Choose below.";
      setText($("#keepTurn"), `Keep playing as ${fighter.name}`);
    } else if (inLobby) {
      status = `${ready.length} brawler${ready.length === 1 ? "" : "s"} ready`;
      title = mine?.ready ? "You’re ready!" : "Joining the lobby…";
      help = pending.length ? `Waiting for ${pending.map(p => PLAYER_COLORS[p.slot].label).join(", ")} to pick, keep playing, or sit out.` :
        state.needsTeams ? "First to 2 needs a player on each team. Switch player to pick the other team." :
        "When everyone’s ready, tap Start. Your fight buttons appear after the countdown.";
    } else if (state.gphase === "over") {
      status = state.winner < 0 ? "Draw!" : !meLive ? `${TEAMS[state.winner].short} wins!` : state.winner === team ? "YOUR TEAM WINS!" : "So close! Next round!";
      if (matchOver) status = TEAMS[state.champion].short + " wins the match!";
      title = matchOver ? "Match complete" : state.finish === "time" ? "Time up" : state.finish === "ko" ? "K.O." : "Round complete"; help = meLive ? "Next: pass this phone or keep playing. Choose after the results." : "Your fighter is lined up for the next round.";
    } else if (!meLive || meLive.ko) {
      status = meLive ? "K.O.! Cheer for your team!" : "You’ll play next round!";
      title = "Watch the TV"; help = meLive ? "When this round ends, you can pass the phone or play again." : "Your fighter is ready for the next round.";
    } else if (!active) { status = "Get ready."; title = "Eyes on the TV!"; help = "When the countdown ends, hold the arrows to move and tap a move to attack."; }
    else status = "FIGHT!";
    setText(s, status); setText($("#menuTitle"), title); setText($("#menuHelp"), help);
    const meter = meLive?.meter ?? 30;
    $("#hp").style.width = `${meLive?.hp ?? 100}%`;
    $("#mt").style.width = `${meter}%`;
    $("#spfill").style.height = `${meter}%`;
    $("#sp").classList.toggle("ready", meter >= 100);
    setText($("#sp b"), meter >= 100 ? "SPECIAL READY!" : `SPECIAL ${meter}%`);
    $("#sp").disabled = !active || meter < 100;
  }

  if (me.sitting) renderBench();
  else if (me.team !== null) renderPad();
  else renderPick();
}

// --------------------------------------------------------------------------- router
const path = location.pathname;
let m;
if (path === "/solo" || path === "/solo/") mountSolo({Game,loadFighter:preloadFighter,unlockAudio});
else if (path === "/tournament" || path === "/tournament/") mountTournamentArena({Game,loadFighter:preloadFighter,unlockAudio});
else if ((m = path.match(/^\/host\/([A-Za-z]{4})\/?$/))) host(m[1].toUpperCase());
else if ((m = path.match(/^\/join\/([A-Za-z]{4})\/?$/))) phone(m[1].toUpperCase());
else if (/^\/(demo)\/?$/.test(path)) {
  document.body.className="page-attract";
  const start=()=>{
    // Unlocking here would create audio without a gesture; demo entered from
    // the room keeps that room's opted-in audio. Direct demo can stay silent.
    const roster=[...new Map(FAMILY_IDS.flatMap(rosterFor).map(c=>[c.id,c])).values()];
    mountDemo({parent:app,roster,loadFighter:preloadFighter,onExit:()=>location.assign("/")});
  };
  start();
}
else landing();
