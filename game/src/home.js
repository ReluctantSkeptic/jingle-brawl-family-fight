// Arcade title screen + main menu. Every older path is kept:
// host Stasyuk / Kibitskiy (#host-*), /demo, /solo and the join-code form (#joinForm, #code).
import { FAMILIES, FAMILY_IDS, rosterFor } from "./roster.js";
import { portraitUrl } from "./hatch.js";
import { SpritePreview } from "./spritePreview.js";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const SEEN = "jb.titleSeen";
const VIEWS = ["title", "menu", "family", "join", "howto"];

const SNOW = `<div class="ts-snow" aria-hidden="true">${Array.from({ length: 46 }, (_, i) =>
  `<b style="--x:${(i * 37) % 100};--d:${7 + (i % 7)};--s:${3 + (i % 5) * 2};--delay:${-(i * 0.73).toFixed(2)};--o:${(0.35 + (i % 4) * 0.18).toFixed(2)}"></b>`).join("")}</div>`;
const LIGHTS = `<div class="ts-lights" aria-hidden="true">${Array.from({ length: 30 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</div>`;

const MENU = [
  { key: "family", label: "Family Battle", desc: "Host a party on this TV. Everyone joins with a phone.", tag: "TV" },
  { key: "arcade", label: "Arcade 1P", desc: "Climb a 5-fighter CPU ladder. Best of 3 rounds each.", href: "/solo?arcade", tag: "1P" },
  { key: "demo", label: "Demo", desc: "Sit back and watch the CPU brawl on a loop.", href: "/demo", tag: "CPU" },
  { key: "join", label: "Join with Code", desc: "On a phone? Type the 4 letters shown on the TV.", tag: "PHONE" },
  { key: "howto", label: "How to Play", desc: "Controls, teams and specials in four quick steps.", tag: "?" },
];

function familyCard(id) {
  const f = FAMILIES[id], roster = rosterFor(id);
  const faces = roster.filter((c) => c.art !== "placeholder").slice(0, 7);
  return `<button type="button" class="ts-fam family-btn ts-fam-${id}" id="host-${id}" data-family="${id}">
    <span class="ts-fam-kicker">Host on this TV</span>
    <span class="ts-fam-name">${esc(f.name)}</span>
    <span class="ts-fam-heads" aria-hidden="true">${faces.map((c, i) => `<img src="${portraitUrl(c.id)}" alt="" style="--k:${i}" draggable="false">`).join("")}</span>
    <span class="ts-fam-meta"><b>${roster.length}</b> fighters <i>·</i> 2 teams <i>·</i> up to 8 phones</span>
    <span class="ts-fam-go">Open lobby <em aria-hidden="true">▶</em></span>
  </button>`;
}

export function mountHome({ root, startHost, sound = () => {} }) {
  document.body.className = "page-landing page-title";
  const coarse = matchMedia("(pointer: coarse)").matches;
  const items = MENU.map((m, i) => {
    const inner = `<span class="ts-item-n" aria-hidden="true">${String(i + 1).padStart(2, "0")}</span>
      <span class="ts-item-t">${esc(m.label)}</span><span class="ts-item-tag" aria-hidden="true">${m.tag}</span>`;
    return m.href
      ? `<a class="ts-item" href="${m.href}" aria-label="${esc(m.label)}" data-key="${m.key}" data-desc="${esc(m.desc)}" style="--k:${i}">${inner}</a>`
      : `<button type="button" class="ts-item" aria-label="${esc(m.label)}" data-key="${m.key}" data-desc="${esc(m.desc)}" style="--k:${i}">${inner}</button>`;
  }).join("");
  root.innerHTML = `<div class="ts" data-view="title">
    <div class="ts-bg" aria-hidden="true"><i class="ts-bg-img"></i><i class="ts-rays"></i><i class="ts-glow"></i><i class="ts-vignette"></i><i class="ts-scan"></i></div>
    ${LIGHTS}${SNOW}
    <canvas class="ts-fighter ts-fighter-l" aria-hidden="true"></canvas>
    <canvas class="ts-fighter ts-fighter-r" aria-hidden="true"></canvas>
    <header class="ts-logo">
      <h1 class="ts-mark" aria-label="Jingle Brawl"><span class="ts-w1"><b class="ts-ex" aria-hidden="true">JINGLE</b><b class="ts-fg">JINGLE</b></span><span class="ts-w2"><b class="ts-ex" aria-hidden="true">BRAWL</b><b class="ts-fg">BRAWL</b></span></h1>
      <p class="ts-ribbon"><span>Family Christmas Showdown</span></p>
      <i class="ts-shock" aria-hidden="true"></i>
    </header>
    <button type="button" class="ts-press"><span>${coarse ? "Tap to start" : "Press start"}</span></button>
    <nav class="ts-menu" aria-label="Main menu">${items}</nav>
    <section class="ts-panel ts-family" aria-labelledby="ts-family-h">
      <h2 class="ts-h" id="ts-family-h"><span>Family Battle</span><small>Choose whose party this is</small></h2>
      <div class="ts-fams">${FAMILY_IDS.map(familyCard).join("")}</div>
      <button type="button" class="ts-back" data-back><i aria-hidden="true">◀</i> Back</button>
    </section>
    <section class="ts-panel ts-join" aria-labelledby="ts-join-h">
      <h2 class="ts-h" id="ts-join-h"><span>Join with Code</span><small>Type the 4 letters on the TV</small></h2>
      <form class="ts-joinform join-code" id="joinForm" autocomplete="off">
        <label class="ts-slots" for="code">
          <input id="code" required pattern="[A-Za-z]{4}" title="Enter the four-letter room code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" enterkeyhint="go" placeholder="" aria-label="Room code" />
          <span class="ts-slot" aria-hidden="true"></span><span class="ts-slot" aria-hidden="true"></span><span class="ts-slot" aria-hidden="true"></span><span class="ts-slot" aria-hidden="true"></span>
        </label>
        <button class="ts-go" type="submit">Join <em aria-hidden="true">▶</em></button>
      </form>
      <p class="ts-note">Tip: scanning the QR code on the TV joins instantly.</p>
      <button type="button" class="ts-back" data-back><i aria-hidden="true">◀</i> Back</button>
    </section>
    <section class="ts-panel ts-howto" aria-labelledby="ts-howto-h">
      <h2 class="ts-h" id="ts-howto-h"><span>How to Play</span><small>Easy for grandpa, fun for the kids</small></h2>
      <ol class="ts-steps">
        <li><b>1</b><h3>Pick a family</h3><p>On the TV choose Stasyuk or Kibitskiy to open that party's lobby.</p></li>
        <li><b>2</b><h3>Scan the QR</h3><p>Phones scan the code. No app, no typing. Pick a fighter.</p></li>
        <li><b>3</b><h3>Pick a team</h3><p>Team Candy Cane vs Team Evergreen. Up to 8 brawlers.</p></li>
        <li><b>4</b><h3>Brawl!</h3><p>Tap Jab, Kick, Big Kick in a row to combo. Special when the meter is full.</p></li>
      </ol>
      <button type="button" class="ts-back" data-back><i aria-hidden="true">◀</i> Back</button>
    </section>
    <footer class="ts-foot">
      <p class="ts-help" aria-live="polite"></p>
      <p class="ts-keys" aria-hidden="true">${coarse ? "<span>Tap to choose</span>" : "<span><kbd>▲</kbd><kbd>▼</kbd> Select</span><span><kbd>Enter</kbd> Confirm</span><span><kbd>Esc</kbd> Back</span>"}</p>
      <p class="ts-credit" aria-hidden="true"><span>Family Edition</span><span>Credits <b>∞</b></span></p>
    </footer>
    <i class="ts-flash" aria-hidden="true"></i>
  </div>`;

  const ts = root.querySelector(".ts");
  const $ = (s) => ts.querySelector(s);
  const help = $(".ts-help");
  const menuItems = [...ts.querySelectorAll(".ts-item")];
  let view = "title", lastItem = coarse ? "join" : "family";

  function select(el, { focus = true } = {}) {
    if (!el) return;
    for (const it of menuItems) it.classList.toggle("is-sel", it === el);
    lastItem = el.dataset.key;
    help.textContent = el.dataset.desc;
    if (focus && document.activeElement !== el) el.focus({ preventScroll: true });
  }
  function show(next, { from = null, silent = false } = {}) {
    if (!VIEWS.includes(next)) next = "menu";
    view = next; ts.dataset.view = next;
    try { if (next !== "title") sessionStorage.setItem(SEEN, "1"); } catch {}
    if (next === "menu") {
      select(menuItems.find((m) => m.dataset.key === (from || lastItem)) || menuItems[0], { focus: true });
    } else if (next === "family") {
      help.textContent = "Pick the family. Then scan the QR code with each phone.";
      $("#host-" + FAMILY_IDS[0]).focus({ preventScroll: true });
    } else if (next === "join") {
      help.textContent = "Four letters, shown in the TV lobby.";
      if (!silent) setTimeout(() => $("#code").focus({ preventScroll: true }), 60);
    } else if (next === "howto") {
      help.textContent = "Phones are the controllers. The TV runs the fight.";
      $(".ts-howto [data-back]").focus({ preventScroll: true });
    } else {
      help.textContent = "";
      $(".ts-press").focus({ preventScroll: true });
    }
    if (location.hash !== (next === "title" ? "" : "#" + next)) history.replaceState(null, "", next === "title" || next === "menu" ? location.pathname : "#" + next);
  }

  $(".ts-press").addEventListener("click", (e) => { sound("confirm", e); flash(); show("menu"); });
  for (const it of menuItems) {
    it.addEventListener("pointerenter", () => { if (view === "menu") select(it, { focus: false }); });
    it.addEventListener("focus", () => select(it, { focus: false }));
    if (!it.href) it.addEventListener("click", (e) => { sound("confirm", e); show(it.dataset.key); });
    else it.addEventListener("click", (e) => sound("confirm", e));
  }
  for (const b of ts.querySelectorAll("[data-back]")) b.addEventListener("click", () => show("menu", { from: view }));
  for (const id of FAMILY_IDS) $("#host-" + id).addEventListener("click", (e) => { sound("confirm", e); startHost(id); });

  const code = $("#code"), slots = [...ts.querySelectorAll(".ts-slot")];
  function paintSlots() {
    const v = code.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4);
    if (code.value !== v) code.value = v;
    slots.forEach((s, i) => { s.textContent = v[i] || ""; s.classList.toggle("is-on", i === Math.min(v.length, 3) && document.activeElement === code); s.classList.toggle("is-full", !!v[i]); });
    $(".ts-go").classList.toggle("is-ready", v.length === 4);
  }
  for (const ev of ["input", "focus", "blur"]) code.addEventListener(ev, paintSlots);
  paintSlots();
  $("#joinForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = code.value.trim().toUpperCase();
    if (/^[A-Z]{4}$/.test(v)) location.href = `/join/${v}`;
  });

  function flash() { ts.classList.remove("is-flash"); void ts.offsetWidth; ts.classList.add("is-flash"); }

  addEventListener("keydown", (e) => {
    if (!ts.isConnected || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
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

  // Two fighters face off beside the logo on wide screens.
  const pool = [...new Map(FAMILY_IDS.flatMap(rosterFor).map((c) => [c.id, c])).values()].filter((c) => c.art !== "placeholder" && c.id !== "ally_b");
  const pick = pool.splice(Math.floor(Math.random() * pool.length), 1)[0], pick2 = pool[Math.floor(Math.random() * pool.length)];
  const wide = matchMedia("(min-width: 900px) and (min-aspect-ratio: 4/3)");
  const previews = [];
  function bootFighters() {
    const [l, r] = ts.querySelectorAll(".ts-fighter");
    if (!previews.length) { previews.push(new SpritePreview(l, { scale: 3, face: 1 }).start()); previews[0].set(pick.id); }
    if (previews.length < 2 && wide.matches) { previews.push(new SpritePreview(r, { scale: 3, face: -1 }).start()); previews[1].set(pick2.id); }
  }
  // Defer so the logo and menu paint first; sprites are progressive.
  setTimeout(bootFighters, 350);
  wide.addEventListener?.("change", bootFighters);

  let start = (location.hash || "").slice(1);
  let seen = false; try { seen = sessionStorage.getItem(SEEN) === "1"; } catch {}
  if (!VIEWS.includes(start)) start = seen ? "menu" : "title";
  if (start !== "title") ts.classList.add("is-skip");
  show(start, { silent: true });
  requestAnimationFrame(() => ts.classList.add("is-in"));
}
