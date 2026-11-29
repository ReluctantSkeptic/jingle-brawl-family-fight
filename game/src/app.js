import qrcode from "qrcode-generator";
import { FAMILIES, FAMILY_IDS, BY_ID, TEAMS, MOVES, rosterFor, isFamily, inFamily } from "./roster.js";
import { POSE_NAMES } from "./poseMeta.js";
import { Game, W, H } from "./game.js";
import { connect } from "./net.js";
import { preloadFightAtlases } from "./fightAtlas.js";
import { unlockAudio, sfx } from "./audio.js";
import {
  hasAtlas, idleSprHtml, prefetchFamilyAtlases, wireLazyTiles,
  startActionCycle, stopActionCycle, PLAYER_COLORS,
} from "./hatch.js";

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const app = document.getElementById("app");
const face = (id) => `/img/faces/${id}.webp`;

function wakeLock() { try { navigator.wakeLock && navigator.wakeLock.request("screen").catch(() => {}); } catch {} }

const LIGHTS = `<div class="lights" aria-hidden="true">${Array.from({ length: 26 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</div>`;
const SNOW = `<div class="snow" aria-hidden="true">${Array.from({ length: 40 }, (_, i) => `<b style="--x:${(i * 37) % 100};--d:${6 + (i % 7)};--s:${4 + (i % 5) * 2};--delay:${-(i * 0.7)}"></b>`).join("")}</div>`;

function card(c) {
  const soon = c.art === "placeholder";
  return `<article class="card ${soon ? "soon" : ""}">
    <img src="${face(c.id)}" alt="${esc(c.name)}" loading="lazy" />
    <div><h3>${esc(c.name)}${soon ? ` <em class="soon-tag">Photo soon</em>` : ""}</h3>
    <p class="sp">✨ ${esc(c.special)}</p><p class="desc">${esc(c.desc)}</p></div>
  </article>`;
}

async function startHost(familyId) {
  const r = await fetch(`/api/new?family=${encodeURIComponent(familyId)}`).then((res) => res.json());
  if (!r.code) { alert("Could not open a room. Please try again."); return; }
  location.href = `/host/${r.code}`;
}

// --------------------------------------------------------------------------- landing
function landing() {
  document.body.className = "page-landing";
  const familyBtns = FAMILY_IDS.map((id) => {
    const f = FAMILIES[id];
    const n = rosterFor(id).length;
    return `<button class="family-btn family-${id}" id="host-${id}" data-family="${id}">
      <span class="fam-kicker">${esc(f.kicker)}</span>
      <span class="fam-name">${esc(f.name)}</span>
      <span class="fam-meta">${n} fighters</span>
      <span class="fam-go">Host this party →</span>
    </button>`;
  }).join("");
  const familyRosters = FAMILY_IDS.map((id) => {
    const f = FAMILIES[id];
    return `<section class="roster-wrap" id="roster-${id}">
      <h2>${esc(f.name)}</h2>
      <div class="roster">${rosterFor(id).map(card).join("")}</div>
    </section>`;
  }).join("");
  app.innerHTML = `${LIGHTS}${SNOW}
  <main class="landing">
    <header class="hero">
      <p class="eyebrow">A family Christmas showdown</p>
      <h1 class="logo"><span>Jingle</span><span>Brawl</span></h1>
      <p class="tag">Two Christmas parties, two family rosters. Host on the TV, scan the QR, and mitten-punch your way to the top of the nice list.</p>
      <div class="family-cta">${familyBtns}</div>
      <form class="join-code" id="joinForm">
        <span>Already have a code?</span>
        <input id="code" maxlength="4" autocomplete="off" autocapitalize="characters" placeholder="CODE" aria-label="Room code" />
        <button class="btn btn-green">Join</button>
      </form>
    </header>
    <section class="steps">
      <div class="step"><b>1</b><h3>Pick a family</h3><p>On the TV, tap <em>Stasyuk</em> or <em>Kibitskiy</em> to open that party's lobby.</p></div>
      <div class="step"><b>2</b><h3>Scan the QR</h3><p>Everyone at that party scans the code with their phone. No apps, no typing.</p></div>
      <div class="step"><b>3</b><h3>Pick a team</h3><p>Team Candy Cane vs Team Evergreen. Up to 8 brawlers.</p></div>
      <div class="step"><b>4</b><h3>Brawl!</h3><p>Jab, Big Punch, Kick, Big Kick, and one ridiculous special each.</p></div>
    </section>
    ${familyRosters}
    <footer class="foot">Made for the family · Happy holidays ❄️</footer>
  </main>`;
  FAMILY_IDS.forEach((id) => { $(`#host-${id}`).onclick = () => startHost(id); });
  $("#joinForm").onsubmit = (e) => {
    e.preventDefault();
    const code = $("#code").value.trim().toUpperCase();
    if (/^[A-Z]{4}$/.test(code)) location.href = `/join/${code}`;
  };
}

async function loadFamily(code) {
  try {
    const r = await fetch(`/api/room/${code}`).then((res) => res.json());
    if (isFamily(r.family)) return r.family;
  } catch {}
  return null;
}

function preloadFamily(familyId, images) {
  const list = rosterFor(familyId);
  for (const c of list) {
    const i = new Image(); i.src = `/img/sprites/${c.id}.webp`; images.sprites[c.id] = i;
    const fimg = new Image(); fimg.src = face(c.id); images.faces[c.id] = fimg;
    images.poses[c.id] = {};
    if (c.art === "full") {
      for (const name of POSE_NAMES) { const pimg = new Image(); pimg.src = `/img/poses/${c.id}/${name}.webp`; images.poses[c.id][name] = pimg; }
    }
  }
  prefetchFamilyAtlases(list.map((c) => c.id));
  preloadFightAtlases(list.map((c) => c.id));
  return list;
}

function assignSlot(slots, pid) {
  if (slots.has(pid)) return slots.get(pid);
  const used = new Set(slots.values());
  for (let i = 0; i < PLAYER_COLORS.length; i++) {
    if (!used.has(i)) { slots.set(pid, i); return i; }
  }
  const i = slots.size % PLAYER_COLORS.length;
  slots.set(pid, i);
  return i;
}

function tileHtml(c, { eager = false, scale = 1, extraClass = "" } = {}) {
  const soon = c.art === "placeholder";
  const art = hasAtlas(c.id)
    ? idleSprHtml(c.id, scale, eager)
    : `<img class="tile-face" src="${face(c.id)}" alt="" />`;
  return `<button type="button" class="char-tile ${extraClass} ${soon ? "soon" : ""} ${hasAtlas(c.id) ? "has-atlas" : "no-atlas"}" data-id="${c.id}">
    <div class="tile-art">${art}</div>
    ${soon ? `<em class="soon-tag">Photo soon</em>` : ""}
    <b>${esc(c.name)}</b>
    <div class="tile-cursors"></div>
  </button>`;
}

function emptyFeat(slot) {
  const col = PLAYER_COLORS[slot % PLAYER_COLORS.length];
  return `<article class="feat empty" data-empty="${slot}" style="--pc:${col.color};--pcd:${col.dark}">
    <header class="feat-hd"><span class="plabel">${col.label}</span><b>Waiting…</b></header>
    <div class="feat-stage"><div class="feat-spr-slot"><p class="scan-join">SCAN TO JOIN</p></div><span class="action-name"></span></div>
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
      ${team ? `<em class="team-pill">${esc(team.short)}</em>` : `<em class="team-pill picking">SELECTING</em>`}
    </header>
    <div class="feat-stage">
      <div class="feat-spr-slot">${c && !hasAtlas(c.id) ? `<img class="feat-face" src="${face(c.id)}" alt="" />` : ""}</div>
      <span class="action-name"></span>
      <div class="ready-stamp">READY!</div>
    </div>
    <p class="feat-special">${c ? `✨ ${esc(c.special)}` : "Pick a fighter on your phone"}</p>
  </article>`;
}

function colSignature(arr) {
  return arr.map((p) => (p ? `${p.pid}:${p.char || ""}:${p.ready ? 1 : 0}:${p.team}:${p.name || ""}` : "empty")).join("|");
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
    if (panel) startActionCycle(panel, p.char, scale, { offset: (p.slot % 4) * 200 });
  }
}

// --------------------------------------------------------------------------- host
async function host(code) {
  document.body.className = "page-host";
  wakeLock();
  app.innerHTML = `${LIGHTS}${SNOW}<main class="landing"><p class="tag">Opening the family lobby…</p></main>`;
  const familyId = await loadFamily(code);
  if (!familyId) {
    app.innerHTML = `${LIGHTS}${SNOW}<main class="landing"><h1 class="logo small"><span>Jingle</span><span>Brawl</span></h1>
      <p class="tag">This room isn't tied to a family. Go back and tap a family button to start a new lobby.</p>
      <p style="text-align:center"><a class="btn btn-gold big" href="/">← Back</a></p></main>`;
    return;
  }
  const family = FAMILIES[familyId];
  const ROSTER = rosterFor(familyId);
  window.__family = familyId;
  window.__roster = ROSTER;

  const joinUrl = `${location.origin}/join/${code}`;
  const qr = qrcode(0, "M"); qr.addData(joinUrl); qr.make();
  const qrSvg = qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
  const players = new Map();
  const slots = new Map();
  let phase = "lobby";
  let lastWinner = null;

  const cols = ROSTER.length <= 15 ? 5 : 6;
  app.innerHTML = `
  <div class="host">
    <section class="lobby select-screen" id="lobby">${LIGHTS}${SNOW}
      <header class="select-top">
        <h1 class="logo small"><span>Jingle</span><span>Brawl</span></h1>
        <div class="select-title">
          <p class="choose">CHOOSE YOUR FIGHTER</p>
          <p class="family-tag family-${familyId}">${esc(family.name)}</p>
        </div>
        <div class="select-room">
          <div class="qr mini">${qrSvg}</div>
          <p class="code">Room <b>${code}</b></p>
          <p class="url">${esc(joinUrl.replace(/^https?:\/\//, ""))}</p>
        </div>
      </header>
      <div class="select-body">
        <div class="featured-col left" id="feat-left"></div>
        <div class="select-mid">
          <div class="vs-burst" aria-hidden="true"><span>VS</span></div>
          <div class="char-grid cols-${cols}" id="char-grid">${ROSTER.map((c) => tileHtml(c, { eager: true, scale: 1 })).join("")}</div>
        </div>
        <div class="featured-col right" id="feat-right"></div>
      </div>
      <div class="select-dock">
        <div class="result" id="result"></div>
        <div class="lobby-actions">
          <button class="btn btn-gold big" id="start">Start the Brawl!</button>
          <button class="btn btn-ghost" id="fs">⛶ Full screen</button>
        </div>
        <p class="hint" id="hint">Waiting for brawlers… scan the QR code with a phone camera.</p>
      </div>
    </section>
    <section class="arena hidden" id="arena"><canvas id="cv" width="${W}" height="${H}"></canvas>
      <div class="corner-qr">${qr.createSvgTag({ cellSize: 3, margin: 1, scalable: true })}<span>${code}</span></div>
    </section>
  </div>`;

  const images = { sprites: {}, faces: {}, poses: {}, stage: new Image() };
  images.stage.src = "/img/stage.webp";
  preloadFamily(familyId, images);

  const cv = $("#cv");
  const game = new Game(cv, images, {
    onHit: (pid) => net.send({ t: "to", pid, msg: { t: "buzz" } }),
    onRoundEnd: (win) => { lastWinner = win; setTimeout(() => backToLobby(), 6000); broadcast(); },
  });
  const net = connect(`/ws/${code}?role=host`, onMsg, (ok) => document.body.classList.toggle("offline", !ok));
  window.__game = game; window.__players = players;

  function ensurePlayer(pid) {
    let p = players.get(pid);
    if (!p) {
      p = { pid, name: "", char: null, team: null, online: true, ready: false, slot: assignSlot(slots, pid) };
      players.set(pid, p);
    }
    return p;
  }

  function onMsg(m) {
    const pid = m.pid;
    if (m.t === "welcome") return;
    if (m.t === "hello") { const p = ensurePlayer(pid); p.online = true; renderLobby(); broadcast(); return; }
    if (m.t === "bye") { const p = players.get(pid); if (p) { p.online = false; p.ready = false; game.setInput(pid, {}); renderLobby(); broadcast(); } return; }
    if (m.t === "focus") {
      const p = ensurePlayer(pid);
      p.online = true;
      const name = String(m.name || "").trim().slice(0, 14);
      if (name) p.name = name;
      if (m.char && inFamily(m.char, familyId)) p.char = m.char;
      if (m.ready === false) { p.ready = false; }
      renderLobby(); broadcast();
      return;
    }
    if (m.t === "join") {
      const char = inFamily(m.char, familyId) ? m.char : ROSTER[0].id;
      const team = m.team === 1 ? 1 : 0;
      const name = String(m.name || "").trim().slice(0, 14) || BY_ID[char].name;
      const p = ensurePlayer(pid);
      Object.assign(p, { name, char, team, online: true, ready: true });
      if (phase === "fight") { const f = game.get(pid); if (f && game.phase === "intro") { f.char = char; f.name = name; } }
      renderLobby(); broadcast(); return;
    }
    if (m.t === "leave") { players.delete(pid); slots.delete(pid); renderLobby(); broadcast(); return; }
    if (m.t === "start") { startFight(); return; }
    if (phase !== "fight") return;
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
    const picking = online.filter((p) => !p.ready);
    $("#start").disabled = ready.length === 0;
    $("#hint").textContent = ready.length === 0
      ? (picking.length ? `${picking.length} brawler${picking.length === 1 ? " is" : "s are"} picking a fighter…` : "Waiting for brawlers… scan the QR code with a phone camera.")
      : `${ready.length} ready${picking.length ? `, ${picking.length} still picking` : ""}. Press Start on the TV or any ready phone!`;

    if (lastWinner !== null && game.round > 0) {
      const mvp = game.fighters.filter((f) => !f.dummy).sort((a, b) => b.kos * 100 + b.dmgDealt - (a.kos * 100 + a.dmgDealt))[0];
      $("#result").innerHTML = `<div class="res ${lastWinner >= 0 ? "team-" + lastWinner : ""}">
        ${mvp && mvp.char ? `<img src="/img/win/${mvp.char}.webp" alt="" />` : ""}
        <div><p class="kicker">Round ${game.round}</p><h2>${lastWinner >= 0 ? TEAMS[lastWinner].name + " wins!" : "It's a draw!"}</h2>
        ${mvp ? `<p>⭐ MVP: <b>${esc(mvp.name)}</b> — ${mvp.kos} KO${mvp.kos === 1 ? "" : "s"}, ${Math.round(mvp.dmgDealt)} damage</p>` : ""}</div></div>`;
    }
  }

  function broadcast() {
    const live = phase === "fight" ? game.snapshot() : [];
    net.send({ t: "state", phase, gphase: game.phase, round: game.round, score: game.score, winner: lastWinner, family: familyId,
      players: [...players.values()].map((p) => ({ pid: p.pid, name: p.name, char: p.char, team: p.team, online: p.online, ready: !!p.ready, slot: p.slot })) });
  }
  setInterval(() => { if (phase === "fight") broadcast(); }, 150);
  setInterval(broadcast, 3000);

  function startFight() {
    if (phase === "fight") return;
    const list = readyRoster();
    if (!list.length) return;
    unlockAudio();
    phase = "fight"; lastWinner = null;
    $("#lobby").classList.add("hidden"); $("#arena").classList.remove("hidden");
    game.startRound(list.map((p) => ({ pid: p.pid, name: p.name, char: p.char, team: p.team })));
    broadcast();
  }
  function backToLobby() {
    phase = "lobby"; game.phase = "idle";
    $("#arena").classList.add("hidden"); $("#lobby").classList.remove("hidden");
    renderLobby(); broadcast();
  }
  $("#start").onclick = () => { unlockAudio(); startFight(); };
  $("#fs").onclick = () => { unlockAudio(); document.documentElement.requestFullscreen?.().catch(() => {}); };
  document.addEventListener("click", unlockAudio, { once: true });

  function fit() {
    const s = Math.min(innerWidth / W, innerHeight / H);
    cv.style.width = `${W * s}px`; cv.style.height = `${H * s}px`;
  }
  addEventListener("resize", fit); fit();

  let last = performance.now(), acc = 0;
  function loop(now) {
    acc += Math.min(0.1, (now - last) / 1000); last = now;
    const step = 1 / 60;
    while (acc >= step) { if (phase === "fight") game.step(step); acc -= step; }
    if (phase === "fight") game.render();
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
  renderLobby();
}

// --------------------------------------------------------------------------- phone
const ICON = {
  lp: `<svg viewBox="0 0 64 48"><rect x="4" y="14" width="12" height="22" rx="5" fill="#fff"/><ellipse cx="36" cy="26" rx="20" ry="17" fill="#e8364a" stroke="#6b0715" stroke-width="3"/><ellipse cx="30" cy="10" rx="8" ry="6" fill="#e8364a" stroke="#6b0715" stroke-width="3"/></svg>`,
  lk: `<svg viewBox="0 0 64 48"><path d="M6 12h26q18 2 22 14q8-4 6-14q8 18-12 26H6z" fill="#22a35a" stroke="#063d1d" stroke-width="3"/><rect x="3" y="9" width="10" height="30" rx="4" fill="#e8364a"/><circle cx="60" cy="11" r="5" fill="#ffcf33"/></svg>`,
};
ICON.hp = ICON.lp.replace(/#e8364a/g, "#ff1f3d").replace("<svg", '<svg class="glow"');
ICON.hk = ICON.lk.replace(/#22a35a/g, "#0f8f45").replace("<svg", '<svg class="glow"');

async function phone(code) {
  document.body.className = "page-phone";
  const store = (k, v) => (v === undefined ? localStorage.getItem(`jb.${k}`) : localStorage.setItem(`jb.${k}`, v));
  let pid = store("pid"); if (!pid) { pid = Math.random().toString(36).slice(2, 10); store("pid", pid); }
  const me = { name: store("name") || "", char: store("char") || null, team: store("team") === null || store("team") === "" ? null : Number(store("team")) };
  let state = null, view = "pick", joined = false;

  app.innerHTML = `${SNOW}<main class="phone-pick"><h1 class="logo tiny"><span>Jingle</span><span>Brawl</span></h1><p class="room">Opening room <b>${code}</b>…</p></main>`;
  const familyId = await loadFamily(code);
  if (!familyId) {
    app.innerHTML = `${SNOW}<main class="phone-pick"><h1 class="logo tiny"><span>Jingle</span><span>Brawl</span></h1>
      <p class="room">This room isn't tied to a family.</p>
      <p style="text-align:center;font-weight:800">Ask the host to open their family lobby again, then rescan the QR.</p>
      <p style="text-align:center"><a class="btn btn-gold" href="/">← Home</a></p></main>`;
    return;
  }
  const family = FAMILIES[familyId];
  const ROSTER = rosterFor(familyId);
  window.__family = familyId;
  window.__roster = ROSTER;
  if (me.char && !inFamily(me.char, familyId)) { me.char = null; me.team = null; }

  const net = connect(`/ws/${code}?role=player&pid=${pid}`, onMsg, (ok) => { document.body.classList.toggle("offline", !ok); if (ok && joined) sendJoin(); });

  function onMsg(m) {
    if (m.t === "state") { state = m; if (view === "pad") updatePad(); if (view === "team") renderTeam(); }
    else if (m.t === "buzz") { try { navigator.vibrate && navigator.vibrate(40); } catch {} const el = $(".pad"); if (el) { el.classList.remove("ouch"); void el.offsetWidth; el.classList.add("ouch"); } }
    else if (m.t === "hostgone") { const s = $("#status"); if (s) s.textContent = "TV disconnected — waiting for it to come back…"; }
  }
  function sendJoin() { net.send({ t: "join", name: me.name, char: me.char, team: me.team }); joined = true; }
  function sendFocus(ready = false) { net.send({ t: "focus", name: me.name, char: me.char, ready }); }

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
    <div class="phone-feat-meta"><b>${esc(c.name)}</b><span>✨ ${esc(c.special)}</span></div>`;
    startActionCycle(box, charId, 2);
  }

  function renderPick() {
    view = "pick";
    joined = false;
    sendFocus(false);
    app.innerHTML = `${SNOW}<main class="phone-pick">
      <h1 class="logo tiny"><span>Jingle</span><span>Brawl</span></h1>
      <p class="room"><span class="family-tag family-${familyId}">${esc(family.name)}</span> · Room <b>${code}</b></p>
      <label class="name"><span>Your name (optional)</span><input id="name" maxlength="14" value="${esc(me.name)}" placeholder="e.g. Grandma Sue" /></label>
      <div class="phone-feat ${me.char ? "" : "empty"}" id="phone-feat"></div>
      <h2>Pick your fighter</h2>
      <div class="pick-grid">${ROSTER.map((c) => tileHtml(c, { eager: false, scale: 1, extraClass: `pick${me.char === c.id ? " sel" : ""}` })).join("")}</div>
      <div class="pick-bar">
        <button class="btn btn-gold big" id="choose" ${me.char ? "" : "disabled"}>${me.char ? `Choose ${esc(BY_ID[me.char].name)}` : "Tap a fighter"}</button>
      </div>
    </main>`;
    wireLazyTiles(app);
    if (me.char) paintPhoneFeat(app, me.char);
    $("#name").oninput = (e) => { me.name = e.target.value; store("name", me.name); if (me.char) sendFocus(false); };
    app.querySelectorAll(".pick").forEach((b) => (b.onclick = () => {
      me.char = b.dataset.id;
      store("char", me.char);
      app.querySelectorAll(".pick").forEach((x) => x.classList.toggle("sel", x === b));
      const btn = $("#choose");
      btn.disabled = false;
      btn.textContent = `Choose ${BY_ID[me.char].name}`;
      paintPhoneFeat(app, me.char);
      sendFocus(false);
    }));
    $("#choose").onclick = () => { if (me.char) renderTeam(); };
  }

  function renderTeam() {
    view = "team";
    const counts = [0, 1].map((t) => (state?.players || []).filter((p) => p.team === t && p.pid !== pid).length);
    const c = BY_ID[me.char];
    app.innerHTML = `${SNOW}<main class="phone-team">
      <div class="phone-feat" id="phone-feat"></div>
      <h2>${esc(me.name || c.name)} as ${esc(c.name)}</h2>
      <p class="spname">Special: <b>${esc(c.special)}</b></p><p class="spdesc">${esc(c.desc)}</p>
      <h2>Choose your team</h2>
      <div class="team-pick">${TEAMS.map((t) => `<button class="tbtn team-${t.id}" data-t="${t.id}"><b>${t.name}</b><small>${counts[t.id]} player${counts[t.id] === 1 ? "" : "s"}</small></button>`).join("")}</div>
      <button class="btn btn-ghost" id="back">← Different fighter</button>
    </main>`;
    paintPhoneFeat(app, me.char);
    app.querySelectorAll(".tbtn").forEach((b) => (b.onclick = () => { me.team = Number(b.dataset.t); store("team", me.team); sendJoin(); renderPad(); }));
    $("#back").onclick = renderPick;
  }

  function renderPad() {
    view = "pad"; wakeLock();
    const c = BY_ID[me.char]; const t = TEAMS[me.team];
    app.innerHTML = `<main class="pad team-${me.team}">
      <header class="pad-top">
        <img src="${face(c.id)}" alt="" />
        <div class="who"><b>${esc(me.name || c.name)}</b><span>${t.name}</span>
          <div class="bars"><i class="hp"><em id="hp" style="width:100%"></em></i><i class="mt"><em id="mt" style="width:30%"></em></i></div></div>
        <button class="btn btn-ghost sm" id="change">Change</button>
      </header>
      <div class="status" id="status">Connecting…</div>
      <button class="btn btn-gold big start hidden" id="startBtn">▶ Start the Brawl!</button>
      <div class="controls">
        <div class="dpad">
          <button class="k left" data-k="l" aria-label="Left">◀</button>
          <button class="k up" data-j="1" aria-label="Jump">▲</button>
          <button class="k right" data-k="r" aria-label="Right">▶</button>
        </div>
        <button class="special" id="sp" data-a="sp"><span class="fill" id="spfill"></span><b>SPECIAL</b><small>${esc(c.special)}</small></button>
        <div class="atk">
          ${["lp", "hp", "lk", "hk"].map((a) => `<button class="a a-${a}" data-a="${a}">${ICON[a]}<b>${MOVES[a].label}</b></button>`).join("")}
        </div>
      </div>
    </main>`;
    const keys = { l: false, r: false };
    const sendKeys = () => net.send({ t: "in", l: keys.l, r: keys.r });
    const press = (el, down) => {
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
    });
    $("#change").onclick = () => { keys.l = keys.r = false; sendKeys(); me.team = null; store("team", ""); joined = false; sendFocus(false); renderPick(); };
    $("#startBtn").onclick = () => net.send({ t: "start" });
    updatePad();
  }

  function updatePad() {
    const s = $("#status"); if (!s) return;
    const startBtn = $("#startBtn");
    if (!state) { s.textContent = "Waiting for the TV…"; return; }
    const meLive = (state.live || []).find((p) => p.pid === pid);
    const readyN = (state.players || []).filter((p) => p.online && (p.ready || p.team === 0 || p.team === 1)).length;
    if (state.phase === "lobby") {
      startBtn.classList.remove("hidden");
      s.textContent = state.winner !== null && state.winner !== undefined && state.round > 0
        ? (state.winner < 0 ? "Draw! Ready for another round?" : `${TEAMS[state.winner].name} won round ${state.round}! Again?`)
        : `${readyN} brawler${readyN === 1 ? "" : "s"} ready. Start when everyone's in!`;
    } else {
      startBtn.classList.add("hidden");
      if (!meLive) s.textContent = "You'll jump in next round! Cheer them on 🎉";
      else if (meLive.ko) s.textContent = "K.O.! Cheer for your team! ❄️";
      else if (state.gphase === "intro") s.textContent = "Get ready…";
      else if (state.gphase === "over") s.textContent = state.winner < 0 ? "Draw!" : state.winner === me.team ? "YOUR TEAM WINS! 🎄" : "So close! Next round!";
      else s.textContent = "FIGHT!";
    }
    if (meLive) {
      $("#hp").style.width = `${meLive.hp}%`;
      $("#mt").style.width = `${meLive.meter}%`;
      $("#spfill").style.height = `${meLive.meter}%`;
      $("#sp").classList.toggle("ready", meLive.meter >= 100);
    }
  }

  if (me.char && inFamily(me.char, familyId) && (me.team === 0 || me.team === 1) && store("room") === code) { sendJoin(); renderPad(); }
  else renderPick();
  store("room", code);
}

// --------------------------------------------------------------------------- router
const path = location.pathname;
let m;
if ((m = path.match(/^\/host\/([A-Za-z]{4})\/?$/))) host(m[1].toUpperCase());
else if ((m = path.match(/^\/join\/([A-Za-z]{4})\/?$/))) phone(m[1].toUpperCase());
else landing();
