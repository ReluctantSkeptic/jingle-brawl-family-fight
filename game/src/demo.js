import { Game,W,H } from "./game.js";
import { STAGES, DEFAULT_STAGE } from "./stages.js";
import { createPairQueue } from "./demoQueue.js";
import { ArcadeHud } from "./arcadeHud.js";
import { portraitUrl } from "./hatch.js";
import { boardScale } from "./pixelkit.js";
import { PadTracker, BTN } from "./gamepad.js";

// The demo uses the same clean single ArcadeHud as Tournament and Arcade: no legacy canvas HUD,
// no overhead name/life/attack-letter tags over the fighters, and no legacy ROUND/VERSUS/result banners.
export class DemoGame extends Game {
  hurt(...a) { const r = super.hurt(...a); this.pops = this.pops.filter((p) => p.text !== "K.O.!"); return r; }
  drawHud() {}
  drawTag() {}
  drawResult() {}
  drawCombos() {}
  drawBanner() {}
  drawVersus() {}
}

const motion=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
const STEP=1/60;
const pick=a=>a[Math.floor(Math.random()*a.length)];
// One queue per roster for the page lifetime: the title attract mounts a fresh demo each time, so the order has to outlive it.
const queues=new Map();
const queueFor=(ids)=>{const k=ids.join("|");if(!queues.has(k))queues.set(k,createPairQueue(ids));return queues.get(k);};
window.__demoSeq=window.__demoSeq||[];

// background:true mounts the same muted CPU-vs-CPU demo as a passive layer behind the Main Menu:
// no HUD, no Exit button, no input/focus/wake-lock handling, and it lives inside the 960x540 board.
export function mountDemo({parent, roster, loadFighter, onExit, background=false}) {
  const view=document.createElement("section");
  view.className=background?"jb-bgdemo":"arena attract";
  if(background) view.setAttribute("aria-hidden","true"); else view.setAttribute("aria-label","Automatic fight demo");
  view.innerHTML='<canvas width="'+W+'" height="'+H+'"></canvas>'+(background?'':'<canvas class="attract-hud" aria-hidden="true"></canvas><button type="button" class="btn btn-gold attract-exit">← Exit Demo</button>');
  const [canvas,hudCv,exit]=view.children;
  const hud=background?{hideStars:true,pair:[],reset(){},setFighters(){},combo(){},callout(){},resize(){},draw(){}}:new ArcadeHud(hudCv);
  hud.hideStars=true; // demo fights are single exhibitions: no round pips
  hud.pair=["demo-a","demo-b"];
  parent.append(view);
  if(!background) exit.focus();
  const art={sprites:{},faces:{},stage:null};
  const game=new DemoGame(canvas,art,{demo:true,renderScale:background?0.25:0.5,onCombo:(pid,n)=>{const side=game.fighters.findIndex(f=>f.pid===pid);if(side>=0)hud.combo(side,n);}});
  if(background) game.lighting.quality="low";
  game.reduceStageMotion=motion;
  let stopped=false, raf, previous, lastDraw=0, lag=0, sceneClock=0, endAt=0, stagePrev=STAGES.find((_,i)=>i!==DEFAULT_STAGE), lastPair="", tieSide=0;
  let loadTimeout=0, wake=null;
  let bots=[];
  const village=new Image();village.src=STAGES[0].url;
  let villageReady=village.decode().catch(()=>{});
  let pool=roster.filter(c=>c.art!=="placeholder");
  if(pool.length<2) pool=roster;
  const nextPair=queueFor(pool.map(c=>c.id).sort());
  const setView=(v)=>view.dataset.phase=v;
  function resize() {
    if(background)return; // CSS stretches the canvas over the board
    const s=Math.min(innerWidth/W,innerHeight/H);
    canvas.style.width=W*s+"px";canvas.style.height=H*s+"px";
    hud.resize(boardScale.k);
    // The HUD is a 960x540 board; stretch it over the 1920x1080 demo canvas.
    hudCv.style.width=W*s+"px";hudCv.style.height=H*s+"px";
  }
  addEventListener("resize",resize);resize();
  if(!background) Promise.resolve(navigator.wakeLock?.request("screen")).then(w=>{
    if(stopped) w?.release(); else wake=w;
  }).catch(()=>{});
  function finish() {
    if(stopped)return;
    stopped=true;cancelAnimationFrame(raf);clearTimeout(loadTimeout);
    removeEventListener("resize",resize);removeEventListener("pagehide",finish);removeEventListener("keydown",onKey);
    wake?.release().catch(()=>{});
    view.remove();onExit?.();
  }
  if(exit) exit.onclick=finish;
  // Exit from keyboard or gamepad on the direct /demo page and the lobby demo (the title attract
  // overlay handles its own input in home.js and hides the Exit button, so leave that path alone).
  const ownExit=()=>!view.closest(".ts-attract");
  function onKey(e) {
    if(!ownExit()||e.repeat)return;
    if(["Escape","Backspace","Enter"," ","b","B"].includes(e.key)){e.preventDefault();finish();}
  }
  if(!background) addEventListener("keydown",onKey);
  const pads=new PadTracker();
  // Seed with the current pad state so a button still held from opening the demo doesn't exit it at once.
  try{pads.poll(navigator.getGamepads?Array.from(navigator.getGamepads()):[],0);}catch{}
  function padLoop(now) {
    if(stopped)return;
    if(ownExit()) {
      let list=[];try{list=navigator.getGamepads?Array.from(navigator.getGamepads()):[];}catch{}
      for(const e of pads.poll(list,now/1000)) if(e.type==="down"&&[BTN.A,BTN.B,BTN.START,BTN.BACK].includes(e.button)){finish();return;}
    }
    requestAnimationFrame(padLoop);
  }
  if(!background) requestAnimationFrame(padLoop);
  addEventListener("pagehide",finish,{once:true});
  async function next() {
    setView("loading");
    let a,b,key;
    const [ia,ib]=nextPair();a=pool.find(c=>c.id===ia);b=pool.find(c=>c.id===ib);key=[a.id,b.id].sort().join("-");
    window.__demoSeq.push(a.id,b.id);
    let stage=pick(STAGES.filter(s=>s!==stagePrev&&(s.native||s===STAGES[0])));stagePrev=stage;lastPair=key;
    const stageReady=stage.native ? game.houseBackdrop.prepare().ready : villageReady;
    await Promise.race([Promise.allSettled([loadFighter(a.id,art),loadFighter(b.id,art),stageReady,villageReady]),
      new Promise(resolve=>{loadTimeout=setTimeout(resolve,1800);})]);
    clearTimeout(loadTimeout);
    if(stopped)return;
    if(stage.native&&!game.houseBackdrop.load?.decoded)stage=STAGES[0];
    art.stage=village;game.stageId=stage.id;game.stagePicked=true;game.stageClockStart=game.time;game.round=0;game.score=[0,0];
    game.startRound([{pid:"demo-a",char:a.id,name:a.name,team:0},{pid:"demo-b",char:b.id,name:b.name,team:1}]);
    hud.reset();hud.setFighters(a,b,portraitUrl);lastPhase="";
    sceneClock=0;endAt=0;tieSide=pick([0,1]);lag=0;previous=undefined;
    bots=[{mode:0,t:0.4,special:3.1,style:pick([0,1,2])},{mode:0,t:0.6,special:5.6,style:pick([0,1,2])}];
    view.dataset.stage=stage.id;view.dataset.pair=key;setView("intro");
    raf=requestAnimationFrame(paint);
  }
  function act(f,other,i) {
    const bot=bots[i], dx=other.x-f.x, side=Math.sign(dx)||f.face;
    if(f.ko||f.mode||f.stun>0||f.atk||f.cast)return;
    const distance=Math.abs(dx);
    if(sceneClock>=bot.special) {
      f.meter=100;game.aim(f,side);game.releaseInput(f.pid);
      game.attack(f.pid,"sp",side);bot.special=sceneClock+8.6;bot.t=sceneClock+1.2;return;
    }
    if(distance>112) { game.setInput(f.pid,{l:side<0,r:side>0});return; }
    game.releaseInput(f.pid);
    if(sceneClock<bot.t)return;
    bot.t=sceneClock+.2+Math.random()*.4;
    if (bot.style===2 && Math.random()<.22 && sceneClock<9.8) game.jump(f.pid);
    game.attack(f.pid,pick(bot.style===0?["lp","lk","hp"]:["hp","hk","lp","lk"]),side);
  }
  let lastPhase="";
  function syncCalls() {
    const ph=game.phase;
    if(ph===lastPhase)return;
    if(ph==="fight")hud.callout("fight",{text:"Fight!",ms:900});
    else if(ph==="over") {
      if(game.finishReason==="time")hud.callout("time",{text:"Time Over",ms:1500});
      else hud.callout(game.winner<0?"dko":"ko",{text:"K.O.",ms:1600});
    }
    lastPhase=ph;
  }
  function frame() {
    sceneClock+=STEP;
    // Decide an exact tie by first randomly assigned initiative only in the
    // exhibition; normal human rounds keep their unmodified draw rules.
    if(game.phase==="fight") {
      act(game.fighters[0],game.fighters[1],0);
      act(game.fighters[1],game.fighters[0],1);
      if(sceneClock>=14.0) {
        const hp=game.fighters.map(f=>f.hp);
        game.endRound(hp[0]===hp[1]?tieSide:Number(hp[1]>hp[0]),"time");
      }
    }
    game.step(STEP);
    syncCalls();
    if(game.phase==="over"&&!endAt) {
      if(game.winner<0) {game.winner=tieSide;game.score[tieSide]=1;}
      endAt=Math.max(background?15.6:16.8,sceneClock+(background?2.4:3.5));
      view.dataset.winner=game.fighters[game.winner].char;
      setView("over");
    } else if(game.phase==="fight")setView("fight");
  }
  function paint(now) {
    if(stopped)return;
    if(previous!==undefined)lag+=Math.min(.12,(now-previous)/1000);
    previous=now;
    while(lag>=STEP){frame();lag-=STEP;}
    if(!background || !lastDraw || now - lastDraw >= 32) {
      lastDraw = now;
      game.render();
      hud.draw(game,STEP);
    }
    if(endAt&&sceneClock>=endAt){delete view.dataset.winner;next();}
    else raf=requestAnimationFrame(paint);
  }
  next();
  return finish;
}
