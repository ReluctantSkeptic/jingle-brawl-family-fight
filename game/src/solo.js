import { directionInput } from "./directionInput.js";

const FIGHTERS = [['esther','Esther'],['slavic','Slavic'],['ares','Ares']];
const fighterName = (id) => FIGHTERS.find(([key])=>key===id)[1];
const opponentFor = (id) => id==='slavic' ? 'esther' : 'slavic';
const KEYS = {ArrowLeft:'l',ArrowRight:'r',ArrowUp:'jump',' ':'jump',a:'lp',s:'hp',z:'lk',x:'hk',c:'sp'};
const ROUND_STEP = 1 / 60;
const attacks = new Set(['lp','hp','lk','hk','sp']);
const release = (game) => game?.releaseInput('human');

export async function mountSolo({ Game, loadFighter, unlockAudio = () => {} }) {
  const root = document.getElementById('app');
  document.body.className = 'page-solo';
  let styleAttempt = 0;
  for (;;) {
    const stylesheet = document.createElement('link');
    stylesheet.rel = 'stylesheet';
    const attempt = styleAttempt++;
    stylesheet.href = '/solo.css' + (attempt ? '?retry=' + attempt : '');
    const ready = new Promise(resolve => {
      let timer;
      function finish(ok) { clearTimeout(timer); resolve(ok); }
      stylesheet.onload = () => finish(true);
      stylesheet.onerror = () => finish(false);
      timer = setTimeout(() => finish(false), 8000);
    });
    document.head.append(stylesheet);
    if (await ready) break;
    stylesheet.remove();
    root.innerHTML = '<main style="padding:1rem"><p>Could not load the 1P screen.</p><button type="button">Retry</button> <a href="/">Home</a></main>';
    await new Promise(resolve => root.querySelector('button').addEventListener('click', resolve, {once:true}));
    root.replaceChildren();
  }
  root.innerHTML = `<main class="solo-shell">
    <header class="solo-header">
      <a href="/" aria-label="Back to Jingle Brawl"><i aria-hidden="true"></i> Home</a>
      <h1><span>Jingle Brawl</span><span class="solo-mode">1P Demo</span></h1><span></span>
    </header>
    <div class="solo-stage">
      <div class="solo-hud" role="group" aria-label="Round status" hidden>
        <div class="solo-vital" data-vital="human"><b></b><meter min="0" max="100" value="100" aria-label="Your health"></meter></div>
        <span class="solo-clock" aria-label="Round timer">99</span>
        <div class="solo-vital" data-vital="cpu"><b></b><meter min="0" max="100" value="100" aria-label="CPU health"></meter></div>
      </div>
      <canvas width="1920" height="1080" aria-label="Jingle Brawl arena"></canvas>
      <div class="solo-matchup" role="group" aria-label="Matchup" hidden>
        <div class="solo-contender" data-side="player"><i aria-hidden="true"></i><b></b></div>
        <span class="solo-versus">VS</span>
        <div class="solo-contender" data-side="cpu"><i aria-hidden="true"></i><b></b></div>
      </div>
    </div>
    <section class="solo-card" aria-labelledby="solo-state">
      <h2 id="solo-state"><span>Select fighter</span></h2>
      <fieldset class="solo-roster" aria-label="Fighter">
        ${FIGHTERS.map(([id,name],i)=>`<label><input type="radio" name="solo-fighter" value="${id}" ${i===0?'checked':''}><span class="solo-portrait"><img src="/img/solo/${id}.webp" alt="" width="240" height="300" draggable="false"><b>${name}</b></span></label>`).join('')}
      </fieldset>
      <button type="button" data-start>Start round<i aria-hidden="true"></i></button>
      <p class="solo-msg" role="status"></p>
    </section>
    <div class="solo-meter" aria-hidden="true"><span>Special</span><meter min="0" max="100" value="0"></meter></div>
    <div class="solo-pad" aria-label="Game controls">
      <div class="solo-direction"><button data-control="l" aria-label="Move left"><i aria-hidden="true"></i></button><button data-control="jump"><i aria-hidden="true"></i><span>Jump</span></button><button data-control="r" aria-label="Move right"><i aria-hidden="true"></i></button></div>
      <div class="solo-attack"><button data-control="lp">Jab</button><button data-control="hp" aria-label="Heavy punch">Heavy<br>punch</button><button data-control="lk">Kick</button><button data-control="hk" aria-label="Heavy kick">Heavy<br>kick</button><button data-control="sp">Special</button></div>
    </div>
    <p class="solo-hint">Hold to move. Tap to jump or attack.</p>
  </main>`;
  const $ = (s) => root.querySelector(s);
  const canvas = $('canvas'), card = $('.solo-card'), state = $('#solo-state'), start = $('[data-start]');
  const select = $('fieldset'), message = $('.solo-msg'), meter = $('.solo-meter meter'), special = $('[data-control=sp]');
  const hud=$('.solo-hud'), clock=$('.solo-clock'), shell=$('.solo-shell');
  const vitals=['human','cpu'].map(pid=>{
    const row=$(`[data-vital=${pid}]`);
    return {pid, name:row.querySelector('b'), health:row.querySelector('meter')};
  });
  // Solo presents real fighter names and health at phone scale. Multiplayer retains the base HUD.
  class SoloGame extends Game {
    drawHud() {}
    drawTag() {}
    drawResult() {}
  }
  function syncHud() {
    const remaining=String(Math.max(0,Math.ceil(game.timer)));
    if (clock.textContent!==remaining) clock.textContent=remaining;
    for (const {pid,health} of vitals) {
      const fighter=game.get(pid);
      const hp=fighter?.maxHp>0 ? Math.round(100*fighter.hp/fighter.maxHp) : 0;
      if (health.value!==hp) health.value=hp;
    }
  }
  const matchup=$('.solo-matchup');
  const selected=()=>$('input[name=solo-fighter]:checked').value;
  const strips=Object.fromEntries(FIGHTERS.map(([id])=>{
    const sprite=new Image(); sprite.src=`/img/solo/${id}-idle.webp`; return [id,sprite];
  }));
  function showMatchup() {
    const id=selected(), cpu=opponentFor(id);
    for (const [side, fighter] of [['player',id],['cpu',cpu]]) {
      const figure=$(`[data-side=${side}]`);
      figure.querySelector('i').style.backgroundImage=`url("${strips[fighter].src}")`;
      figure.querySelector('b').textContent=fighterName(fighter);
    }
    matchup.hidden=false;
    hud.hidden=true;
    shell.classList.add('has-matchup');
    canvas.style.visibility='hidden';
  }
  select.addEventListener('change',showMatchup);
  showMatchup();
  const arrows = directionInput(input => game?.setInput("human", input));
  let stageImage, stageAttempt = 0;
  async function loadStage() {
    if (stageImage) return stageImage;
    const image = new Image();
    const attempt = stageAttempt++;
    image.src = '/img/stage.webp' + (attempt ? '?retry=' + attempt : '');
    await image.decode();
    stageImage = image;
    return image;
  }
  const art = { sprites:{}, poses:{}, faces:{}, stage:null };
  let game, previous, aiWait = 0, aiStep = 0, version = 0, alive = true, raf = 0, accumulator = 0;
  let running = false;
  let stagedBackdrop = loadStage().catch(() => null);
  const buttons = [...root.querySelectorAll('[data-control]')];
  function setRunning(value) {
    running=value;
    shell.classList.toggle('is-fighting',value);
    for (const button of buttons) button.disabled=!value || button===special;
  }
  setRunning(false);
  const moves = ['lp','lk','hp','hk','lk'];
  function clearControls() {
    arrows.clear(); release(game);
    root.querySelectorAll('.solo-pad .pressed').forEach(b=>b.classList.remove('pressed'));
  }
  function action(move) {
    if (game?.phase !== 'fight') return;
    if (move === 'jump') game.jump('human');
    else if (attacks.has(move)) game.attack('human',move);
  }
  for (const button of root.querySelectorAll('[data-control]')) {
    const move = button.dataset.control;
    const stop = (ev) => {
      if (move === 'l' || move === 'r') arrows.release(`pointer:${ev.pointerId}`);
      button.classList.toggle('pressed', (move === 'l' || move === 'r') && arrows.has(move));
    };
    button.addEventListener('pointerdown',(ev)=>{
      if (ev.button !== 0 || !running) return;
      ev.preventDefault(); button.setPointerCapture(ev.pointerId); button.classList.add('pressed');
      if (move === 'l' || move === 'r') arrows.press(`pointer:${ev.pointerId}`,move);
      else action(move);
    });
    for (const e of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(e,stop);
    button.addEventListener('click',(ev)=>{if (ev.detail===0) action(move);});
  }
  function key(ev) {
    const move = KEYS[ev.key.toLowerCase()] || KEYS[ev.key];
    if (!move) return;
    const direction = move==='l' || move==='r';
    const source = 'key:' + (ev.code || ev.key);
    // A focus change must not orphan a held arrow. Releasing an unowned
    // source is a no-op and never disturbs simultaneous touch movement.
    if (ev.type==='keyup' && direction) { arrows.release(source); return; }
    if (!running || /^(INPUT|BUTTON)$/.test(ev.target?.tagName)) return;
    ev.preventDefault();
    if (ev.type !== 'keydown' || ev.repeat) return;
    if (direction) arrows.press(source,move);
    else action(move);
  }
  window.addEventListener('keydown',key);
  window.addEventListener('keyup',key);
  window.addEventListener('blur',clearControls);
  function visibility() {if (document.hidden) {clearControls();game?.releaseInput('cpu');} previous = undefined; accumulator = 0;}
  document.addEventListener('visibilitychange',visibility);
  window.addEventListener('pagehide',(event)=>{
    clearControls(); previous = undefined; accumulator = 0;
    if (!event.persisted) {alive = false; version++;cancelAnimationFrame(raf);}
  });
  function opponent(dt) {
    if (game.phase !== 'fight') return;
    const p = game.get('human'), cpu = game.get('cpu');
    if (!p || !cpu || p.ko || cpu.ko) return;
    const dx = p.x - cpu.x;
    const go = Math.abs(dx)>156 && !cpu.atk && cpu.stun<=0;
    game.setInput('cpu',{l:go && dx<0,r:go && dx>0});
    aiWait -= dt;
    if (go || aiWait>0 || cpu.atk || cpu.stun>0) return;
    game.releaseInput('cpu');
    game.aim(cpu,Math.sign(dx)||cpu.face);
    game.attack('cpu',moves[aiStep++ % moves.length]);
    aiWait = .85;
  }
  function frame(now) {
    if (!alive) return;
    const dt = previous===undefined || document.hidden ? 0 : Math.min(.1,(now-previous)/1000);
    previous=now;
    if (game && !document.hidden && !shell.classList.contains('has-matchup')) {
      accumulator += dt;
      while (accumulator >= ROUND_STEP) {
        opponent(ROUND_STEP);
        game.step(ROUND_STEP);
        accumulator -= ROUND_STEP;
      }
      game.render();
      if (!hud.hidden) syncHud();
      const current=Math.round(game.get('human')?.meter || 0);
      if (meter.value!==current) meter.value=current;
      const lockSpecial=!running || current<100;
      if (special.disabled !== lockSpecial) special.disabled=lockSpecial;
    }
    raf=requestAnimationFrame(frame);
  }
  raf=requestAnimationFrame(frame);
  start.addEventListener('click',async (event)=>{
    const stagedVersion=++version;
    unlockAudio(event);
    start.disabled=true; select.disabled=true; message.textContent='Loading fighters…';
    const id=selected(), cpu=opponentFor(id);
    try {
      const backdrop = stagedBackdrop ?? loadStage();
      stagedBackdrop = null;
      const [,,stage] = await Promise.all([loadFighter(id,art),loadFighter(cpu,art),backdrop]);
      if (!stage) throw new Error("Backdrop not loaded");
      art.stage = stage;
      if (!alive || version!==stagedVersion) return;
      clearControls();
      aiStep=0; aiWait=.45; accumulator=0; previous=undefined;
      game=new SoloGame(canvas,art,{onRoundEnd:(winner)=>{
        setRunning(false); clearControls(); game.releaseInput('cpu');
        state.textContent=winner<0?'Draw':winner===0?'You win!':'CPU wins';
        message.textContent=''; start.textContent='Play again';
        card.hidden=false; start.focus({preventScroll:true});
      }});
      game.startRound([{pid:'human',char:id,name:fighterName(id),team:0},
        {pid:'cpu',char:cpu,name:'CPU',team:1}]);
      vitals[0].name.textContent=fighterName(id);
      vitals[1].name.textContent=`${fighterName(cpu)} · CPU`;
      syncHud();
      setRunning(true);
      shell.classList.remove('has-matchup');
      hud.hidden=false;
      matchup.hidden=true;
      canvas.style.visibility='';
      card.hidden=true; message.textContent='';
      start.blur();
    } catch {
      if (alive && version===stagedVersion) message.textContent='Could not load the arena. Tap to retry.';
    } finally {
      if (alive && version===stagedVersion) {start.disabled=false;select.disabled=false;}
    }
  });
}
