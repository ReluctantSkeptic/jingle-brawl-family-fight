// Lossless editable Holiday House layers. Original pixel colors are registered
// offline into separately articulated objects; the entire scene is never warped.
export const STAGES = [
  { id: "village", label: "Winter Backyard", url: "/img/stages/winter-backyard.webp", pixel: true,
    // Winter Backyard level geometry (world px, 1920x1080, art locked at pan 0): the low concrete planter wall on the right.
    // face = its solid left side where the front-bottom edge meets the floor line; the standable snowy top runs x0..x1 and
    // follows the cap drawn in perspective (top0 at x0 down to top1 at slopeEnd, then flat). One-way: jump up through it.
    geometry: { wall: { face: 1726, x0: 1362, x1: 1920, slopeEnd: 1750, top0: 742, top1: 872 } } },
  { id: "holiday-house", label: "Holiday House", native: true, url: "/img/stages/holiday-house.hpx" },
  // Fireside Den: the family's living room as a chunky pixel stage. The url is the still composite (lobby preview and
  // first-frame fallback); the game draws the live parallax layers from /img/stages/fireside-v2.webp (src/firesideStage.js).
  { id: "fireside", label: "Fireside Den", url: "/img/stages/fireside-v2-still.webp", pixel: true, indoor: true },
];
// The Holiday House is the default arena; the village stays the decode fallback (STAGES[0]).
export const DEFAULT_STAGE = STAGES.findIndex(s => s.id === "holiday-house");
export const HOUSE_W = 1376, HOUSE_H = 768;
const HZ=6, PERIOD=24, TAU=Math.PI*2, LIMIT=7;
const mod=(x,n)=>((x%n)+n)%n;
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>{const u=clamp(x,0,1);return u*u*(3-2*u);};

function surface(w,h=w) {
  const image=document.createElement("canvas");
  image.width=w;image.height=h;
  const c=image.getContext("2d");
  c.imageSmoothingEnabled=false;
  return [image,c];
}

function unpack(data) {
  const b=new Uint8Array(data);
  const magic=String.fromCharCode(...b.subarray(0,4));
  if(magic!=="HPX1" || b.length<8) throw new Error("Invalid Holiday House pack");
  const n=new DataView(data).getUint32(4,true), start=8+n;
  if(start>b.length||n>800000) throw new Error("Invalid Holiday House header");
  const spec=JSON.parse(new TextDecoder().decode(b.subarray(8,start)));
  const {width:w,height:h}=spec, size=w*h*3;
  if(w!==HOUSE_W||h!==HOUSE_H||start+size>b.length) throw new Error("Invalid Holiday House canvas");
  const [back,backC]=surface(w,h), im=backC.createImageData(w,h);
  for(let i=0,j=start;i<im.data.length;i+=4,j+=3) {
    im.data[i]=b[j];im.data[i+1]=b[j+1];im.data[i+2]=b[j+2];im.data[i+3]=255;
  }
  backC.putImageData(im,0,0);
  let next=size;
  const parts=spec.parts.map((p,i)=>{
    const [x,y,pw,ph]=p.rect, [rx,ry]=p.root, len=pw*ph*4;
    if(x<0||y<0||pw<1||ph<1||x+pw>w||y+ph>h||p.offset!==next||start+next+len>b.length)
      throw new Error("Invalid Holiday House object rectangle");
    next+=len;
    const raw=new Uint8ClampedArray(b.slice(start+p.offset,start+p.offset+len).buffer);
    const [sprite,spriteC]=surface(pw,ph), [moving,movingC]=surface(pw,ph);
    spriteC.putImageData(new ImageData(raw,pw,ph),0,0);
    const scratch=movingC.createImageData(pw,ph);
    const tent=rx-x, root=ry-y, trunk=new Float32Array(ph), sides=new Float32Array(pw), phase=i*.83+1;
    for(let y0=0;y0<ph;y0++) trunk[y0]=Math.pow(clamp((root-y0)/Math.max(1,root-7),0,1),1.55);
    for(let x0=0;x0<pw;x0++) {
      const a=x0-tent;
      sides[x0]=Math.sign(a)*Math.pow(clamp(Math.abs(a)/Math.max(a<0?tent:pw-tent,1),0,1),1.57);
    }
    return {...p,x,y,pw,ph,rx,ry,sprite,moving,movingC,scratch,
      out:new Uint32Array(scratch.data.buffer),in:new Uint32Array(raw.buffer),trunk,sides,phase,
      arm:p.name==="santa-raised-arm",rear:p.name.startsWith("pine")};
  });
  if(start+next!==b.length||!Array.isArray(spec.lights)) throw new Error("Unexpected Holiday House data");
  return {back,parts,lightRig:makeLightRig(spec.lights,parts,w,h,spec.lightProfiles)};
}

// Pose a separately cut tree sprite on its root. The trunk and two bough fans
// each have their own motion curve; integer, inverse sampling keeps hard pixels
// and avoids holes along the branches. No surroundings enter the sprite.
function poseTree(p,t,amount) {
  const {pw,ph,trunk,sides,phase,out}=p;
  const bend=(p.rear?4.3:5.2)*Math.sin(t*(TAU/6)+phase)*amount;
  const left=2.2*Math.sin(t*(TAU/3)-phase*.9)*amount;
  const right=2.0*Math.sin(t*(TAU/4)+phase*1.3)*amount;
  for(let y=0;y<ph;y++) {
    const d=trunk[y],row=y*pw;
    if(d===0) {out.set(p.in.subarray(row,row+pw),row);continue;}
    for(let x=0;x<pw;x++) {
      const a=sides[x], shift=Math.round(clamp((bend+(a<0?left:right)*a)*d,-LIMIT,LIMIT));
      const sx=x-shift;
      out[row+x]=sx>=0&&sx<pw?p.in[row+sx]:0;
    }
  }
  p.movingC.putImageData(p.scratch,0,0);
}

function poseArm(p,t,amount) {
  // The small hand rotates around its sleeve, not a rectangular patch of yard.
  const rotation=Math.sin(t*TAU/3+.2)*.20*amount;
  const co=Math.cos(rotation),si=Math.sin(rotation),ox=p.rx-p.x,oy=p.ry-p.y;
  for(let y=0;y<p.ph;y++) for(let x=0;x<p.pw;x++) {
    const dx=x-ox,dy=y-oy;
    const sx=Math.round(ox+dx*co+dy*si),sy=Math.round(oy+dy*co-dx*si);
    p.out[y*p.pw+x]=sx>=0&&sx<p.pw&&sy>=0&&sy<p.ph?p.in[sy*p.pw+sx]:0;
  }
  p.movingC.putImageData(p.scratch,0,0);
}

function makeLightRig(points,parts,w,h,profiles=[]) {
  if(!points.length) return null;
  let top=h, bottom=-1, n=0;
  for(const [x,y,,, ,id,,owner=0] of points) {
    if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x>=w||y<0||y>=h||
      !Number.isInteger(id)||id<0||id>2000||!Number.isInteger(owner)||owner<0||owner>parts.length)
      throw new Error("Invalid Holiday House light");
    if(!owner) {top=Math.min(top,y);bottom=Math.max(bottom,y);}
    n=Math.max(n,id+1);
  }
  const height=Math.max(1,bottom-top+1);
  const [overlay,ctx]=surface(w,height);
  const image=ctx.createImageData(w,height), data=new Uint32Array(image.data.buffer);
  const entries=points.map(([x,y,r,g,b,id,weight=255,owner=0])=>{
    const part=owner?parts[owner-1]:null;
    if(part&&(x<part.x||y<part.y||x>=part.x+part.pw||y>=part.y+part.ph))
      throw new Error("Holiday House light outside its object");
    return {r,g,b,id,weight:weight/255,
      target:part?part.in:data, offset:part?(y-part.y)*part.pw+x-part.x:(y-top)*w+x};
  });
  const phases=Array.from({length:n},(_,i)=>{
    const kind=profiles[i]??0;
    const periods=kind===1?[6,8,12]:kind===2?[12,24]:[4,6,8];
    return {phi:(i*2.39996323)%TAU,rate:TAU/periods[i%periods.length],kind};
  });
  return {overlay,ctx,image,entries,phases,levels:new Float32Array(n),top};
}

function lights(c,rig,t,gain) {
  if(!rig) return;
  const {phases,levels}=rig;
  for(let i=0;i<phases.length;i++) {
    const {phi,rate,kind}=phases[i];
    const wave=Math.sin(t*rate+phi);
    // Small bulbs occasionally crest; lanterns shimmer at low amplitude
    // and windows drift nearly imperceptibly as complete panes.
    levels[i]=gain*(kind===2 ? .095*wave :
      kind===1 ? .08*wave+.025*Math.sin(t*TAU/2-phi)+.016*Math.sin(t*TAU/3+2*phi) :
      .117*wave+.088*(Math.max(0,wave)**4-.17)+.025*Math.sin(t*TAU/3-phi));
  }
  for(const {r,g,b,id,weight,target,offset} of rig.entries) {
    const k=1+levels[id]*weight;
    const rr=Math.min(255,Math.round(r*k)), gg=Math.min(255,Math.round(g*k)), bb=Math.min(255,Math.round(b*k));
    target[offset]=(255<<24)|(bb<<16)|(gg<<8)|rr;
  }
  rig.ctx.putImageData(rig.image,0,0);
  c.drawImage(rig.overlay,0,rig.top);
}

const rng=(()=>{let s=57120309;return ()=>(s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296;})();
const flakes=Array.from({length:46},(_,i)=>{
  const near=i>=34, cycle=near&&i%2?12:24;
  return {
    near,cycle,x:rng()*HOUSE_W,y:rng()*(near?335:403)-18,offset:rng(),
    phase:rng()*TAU, travel:(near?154:100)+rng()*(near?132:102),
    slide:(near?28:14)+rng()*(near?38:38),
    alpha:(near?.31:.23)+rng()*(near?.20:.22),size:near&&i%3===0?2:1,
  };
});

function weather(c,t,amount,near) {
  if(amount===0) return;
  c.fillStyle=near?"#edf1fa":"#d4def8";
  for(const f of flakes) {
    if(f.near!==near) continue;
    const u=mod(t/f.cycle+f.offset,1);
    const y=f.y+f.travel*u;
    // Each flake eases out before recycling. Keep the curb and street free
    // of rendered particles, and leave no stray warm pixels in the snow.
    const opacity=smooth(u/.13)*smooth((1-u)/.19)*smooth((578-y)/46);
    if(opacity<=0||y<0) continue;
    const x=mod(f.x+f.slide*u+Math.sin(t*TAU/8+f.phase)*5,HOUSE_W);
    c.globalAlpha=f.alpha*amount*opacity;
    c.fillRect(Math.floor(x),Math.round(y),f.size,1);
  }
  c.globalAlpha=1;
}

const timeState=seconds=>{
  const tick=mod(Math.floor(Math.max(0,seconds)*HZ),PERIOD*HZ),t=tick/HZ;
  const seam=Math.min(t,PERIOD-t);
  return {tick,t,gain:tick===0?0:Math.pow(Math.sin(Math.PI*t/PERIOD),.7),
    lightGain:smooth(seam/1.25),snowGain:smooth(seam/.95)};
};

export class HouseBackdrop {
  constructor() { this.pan = 0; this.lastT = null; }
  prepare(url=STAGES[1].url) {
    if(this.load) return this.load;
    this.load={image:null,decoded:false};
    const entry=this.load;
    entry.ready=(async()=>{
      const response=await fetch(url);
      if(!response.ok||!response.body) throw new Error("Holiday House asset unavailable");
      const bytes=await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
      const art=unpack(bytes);
      const [scene,ctx]=surface(HOUSE_W,HOUSE_H);
      Object.assign(this,art,{scene,ctx,lastTick:null});
      entry.decoded=true;
      return true;
    })().catch(()=>{if(this.load===entry)this.load=null;return false;});
    return entry;
  }

  draw(c,_unusedLegacyImage,seconds,w,h,reduced=false,game=null) {
    if(!this.load?.decoded)return;
    const dt=this.lastT==null?0:clamp(seconds-this.lastT,0,0.1);
    this.lastT=seconds;
    const live=game?.fighters?.filter(f=>!f.ko)||[];
    const mid=live.length?live.reduce((a,f)=>a+f.x,0)/live.length:960;
    const targetPan=reduced?0:clamp(((mid-960)/960)*-14,-14,14);
    this.pan+=reduced?0:(targetPan-this.pan)*Math.min(1,dt*4.5||0.15);
    const pose=reduced?{tick:0,t:0,gain:0}:timeState(seconds);
    if(this.lastTick!==pose.tick) {
      const p=this.ctx;
      p.drawImage(this.back,0,0);
      if(pose.tick!==0) lights(p,this.lightRig,pose.t,pose.lightGain);
      const lowQ = game?.lighting?.resolveQuality?.() === "low" || game?.lighting?.isOff?.();
      for(const part of this.parts) {
        if(pose.tick===0 || lowQ) p.drawImage(part.sprite,part.x,part.y);
        else {
          if(part.arm) poseArm(part,pose.t,pose.gain);
          else poseTree(part,pose.t,pose.gain);
          p.drawImage(part.moving,part.x,part.y);
        }
      }
      if(pose.tick!==0) weather(p,pose.t,pose.snowGain,false);
      this.lastTick=pose.tick;
    }
    const ox=Math.round(this.pan);
    const pad=16;
    c.save();c.imageSmoothingEnabled=false;c.drawImage(this.scene,-pad+ox,0,w+pad*2,h);c.restore();
  }

  foreground(c,seconds,w,h,reduced=false) {
    if(reduced||!this.load?.decoded)return;
    const pose=timeState(seconds);
    if(pose.tick===0)return;
    c.save();c.translate(Math.round(this.pan*1.55),0);c.scale(w/HOUSE_W,h/HOUSE_H);weather(c,pose.t,pose.snowGain,true);c.restore();
  }
}
