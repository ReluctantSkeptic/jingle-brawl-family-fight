// Arcade title screen + main menu, drawn on a fixed 960x540 board (540x960 on
// portrait phones). Every older path is kept: host Stasyuk / Kibitskiy
// (#host-*), /demo, /solo and the join-code form (#joinForm, #code), and the
// #menu / #family / #standings / #join / #howto hashes. Idle on the title for 15 s
// and a CPU-vs-CPU demo fight plays, like an arcade attract loop.
import { FAMILIES, FAMILY_IDS, rosterFor } from "./roster.js";
import { portraitUrl } from "./hatch.js";
import { SpritePreview } from "./spritePreview.js";
import { PadTracker, BTN, isShoulderKey } from "./gamepad.js";
import { onShieldPad, setRemoteBackHandler, shieldOwnsStart } from "./shieldPad.js";
import { padEchoHeld } from "./consoleNav.js";
import { createMenuStack } from "./menuEngine.js";
import { mountDemo } from "./demo.js";
import { mountBoard, wipe, PixelSnow, PixelRays, LightString, pixelBackdrop, prompts, glyph, motionOK, UI, fitCanvas } from "./pixelkit.js";
import { mountHolidayMenuFx } from "./holidayMenuFx.js";
import { isPerfProfile } from "./lightingFx.js";
import { getStandings, getTopLeaders, resetWinTracker } from "./tournament.js";
import { rotatingBackdrop } from "./stageRotation.js";
import { watchInputHintMode } from "./inputHint.js";
import { mountHowToPlayControls } from "./howToPlayControls.js";
import { unlockAudioFromGamepad } from "./audio.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const face = (id) => `/img/faces/${id}.webp`;
const SEEN = "jb.titleSeen";
const VIEWS = ["title", "menu", "family", "standings", "join", "howto", "offline"];
const ATTRACT_AFTER = 15000, ATTRACT_FOR = 17500;

const MENU = [
  { key: "family", label: "Family Battle", aria: "Family Battle Tournament", tag: "BRACKET", pose: "wave" },
  { key: "arcade", label: "Arcade", aria: "Arcade 1P or 2P", tag: "1-2P", href: "/solo?arcade", pose: "hp" },
  { key: "standings", label: "Standings", aria: "Family Win Tracker", tag: "WINS", pose: "wave" },
  { key: "join", label: "Join", aria: "Join with Code", tag: "PHONE", pose: "jump" },
  { key: "howto", label: "How to Play", aria: "How to Play", tag: "?", pose: "lp", small: true },
];

function countConnectedPads() {
  try {
    if (!navigator.getGamepads) return 0;
    return Array.from(navigator.getGamepads()).filter((g) => g && g.connected !== false).length;
  } catch {
    return 0;
  }
}

function familyCard(id, i) {
  const f = FAMILIES[id], roster = rosterFor(id);
  const faces = roster.filter((c) => c.art !== "placeholder" && c.id !== "ally_b").slice(0, 8);
  return `<button type="button" class="ts-fam family-btn ts-fam-${id} ${i ? "is-blue" : "is-red"}" id="host-${id}" data-family="${id}" aria-label="Start ${esc(f.name)} Tournament">
    <span class="ts-fam-tag">${i ? "2P SIDE" : "1P SIDE"}</span>
    <span class="ts-fam-name px-jy px-ol">${esc(f.short)}</span>
    <span class="ts-fam-sub">FAMILY</span>
    <span class="ts-fam-heads" aria-hidden="true">${faces.map((c, k) => `<i style="--k:${k}"><img src="${portraitUrl(c.id)}" alt="" draggable="false"></i>`).join("")}</span>
    <span class="ts-fam-meta" aria-hidden="true"><b class="px-jy">${roster.length}</b> FIGHTERS</span>
    <span class="ts-fam-go px-plate" aria-hidden="true"><b class="px-jy" data-fam-go>FIGHT</b> ▶</span>
  </button>`;
}

const HOWTO_KB = [
  [["◀", "▶"], "MOVE"], [["▲"], "JUMP"], [["▼"], "CROUCH"], [["A"], "JAB"], [["S"], "BIG PUNCH"], [["Z"], "KICK"], [["X"], "BIG KICK"], [["C"], "SPECIAL"],
];
// Gamepad How to Play: the SN30 Pro diagram replaces this list, but the list keeps the same real mapping
// (Y left = Jab, X top = Big Punch, A bottom = Kick, B right = Big Kick, all four shoulders/triggers = Special).
const HOWTO_PAD = [
  [["D-PAD"], "MOVE", "pad"], [["▲"], "JUMP", "key"], [["▼"], "CROUCH", "key"], [["Y"], "JAB", "fixed"], [["X"], "BIG PUNCH", "fixed"], [["A"], "KICK", "fixed"], [["B"], "BIG KICK", "fixed"], [["L1", "L2", "R1", "R2"], "SPECIAL", "pad"], [["START"], "PAUSE", "pad"],
];
const HOWTO_PAD_COMBOS = "DOWN + PUNCH = UPPERCUT · DOWN + KICK = LOW SWEEP · JUMP + PUNCH/KICK = AIR ATTACK";
function renderHowToMoves(mode) {
  const isPad = mode === "gamepad";
  const rows = isPad ? HOWTO_PAD : HOWTO_KB;
  const sub = isPad ? "COMMAND LIST · CONTROLLER" : "COMMAND LIST · KEYBOARD";
  const combo = isPad
    ? `${glyph("WEST", "pad")}<em>▸</em>${glyph("SOUTH", "pad")}<em>▸</em>${glyph("EAST", "pad")}`
    : `${glyph("A")}<em>▸</em>${glyph("Z")}<em>▸</em>${glyph("X")}`;
  return `<h3 class="ts-sub">${sub}</h3>
    <ul>${rows.map(([g, t, kind]) => `<li><span>${g.map((x) => glyph(x, kind || "key")).join("")}</span><b>${t}</b></li>`).join("")}</ul>
    ${isPad ? `<p class="ts-combo ts-combo-pad"><b class="px-jy">${HOWTO_PAD_COMBOS}</b></p>` : `<p class="ts-combo"><span>${combo}</span><b class="px-jy">COMBO!</b></p>`}`;
}

export function mountHome({ root, startHost, sound = () => {}, loadFighter = null }) {
  document.body.className = "page-landing page-title";
  const coarse = matchMedia("(pointer: coarse)").matches;
  const items = MENU.map((m, i) => {
    const inner = `<span class="ts-item-n" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
      <span class="ts-item-t px-jy">${esc(m.label)}</span><span class="ts-item-tag" aria-hidden="true">${m.tag}</span>`;
    const cls = `ts-item px-plate${m.small ? " is-small" : ""}`;
    return m.href
      ? `<a class="${cls}" href="${m.href}" aria-label="${esc(m.aria)}" data-key="${m.key}" style="--k:${i}">${inner}</a>`
      : `<button type="button" class="${cls}" aria-label="${esc(m.aria)}" data-key="${m.key}" style="--k:${i}">${inner}</button>`;
  }).join("");
  // Single-mode hints: keyboard on PC, gamepad buttons on Shield/controllers, nothing on touch.
  const hintBar = (list) => prompts(list.map(([g, label, kind]) => [g, label, kind]));
  const keyPromptsFor = (mode) => mode === "touch" ? {} : mode === "gamepad" ? {
    title: hintBar([["OK", "START", "pad"]]),
    menu: hintBar([["D-PAD", "MOVE", "pad"], ["OK", "OK", "pad"], ["BK", "BACK", "pad"]]),
    family: hintBar([["D-PAD", "MOVE", "pad"], ["OK", "START", "pad"], ["BK", "BACK", "pad"]]),
    standings: hintBar([["D-PAD", "FILTER / SCROLL", "pad"], ["OK", "SELECT", "pad"], ["BK", "BACK", "pad"]]),
    join: hintBar([["OK", "JOIN", "pad"], ["BK", "BACK", "pad"]]),
    howto: hintBar([["BK", "BACK", "pad"]]),
    offline: hintBar([["D-PAD", "MOVE", "pad"], ["OK", "OK", "pad"], ["BK", "BACK", "pad"]]),
  } : {
    title: hintBar([["↵", "START"]]),
    menu: hintBar([["▲ ▼", "SELECT"], ["↵", "OK"], ["ESC", "BACK"]]),
    family: hintBar([["◀ ▶ ▲ ▼", "SELECT"], ["↵", "START"], ["ESC", "BACK"]]),
    standings: hintBar([["◀ ▶", "FILTER"], ["▲ ▼", "SCROLL"], ["ESC", "BACK"]]),
    join: hintBar([["A-Z", "CODE"], ["↵", "JOIN"], ["ESC", "BACK"]]),
    howto: hintBar([["ESC", "BACK"]]),
    offline: hintBar([["◀ ▶", "SELECT"], ["↵", "OK"], ["ESC", "BACK"]]),
  };
  root.innerHTML = `<div class="px-stage ts-stage">
  <div class="px-board ts" data-view="title">
    <div class="ts-bg" aria-hidden="true"><canvas class="ts-backdrop"></canvas><i class="ts-tint"></i><canvas class="ts-rays"></canvas></div>
    <div class="ts-bgdemo-layer" data-bgdemo aria-hidden="true"></div>
    <canvas class="ts-lights" aria-hidden="true"></canvas>
    <i class="ts-ground" aria-hidden="true"></i>
    <canvas class="ts-fighter ts-fighter-l" aria-hidden="true"></canvas>
    <canvas class="ts-fighter ts-fighter-r" aria-hidden="true"></canvas>
    <canvas class="ts-snow" aria-hidden="true"></canvas>
    <header class="ts-logo"><h1 class="ts-mark" aria-label="Jingle Brawl"><img src="${UI}logo.png" alt="" draggable="false"></h1><i class="ts-shine" aria-hidden="true"></i></header>
    <button type="button" class="ts-press"><span class="px-blink px-ol">${coarse ? "TAP TO START" : "PRESS START"}</span></button>
    <p class="ts-copy" aria-hidden="true">©2026 STASYUK FAMILY</p>
    <p class="ts-free" aria-hidden="true">FREE PLAY</p>
    <p class="jb-freeplay" aria-hidden="true">FREE PLAY · PRESS START</p>

    <button type="button" class="ts-leaders px-frame" data-open-standings aria-label="Open Family Win Tracker"></button>
    <div class="ts-pv" aria-hidden="true"><canvas class="ts-pv-burst"></canvas><canvas class="ts-pv-spr"></canvas></div>
    <nav class="ts-menu" aria-label="Main menu">${items}<i class="px-cursor ts-cursor" aria-hidden="true"></i></nav>

    <section class="ts-panel ts-family" aria-labelledby="ts-family-h">
      <h2 class="ts-h" id="ts-family-h"><span class="px-title" data-t="Family Battle"><span>Family Battle</span></span></h2>
      <div class="ts-fmodebar" role="group" aria-label="Controller mode">
        <button type="button" class="ts-fmode px-plate" data-fmode="gamepads" id="fmode-gamepads">
          <b class="px-jy">GAMEPADS</b>
          <span class="ts-fmode-sub" data-pad-status>0/2 PADS · OFFLINE COUCH</span>
        </button>
        <button type="button" class="ts-fmode px-plate" data-fmode="phones" id="fmode-phones">
          <b class="px-jy">MOBILE PHONES (QR)</b>
          <span class="ts-fmode-sub">SCAN QR CODE ON TV</span>
        </button>
      </div>
      <div class="ts-fams">${FAMILY_IDS.map(familyCard).join("")}<b class="ts-fams-vs" aria-hidden="true"><img src="${UI}vs.png" alt=""></b></div>
      <button type="button" class="ts-back px-plate" data-back aria-label="Back"><b>◀</b> BACK</button>
    </section>

    <section class="ts-panel ts-standings" aria-labelledby="ts-standings-h">
      <h2 class="ts-h" id="ts-standings-h"><span class="px-title" data-t="Standings"><span>Standings</span></span></h2>
      <div class="ts-st-box px-frame">
        <div class="ts-st-top">
          <div class="ts-st-tabs" role="tablist" aria-label="Filter by family">
            <button type="button" class="ts-st-tab px-plate" data-st-filter="all" role="tab" aria-selected="true">ALL (30)</button>
            <button type="button" class="ts-st-tab px-plate" data-st-filter="stasyuk" role="tab" aria-selected="false">STASYUK (19)</button>
            <button type="button" class="ts-st-tab px-plate" data-st-filter="kibitskiy" role="tab" aria-selected="false">KIBITSKIY (15)</button>
          </div>
          <div class="ts-st-resetwrap">
            <button type="button" class="ts-st-reset px-plate" data-st-reset>RESET STATS</button>
            <button type="button" class="ts-st-cancel px-plate" data-st-cancel hidden>CANCEL</button>
          </div>
        </div>
        <div class="ts-st-hdr" aria-hidden="true">
          <span>#</span><span>FIGHTER</span><span>FAMILY</span><span>🏆</span><span>WINS</span><span>PLAYED</span><span>WIN %</span>
        </div>
        <ol class="ts-st-list" data-st-list></ol>
      </div>
      <button type="button" class="ts-back px-plate" data-back aria-label="Back"><b>◀</b> BACK</button>
    </section>

    <section class="ts-panel ts-join" aria-labelledby="ts-join-h">
      <h2 class="ts-h" id="ts-join-h"><span class="px-title" data-t="Enter Code"><span>Enter Code</span></span></h2>
      <form class="ts-joinform join-code" id="joinForm" autocomplete="off">
        <label class="ts-slots" for="code">
          <input id="code" required pattern="[A-Za-z]{4}" title="Enter the four-letter room code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="" aria-label="Room code" />
          <span class="ts-slot" aria-hidden="true"></span><span class="ts-slot" aria-hidden="true"></span><span class="ts-slot" aria-hidden="true"></span><span class="ts-slot" aria-hidden="true"></span>
        </label>
        <button class="ts-go px-plate" type="submit"><b class="px-jy">JOIN</b> ▶</button>
      </form>
      <p class="ts-join-art" aria-hidden="true"><i class="ts-ico-tv"><b>ABCD</b></i><em>▶</em><i class="ts-ico-phone"><b>ABCD</b></i></p>
      <button type="button" class="ts-back px-plate" data-back aria-label="Back"><b>◀</b> BACK</button>
    </section>

    <section class="ts-panel ts-howto" aria-labelledby="ts-howto-h">
      <h2 class="ts-h" id="ts-howto-h"><span class="px-title" data-t="How to Play"><span>How to Play</span></span></h2>
      <div class="ts-moves px-frame" data-howto-moves>${renderHowToMoves("keyboard")}</div>
      <div class="ts-party px-frame px-frame-steel">
        <h3 class="ts-sub">PARTY</h3>
        <ol>
          <li><i class="ts-ico-tv"><b>QR</b></i><b>HOST</b></li>
          <li><i class="ts-ico-phone"><b>▦</b></i><b>SCAN</b></li>
          <li><i class="ts-ico-team"><b class="r"></b><b class="g"></b></i><b>TEAMS</b></li>
          <li><i class="ts-ico-fist"></i><b>BRAWL!</b></li>
        </ol>
        <p class="ts-meter"><i></i><b>FULL = SPECIAL</b></p>
      </div>
      <div class="htp-controls" data-howto-pad hidden></div>
      <button type="button" class="ts-back px-plate" data-back aria-label="Back"><b>◀</b> BACK</button>
    </section>

    <section class="ts-panel ts-offline" aria-labelledby="ts-offline-h">
      <h2 class="ts-h" id="ts-offline-h"><span class="px-title" data-t="Offline Mode"><span>Offline Mode</span></span></h2>
      <div class="ts-offbox px-frame">
        <p class="ts-offmsg" data-off-msg>Offline — plug in Bluetooth gamepads to run the Family Tournament offline, or retry Wi-Fi!</p>
        <p class="ts-offstatus" aria-live="polite"></p>
        <div class="ts-offacts">
          <button type="button" class="ts-offbtn px-plate" data-off-gamepads><b class="px-jy">SWITCH TO GAMEPADS</b> ▶</button>
          <a class="ts-offbtn px-plate" href="/solo?arcade" data-off-arcade><b class="px-jy">ARCADE / 2P</b></a>
          <button type="button" class="ts-offbtn px-plate" data-off-retry><b class="px-jy">RETRY WI-FI</b></button>
        </div>
      </div>
      <button type="button" class="ts-back px-plate" data-back aria-label="Back"><b>◀</b> BACK</button>
    </section>

    <div class="ts-keys" aria-hidden="true">${["title", "menu", "family", "standings", "join", "howto", "offline"].map((v) => `<div data-for="${v}"></div>`).join("")}</div>
    <p class="ts-help px-sr" aria-live="polite"></p>
    <i class="px-flashbox ts-flash" aria-hidden="true"></i>
  </div>
  <div class="ts-attract" aria-hidden="true"><b class="ts-attract-press px-blink">${coarse ? "TAP TO START" : "PRESS START"}</b></div>
</div>`;

  const stage = root.querySelector(".ts-stage");
  const ts = root.querySelector(".ts");
  const $ = (s) => ts.querySelector(s);
  const help = $(".ts-help");
  const menuItems = [...ts.querySelectorAll(".ts-item")];
  const cursorEl = $(".ts-cursor");
  let view = "title", lastItem = coarse ? "join" : "family";
  let offlineTarget = "family", offlineFamily = "stasyuk";
  let familyMode = (window.ShieldBridge || countConnectedPads() >= 2) ? "gamepads" : "phones";
  let userPickedMode = false;
  let lastDetectedPads = -1;
  let standingsFilter = "all";
  let resetConfirming = false;

  // ---------------------------------------------------------------- board + layers
  const snow = new PixelSnow($(".ts-snow"), { count: 80 });
  const holidayFx = mountHolidayMenuFx(ts, { isActive: () => ts.isConnected, showGarland: false, showTopHalos: true, hearthGlow: true, cameoEnabled: true, safeMarginX: 54, cameoSide: "left", sleighYMin: 44, sleighYRange: 16 });
  const board = mountBoard(ts, { onChange: (o, w, h) => { snow.resize(w, h); } });
  watchInputHintMode((mode) => {
    ts.dataset.hint = mode;
    const set = keyPromptsFor(mode);
    for (const d of ts.querySelectorAll(".ts-keys [data-for]")) d.innerHTML = set[d.dataset.for] || "";
    const movesEl = $("[data-howto-moves]");
    if (movesEl) movesEl.innerHTML = renderHowToMoves(mode);
    // Gamepad: show the SN30 Pro fight-controls diagram. Keyboard / touch keep the command list + PARTY panel.
    const howto = $(".ts-howto"), padEl = $("[data-howto-pad]");
    if (howto && padEl) {
      const pad = mode === "gamepad";
      howto.classList.toggle("is-pad-diagram", pad);
      padEl.hidden = !pad;
      if (pad && !padEl.querySelector("svg")) mountHowToPlayControls(padEl, { fontBase: "/fonts/", menu: false });
    }
  });
  rotatingBackdrop($(".ts-backdrop"), { dark: 0.42 });
  new LightString($(".ts-lights"));
  new PixelRays($(".ts-rays"), { size: 420, n: 22, alpha: 1 });
  new PixelRays($(".ts-pv-burst"), { size: 225, n: 16, alpha: .7, speed: .5 });

  const flash = () => { const f = $(".ts-flash"); f.classList.remove("is-on"); void f.offsetWidth; f.classList.add("is-on"); };
  const kick = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

  // ---------------------------------------------------------------- win tracker UI
  function renderLeadersStrip() {
    const strip = $("[data-open-standings]");
    if (!strip) return;
    const top = getTopLeaders(3);
    if (!top.length) {
      strip.hidden = true;
      strip.innerHTML = "";
      return;
    }
    strip.hidden = false;
    strip.innerHTML = `<span class="ts-ldr-hd">🏆 TOP WINNERS</span><span class="ts-ldr-rows">${top.map((r, i) => `<span class="ts-ldr-row"><em>#${i + 1}</em><img src="${face(r.id)}" alt="" draggable="false"><b>${esc(r.name)}</b><i>${r.titles ? `🏆${r.titles} · ` : ""}${r.wins}W</i></span>`).join("")}</span>`;
  }

  function clearResetConfirm() {
    resetConfirming = false;
    const btn = $("[data-st-reset]");
    const cancel = $("[data-st-cancel]");
    if (btn) { btn.textContent = "RESET STATS"; btn.classList.remove("is-active"); }
    if (cancel) cancel.hidden = true;
  }

  function renderStandings() {
    clearResetConfirm();
    for (const tab of ts.querySelectorAll("[data-st-filter]")) {
      const on = tab.dataset.stFilter === standingsFilter;
      tab.classList.toggle("is-active", on);
      tab.setAttribute("aria-pressed", on ? "true" : "false");
    }
    const rows = getStandings({ family: standingsFilter });
    const list = $("[data-st-list]");
    list.scrollTop = 0;
    list.innerHTML = rows.map((r, i) => {
      const famBadge = r.families.length > 1
        ? '<span class="ts-st-fam is-both">BOTH</span>'
        : r.families[0] === "kibitskiy"
          ? '<span class="ts-st-fam is-kb">KIBITSKIY</span>'
          : '<span class="ts-st-fam is-st">STASYUK</span>';
      const topCls = i < 3 && (r.wins > 0 || r.titles > 0) ? ` is-top-${i + 1}` : "";
      return `<li class="ts-st-row${topCls}">
        <span class="ts-st-rank">#${i + 1}</span>
        <span class="ts-st-who"><img src="${face(r.id)}" alt="" draggable="false"><b>${esc(r.name)}</b></span>
        ${famBadge}
        <span class="ts-st-trophies">${r.titles > 0 ? `🏆 ${r.titles}` : "-"}</span>
        <span class="ts-st-wins">${r.wins}</span>
        <span class="ts-st-played">${r.played}</span>
        <span class="ts-st-pct">${r.played > 0 ? r.winPct + "%" : "-"}</span>
      </li>`;
    }).join("");
    renderLeadersStrip();
  }

  // ---------------------------------------------------------------- family input mode (auto-detect gamepads)
  function syncFamilyMode({ autoSwitch = false } = {}) {
    const n = countConnectedPads();
    if (autoSwitch && n >= 2 && lastDetectedPads < 2 && familyMode !== "gamepads") {
      familyMode = "gamepads";
      userPickedMode = false;
      if (view === "family") {
        sound("confirm");
        flash();
      }
    } else if (!userPickedMode && (window.ShieldBridge || n >= 2)) {
      familyMode = "gamepads";
    }
    lastDetectedPads = n;

    const gpBtn = $("#fmode-gamepads");
    const phBtn = $("#fmode-phones");
    const padSt = $("[data-pad-status]");
    if (gpBtn) {
      gpBtn.classList.toggle("is-active", familyMode === "gamepads");
      gpBtn.classList.toggle("is-ready", n >= 2);
      gpBtn.setAttribute("aria-pressed", familyMode === "gamepads" ? "true" : "false");
    }
    if (phBtn) {
      phBtn.classList.toggle("is-active", familyMode === "phones");
      phBtn.setAttribute("aria-pressed", familyMode === "phones" ? "true" : "false");
    }
    if (padSt) {
      padSt.textContent = n >= 2 ? "2+ PADS READY!" : `${n}/2 PADS · OFFLINE COUCH`;
    }
    for (const go of ts.querySelectorAll("[data-fam-go]")) {
      go.textContent = familyMode === "gamepads" ? "BRACKET" : "QR HOST";
    }
  }

  // ---------------------------------------------------------------- fighters
  const pool = [...new Map(FAMILY_IDS.flatMap(rosterFor).map((c) => [c.id, c])).values()].filter((c) => c.art !== "placeholder" && c.id !== "ally_b");
  const take = () => pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
  const pick = take(), pick2 = take(), pick3 = take();
  const previews = [];
  let pv = null;
  function bootFighters() {
    const [l, r] = ts.querySelectorAll(".ts-fighter");
    if (previews.length) return;
    previews.push(new SpritePreview(l, { scale: 2, face: 1 }).start(), new SpritePreview(r, { scale: 2, face: -1 }).start());
    previews[0].set(pick.id); previews[1].set(pick2.id);
    fitCanvas(l); fitCanvas(r);
    if (loadFighter) { if (view !== "title") previews.forEach((p) => p.stop()); return; } // Main Menu shows the live background demo brawl instead of the idle showcase fighter
    pv = new SpritePreview($(".ts-pv-spr"), { scale: 3, face: -1 });
    if (view === "menu") pv.start();
    if (view !== "title") previews.forEach((p) => p.stop());
    fitCanvas($(".ts-pv-spr"));
    pv.set(pick3.id).then(() => { if (view === "menu") pose(); });
  }
  setTimeout(bootFighters, 250);
  let poseTimer = 0;
  const IDLE_TAUNTS = ["wave", "lp", "lk", "jump", "hp", "hk"];
  let tauntIdx = 0;
  function pose(overridePose = null) {
    if (!pv) return;
    const m = MENU.find((x) => x.key === lastItem) || MENU[0];
    const p = overridePose || m.pose;
    clearTimeout(poseTimer);
    pv.play(p, true);
    if (p === "jump" || p === "hk" || p === "hp") holidayFx.emitSnowPuff(780, 482);
    poseTimer = setTimeout(() => pv.play("idle"), 900);
    kick($(".ts-pv"), "is-pop");
  }
  setInterval(() => {
    if (view !== "menu" || !ts.isConnected || !pv) return;
    const nextPose = IDLE_TAUNTS[tauntIdx++ % IDLE_TAUNTS.length];
    pose(nextPose);
  }, 3400);

  // ---------------------------------------------------------------- unified menu engine
  const menus = createMenuStack({ onSound: (k) => sound(k) });
  menus.bindPointer(ts);

  function placeCursor(el) {
    if (!el) return;
    cursorEl.style.left = el.offsetLeft - 8 + "px";
    cursorEl.style.top = Math.round(el.offsetTop + el.offsetHeight / 2 - 12) + "px";
  }

  function navigateToUrl(url) {
    menus.lockNavigation();
    if (motionOK()) wipe(ts, () => location.assign(url));
    else location.assign(url);
  }

  function activateMainMenuItem(el) {
    if (!el || menus.gate.isNavigationLocked()) return;
    sound("confirm");
    flash();
    kick(el, "is-press");
    if (el.href) {
      navigateToUrl(el.href);
      return;
    }
    const key = el.dataset.key;
    if (key === "join" && window.ShieldBridge) {
      if (window.ShieldBridge.isOnline()) {
        menus.lockNavigation();
        window.ShieldBridge.openOnline("#join");
      } else {
        offlineTarget = "join";
        show("offline");
      }
      return;
    }
    show(key);
  }

  function activateFamilyItem(el) {
    if (!el || menus.gate.isNavigationLocked()) return;
    if (el.hasAttribute("data-back")) { sound("back"); show("menu", { from: "family" }); return; }
    if (el.dataset.fmode) {
      familyMode = el.dataset.fmode;
      userPickedMode = true;
      sound("confirm");
      syncFamilyMode();
      menus.refresh({ animate: false, focus: true });
      return;
    }
    if (el.dataset.family) {
      const id = el.dataset.family;
      sound("confirm");
      kick(el, "is-lock");
      flash();
      if (familyMode === "gamepads") {
        navigateToUrl("/tournament?family=" + encodeURIComponent(id) + "&input=gamepads");
        return;
      }
      if (window.ShieldBridge) {
        if (window.ShieldBridge.isOnline()) {
          menus.lockNavigation();
          window.ShieldBridge.openOnline("#family-phones-" + id);
        } else {
          offlineTarget = "family-phones";
          offlineFamily = id;
          show("offline");
        }
        return;
      }
      menus.lockNavigation();
      Promise.resolve()
        .then(() => startHost(id, { tournament: true }))
        .then((ok) => { if (ok !== true) menus.unlockNavigation(); })
        .catch(() => { menus.unlockNavigation(); });
    }
  }

  function activateStandingsItem(el) {
    if (!el || menus.gate.isNavigationLocked()) return;
    if (el.hasAttribute("data-back")) { clearResetConfirm(); sound("back"); show("menu", { from: "standings" }); return; }
    if (el.dataset.stFilter) {
      if (standingsFilter !== el.dataset.stFilter) {
        standingsFilter = el.dataset.stFilter;
        sound("focus");
        renderStandings();
        menus.refresh({ animate: false, focus: true });
      }
      return;
    }
    if (el.hasAttribute("data-st-reset")) {
      const cancel = $("[data-st-cancel]");
      if (!resetConfirming) {
        resetConfirming = true;
        el.textContent = "CONFIRM RESET?";
        el.classList.add("is-active");
        if (cancel) cancel.hidden = false;
        sound("focus");
        menus.refresh({ animate: true, focus: true });
        return;
      }
      resetWinTracker();
      sound("confirm");
      flash();
      renderStandings();
      menus.refresh({ animate: false, focus: true });
      return;
    }
    if (el.hasAttribute("data-st-cancel")) {
      clearResetConfirm();
      sound("back");
      menus.refresh({ animate: false, focus: true });
    }
  }

  function activateOfflineItem(el) {
    if (!el || menus.gate.isNavigationLocked()) return;
    if (el.hasAttribute("data-back")) { sound("back"); show("menu", { from: "offline" }); return; }
    if (el.hasAttribute("data-off-gamepads")) {
      familyMode = "gamepads";
      userPickedMode = true;
      sound("confirm");
      flash();
      navigateToUrl("/tournament?family=" + encodeURIComponent(offlineFamily || FAMILY_IDS[0]) + "&input=gamepads");
      return;
    }
    if (el.hasAttribute("data-off-retry")) {
      sound("confirm");
      if (window.ShieldBridge && window.ShieldBridge.isOnline()) {
        const target = offlineTarget === "join" ? "#join" : "#family-phones-" + (offlineFamily || FAMILY_IDS[0]);
        menus.lockNavigation();
        window.ShieldBridge.openOnline(target);
      } else {
        const st = $(".ts-offstatus");
        if (st) st.textContent = "STILL OFFLINE — CHECK WI-FI OR PICK GAMEPADS MODE!";
        kick($(".ts-offbox"), "is-err");
      }
      return;
    }
    if (el.href) {
      sound("confirm");
      flash();
      navigateToUrl(el.href);
    }
  }

  function mountViewMenu(next, { from = null, silent = false } = {}) {
    if (next === "title") {
      menus.replace({
        id: "title",
        container: $(".ts-title"),
        rows: [[$(".ts-press")]],
        initial: $(".ts-press"),
        onConfirm: () => { sound("confirm"); flash(); show("menu"); },
        onBack: () => {},
      }, { lock: !silent, silent });
      return;
    }
    if (next === "menu") {
      const startEl = menuItems.find((m) => m.dataset.key === (from || lastItem)) || menuItems[0];
      menus.replace({
        id: "menu",
        mode: "vertical",
        container: $(".ts-menu"),
        rows: menuItems.map((m) => [m]),
        initial: startEl,
        onSelect: (el, _prev, meta) => {
          lastItem = el.dataset.key;
          help.textContent = el.getAttribute("aria-label") || "";
          placeCursor(el);
          if (view === "menu" && !meta?.silent) {
            pose();
            holidayFx.emitSparkle(84, 174 + el.offsetTop + el.offsetHeight / 2, "#ffd23f", 12);
          }
        },
        onConfirm: (el) => activateMainMenuItem(el),
        onBack: () => { sound("back"); show("title"); },
      }, { lock: !silent, silent });
      requestAnimationFrame(() => placeCursor(menus.getSelected()));
      pose();
      return;
    }
    if (next === "family") {
      menus.replace({
        id: "family",
        container: $(".ts-family"),
        getRows: () => [
          [...ts.querySelectorAll(".ts-family [data-back]")],
          [...ts.querySelectorAll(".ts-family .ts-fmode")],
          [...ts.querySelectorAll(".ts-family .ts-fam")],
        ],
        initial: $("#host-" + FAMILY_IDS[0]),
        onSelect: (el, prev, meta) => {
          if (meta?.source !== "init" && el?.dataset?.fmode && prev?.dataset?.fmode && familyMode !== el.dataset.fmode) {
            familyMode = el.dataset.fmode;
            userPickedMode = true;
            syncFamilyMode();
          }
        },
        onConfirm: (el) => activateFamilyItem(el),
        onBack: () => { sound("back"); show("menu", { from: "family" }); },
      }, { lock: !silent, silent });
      return;
    }
    if (next === "standings") {
      menus.replace({
        id: "standings",
        container: $(".ts-standings"),
        getRows: () => [
          [...ts.querySelectorAll(".ts-standings [data-back]")],
          [
            ...ts.querySelectorAll(".ts-standings [data-st-filter]"),
            ...ts.querySelectorAll(".ts-standings [data-st-reset], .ts-standings [data-st-cancel]"),
          ],
        ],
        initial: $("[data-st-filter=\"" + standingsFilter + "\"]"),
        onSelect: (el, _prev, meta) => {
          if (meta?.source !== "init" && el?.dataset?.stFilter && standingsFilter !== el.dataset.stFilter) {
            standingsFilter = el.dataset.stFilter;
            renderStandings();
          }
        },
        onConfirm: (el) => activateStandingsItem(el),
        onBack: () => {
          if (resetConfirming) { clearResetConfirm(); sound("back"); menus.refresh({ animate: false, focus: true }); return; }
          sound("back"); show("menu", { from: "standings" });
        },
      }, { lock: !silent, silent });
      return;
    }
    if (next === "join") {
      menus.replace({
        id: "join",
        container: $(".ts-join"),
        allowTextInputArrows: true,
        rows: [[$("#code")], [$(".ts-go")], [...ts.querySelectorAll(".ts-join [data-back]")]],
        initial: $("#code"),
        onConfirm: (el) => {
          if (el.hasAttribute("data-back")) { sound("back"); show("menu", { from: "join" }); return; }
          $("#joinForm").requestSubmit?.() ?? $("#joinForm").dispatchEvent(new Event("submit", { cancelable: true }));
        },
        onBack: () => { sound("back"); show("menu", { from: "join" }); },
      }, { lock: !silent, silent });
      if (!silent) setTimeout(() => $("#code")?.focus({ preventScroll: true }), 60);
      return;
    }
    if (next === "howto") {
      menus.replace({
        id: "howto",
        container: $(".ts-howto"),
        rows: [[...ts.querySelectorAll(".ts-howto [data-back]")]],
        onConfirm: () => { sound("back"); show("menu", { from: "howto" }); },
        onBack: () => { sound("back"); show("menu", { from: "howto" }); },
      }, { lock: !silent, silent });
      return;
    }
    if (next === "offline") {
      menus.replace({
        id: "offline",
        container: $(".ts-offline"),
        getRows: () => [
          [...ts.querySelectorAll(".ts-offline .ts-offbtn")],
          [...ts.querySelectorAll(".ts-offline [data-back]")],
        ],
        initial: $("[data-off-gamepads]"),
        onConfirm: (el) => activateOfflineItem(el),
        onBack: () => { sound("back"); show("menu", { from: "offline" }); },
      }, { lock: !silent, silent });
    }
  }

  // ---------------------------------------------------------------- views
  function apply(next, { from = null, silent = false } = {}) {
    view = next; ts.dataset.view = next; ts.scrollTop = ts.scrollLeft = 0;
    try { if (next !== "title") sessionStorage.setItem(SEEN, "1"); } catch {}
    if (next === "menu") {
      renderLeadersStrip();
    } else if (next === "family") {
      help.textContent = "Family Battle Tournament";
      syncFamilyMode({ autoSwitch: true });
    } else if (next === "standings") {
      help.textContent = "Family Win Tracker";
      renderStandings();
    } else if (next === "join") {
      help.textContent = "Enter the room code";
    } else if (next === "howto") {
      help.textContent = "How to Play";
    } else if (next === "offline") {
      help.textContent = "Offline Mode";
      const st = $(".ts-offstatus"); if (st) st.textContent = "";
    } else {
      help.textContent = "";
      slamLogo();
    }
    mountViewMenu(next, { from, silent });
    for (const p of previews) next === "title" ? p.start() : p.stop();
    if (pv) next === "menu" ? pv.start() : pv.stop();
    if (location.hash !== (next === "title" ? "" : "#" + next)) history.replaceState(null, "", next === "title" || next === "menu" ? location.pathname : "#" + next);
    armAttract();
    syncBgDemo();
  }
  function show(next, opts = {}) {
    if (!VIEWS.includes(next)) next = "menu";
    if (next !== view) menus.gate.lockForScreenChange();
    if (next === view && !opts.force) return;
    if (opts.instant) return apply(next, opts);
    return wipe(ts, () => apply(next, opts), { color: next === "title" ? "b" : "a" });
  }
  function slamLogo() { kick($(".ts-logo"), "is-slam"); setTimeout(flash, 140); }

  // Leaders strip on the main menu is mouse-clickable only (never focusable by keyboard/gamepad).
  $("[data-open-standings]")?.addEventListener("click", (e) => {
    if (view !== "menu" || menus.gate.isNavigationLocked()) return;
    sound("confirm", e); flash(); show("standings");
  });

  // ---------------------------------------------------------------- join code
  const code = $("#code"), slots = [...ts.querySelectorAll(".ts-slot")];
  let prevLen = 0;
  function paintSlots() {
    const v = code.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
    if (code.value !== v) code.value = v;
    slots.forEach((s, i) => {
      s.textContent = v[i] || "";
      s.classList.toggle("is-on", i === Math.min(v.length, 3) && document.activeElement === code && v.length < 4);
      s.classList.toggle("is-full", !!v[i]);
      if (i === v.length - 1 && v.length > prevLen) kick(s, "is-pop");
    });
    prevLen = v.length;
    $(".ts-go").classList.toggle("is-ready", v.length === 4);
  }
  for (const ev of ["input", "focus", "blur"]) code.addEventListener(ev, paintSlots);
  paintSlots();
  $("#joinForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = code.value.trim().toUpperCase();
    if (/^[A-Z]{4}$/.test(v)) { flash(); menus.lockNavigation(); location.href = "/join/" + v; }
    else kick($(".ts-slots"), "is-err");
  });

  // ---------------------------------------------------------------- main menu background demo
  // While the Main Menu is showing, a muted CPU-vs-CPU demo brawl plays live (blurred) behind the menu.
  // It is torn down the moment the player leaves the Main Menu and restarted when they come back.
  const bgDemoLayer = $("[data-bgdemo]");
  const bgDemoRoster = [...new Map(FAMILY_IDS.flatMap(rosterFor).map((c) => [c.id, c])).values()];
  let stopBgDemo = null;
  function syncBgDemo() {
    const want = !isPerfProfile() && view === "menu" && !!loadFighter && ts.isConnected;
    if (want && !stopBgDemo) {
      ts.classList.add("has-bgdemo");
      stopBgDemo = mountDemo({ parent: bgDemoLayer, roster: bgDemoRoster, loadFighter, background: true });
    } else if (!want && stopBgDemo) {
      const stop = stopBgDemo;
      stopBgDemo = null;
      stop();
      ts.classList.remove("has-bgdemo");
    }
  }
  addEventListener("pagehide", () => { if (stopBgDemo) { stopBgDemo(); stopBgDemo = null; } });

  // ---------------------------------------------------------------- attract mode
  let attractTimer = 0, attractEnd = 0, stopDemo = null;
  function armAttract() {
    clearTimeout(attractTimer);
    if (view !== "title" || !loadFighter || stopDemo || document.hidden) return;
    attractTimer = setTimeout(startAttract, ATTRACT_AFTER);
  }
  function startAttract() {
    if (view !== "title" || stopDemo || document.hidden) return;
    const overlay = stage.querySelector(".ts-attract");
    stage.classList.add("is-attract");
    const roster = [...new Map(FAMILY_IDS.flatMap(rosterFor).map((c) => [c.id, c])).values()];
    stopDemo = mountDemo({ parent: overlay, roster, loadFighter, onExit: endAttract });
    attractEnd = setTimeout(endAttract, ATTRACT_FOR);
  }
  function endAttract({ toMenu = false } = {}) {
    clearTimeout(attractEnd);
    if (!stopDemo) return;
    const stop = stopDemo; stopDemo = null;
    stop(); stage.classList.remove("is-attract");
    if (toMenu) { flash(); show("menu"); } else armAttract();
  }
  for (const ev of ["pointerdown", "keydown"]) stage.querySelector(".ts-attract").addEventListener(ev, (e) => { if (ev === "keydown" && isShoulderKey(e)) return; endAttract({ toMenu: true }); });
  document.addEventListener("visibilitychange", () => { if (document.hidden) clearTimeout(attractTimer); else armAttract(); });

  function scrollStandingsList(dir) {
    if (view !== "standings") return false;
    const list = $("[data-st-list]");
    const sel = menus.getSelected();
    if (!list || sel?.hasAttribute("data-back")) return false;
    if (dir === "down") {
      list.scrollBy({ top: 120, behavior: motionOK() ? "smooth" : "auto" });
      return true;
    }
    if (dir === "up" && list.scrollTop > 0) {
      list.scrollBy({ top: -120, behavior: motionOK() ? "smooth" : "auto" });
      return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- single keyboard + gamepad router
  addEventListener("keydown", (e) => {
    if (stopDemo) { e.preventDefault(); if (!isShoulderKey(e)) endAttract({ toMenu: true }); return; }   // shoulders/triggers do nothing in menus
    if (view === "standings" && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      if (padEchoHeld(e.key)) { e.preventDefault(); return; }
      if (scrollStandingsList(e.key === "ArrowDown" ? "down" : "up")) { e.preventDefault(); return; }
    }
    menus.handleKeyDown(e);
  });
  addEventListener("keyup", (e) => menus.handleKeyUp(e));

  const pads = new PadTracker();
  // Shield wrapper: Start arrives natively (acts like the pad's Start); shoulders/triggers do nothing in menus.
  onShieldPad((ev) => {
    if (ev.type !== "pause" || !ts.isConnected) return;
    unlockAudioFromGamepad();
    if (!ev.down) { menus.handlePadEvent({ type: "up", index: ev.index, button: BTN.START, name: "START" }); return; }
    if (stopDemo) { endAttract({ toMenu: true }); return; }
    menus.handlePadEvent({ type: "down", index: ev.index, button: BTN.START, name: "START" });
  });
  // TV remote Back: title / main menu -> leave the app; attract demo or a sub-screen -> one step back.
  setRemoteBackHandler(() => {
    if (!ts.isConnected) return "handled";
    if (stopDemo) { endAttract({ toMenu: true }); return "handled"; }
    if (view === "title" || view === "menu") return "exit";
    menus.handlePadEvent({ type: "down", index: 0, button: BTN.B, name: "B" });
    return "handled";
  });
  const padLoop = (now) => {
    if (!ts.isConnected) return;
    let list = [];
    try { list = navigator.getGamepads ? Array.from(navigator.getGamepads()) : []; } catch { list = []; }
    const connectedCount = list.filter((g) => g && g.connected !== false).length;
    if (view === "family" && connectedCount !== lastDetectedPads) {
      syncFamilyMode({ autoSwitch: true });
    }
    for (const e of pads.poll(list, now / 1000)) {
      if (e.button === BTN.START && shieldOwnsStart()) continue;   // wrapper delivers Start itself
      if (e.type === "down" || e.type === "nav" || e.type === "dir") unlockAudioFromGamepad();
      if (stopDemo && (e.type === "down" || e.type === "nav")) { if (![BTN.LB, BTN.RB, BTN.LT, BTN.RT].includes(e.button)) endAttract({ toMenu: true }); continue; }
      if (view === "standings" && e.type === "nav" && (e.dir === "down" || e.dir === "up") && scrollStandingsList(e.dir)) {
        continue;
      }
      menus.handlePadEvent(e);
    }
    requestAnimationFrame(padLoop);
  };
  requestAnimationFrame(padLoop);
  ts.addEventListener("scroll", () => { ts.scrollTop = ts.scrollLeft = 0; });
  addEventListener("hashchange", () => { const h = location.hash.slice(1); if (VIEWS.includes(h) && h !== view) show(h, { instant: !motionOK() }); });
  addEventListener("resize", () => placeCursor(menus.getSelected()));

  function mountInitialView(fallback = null) {
    const h = (location.hash || "").slice(1);
    let start = VIEWS.includes(h) ? h : fallback;
    if (!VIEWS.includes(start)) {
      let seen = false; try { seen = sessionStorage.getItem(SEEN) === "1"; } catch {}
      start = seen ? "menu" : "title";
    }
    if (start !== "title") ts.classList.add("is-skip");
    apply(start, { silent: true });
    menus.gate.lockForScreenChange();
    requestAnimationFrame(() => ts.classList.add("is-in"));
  }

  // Handle Shield online handoff hashes like #family-phones-stasyuk
  const rawHash = (location.hash || "").slice(1);
  const handoffMatch = rawHash.match(/^family-phones-(stasyuk|kibitskiy)$/);
  if (handoffMatch) {
    menus.lockNavigation();
    Promise.resolve()
      .then(() => startHost(handoffMatch[1], { tournament: true }))
      .then((ok) => {
        if (ok !== true) {
          menus.unlockNavigation();
          mountInitialView("family");
        }
      })
      .catch(() => {
        menus.unlockNavigation();
        mountInitialView("family");
      });
    void board;
    return;
  }

  mountInitialView();
  void board;
}
