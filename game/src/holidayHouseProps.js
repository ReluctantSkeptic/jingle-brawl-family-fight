// Original Holiday House decorations, authored on the same integer pixel canvas as the arena.
const INK="#1b2036", SNOW="#b1bddb", ICE="#d1d9e9";
const GOLD="#ffc779", METAL="#9d684d", RUBY="#9c3c58", RED="#d75b62";
const PINE="#1c4949", TIP="#3d665b";

function rect(c,x,y,w,h,color) { c.fillStyle=color; c.fillRect(Math.round(x),Math.round(y),w,h); }

function poly(c, points, color) {
  // Scan conversion uses pixel centers and integer spans; no canvas vector antialiasing.
  const xs = [];
  for(let y=Math.min(...points.map(p=>p[1])); y<Math.max(...points.map(p=>p[1])); y++) {
    xs.length=0;
    for(let i=0;i<points.length;i++) {
      const [ax,ay]=points[i], [bx,by]=points[(i+1)%points.length];
      if(Math.min(ay,by)<=y && Math.max(ay,by)>y) xs.push(ax+(y+.5-ay)*(bx-ax)/(by-ay));
    }
    xs.sort((a,b)=>a-b);
    for(let i=0;i+1<xs.length;i+=2) {
      const a=Math.ceil(xs[i]-.5), b=Math.ceil(xs[i+1]-.5);
      if(b>a) rect(c,a,y,b-a,1,color);
    }
  }
}

function ellipse(c,x,y,rx,ry,color) {
  for(let i=-ry;i<=ry;i++) {
    const n=Math.round(rx*Math.sqrt(1-i*i/(ry*ry)));
    rect(c,x-n,y+i,n*2+1,1,color);
  }
}

function gift(c,x,y,w,h,paper,shade,ribbon) {
  rect(c,x-1,y+3,w+2,h,INK);
  rect(c,x,y+4,w,h-2,paper);
  rect(c,x+w-3,y+4,3,h-2,shade);
  rect(c,x-1,y+2,w+2,3,shade);
  rect(c,x,y+2,w,1,paper);
  rect(c,x+Math.floor(w*.47),y+2,2,h,ribbon);
  rect(c,x+Math.floor(w*.47)-2,y,6,2,ribbon);
  rect(c,x+Math.floor(w*.47),y,2,1,paper);
}

function cane(c,x,foot,h,flip=false) {
  const s=flip?-1:1;
  for(let j=0;j<h;j++) {
    const dx=j<3 ? (j===0?4:j===1?2:1)*s : 0;
    const stripe=((j+1)%6)<2;
    rect(c,x+dx-1,foot-h+j,4,1,INK);
    rect(c,x+dx,foot-h+j,2,1,stripe?RED:ICE);
  }
  rect(c,x+3*s,foot-h,3,2,ICE);
  rect(c,x+(flip?-6:6),foot-h+2,2,2,RUBY);
  rect(c,x-2,foot-1,7,2,"#69749a");
}

function snowman(c,x,y,n=1) {
  const b=(dx,dy,w,h,color)=>rect(c,x+dx*n,y+dy*n,w*n,h*n,color);
  ellipse(c,x+4*n,y+1*n,8*n,3*n,"#555b86");
  ellipse(c,x,y-3*n,5*n,5*n,INK); ellipse(c,x-1*n,y-4*n,4*n,4*n,"#d3dff0");
  ellipse(c,x,y-9*n,4*n,4*n,INK); ellipse(c,x-n,y-10*n,3*n,3*n,"#eaf1f6");
  b(-4,-10,8,2,RED); b(1,-9,2,4,RUBY);
  b(-4,-14,8,2,INK); b(-2,-17,4,4,INK);
  b(-2,-12,1,1,INK); b(1,-12,1,1,INK); b(1,-11,3,1,"#e39757"); b(-1,-6,1,2,"#67627d");
}

function santa(c,x,y) {
  ellipse(c,x+1,y,10,3,"#555b86");
  poly(c,[[x-9,y-6],[x-8,y-16],[x-5,y-20],[x+4,y-20],[x+9,y-11],[x+8,y-5]],INK);
  poly(c,[[x-8,y-7],[x-7,y-16],[x-3,y-20],[x+2,y-19],[x+7,y-10],[x+7,y-6]],RUBY);
  rect(c,x-6,y-16,9,8,RED); rect(c,x-7,y-10,13,3,INK); rect(c,x-1,y-10,3,2,GOLD);
  rect(c,x-7,y-7,15,2,ICE); rect(c,x-8,y-5,6,4,INK); rect(c,x+3,y-5,6,4,INK);
  ellipse(c,x,y-22,7,5,INK); ellipse(c,x,y-22,6,4,SNOW); ellipse(c,x,y-23,5,3,ICE);
  rect(c,x-3,y-25,6,3,"#e8a783"); rect(c,x-2,y-25,1,1,INK); rect(c,x+2,y-25,1,1,INK);
  poly(c,[[x-7,y-25],[x-7,y-31],[x-4,y-35],[x+1,y-34],[x+6,y-31],[x+8,y-26]],INK);
  poly(c,[[x-6,y-26],[x-6,y-30],[x-3,y-33],[x+1,y-33],[x+5,y-30],[x+6,y-26]],RED);
  rect(c,x-7,y-27,15,2,ICE); rect(c,x-8,y-33,4,3,ICE);
}

function reindeer(c,x,y) {
  poly(c,[[x-8,y-4],[x-8,y-10],[x-2,y-12],[x+5,y-10],[x+6,y-16],[x+12,y-17],[x+16,y-12],[x+11,y-8],[x+8,y-8],[x+6,y-2],[x+3,y-2],[x+3,y-6],[x-4,y-6],[x-5,y-2],[x-8,y-2]],INK);
  poly(c,[[x-7,y-5],[x-7,y-10],[x-2,y-11],[x+6,y-9],[x+7,y-15],[x+11,y-16],[x+14,y-13],[x+11,y-9],[x+7,y-9],[x+5,y-3],[x+4,y-3],[x+4,y-7],[x-4,y-7],[x-6,y-3],[x-7,y-3]],"#9d694e");
  rect(c,x-3,y-10,8,2,"#c39355"); rect(c,x+10,y-15,1,1,INK);
  rect(c,x+13,y-13,2,1,RED); rect(c,x+7,y-12,2,4,RUBY);
  rect(c,x+7,y-20,2,6,METAL); rect(c,x+5,y-22,2,3,METAL);
  rect(c,x+10,y-20,2,4,METAL); rect(c,x+12,y-22,2,4,METAL);
}

function sleigh(c,x,y) {
  rect(c,x-5,y+1,31,2,"#545c86");
  poly(c,[[x-9,y-8],[x-5,y-7],[x+3,y-5],[x+17,y-5],[x+20,y-8],[x+21,y-12],[x+26,y-13],[x+27,y-10],[x+24,y-4],[x+18,y],[x-4,y]],INK);
  poly(c,[[x-8,y-7],[x-4,y-6],[x+5,y-4],[x+17,y-4],[x+22,y-9],[x+25,y-11],[x+25,y-8],[x+21,y-3],[x+18,y-1],[x-2,y-1]],RUBY);
  rect(c,x-3,y-1,21,1,GOLD); rect(c,x+1,y-4,16,2,RED);
  rect(c,x+6,y,2,3,METAL); rect(c,x+16,y,2,3,METAL); rect(c,x+2,y+3,21,1,GOLD);
  rect(c,x+21,y+2,4,1,GOLD); rect(c,x+24,y+1,2,1,GOLD);
}

function garland(c,x0,x1,y,sag) {
  for(let x=x0;x<=x1;x++) {
    const p=(x-x0)/(x1-x0);
    const yy=y+Math.round(sag*Math.sin(p*Math.PI));
    rect(c,x,yy,1,4,PINE);
    if(x%3===0) rect(c,x,yy+1,2,1,TIP);
  }
  for(const x of [x0,x1]) {
    rect(c,x-3,y-2,7,3,RUBY); rect(c,x-2,y-1,5,1,RED);
    rect(c,x-1,y+1,2,4,RUBY);
  }
}

export function drawYardBeds(c) {
  // Frozen mulch and the foot of each live tree have a fixed, world-space home.
  poly(c,[[15,222],[33,213],[67,211],[98,213],[131,210],[169,212],[185,219],
    [184,226],[173,230],[154,232],[143,236],[123,234],[111,240],[81,239],[69,241],
    [40,238],[30,233],[19,234]],"#756a88");
  poly(c,[[23,223],[36,215],[63,215],[98,216],[127,213],[165,215],[178,221],
    [170,227],[145,229],[139,234],[111,231],[100,237],[66,235],[54,238],[36,232]],"#4a394d");
  poly(c,[[52,225],[75,219],[103,220],[133,218],[153,224],[125,227],[113,231],[83,228],[60,233]],"#564254");
  poly(c,[[432,197],[449,192],[467,193],[489,201],[490,207],[472,209],[448,208],[426,205]],"#625571");
  for(const [x,y,w] of [[24,231,9],[34,225,6],[56,237,12],[105,236,11],[140,232,7],[154,214,11],[169,228,6],[438,203,7],[475,205,10]]) {
    rect(c,x,y,w,2,SNOW);rect(c,x+1,y,w-3,1,ICE);
  }
  for(const [x,y] of [[44,225],[51,228],[66,223],[97,225],[120,222],[149,223],[156,219],[465,203]]) {
    rect(c,x,y,4,1,"#675064");rect(c,x+1,y+1,2,1,"#412f46");
  }
}

export function drawHouseYard(c) {
  // Snow caps, mortar, ornaments and props use the same native pixel grid.
  poly(c,[[343,228],[517,228],[530,246],[530,257],[343,257]],"#545775");
  poly(c,[[341,225],[518,225],[530,244],[522,247],[346,246]],SNOW);
  poly(c,[[343,223],[514,223],[519,226],[517,228],[345,228]],ICE);
  poly(c,[[353,230],[361,228],[386,229],[389,232],[379,235],[360,234]],"#cdd6ed");
  poly(c,[[396,234],[409,229],[428,230],[441,234],[435,237],[414,235]],"#d6e0f1");
  poly(c,[[459,229],[478,228],[482,231],[502,231],[512,234],[508,238],[489,237],[472,234]],"#cbd5eb");
  poly(c,[[349,241],[373,239],[396,242],[405,240],[431,241],[441,238],[465,240],[474,238],
    [506,241],[522,238],[527,243],[520,246],[350,246]],"#8996ba");
  rect(c,348,252,176,4,"#3e4563");
  for(let y=248;y<255;y+=3) {
    for(let x=346+((y+1)%4); x<524; x+=6) {
      const n=((x*29+y*17)^((x+y)*41))&7;
      if(n>2) rect(c,x,y,(n%3)+1,1,n>5?"#667297":"#454b6b");
    }
  }
  for(const x of [369,402,438,470,500]) rect(c,x,249,1,6,"#667297");
  for(let x=347;x<518;x+=9) {
    const n=(Math.imul(x,37)>>>2)%5;
    rect(c,x,225+n%2,2+n,1,n<2?"#dbe4f1":"#c8d3e7");
  }
  for(const [a,b] of [[351,385],[385,420],[420,456],[456,491],[491,521]]) garland(c,a,b,242,6);
  santa(c,193,246);
  snowman(c,237,195,1);
  reindeer(c,377,205); sleigh(c,411,206);
  gift(c,405,188,13,11,"#8e3d5b","#5e2e50",GOLD);
  gift(c,427,206,14,12,"#8375a6","#575687",GOLD);
  gift(c,444,205,13,15,"#a64f67","#6e3b5a","#f4ae6f");
  gift(c,457,209,13,10,"#468e79","#26675f","#f4b76b");
  gift(c,255,211,10,10,"#7974a1","#494965","#d9b16e");
  gift(c,272,203,10,8,"#4c8172","#31575e",GOLD);
  snowman(c,370,227); snowman(c,455,222); snowman(c,482,225);
  for(const [x,y,h,side] of [[219,244,26,0],[251,231,23,0],[269,217,18,0],[285,204,16,0],[302,195,14,0],[323,250,26,1],[332,234,22,1],[337,222,18,1],[343,210,17,1],[348,200,14,1]]) cane(c,x,y,h,side);
}

const TONES=[
  ["#67435f","#e56e73","#ffd1ad"],
  ["#2e5b61","#7de09c","#d1ffd0"],
  ["#424f91","#7aaaf4","#cee5ff"],
  ["#7c5d54","#f7c378","#fff1ab"],
  ["#594d84","#be83d9","#f6bdec"],
];

function bulb(c,x,y,idx,t,amp=1) {
  const a=TONES[idx%TONES.length];
  const pulse = Math.sin(t*(1.42+(idx%5)*.26)+idx*.89);
  const state = pulse>.32?2 : pulse>-.52?1 : 0;
  rect(c,x,y-1,1,1,"#555069");
  rect(c,x-1,y,3,1,a[Math.min(1,state)]);
  rect(c,x,y,1,2,a[state]);
  if (amp>0 && state===2) {
    rect(c,x-2,y,1,1,a[0]); rect(c,x+2,y,1,1,a[0]); rect(c,x+1,y+1,1,1,a[1]);
  }
}

const WINDOWS = [[361,96],[370,96],[379,96],[392,96],[405,96]];
const EAVES = [
  [[245,87],[287,66],[322,66]], [[325,74],[476,74]], [[151,121],[234,121]],
  [[239,122],[373,122]], [[378,124],[404,124]], [[500,124],[641,124]], [[635,155],[687,155]],
];
const LANTERNS = [[279,145],[350,145],[364,144],[624,152]];

const CORD_PIXELS=[], ROOF_BULBS=[];
EAVES.forEach((points, i) => {
  let j=i*7;
  for(let k=1;k<points.length;k++) {
    const [x0,y0]=points[k-1], [x1,y1]=points[k];
    const n=Math.max(Math.abs(x1-x0),Math.abs(y1-y0));
    for(let a=0;a<=n;a++) {
      const x=Math.round(x0+(x1-x0)*a/n), y=Math.round(y0+(y1-y0)*a/n);
      CORD_PIXELS.push([x,y]);
      if(a%6===1 && (a<n-2 || k===points.length-1)) ROOF_BULBS.push([x,y+1,j++]);
    }
  }
});

export function drawHouseCords(c) {
  c.fillStyle="#4c3854";
  for(const [x,y] of CORD_PIXELS) c.fillRect(x,y,1,1);
}

export function drawHouseLights(c,t,layer) {
  if(layer==="roof") {
    for(const [x,y,i] of ROOF_BULBS) bulb(c,x,y,i,t);
    for(let i=0;i<WINDOWS.length;i++) {
      const [x,y]=WINDOWS[i], q=Math.sin(t*2.5+i*1.16);
      rect(c,x-1,y,4,1,"#986347");
      rect(c,x,y-3-(q>.2?1:0),1,q>.2?5:4,"#f3aa5e");
      rect(c,x,y-2,1,2,"#ffe9a8");
      if(q>.6) rect(c,x+1,y-3,1,1,"#efc576");
    }
    for(let i=0;i<LANTERNS.length;i++) {
      const [x,y]=LANTERNS[i], q=Math.sin(t*2.2+i*4.1);
      rect(c,x-2,y-1,5,4,"#a66c49");
      rect(c,x-1,y-1,3,3,q>0?"#ffc172":"#df9b56");
      rect(c,x,y-1,1,2,q>.2?"#fff3b6":"#ffd391");
    }
  } else if(layer==="yard") {
    for(let i=0;i<20;i++) {
      const x=354+i*8+((i*3)%4);
      const y=244+Math.round(6*Math.sin(Math.PI*((x-351)%35)/35));
      if(x<520) bulb(c,x,y,i*7,t,0);
    }
  }
}

export function drawYardMotion(c,t) {
  // Santa is a yard ornament that waves on staggered cels, not a distorted painting.
  const phase=Math.floor(t*3)%18;
  const hand=phase<3?0:phase<7?-2:phase<10?-4:phase<13?-2:0;
  poly(c,[[198,227],[200,227],[205,222+hand],[209,222+hand],[209,226+hand],[203,230],[200,233],[198,232]],INK);
  poly(c,[[198,228],[201,227],[204,224+hand],[207,224+hand],[206,227+hand],[201,232],[199,231]],RED);
  rect(c,206,223+hand,2,3,ICE);
  rect(c,208,221+hand,3,3,phase>6 && phase<13?"#f4d290":"#dfa87b");
  rect(c,390,192,2,1,Math.sin(t*3)>.33?"#ffab80":"#d2656d");
}

export function drawChimneyPixels(c,t, originX=154, originY=81) {
  // Three stepped smoke cells drift away from the opening and disperse to single pixels.
  for(let i=0;i<7;i++) {
    const v=((t*.24+i/7)%1+1)%1;
    if(v<.13 || v>.91) continue;
    const x=Math.round(originX+19*v+4*Math.sin(t*1.1+i*.5)), y=Math.round(originY-21*v);
    const shade=v<.34?"#737d9b":v<.67?"#555e83":"#3a4669";
    rect(c,x-2,y,5+Math.floor(v*4),1,shade);
    rect(c,x-1,y-1,4+Math.floor(v*3),1,shade);
    if(v<.64) rect(c,x,y-2,3,1,shade);
  }
}
