// Arcade title screen + main menu, drawn on a fixed 960x540 board (540x960 on
// portrait phones). Every older path is kept: host Stasyuk / Kibitskiy
// (#host-*), /demo, /solo and the join-code form (#joinForm, #code), and the
// #menu / #family / #join / #howto hashes. Idle on the title for 15 s and a
// CPU-vs-CPU demo fight plays, like an arcade attract loop.
import { FAMILIES, FAMILY_IDS, rosterFor } from "./roster.js";
import { portraitUrl } from "./hatch.js";
import { SpritePreview } from "./spritePreview.js";
import { PadTracker, BTN } from "./gamepad.js";
import { mountDemo } from "./demo.js";
import { mountBoard, wipe, PixelSnow, PixelRays, LightString, pixelBackdrop, prompts, glyph, motionOK, UI, fitCanvas } from "./pixelkit.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const SEEN = "jb.titleSeen";
const VIEWS = ["title", "menu", "family", "join", "howto"];
const ATTRACT_AFTER = 15000, ATTRACT_FOR = 17500;

const MENU = [
  { key: "family", label: "Family Battle", aria: "Family Battle", tag: "2-8P", pose: "wave" },
  { key: "arcade", label: "Arcade", aria: "Arcade 1P", tag: "1-4P", href: "/solo?arcade", pose: "hp" },
  { key: "demo", label: "Demo", aria: "Demo", tag: "CPU", href: "/demo", pose: "hk" },
  { key: "join", label: "Join", aria: "Join with Code", tag: "PHONE", pose: "jump" },
  { key: "howto", label: "How to Play", aria: "How to Play", tag: "?", pose: "lp", small: true },
];

function familyCard(id, i) {
  const f = FAMILIES[id], roster = rosterFor(id);
  const faces = roster.filter((c) => c.art !== "placeholder" && c.id !== "ally_b").slice(0, 8);
  return `<button type="button" class="ts-fam family-btn ts-fam-${id} ${i ? "is-blue" : "is-red"}" id="host-${id}" data-family="${id}" aria-label="Host ${esc(f.name)}">
    <span class="ts-fam-tag">${i ? "2P SIDE" : "1P SIDE"}</span>
    <span class="ts-fam-name px-jy px-ol">${esc(f.short)}</span>
    <span class="ts-fam-sub">FAMILY</span>
    <span class="ts-fam-heads" aria-hidden="true">${faces.map((c, k) => `<i style="--k:${k}"><img src="${portraitUrl(c.id)}" alt="" draggable="false"></i>`).join("")}</span>
    <span class="ts-fam-meta" aria-hidden="true"><b class="px-jy">${roster.length}</b> FIGHTERS</span>
    <span class="ts-fam-go px-plate is-hot" aria-hidden="true"><b class="px-jy">HOST</b> ▶</span>
  </button>`;
}

const HOWTO = [
  [["◀", "▶"], "MOVE"], [["▲"], "JUMP"], [["▼"], "CROUCH"], [["A"], "JAB"], [["S"], "BIG PUNCH"], [["Z"], "KICK"], [["X"], "BIG KICK"], [["C"], "SPECIAL"],
];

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
  const keyPrompts = coarse ? "" : {
    title: prompts([["↵", "START"]]),
    menu: prompts([["▲ ▼", "SELECT"], ["↵", "OK"], ["ESC", "BACK"]]),
    family: prompts([["◀ ▶", "SELECT"], ["↵", "HOST"], ["ESC", "BACK"]]),
    join: prompts([["A-Z", "CODE"], ["↵", "JOIN"], ["ESC", "BACK"]]),
    howto: prompts([["ESC", "BACK"]]),
  };
  root.innerHTML = `<div class="px-stage ts-stage">
  <div class="px-board ts" data-view="title">
    <div class="ts-bg" aria-hidden="true"><canvas class="ts-backdrop"></canvas><i class="ts-tint"></i><canvas class="ts-rays"></canvas></div>
    <canvas class="ts-lights" aria-hidden="true"></canvas>
    <i class="ts-ground" aria-hidden="true"></i>
    <canvas class="ts-fighter ts-fighter-l" aria-hidden="true"></canvas>
    <canvas class="ts-fighter ts-fighter-r" aria-hidden="true"></canvas>
    <canvas class="ts-snow" aria-hidden="true"></canvas>
    <header class="ts-logo"><h1 class="ts-mark" aria-label="Jingle Brawl"><img src="${UI}logo.png" alt="" draggable="false"></h1><i class="ts-shine" aria-hidden="true"></i></header>
    <button type="button" class="ts-press"><span class="px-blink px-ol">${coarse ? "TAP TO START" : "PRESS START"}</span></button>
    <p class="ts-copy" aria-hidden="true">©2026 STASYUK FAMILY</p>
    <p class="ts-free" aria-hidden="true">FREE PLAY</p>

    <div class="ts-pv" aria-hidden="true"><canvas class="ts-pv-burst"></canvas><canvas class="ts-pv-spr"></canvas></div>
    <nav class="ts-menu" aria-label="Main menu">${items}<i class="px-cursor ts-cursor" aria-hidden="true"></i></nav>

    <section class="ts-panel ts-family" aria-labelledby="ts-family-h">
      <h2 class="ts-h" id="ts-family-h"><span class="px-title" data-t="Family Battle"><span>Family Battle</span></span></h2>
      <div class="ts-fams">${FAMILY_IDS.map(familyCard).join("")}<b class="ts-fams-vs" aria-hidden="true"><img src="${UI}vs.png" alt=""></b></div>
      <button type="button" class="ts-back px-plate" data-back aria-label="Back"><b>◀</b> BACK</button>
    </section>

    <section class="ts-panel ts-join" aria-labelledby="ts-join-h">
      <h2 class="ts-h" id="ts-join-h"><span class="px-title" data-t="Enter Code"><span>Enter Code</span></span></h2>
      <form class="ts-joinform join-code" id="joinForm" autocomplete="off">
        <label class="ts-slots" for="code">
          <input id="code" required pattern="[A-Za-z]{4}" title="Enter the four-letter room code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="" aria-label="Room code" />
          <span class="ts-slot" aria-hidden="true"></span><span class="ts-slot" aria-hidden="true"></span><span class="ts-slot" aria-hidden="true"></span><span class="ts-slot" aria-hidden="true"></span>
        </label>
        <button class="ts-go px-plate is-hot" type="submit"><b class="px-jy">JOIN</b> ▶</button>
      </form>
      <p class="ts-join-art" aria-hidden="true"><i class="ts-ico-tv"><b>ABCD</b></i><em>▶</em><i class="ts-ico-phone"><b>ABCD</b></i></p>
      <button type="button" class="ts-back px-plate" data-back aria-label="Back"><b>◀</b> BACK</button>
    </section>

    <section class="ts-panel ts-howto" aria-labelledby="ts-howto-h">
      <h2 class="ts-h" id="ts-howto-h"><span class="px-title" data-t="How to Play"><span>How to Play</span></span></h2>
      <div class="ts-moves px-frame">
        <h3 class="ts-sub">COMMAND LIST</h3>
        <ul>${HOWTO.map(([g, t]) => `<li><span>${g.map((x) => glyph(x)).join("")}</span><b>${t}</b></li>`).join("")}</ul>
        <p class="ts-combo"><span>${glyph("A")}<em>▸</em>${glyph("Z")}<em>▸</em>${glyph("X")}</span><b class="px-jy">COMBO!</b></p>
      </div>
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
      <button type="button" class="ts-back px-plate" data-back aria-label="Back"><b>◀</b> BACK</button>
    </section>

    <div class="ts-keys" aria-hidden="true">${Object.entries(keyPrompts).map(([v, html]) => `<div data-for="${v}">${html}</div>`).join("")}</div>
    <p class="ts-help px-sr" aria-live="polite"></p>
    <i class="px-flashbox ts-flash" aria-hidden="true"></i>
  </div>
  <div class="ts-attract" aria-hidden="true"><b class="ts-attract-demo">DEMO PLAY</b><b class="ts-attract-press px-blink">${coarse ? "TAP TO START" : "PRESS START"}</b></div>
</div>`;

  const stage = root.querySelector(".ts-stage");
  const ts = root.querySelector(".ts");
  const $ = (s) => ts.querySelector(s);
  const help = $(".ts-help");
  const menuItems = [...ts.querySelectorAll(".ts-item")];
  const cursorEl = $(".ts-cursor");
  let view = "title", lastItem = coarse ? "join" : "family";

  // ---------------------------------------------------------------- board + layers
  const snow = new PixelSnow($(".ts-snow"), { count: 80 });
  const board = mountBoard(ts, { onChange: (o, w, h) => { snow.resize(w, h); } });
  pixelBackdrop($(".ts-backdrop"), "/img/stage.webp", { dark: 0.42 });
  new LightString($(".ts-lights"));
  new PixelRays($(".ts-rays"), { size: 420, n: 22, alpha: 1 });
  new PixelRays($(".ts-pv-burst"), { size: 225, n: 16, alpha: .7, speed: .5 });

  const flash = () => { const f = $(".ts-flash"); f.classList.remove("is-on"); void f.offsetWidth; f.classList.add("is-on"); };
  const kick = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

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
    pv = new SpritePreview($(".ts-pv-spr"), { scale: 3, face: -1 });
    if (view === "menu") pv.start();
    if (view !== "title") previews.forEach((p) => p.stop());
    fitCanvas($(".ts-pv-spr"));
    pv.set(pick3.id).then(() => { if (view === "menu") pose(); });
  }
  setTimeout(bootFighters, 250);
  let poseTimer = 0;
  function pose() {
    if (!pv) return;
    const m = MENU.find((x) => x.key === lastItem) || MENU[0];
    clearTimeout(poseTimer);
    pv.play(m.pose, true);
    poseTimer = setTimeout(() => pv.play("idle"), 900);
    kick($(".ts-pv"), "is-pop");
  }

  // ---------------------------------------------------------------- menu selection
  function placeCursor(el) {
    if (!el) return;
    cursorEl.style.left = el.offsetLeft - 8 + "px"; cursorEl.style.top = Math.round(el.offsetTop + el.offsetHeight / 2 - 12) + "px";
  }
  function select(el, { focus = true, quiet = false } = {}) {
    if (!el) return;
    const changed = lastItem !== el.dataset.key || !el.classList.contains("is-sel");
    for (const it of menuItems) { it.classList.toggle("is-sel", it === el); it.classList.toggle("is-hot", it === el); }
    lastItem = el.dataset.key;
    help.textContent = el.getAttribute("aria-label");
    placeCursor(el);
    if (changed) { kick(el, "is-bump"); if (view === "menu") pose(); if (!quiet) {} }
    if (focus && document.activeElement !== el) el.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------------- views
  function apply(next, { from = null, silent = false } = {}) {
    view = next; ts.dataset.view = next; ts.scrollTop = ts.scrollLeft = 0;
    try { if (next !== "title") sessionStorage.setItem(SEEN, "1"); } catch {}
    if (next === "menu") {
      select(menuItems.find((m) => m.dataset.key === (from || lastItem)) || menuItems[0], { focus: true, quiet: true });
      requestAnimationFrame(() => placeCursor(menuItems.find((m) => m.classList.contains("is-sel"))));
      pose();
    } else if (next === "family") {
      help.textContent = "Family Battle";
      $("#host-" + FAMILY_IDS[0]).focus({ preventScroll: true });
    } else if (next === "join") {
      help.textContent = "Enter the room code";
      if (!silent) setTimeout(() => $("#code").focus({ preventScroll: true }), 60);
    } else if (next === "howto") {
      help.textContent = "How to Play";
      $(".ts-howto [data-back]").focus({ preventScroll: true });
    } else {
      help.textContent = "";
      $(".ts-press").focus({ preventScroll: true });
      slamLogo();
    }
    for (const p of previews) next === "title" ? p.start() : p.stop();
    if (pv) next === "menu" ? pv.start() : pv.stop();
    if (location.hash !== (next === "title" ? "" : "#" + next)) history.replaceState(null, "", next === "title" || next === "menu" ? location.pathname : "#" + next);
    armAttract();
  }
  function show(next, opts = {}) {
    if (!VIEWS.includes(next)) next = "menu";
    if (next === view && !opts.force) return;
    if (opts.instant) return apply(next, opts);
    return wipe(ts, () => apply(next, opts), { color: next === "title" ? "b" : "a" });
  }
  function slamLogo() { kick($(".ts-logo"), "is-slam"); setTimeout(flash, 140); }

  $(".ts-press").addEventListener("click", (e) => { sound("confirm", e); flash(); show("menu"); });
  for (const it of menuItems) {
    it.addEventListener("pointerenter", (e) => { if (view === "menu" && e.pointerType === "mouse") { if (!it.classList.contains("is-sel")) sound("focus", e); select(it); } });
    it.addEventListener("focus", () => select(it, { focus: false }));
    it.addEventListener("pointerdown", () => kick(it, "is-press"));
    if (!it.href) it.addEventListener("click", (e) => { sound("confirm", e); flash(); show(it.dataset.key); });
    else it.addEventListener("click", (e) => {
      sound("confirm", e);
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || !motionOK()) return;
      e.preventDefault(); flash(); wipe(ts, () => location.assign(it.href)); // the wipe covers the page change
    });
  }
  for (const b of ts.querySelectorAll("[data-back]")) b.addEventListener("click", () => show("menu", { from: view }));
  for (const id of FAMILY_IDS) {
    const b = $("#host-" + id);
    b.addEventListener("click", (e) => { sound("confirm", e); kick(b, "is-lock"); flash(); startHost(id); });
    b.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") b.focus({ preventScroll: true }); });
  }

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
    if (/^[A-Z]{4}$/.test(v)) { flash(); location.href = `/join/${v}`; }
    else kick($(".ts-slots"), "is-err");
  });

  // ---------------------------------------------------------------- attract mode
  let attractTimer = 0, attractEnd = 0, stopDemo = null;
  function armAttract() {
    clearTimeout(attractTimer);
    if (view !== "title" || !loadFighter || stopDemo || document.hidden) return;
    attractTimer = setTimeout(startAttract, ATTRACT_AFTER);
  }
  function startAttract() {
    if (view !== "title" || stopDemo) return;
    wipe(ts, () => {
      stage.classList.add("is-attract");
      const roster = [...new Map(FAMILY_IDS.flatMap(rosterFor).map((c) => [c.id, c])).values()];
      stopDemo = mountDemo({ parent: stage, roster, loadFighter, onExit: () => {} });
      ts.querySelector(".ts-press").blur();
    });
    attractEnd = setTimeout(() => endAttract(false), ATTRACT_FOR);
  }
  function endAttract(toMenu) {
    clearTimeout(attractEnd);
    if (!stopDemo) return;
    const stop = stopDemo; stopDemo = null;
    wipe(ts, () => {
      stop(); stage.classList.remove("is-attract");
      if (toMenu) apply("menu"); else apply("title");
    }, { color: "b" });
  }
  const anyInput = (e) => {
    if (stopDemo) { e.preventDefault?.(); e.stopPropagation?.(); sound("confirm", e); endAttract(true); return true; }
    if (view === "title") armAttract();
    return false;
  };
  stage.addEventListener("pointerdown", anyInput, true);
  document.addEventListener("visibilitychange", () => { if (document.hidden) clearTimeout(attractTimer); else armAttract(); });

  // ---------------------------------------------------------------- keys
  addEventListener("keydown", (e) => {
    if (!ts.isConnected || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (anyInput(e)) return;
    const typing = e.target === code;
    if (view === "title" && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); sound("confirm", e); flash(); show("menu"); return; }
    if (e.key === "Escape" || (e.key === "Backspace" && !typing)) {
      if (view === "menu") show("title"); else if (view !== "title") show("menu", { from: view });
      e.preventDefault(); return;
    }
    if (view === "menu" && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      const i = menuItems.findIndex((m) => m.classList.contains("is-sel"));
      const next = menuItems[(i + (e.key === "ArrowDown" ? 1 : -1) + menuItems.length) % menuItems.length];
      sound("focus", e); select(next);
    } else if (view === "family" && /^Arrow(Left|Right|Up|Down)$/.test(e.key)) {
      e.preventDefault();
      const fams = [...ts.querySelectorAll(".ts-fam")];
      const i = Math.max(0, fams.indexOf(document.activeElement));
      fams[(i + 1) % fams.length].focus({ preventScroll: true }); sound("focus", e);
    }
  });
  // ---------------------------------------------------------------- gamepads
  // A controller can walk the menu: d-pad / stick = arrows, A or START = choose, B = back.
  const pads = new PadTracker();
  const padKey = (key) => dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
  const padLoop = (now) => {
    if (!ts.isConnected) return;
    let list = [];
    try { list = navigator.getGamepads ? Array.from(navigator.getGamepads()) : []; } catch { list = []; }
    for (const e of pads.poll(list, now / 1000)) {
      if (e.type === "nav") padKey({ up: "ArrowUp", down: "ArrowDown", l: "ArrowLeft", r: "ArrowRight" }[e.dir]);
      else if (e.type === "down" && (e.button === BTN.A || e.button === BTN.START)) {
        const el = document.activeElement;
        if (view === "title") padKey("Enter");
        else if (el && ts.contains(el) && el.matches("a, button")) el.click();
      } else if (e.type === "down" && (e.button === BTN.B || e.button === BTN.BACK)) padKey("Escape");
    }
    requestAnimationFrame(padLoop);
  };
  requestAnimationFrame(padLoop);
  ts.addEventListener("scroll", () => { ts.scrollTop = ts.scrollLeft = 0; });
  addEventListener("hashchange", () => { const h = location.hash.slice(1); if (VIEWS.includes(h) && h !== view) show(h, { instant: !motionOK() }); });
  addEventListener("resize", () => placeCursor(menuItems.find((m) => m.classList.contains("is-sel"))));

  let start = (location.hash || "").slice(1);
  let seen = false; try { seen = sessionStorage.getItem(SEEN) === "1"; } catch {}
  if (!VIEWS.includes(start)) start = seen ? "menu" : "title";
  if (start !== "title") ts.classList.add("is-skip");
  apply(start, { silent: true });
  requestAnimationFrame(() => ts.classList.add("is-in"));
  void board;
}
