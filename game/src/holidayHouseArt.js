// Holiday House - original native-grid set painting. No bitmap or reference-image sampling.
// The painter's layers allow trees to grow *behind* the roof and *in front* of siding.
// All marks are opaque integer pixels; the stage renderer caches these layers.
const W = 688, H = 384;
const C = {
  ink:'#171a34', deep:'#252540', trim:'#433852', siding:'#66536d', board:'#80697d',
  bark:'#554252', brown:'#513840', brass:'#b48248', gold:'#efbb68',
  snow1:'#e0e1ff', snow2:'#c6cafa', snow3:'#a5adeb', snow4:'#8792d4',
  shade:'#717aad', frost:'#f2eaff', ice:'#bec8fc', asphalt:'#8b93c4'
};

function painter(g, seed) {
  let color;
  const set = c => { if (c !== color) {g.fillStyle=c; color=c;} };
  function r(x,y,w,h,c) {if (w>0 && h>0){set(c);g.fillRect(Math.floor(x),Math.floor(y),Math.max(1,Math.floor(w)),Math.max(1,Math.floor(h)));}}
  function l(x,y,X,Y,c) {
    x=Math.round(x); y=Math.round(y); X=Math.round(X); Y=Math.round(Y);
    if (y===Y) {r(Math.min(x,X),y,Math.abs(x-X)+1,1,c);return;}
    if (x===X) {r(x,Math.min(y,Y),1,Math.abs(y-Y)+1,c);return;}
    let dx=Math.abs(X-x),dy=-Math.abs(Y-y),sx=x<X?1:-1,sy=y<Y?1:-1,e=dx+dy;
    for(;;){r(x,y,1,1,c);if(x===X && y===Y)break;const a=e*2;if(a>=dy){e+=dy;x+=sx;}if(a<=dx){e+=dx;y+=sy;}}
  }
  // Integer, even-odd scan conversion: Canvas paths would antialias diagonal joins.
  function p(v,c) {
    let a=H,b=-1;for(let i=1;i<v.length;i+=2){a=Math.min(a,v[i]);b=Math.max(b,v[i]);}
    for(let y=Math.max(0,Math.floor(a));y<=Math.min(H-1,Math.ceil(b));y++) {
      const hits=[];for(let i=0,j=v.length-2;i<v.length;j=i,i+=2){
        const y0=v[j+1], y1=v[i+1], at=y+.5;
        if ((y0<=at && at<y1)||(y1<=at && at<y0)) hits.push(v[j]+(at-y0)*(v[i]-v[j])/(y1-y0));
      }
      hits.sort((x,z)=>x-z);for(let i=0;i+1<hits.length;i+=2){const left=Math.ceil(hits[i]-.5),right=Math.ceil(hits[i+1]-.5);r(left,y,right-left,1,c);}
    }
  }
  function line(v,c){for(let i=2;i<v.length;i+=2)l(v[i-2],v[i-1],v[i],v[i+1],c);}
  function random(){seed|=0;seed=seed+0x6d2b79f5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;}
  function n(lo,hi){return lo+Math.floor(random()*(hi-lo+1));}
  function sample(arr){return arr[n(0,arr.length-1)];}
  function oval(x,y,rx,ry,c){for(let a=-ry;a<=ry;a++){const span=Math.floor(rx*Math.sqrt(Math.max(0,1-(a*a)/(ry*ry))));r(x-span,y+a,span*2+1,1,c);}}
  return {r,l,p,line,random,n,sample,oval};
}

// A snowy lane gets wide, flat clusters of colour, with the deep tracks confined to its shoulders.
function snowPatch(d,x,y,w,h,dark,top) {
  const a=Math.floor(w*.18),b=Math.floor(w*.43),s=Math.max(1,Math.floor(h*.28));
  const path=[x,y+s,x+a,y+s,x+a+3,y,x+b,y,x+b+3,y-s,x+w-a,y-s,x+w-a+6,y,x+w,y,x+w-3,y+s,x+w-a,y+s,x+w-a-2,y+h,x+b+4,y+h,x+b,y+h+s,x+a-3,y+h+s];
  d.p(path,dark);d.r(x+a+3,y,Math.max(1,b-a-2),s,top);
}

function sky(d){
  const {r,n,random}=d;
  // A cold cobalt sky warms to heather at its horizon; subtle broken bands, no filter.
  const bands=['#101337','#11163c','#141940','#171c47','#1b204e','#202553','#272958','#312e5e','#3e3566','#4a3c71','#594779','#675584','#79628d','#897099'];
  for(let i=0;i<bands.length;i++){
    const y=i*9;r(0,y,W,9,bands[i]);if(i>0)for(let j=0;j<74;j++){const x=n(0,W-1);r(x,y+n(0,2),n(1,3),1,bands[i-1]);}
  }
  r(0,126,W,94,'#877996');
  for(let i=0;i<124;i++){const x=n(2,686),y=n(1,74);r(x,y,1,1,i%6===0?'#f5ecfa':'#9aaccf');if(i%18===0){r(x-1,y,3,1,'#c8d8ed');r(x,y-1,1,3,'#cad7ed');r(x,y,1,1,'#fff3e1');}}
  for(const [radius,col] of [[18,'#333b69'],[15,'#46527b'],[13,'#65738e'],[11,'#99acb5'],[9,'#dae8db']])d.oval(440,38,radius,radius,col);
  d.p([434,34,437,31,441,30,439,33,435,36],'#f5f3db');r(442,39,4,2,'#c0d3ce');r(438,44,3,1,'#b5cac8');
  // Small distant wood at a different scale from the individual rigged foreground pines.
  let x=-14;
  while(x<W+15){const height=n(14,35),y=107+n(-8,8),w=n(4,10);
    for(let k=0;k<4;k++){const yy=y-height+Math.floor(k*height*.16),ww=Math.floor(w*(k+1)/4)+1;
      d.p([x,yy,x+ww,yy+Math.ceil(height*.39),x+1,yy+Math.ceil(height*.35),x-ww,yy+Math.ceil(height*.4)],'#34344f');}
    x+=n(4,9);
  }
  for(let j=0;j<2;j++){const points=[0,170,0,103+j*10];for(let i=0;i<=W+9;i+=7)points.push(i,105+j*13+n(-4,4));points.push(W,170);d.p(points,j?'#4f495d':'#55485f');}
}

function street(d){
  const {r,p,l,n,sample,line}=d;
  r(0,187,688,197,C.snow2);
  // Bank shadows define a lit playing plane in front of the house.
  p([0,197,111,196,174,209,211,212,203,229,88,242,0,235],'#a6abe3');
  p([492,192,679,181,688,186,688,289,593,279,511,245],'#a6afe6');
  p([501,192,617,193,688,232,688,293,610,273,544,232],'#bcc3f1');
  for(let i=0;i<145;i++){let x=n(-14,706),y=n(193,271);snowPatch(d,x,y,n(4,25),n(1,4),sample([C.snow3,C.snow3,C.snow1,'#d3d8ff']),C.snow2);}
  // Curb, made of separate rounded, snow-capped slabs. Right side dips into the driveway.
  r(0,269,552,16,'#50495d');
  for(let i=0;i<8;i++){const x=[-55,25,105,174,286,358,423,498][i],ww=[81,81,70,113,73,66,76,55][i],off=i%3-1;
    p([x,267+off,x+ww-4,267+off,x+ww+4,273+off,x+ww+3,281+off,x-2,281+off,x-3,273+off],'#413b55');
    p([x,266+off,x+ww-5,266+off,x+ww+3,273+off,x-3,273+off],'#9b90aa');
    r(x,274+off,ww,5,'#756a86');r(x+2,274+off,ww-3,1,'#a095a7');r(x+5,280+off,ww-7,1,'#4c455e');
    for(let j=0;j<4;j++){const xx=x+n(1,Math.max(2,ww-12));r(xx,268+off+n(-1,1),n(3,9),1,'#c1b8cc');}
  }
  // Tire pairs converge to the drive, trace an arc to the right, then behind a road drift.
  const tracks=[
    [552,204,556,213,568,226,587,242,605,258,620,273,631,287,634,295,630,300,619,306,599,312,566,316,537,318],
    [576,205,586,217,604,232,621,246,638,262,652,280,660,294,660,301,651,307,633,312,607,318,570,323],
    [602,207,619,220,646,238,667,253,687,270]
  ];
  for(const t of tracks){for(const [oy,co] of [[-1,'#d2d6f9'],[0,'#8995ca'],[1,'#9eaae1'],[2,'#cdd2fb']]){line(t.map((k,i)=>i%2?k+oy:k),co);}}
  // Low, lateral drifts at the near curb and a few longitudinal plough marks.
  for(let i=0;i<67;i++){let x=n(-18,686),y=n(282,306);snowPatch(d,x,y,n(6,39),n(1,4),sample([C.snow3,'#afb8eb','#e2dfff']),C.snow1);}
  for(let i=0;i<86;i++){let x=n(-34,691),y=n(308,390);const w=n(3,28);snowPatch(d,x,y,w,n(1,3),sample(['#b0b7e6','#b8bee9','#d9daf8','#a3abd5']),C.snow2);}
  laneContours(d);
  // Sparse icy seams; a half-buried grate provides a fixed point on the lane.
  line([95,361,112,356,127,355,154,346,171,345,187,338],'#676e99');
  line([305,383,321,377,346,371,353,366,373,363,386,357,415,348,429,340,447,332],'#7d81ab');
  line([315,383,335,377,356,370,377,365,400,354,425,346],'#878bb3');
  for(let i=0;i<85;i++){const x=n(0,689),y=n(309,384);if(i%3===0)r(x,y,n(2,7),1,'#777fa9');}
  d.oval(208,337,28,7,'#aaaed6');d.oval(208,336,25,7,'#666383');d.oval(208,336,22,5,'#48475f');
  for(let j=-3;j<=3;j+=2)for(let k=-17;k<=17;k+=4)if(Math.abs(k)+Math.abs(j*2)<20)r(208+k+((j+3)%4),336+j,2,1,'#74708c');
  l(194,341,214,341,'#b2b3dd');
}


// A handful of connected planes establish the lay of the road; little fragments only break their edges.
function laneContours(d){
  const {p,r,l,n}=d;
  const banks=[
   // Broad low snow piled against the curb, with pockets exposing its front.
   [ -22,288,9,285,27,282,52,281,68,278,86,279,98,283,122,286,136,290,129,292,103,291,95,293,72,293,62,296,29,295,19,297,-12,297 ],
   [ 104,300,124,296,138,295,156,292,177,289,187,289,199,286,220,287,231,289,241,289,230,292,213,294,180,295,164,299,140,299,130,301 ],
   [ 241,294,260,290,277,289,292,285,305,284,323,285,337,288,360,290,365,292,341,293,330,292,314,293,294,297,278,296,266,298,247,297 ],
   [ 381,292,402,288,427,287,440,284,459,283,477,285,498,285,509,288,502,289,480,289,471,292,442,292,434,294,415,293,400,295 ],
   [ 532,286,545,283,563,279,579,278,591,277,606,280,604,282,591,285,569,285,553,288,533,288 ],
   // Longer banked edges at mid / lower depth, separated by open playing space.
   [ -17,330,5,325,26,325,40,321,56,321,61,319,76,320,85,318,100,319,102,322,91,324,66,325,54,329,35,328,18,332,-9,334 ],
   [ 11,352,31,349,49,350,59,346,75,346,87,344,101,345,114,341,133,341,128,344,113,348,97,347,83,351,67,351,53,355,32,354,17,356 ],
   [ 210,361,224,357,247,357,261,355,287,355,301,357,288,359,270,358,250,361,235,360,222,363 ],
   [ 474,328,492,325,518,325,534,322,552,322,563,320,575,320,584,317,606,316,619,314,638,314,652,311,675,310,695,306,700,312,680,314,661,314,644,318,629,318,611,321,599,321,577,324,558,324,544,327,515,327,493,330,477,330 ],
   [ 485,365,504,362,524,363,538,359,552,360,563,357,578,356,588,352,609,352,621,349,639,351,650,350,662,352,642,356,621,355,604,360,588,359,569,363,550,362,535,365,516,365,501,367 ],
   [ -12,383,15,379,38,379,55,375,84,376,96,373,117,373,130,371,152,371,164,368,188,368,178,371,152,374,129,375,117,377,93,377,70,381,53,381,39,384 ]
  ];
  banks.forEach((v,i)=>{
    const top=i<5?'#dedffb':'#d7dafa',mid=i<5?'#b5bdeb':'#bcc4ee',blue=i<5?'#8e9cd8':'#99a6db';
    const offset=(dy,dx=0)=>v.map((u,k)=>u+(k%2?dy:dx));
    p(offset(3),blue);p(offset(1),mid);p(v,top);
    // Broken hatching follows the lee edge, never a blanket screen-space dither.
    for(let a=v.length/2+1;a<v.length-2;a+=2){const k=a-(a%2);const x=v[k],y=v[k+1];r(x+3,y+3,n(2,7),1,'#a1addc');if(k%4===0)r(x+7,y+4,2,1,'#b7bfe8');}
  });
  // A winding pair of graphite-grey ruts carved into the foreground snow. Alternate slivers of
  // powder, exposed road and diagonal compacted grains instead of a single vector-like stroke.
  const grooves=[
   [94,363,111,357,130,354,146,349,160,347,172,341,189,337],
   [309,385,331,376,351,370,361,366,378,363,389,357,402,354,416,348,427,341,442,337,450,333],
   [468,382,481,379,492,378,507,373,522,372],
   [553,383,569,379,586,375,606,373,625,368,641,366,659,360,677,357,691,352],
   [-7,315,22,314,38,314,61,310,84,310,108,307,133,307,146,305]
  ];
  for(let i=0;i<grooves.length;i++){const v=grooves[i],key=i===1||i===0;
    for(let k=2;k<v.length;k+=2){const x=v[k-2],y=v[k-1],u=v[k],z=v[k+1],width=key?Math.max(1,4-k/6):1;
      p([x-4,y+width,u-4,z+width,u+5,z-1,x+4,y-1],key?'#777b9c':'#9ba5ce');
      for(let j=0;j<Math.floor((u-x)/1.6);j++){const f=n(0,100)/100,a=Math.round(x+(u-x)*f),b=Math.round(y+(z-y)*f);
        if((j+k)%3)r(a,b+n(-1,2),n(2,key?5:3),1,key?'#686b8c':'#919ac1');
        if(j%2===0)r(a-1,b+Math.round(width)+1,2,1,'#c6c9e9');}}
  }
  // Snow frosting interrupts the curb so its top doesn't look like a perfectly straight UI line.
  for(const [x,y,w] of [[-2,267,36],[47,270,28],[135,267,26],[204,269,37],[265,267,18],[337,267,30],[406,268,18],[465,268,22],[532,269,19]]){
    p([x,y+1,x+5,y+1,x+10,y-1,x+w-7,y-1,x+w,y+1,x+w-4,y+3,x+w-11,y+3,x+w-14,y+4,x+8,y+4,x+6,y+3,x,y+3],'#adaed4');
    p([x,y+1,x+8,y,x+11,y-2,x+w-9,y-2,x+w-4,y,x+w,y+1,x+w-9,y+2,x+12,y+2,x+8,y+3,x+3,y+2],C.snow1);
  }
}

export function drawHouseSky(g){const d=painter(g,0x398717);sky(d);street(d);}

function siding(d,x,y,w,h,kind){
  const {r,n,sample}=d, palettes={
    wall:['#66556e','#51455e','#806b7f','#716075','#5b4d64'],
    upper:['#6d586e','#483c54','#8a6e81','#796477','#5a4961'],
    fence:['#594b63','#443c52','#706479','#63576a','#4f435a']
  },[base,dark,lit,mid,grain]=palettes[kind];
  r(x,y,w,h,base);
  for(let iy=y+2;iy<y+h;iy+=3){r(x,iy,w,1,dark);if(iy+1<y+h)r(x,iy+1,w,1,mid);
    for(let z=0;z<Math.max(1,w/19);z++){const xx=n(x,x+w-1),len=Math.min(n(3,14),x+w-xx);r(xx,iy-1,len,1,sample([lit,grain,base]));}}
}

function neighboringHomes(d){
  const {r,p,l,n}=d;
  siding(d,0,131,62,68,'fence');
  p([0,108,10,111,25,124,53,135,57,141,0,132],'#34314a');
  p([0,107,11,112,31,126,56,130,54,134,28,131,0,115],C.snow3);
  p([0,105,10,110,32,123,57,128,53,131,27,127,0,112],C.snow1);
  p([619,112,658,96,688,97,688,199,625,204],'#413d56');
  for(let x=628;x<688;x+=16){r(x,111,3,71,'#2b2e46');r(x+4,111,1,71,'#61546b');}
  p([609,112,657,93,688,93,688,100,659,99,618,118],'#24263e');
  p([610,109,656,92,688,92,688,96,658,96,613,115],C.snow3);
  p([609,108,657,92,688,92,688,94,658,94,611,111],C.snow1);
  // Weathered vertical roadside fence, irregular grain across pale wash.
  r(630,151,58,42,'#574d65');for(let x=632;x<688;x+=6){let y=151+n(-2,1);r(x,y,5,42,'#796c80');r(x+1,y+1,1,38,'#897a8b');r(x+4,y+1,1,41,'#60576a');r(x+2,y+10,1,n(3,11),'#716477');r(x-1,y-1,7,2,C.snow2);}
  r(631,159,57,2,'#87798b');r(632,161,56,1,'#494357');
  for(const x of [632,652,676]){r(x,148,3,47,'#484357');r(x,148,2,47,'#8c8095');r(x-1,147,5,2,C.snow1);}
}

function glazing(d,x,y,w,h,curtains=false){
  const {r,l,p,n}=d;
  r(x-3,y-3,w+6,h+7,'#44374a');r(x-2,y-2,w+4,h+4,'#a48b85');r(x-1,y-1,w+2,h+2,'#3c303d');
  r(x,y,w,h,'#d69a54');r(x+1,y+1,w-2,h-2,'#f0b763');r(x+2,y+2,w-4,h-5,'#f8c96d');
  r(x,y,w,2,'#a57147');r(x,y,2,h,'#aa7648');r(x+w-2,y,2,h,'#a46f49');
  if(curtains){
    for(const xx of [x+2,x+w-7]){r(xx,y+2,5,h-3,'#e0a05b');r(xx+1,y+2,1,h-4,'#f4bd70');r(xx+3,y+2,1,h-3,'#b57448');}
    const b=x+Math.floor(w*.45);r(b,y+7,9,12,'#886046');r(b+1,y+8,7,10,'#efbb73');r(b+3,y+10,4,4,'#ac814f');r(b+3,y+15,3,1,'#bd955a');
    r(x+5,y+h-3,w-10,2,'#bd8a4f');
  } else {
    for(let k=0;k<4;k++){const xx=n(x+3,x+w-4),yy=n(y+3,y+h-5);r(xx,yy,1,2,'#ffdf8d');}
  }
  r(x+Math.floor(w/2),y,2,h,'#644646');r(x+Math.floor(w/2)+2,y,1,h,'#b5855a');r(x-3,y+h+1,w+6,2,'#b1a0a5');r(x-2,y+h+3,w+5,1,'#4d4359');
}
function frame(d,x,y,w,h,col){
  const {r}=d;r(x,y,w,1,col);r(x,y+h-1,w,1,col);r(x,y,1,h,col);r(x+w-1,y,1,h,col);
}
function wreath(d,x,y,s){
  const {p,r,oval}=d;oval(x,y,s,s+1,'#1c302e');oval(x,y,s-1,s,'#294431');
  for(const [dx,dy] of [[-3,-1],[-2,-3],[1,-3],[3,-1],[3,2],[0,3],[-2,2]])r(x+Math.round(dx*s/5),y+Math.round(dy*s/5),2,1,'#537242');
  oval(x,y,Math.max(1,s-3),Math.max(1,s-2),'#28283b');
  p([x-4,y-s-1,x-1,y-s,x+4,y-s-1,x+3,y-s+2,x+1,y-s+2,x+2,y-s+5,x,y-s+3,x-3,y-s+5,x-2,y-s+2,x-4,y-s+2],'#912c3a');r(x-3,y-s,2,1,'#db4c48');r(x+1,y-s,2,1,'#dd6553');
}
function lantern(d,x,y){
  const {r,p,oval}=d;
  oval(x,y,6,8,'#9c7356');oval(x,y,5,6,'#c6904c');oval(x,y,3,5,'#d7a457');
  r(x-3,y-3,7,7,'#4d403b');p([x-4,y-3,x,y-6,x+4,y-3],'#443c3a');r(x-1,y-6,2,2,'#67513c');
  r(x-2,y-2,5,5,'#f7c768');r(x-1,y-2,2,5,'#ffe49a');r(x+1,y-2,1,5,'#c89454');r(x-2,y+4,5,1,'#563e37');r(x,y+5,1,1,'#493b38');
}
function largeDoor(d){
  const {r,p,l}=d;
  // Wide wood facing and inset four-panel door. Entry interior stays dark and rich.
  r(287,130,54,54,'#514139');r(290,132,48,50,'#997448');
  for(const x of [293,331]){r(x,133,6,46,'#efb862');r(x+1,135,3,42,'#f7cc73');r(x+2,134,1,43,'#ac8354');for(let y=137;y<175;y+=8)r(x,y,5,1,'#a77848');}
  r(299,132,32,51,'#332d36');r(301,134,28,47,'#735c56');r(303,136,24,44,'#25283a');
  for(const x of [305,316]){frame(d,x,156,9,6,'#171c2d');r(x+1,157,6,1,'#464455');frame(d,x,163,9,14,'#151c2d');r(x+1,164,6,1,'#464452');r(x+1,165,1,10,'#33394a');}
  r(325,160,1,3,'#e4b467');r(324,161,2,1,'#ffce72');r(299,180,32,2,'#baa39a');
  wreath(d,315,147,7);
  // Stone landing and stair flight approach at a slight leftward angle.
  p([279,181,348,181,346,187,275,187],'#675e70');r(283,181,62,2,'#d1c4b9');
}
const FONT={H:[5,5,7,5,5],A:[2,5,7,5,5],P:[6,5,6,4,4],Y:[5,5,2,2,2],O:[2,5,5,5,2],L:[4,4,4,4,7],I:[7,2,2,2,7],D:[6,5,5,5,6],S:[3,4,2,1,6]};
function festiveSign(d){
  const {r}=d,txt='HAPPY HOLIDAYS',x=294,y=128;
  r(x-2,y-2,55,8,'#4c3d37');r(x-1,y-1,53,7,'#775633');r(x,y,51,5,'#785535');
  let dx=x;for(const ch of txt){if(ch===' '){dx+=2;continue;}const glyph=FONT[ch];for(let j=0;j<5;j++)for(let i=0;i<3;i++)if(glyph[j]&(4>>i))r(dx+i,y+j,1,1,'#ffe2a2');dx+=4;}
}
function garland(d,x0,x1,y,drop){
  const {r,n}=d;
  for(let x=x0;x<=x1;x++){const u=(x-x0)/(x1-x0);const yy=Math.round(y+4*u*(1-u)*drop);
    r(x,yy-1,1,4,'#3b4238');r(x,yy,1,2,'#355135');if((x-x0)%3===0){r(x,yy-1,2,1,'#64804b');r(x,yy+1,1,2,'#2b3e31');}
    if((x-x0)%7===2)r(x,yy,1,1,'#d7a65a');}
}
function chimney(d,x,y,w,h){
  const {r}=d;r(x,y,w,h,'#5f526b');r(x+w-4,y,4,h,'#4e485f');
  for(let yy=y+2;yy<y+h;yy+=4){r(x,yy,w,1,'#4c455e');for(let xx=x+1+((yy-y)%8===2?3:0);xx<x+w-2;xx+=6)r(xx,yy+1,1,3,'#50485e');}
  r(x-1,y-2,w+2,3,'#74647d');r(x-1,y-2,w+2,1,'#a290a3');r(x+1,y-3,w-2,1,'#554c61');
}

function roofSnow(d,shape){
  const {p,line,r,n}=d;p(shape,C.snow2);
  // Small, deliberate leeward deposits rather than dense white static.
}
function architecturalShell(d){
  const {r,p,l,line,n,sample}=d;
  neighboringHomes(d);
  // Entire lower house first; roof architecture subsequently masks the wall/weatherboarding.
  siding(d,146,118,492,77,'wall');
  r(149,128,5,59,'#493f55');r(155,128,2,57,'#8e798b');r(177,128,3,59,'#504459');
  glazing(d,149,133,21,23);glazing(d,191,132,40,32,true);glazing(d,383,135,17,25);glazing(d,415,135,17,23);
  // A recessed west-facing porch; a low value ceiling and pools of lamplight.
  r(243,124,129,61,'#43394b');siding(d,247,131,122,50,'upper');
  for(const [x,w] of [[251,12],[272,14],[342,15]]){r(x,134,w,44,'#9a7654');r(x+1,135,w-2,42,'#b5915e');r(x+3,139,w-6,33,'#c5a368');}
  r(251,136,18,33,'#3c3742');r(253,137,14,29,'#554d4a');r(253,151,14,1,'#807467');r(260,137,1,29,'#7b6a5c');
  largeDoor(d);garland(d,251,279,129,5);garland(d,279,295,129,3);garland(d,341,363,129,4);
  for(const x of [282,339]){r(x-1,133,3,44,'#3b4b34');for(let yy=134;yy<178;yy+=3){r(x-2+(yy%2),yy,3,2,'#4f6742');if(yy%4!==1)r(x,yy,1,1,'#c98a4c');}}
  // Turned porch posts, one narrow at each end, with frost on plinths.
  for(const x of [244,367]){
    r(x-2,127,5,56,'#4e4253');r(x-1,128,3,51,'#99898a');r(x,129,1,50,'#c1ac9f');
    for(const yy of [130,174,179]){r(x-3,yy,7,2,'#695768');r(x-2,yy,5,1,'#b6a4a5');}
  }
  lantern(d,279,145);lantern(d,350,145);lantern(d,364,144);
  // Raised paneled garage door with cool lower snow bounce and narrow mullions.
  r(480,131,138,66,'#453b4c');r(481,132,135,64,'#8a716e');r(484,135,129,61,'#bc9d92');
  r(486,137,125,59,'#a99299');r(487,138,123,57,'#a88f92');
  for(let row=0;row<4;row++)for(let col=0;col<5;col++){const x=488+col*24,y=140+row*14;
    r(x,y,22,12,'#927b83');r(x+1,y+1,20,10,'#b49898');r(x+2,y+2,18,8,row<1?'#bca3a1':'#ae969b');r(x+2,y+9,18,1,'#c0a6a4');}
  r(613,133,2,64,'#413748');r(480,195,136,2,'#64576b');
  lantern(d,624,152);wreath(d,623,165,4);
  // Small upper story held above the main roof; vertical trim breaks its board rhythm.
  chimney(d,147,85,17,28);chimney(d,462,62,12,14);
  siding(d,249,73,222,48,'upper');r(251,77,3,39,'#44374d');r(467,76,2,30,'#aa8797');
  r(349,78,69,24,'#3d3346');r(352,79,63,21,'#ad8e8c');r(354,80,59,19,'#684d4d');
  for(let i=0;i<3;i++){const xx=356+i*19;r(xx,81,17,17,'#9e6744');r(xx+1,82,15,15,'#ac7647');r(xx+2,83,13,14,'#ba884c');r(xx+1,97,15,1,'#d4a15b');}
  for(const [x,h] of [[361,8],[370,6],[379,9],[392,7],[405,8]]){r(x-2,96-h,5,h+2,'#c38f51');r(x-1,96-h+1,3,h,'#dba357');r(x,96-h+2,1,h-1,'#ffe697');r(x-1,96,3,1,'#edbd74');r(x,94-h,1,3,'#ffdf82');}
  r(350,99,67,2,'#c1a29b');r(350,101,67,1,'#4c4257');
  // Upper roof: beveled fascia underneath a wind-scoured snow cap.
  const up=[239,88,263,78,286,65,322,65,326,70,476,72,476,76,324,77,321,69,289,69,248,91];
  p(up,'#433448');p([240,87,281,66,291,63,323,63,326,70,475,71,478,74,325,75,322,67,288,67,246,89],'#9487a0');
  p([245,85,282,66,321,57,344,52,383,51,406,55,446,64,473,68,477,72,323,72,322,65,288,65],C.snow2);
  p([276,69,320,58,343,52,388,52,403,56,385,55,350,54,326,59,310,62],C.snow1);
  p([323,69,329,68,357,69,366,68,392,70,427,69,448,70,472,69,477,72,325,72],'#a7aee9');
  r(347,56,2,4,'#938db4');r(347,55,3,1,'#cec8e1');r(419,64,2,3,'#918caf');r(420,63,2,1,C.snow1);
  // Main roof shelf folds around the attic, forming two scalloped snow valleys.
  const eave=[142,118,228,93,290,88,322,91,348,104,373,115,386,120,407,115,437,102,456,94,493,86,509,86,580,101,642,117,645,123,644,128,377,128,372,126,147,126];
  p(eave,'#3d354b');p([142,117,238,92,290,88,323,91,349,103,386,119,442,96,494,85,511,86,588,102,644,118,644,123,375,124,369,122,147,122],'#7a728e');
  roofSnow(d,[139,117,178,108,222,99,261,93,289,89,321,91,341,100,368,111,379,119,394,118,414,110,439,100,457,92,490,86,513,87,554,96,592,103,644,117,643,120,507,120,498,122,377,122,371,120,147,120]);
  p([141,117,202,102,259,93,287,89,317,91,304,92,281,92,249,97,230,101,207,104,191,109,173,111,158,116],C.snow1);
  p([400,116,427,106,449,97,465,91,488,87,511,87,526,90,509,89,490,89,468,94,454,99,432,106,417,114],C.snow1);
  p([153,117,182,115,187,116,215,116,218,117,254,117,259,118,283,117,310,118,322,117,352,117,367,118,373,120,151,120],'#abb2eb');
  p([501,119,517,117,540,119,558,117,574,118,590,116,600,118,626,118,639,117,642,120,503,120],'#afb5ec');
  for(const [x,y,w] of [[183,108,10],[209,109,4],[249,110,8],[277,102,3],[322,101,5],[332,109,7],[369,117,4],[468,97,7],[502,96,9],[524,104,7],[540,101,4],[584,111,9],[612,113,6]]){r(x,y,w,1,'#a1a6d8');r(x-1,y+1,Math.max(2,w-2),1,'#d7d8f6');}
  // Shallow waves in the roof snow follow the fall line; broad pockets collect on the lee side.
  p([154,115,177,110,190,110,200,107,209,107,219,103,229,103,220,105,212,106,203,109,191,110,183,112,170,113,164,116], '#b3b9eb');
  p([200,114,220,110,229,110,248,105,261,104,277,98,291,98,279,100,269,101,260,105,247,106,233,111,222,112,213,115], '#b6bdec');
  p([285,100,289,99,312,98,317,95,324,96,335,101,347,105,337,104,334,103,324,101,319,101,316,99,306,101], '#aab3e5');
  p([351,109,365,113,377,118,388,118,399,116,414,111,432,106,442,101,462,95,468,94,459,98,452,99,442,103,433,108,426,109,412,115,398,119,385,120,376,120,370,117,362,115], '#adb6e7');
  p([461,100,470,98,484,98,496,96,510,96,517,97,505,97,495,98,484,99,475,99,464,101], '#b1b9e8');
  p([522,98,536,100,551,100,565,104,578,105,589,108,604,110,616,115,602,112,583,109,572,109,560,105,545,103,534,103], '#b3bbea');
  p([540,112,551,110,565,110,580,112,588,112,601,115,581,114,570,112,552,112,548,113], '#dadcf7');
  p([237,115,250,114,265,111,279,111,267,113,257,113,250,115], '#d6d9f6');
  // Small roof skylight with a warm pane and packed snow at its foot.
  p([291,89,316,89,314,98,288,99],'#282735');p([293,90,314,90,312,96,290,96],'#78583b');p([293,91,313,91,312,95,291,95],'#edb65e');r(294,91,17,1,'#ffdb82');r(290,98,23,1,'#e0def6');
  // C9 sockets align with the independent light circuit; fixed bulbs use a muted filament.
  const cords=[[151,121,234,121],[239,122,373,122],[378,124,404,124],[500,124,641,124],[245,87,287,66],[287,66,322,66],[325,74,476,74]];
  const lamps=['#937778','#8a7590','#7c9189','#9b876e','#83869f'];
  for(let k=0;k<cords.length;k++){const [x,y,X,Y]=cords[k];l(x,y+1,X,Y+1,'#655968');for(let xx=x;xx<=X;xx+=7){const yy=Math.round(y+(Y-y)*(xx-x)/(X-x));r(xx,yy,2,1,lamps[(Math.floor((xx-x)/7)+k)%lamps.length]);}}
  garland(d,509,549,131,6);garland(d,550,596,131,6);garland(d,596,627,131,6);wreath(d,550,136,7);
  festiveSign(d);
}

export function drawHouseArchitecture(g){architecturalShell(painter(g,0x7652ad));}

function stoop(d){
  const {r,p,n,line,l}=d;
  // Slabs widen into the picture plane. Vertical risers remain exposed through the snow.
  const levels=[
    [282,345,183,279,345,188],[278,342,188,275,341,194],[273,339,194,268,338,201],
    [267,335,201,260,333,209],[257,330,209,249,327,218],[248,326,218,235,322,229],
    [235,320,229,224,316,241],[223,315,241,205,308,255],[207,306,254,198,302,263]
  ];
  for(let i=0;i<levels.length;i++){
    const [a,b,t,c,e,bt]=levels[i],rr=Math.floor((bt-t)*.36)+1;
    p([a,t,b,t,e,bt,c,bt],'#a4a1b7');p([a-1,t,b,t,b-1,t+2,a-3,t+2],C.snow1);
    p([c,bt-rr,e,bt-rr,e-1,bt+1,c-1,bt+1],'#706a82');
    l(c,bt-rr,e-1,bt-rr,'#b5acbb');l(c,bt,e-1,bt,'#544e66');
    const edge=Math.max(1,(bt-t)/2);p([a-5,t,a+8,t,a+5,t+edge,c+17,bt-rr-1,c+4,bt-rr-1,c,bt+1,c-6,bt+1],C.snow1);
    p([b-13,t,b+4,t,e+3,bt,e-8,bt,e-7,bt-rr,e-19,bt-rr,e-17,bt-rr-2,b-4,t+2],C.snow2);
    for(let j=0;j<2;j++){let xx=n(c+15,e-15);r(xx,bt-rr-1,n(3,9),1,j?C.snow2:C.snow1);}
  }
}
function porchDetails(d){
  const {r,p,l,n}=d;
  // Side bench and porch railings sit behind the steps.
  r(248,168,29,3,'#695b65');r(249,167,27,2,C.snow1);r(249,171,2,10,'#766675');r(274,170,2,11,'#6a5b6b');
  r(345,170,22,2,'#8b777b');r(345,169,22,1,C.snow1);for(let x=346;x<=366;x+=4)r(x,172,1,9,'#81727e');
  // Low stone on either side retains snow; irregular cuts keep it distinct from siding.
  for(const [x,y,w] of [[348,191,12],[360,188,20],[337,207,11],[267,193,9]]){
    r(x,y,w,6,'#6b697f');r(x+1,y,w-2,2,'#a6a4bc');r(x+2,y-2,w-5,2,C.snow1);r(x+4,y+2,1,3,'#77758a');
  }
  stoop(d);
}
function wheel(d,x,y,rx,ry){
  const {oval,r}=d;oval(x,y,rx,ry,'#212537');oval(x-1,y,rx-2,ry-1,'#383a4c');
  oval(x+1,y,rx-2,ry-3,'#696b81');oval(x+1,y,Math.max(1,rx-3),ry-4,'#a19eae');
  r(x,y-3,2,6,'#585971');r(x-1,y-1,4,2,'#66687d');r(x+1,y-2,1,2,'#c2bcc9');
}
function vehicle(d){
  const {r,p,l,line,oval}=d;
  // Parked crossover, rear three-quarter view: a single connected body, receding side glass,
  // curved hatch, wheel-arch shadows, split tail lamps and a snowy rear bumper.
  oval(559,207,55,6,'#8189b3');p([503,200,529,195,600,199,617,205,606,211,542,215,508,209],'#747a9d');
  wheel(d,508,194,4,10);wheel(d,537,201,7,14);wheel(d,608,202,5,11);
  const outline=[501,197,502,184,505,177,516,170,524,162,537,157,551,156,588,156,600,158,607,162,605,168,609,172,615,181,616,195,617,200,613,207,548,210,543,207,542,195,539,187,534,187,530,193,529,202,522,203,511,199,508,184,506,184,505,198];
  p(outline,'#343649');
  p([502,193,503,183,509,176,518,170,526,162,538,158,551,157,589,157,599,159,606,162,604,169,609,176,613,182,614,195,609,202,549,207,545,202,544,191,540,185,534,184,530,189,527,198,511,195,509,183,506,183,504,193],'#777f9a');
  p([505,180,516,172,526,163,537,159,552,158,591,158,603,161,602,165,557,167,549,171,537,174,517,181,512,186,509,181],'#9fa9c5');
  // A strip of snow catches lavender sky above the rear spoiler.
  p([526,162,535,157,550,155,582,155,593,156,600,158,607,160,605,162,596,161,579,159,550,159,539,159,531,162],C.snow2);
  l(544,156,581,156,C.snow1);r(551,155,23,1,'#9aa4bf');r(558,155,20,1,'#66738a');
  // Dark side glazing and pillars, with a sky reflected at the top.
  p([518,172,527,164,533,163,531,172,516,176],'#4d4c5b');
  p([534,162,544,161,540,171,532,172],'#454757');
  p([546,161,552,161,549,168,542,171],'#515263');
  p([523,169,528,164,531,164,529,169],'#9c8b83');p([536,163,542,162,539,168,534,170],'#887c7b');
  l(517,175,549,168,'#c1bfd0');l(540,162,537,170,'#595365');
  // Hatch glass faces viewer, unlike the foreshortened side. Narrow bands suggest glass heating.
  p([554,162,598,162,604,165,606,173,594,176,557,176,551,172],'#34384e');
  p([556,163,596,163,602,166,602,170,596,172,562,173,556,170],'#505b76');
  p([557,164,595,164,600,165,600,167,582,166,573,167,559,166],'#65718d');
  p([558,168,568,168,574,170,594,169,599,169,599,171,592,172,561,173],'#454d66');
  l(568,173,590,171,'#2c3043');r(585,171,7,1,'#373c50');
  // Shoulder and specular break along the left-side doors.
  p([509,181,516,177,533,173,548,170,554,175,546,178,529,179,514,185,511,189],'#abb4cb');
  l(513,185,532,178,'#909bb7');l(517,194,527,195,'#c0c4d5');
  line([518,178,516,183,516,191,517,195],'#7a7c91');line([531,174,529,178,527,188,526,193],'#6a718a');
  r(517,178,3,1,'#565b72');r(530,174,4,1,'#535a73');r(507,175,4,2,'#56546a');r(506,175,4,1,'#9a9bad');
  // Rear quarter and hatch. Panels change hue, not just brightness, between snow and warm house.
  p([551,176,561,175,589,175,606,172,611,177,614,185,614,195,607,200,550,204,546,199,546,184],'#a3abc1');
  p([548,182,560,179,606,177,612,181,612,184,605,187,555,189,550,194,547,193],'#b1b8cb');
  p([552,191,560,188,603,186,612,184,612,194,607,197,555,200,549,198],'#959db6');
  line([551,197,561,192,603,190,608,193],'#7e849f');
  line([550,199,558,201,607,198,613,194],'#c3c6d6');
  // Split red lamps nest into the hatch, with black gaskets. No neon glows in the glass.
  p([545,175,554,176,569,175,572,176,568,181,554,182,547,180],'#433b4b');
  p([546,176,555,177,569,176,566,179,554,180,548,179],'#9b4c59');
  l(548,177,560,178,'#e87474');r(562,177,5,1,'#c35d70');r(552,180,7,1,'#aeb3c1');
  p([602,175,608,173,612,177,612,181,606,182,597,180,596,178],'#453c4b');
  p([602,176,608,175,611,178,611,180,606,180,598,179],'#99505a');r(603,176,6,1,'#d77370');
  // Recess, licence plate, hinges and snowy bumper.
  r(576,184,15,6,'#646b87');r(578,184,11,5,'#b3c0d7');r(579,185,9,3,'#8e9eb6');r(580,186,2,1,'#5d6784');r(584,186,3,1,'#646b81');r(582,179,4,1,'#cdd0de');r(583,180,2,1,'#6d7790');
  p([547,200,557,202,603,200,614,196,614,202,608,205,549,208,545,205],'#52586d');
  line([548,201,557,203,605,201,613,198],'#b5bacd');r(550,204,6,1,'#874a57');r(606,202,5,1,'#994c55');
  line([549,207,606,205,613,202],'#363a4d');r(562,205,15,1,'#737a90');r(606,206,3,1,'#404151');
  // Small holiday bow above the plate, a local ornament not a car badge.
  p([579,175,584,176,589,174,589,178,586,178,587,182,584,180,582,182,582,178,579,178],'#923e4a');r(580,175,2,1,'#d36666');r(587,175,2,1,'#d36666');
}
export function drawHouseGroundProps(g){const d=painter(g,0x643b31);porchDetails(d);vehicle(d);}

// Debug/contact-sheet convenience. The game uses the three functions independently.
export function drawHousePlate(g){drawHouseSky(g);drawHouseArchitecture(g);drawHouseGroundProps(g);}
