// Original indexed evergreen artwork, drawn at the stage's 688 x 384 logical resolution.
// Each root is fixed; woody elbows, secondary shoots and their ornaments share a wind
// chain. Only integer-coordinate pixels are ever put on stage; no scene image is sampled.
const W=688,H=384, TAU=Math.PI*2, round=Math.round, sin=Math.sin;
const P=[
  null, '#111426','#172335','#203641','#284942','#31624f','#4d7863','#739284',
  '#5f698e','#8993c2','#b9c9ef','#e2e9ff','#494052','#694954','#93655d',
  '#192039','#202b47','#2b3c58','#435571','#566c8f','#7788af','#9caed8',
  '#34263d','#6c3e50','#b56b56','#e28f59','#ffe497',
  '#442848','#8c354a','#ef3f56','#ff8796','#ffcfb3',
  '#1c3650','#265c88','#2e9fe0','#8cecf7','#e8fcfb',
  '#30284e','#684a85','#b446d3','#f1a4ed','#ffe4f4',
  '#273d36','#49784e','#77c756','#c5ec80','#f5f8b6',
  '#532d44','#b35341','#fa8553','#ffd17c','#fff5c2',
];
const rgb=P.map(h=>h?parseInt(h.slice(1),16):0);
const rng=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
function canvas(w,h){
  const c=typeof OffscreenCanvas==='function'?new OffscreenCanvas(w,h):document.createElement('canvas');c.width=w;c.height=h;return c;
}
// Pack generated CELs into one texture sheet at launch. Painting 2,000 tiny canvases as
// separate GPU surfaces needlessly stalls some phones; the renderer needs only these atlases.
const ATLAS=512, sheets=[];
function fitTile(w,h){
  let s=sheets[sheets.length-1];if(s&&s.x+w>ATLAS){s.x=0;s.y+=s.row;s.row=0;}
  if(!s||s.y+h>ATLAS){const cel=canvas(ATLAS,ATLAS),g=cel.getContext('2d');s={cel,g,image:g.createImageData(ATLAS,ATLAS),x:0,y:0,row:0};sheets.push(s);}
  const tile={sheet:s,sx:s.x,sy:s.y,w,h};s.x+=w;s.row=Math.max(s.row,h);return tile;
}
function pixels(w,h){
  const a=new Uint8Array(w*h);
  const p=(x,y,k)=>{x=round(x);y=round(y);if(x>=0&&x<w&&y>=0&&y<h)a[y*w+x]=k;};
  const span=(l,r,y,k)=>{y=round(y);if(y<0||y>=h)return;l=Math.max(0,Math.ceil(l));r=Math.min(w-1,Math.floor(r));if(r>=l)a.fill(k,y*w+l,y*w+r+1);};
  const line=(x,y,xx,yy,k)=>{x=round(x);y=round(y);xx=round(xx);yy=round(yy);
    const dx=Math.abs(xx-x), dy=-Math.abs(yy-y), sx=x<xx?1:-1,sy=y<yy?1:-1;let e=dx+dy;
    for(;;){p(x,y,k);if(x===xx&&y===yy)break;let d=e*2;if(d>=dy){e+=dy;x+=sx;}if(d<=dx){e+=dx;y+=sy;}}
  };
  return {p,span,line,finish(){const o=fitTile(w,h),d=o.sheet.image.data;
    for(let y=0;y<h;y++)for(let x=0,k=((o.sy+y)*ATLAS+o.sx)*4;x<w;x++,k+=4){const q=a[y*w+x];if(!q)continue;const z=rgb[q];d[k]=z>>>16;d[k+1]=z>>>8&255;d[k+2]=z&255;d[k+3]=255;}return o;}};
}
// Draw a single spray of several needled shoots. Hand-directed stamps have separate
// wood, under-needles, sunward needles, and snow cornices that follow the same stem.
function spray(seed, length, drop, dir, frost, far, rise){
  const r=rng(seed),w=length+13,h=drop+21+Math.abs(rise),ox=dir>0?5:w-6,oy=8+Math.max(0,rise),im=pixels(w,h);
  const tx=u=>ox+dir*length*u;
  const ty=u=>oy-rise*u+sin(u*Math.PI)*1.8;
  const deep=far?15:1, shade=far?16:2, mid=far?16:3, leaf=far?17:4,edge=far?18:5, ice=far?19:8,slate=far?20:9,snow=far?21:10,white=far?10:11;
  const feathers=[];
  for(let j=0,n=Math.max(4,round(length*.87));j<n;j++){
    const t=(j+r()*.45)/n, len=(drop*(.45+.58*sin(Math.PI*(t*.87+.03)))+1)*( .71+r()*.46);
    feathers.push({u:t,x:tx(t),y:ty(t),reach:(2.4+len*.65)*(1-t*.33),len,v:r()});
  }
  // Contiguous clumps give the trees a real silhouette; needles only break its edges.
  for(const f of feathers){
    const ex=f.x+dir*f.reach,ey=f.y+f.len;
    const pts=round(f.len);
    for(let y=0;y<=pts;y++){
      const t=y/Math.max(1,pts),curve=t*t*.55+t*.45,cx=f.x+(ex-f.x)*curve;
      const radius=(1-t)*Math.min(4.1,1.6+f.len*.25);
      im.span(cx-radius,cx+radius,f.y+y,t>.76?shade:deep);
    }
    im.line(f.x,f.y,ex,ey-1,shade);
    if(f.v>.15)im.line(f.x+dir,f.y+1,ex-dir,ey-2,mid);
    if(f.v>.39)im.line(f.x+dir,f.y+1,ex-dir*2,ey-3,leaf);
    if(f.v>.7)im.line(ex-dir*3,ey-3,ex-dir,ey-2,edge);
  }
  im.line(tx(0),ty(0)+1,tx(.47),ty(.47)+1,mid);im.line(tx(.47),ty(.47)+1,tx(1),ty(1)+1,leaf);
  for(let j=0;j<length*.38;j++){const u=r(),x=tx(u),y=ty(u),n=1+r()*3;im.line(x,y,x+dir*n,y-n*.5,r()>.58?edge:leaf);}
  // Broken pillows of snow, not a geometrically smooth triangular fill or random speckle.
  let cur=-.03+r()*.12;
  while(cur<.98){
    const gap=far?.1+r()*.2:.035+r()*.115, width=far?.29+r()*.58:.12+r()*.29;
    if(r()<frost){
      const end=Math.min(1.04,cur+width),weight=(far?1.6:1.25)+r()*(far?2.1:2.6);
      for(let step=0,n=Math.ceil((end-cur)*length);step<=n;step++){
        const q=step/Math.max(1,n),u=cur+q*(end-cur),x=tx(u),y=ty(Math.min(1,Math.max(0,u)));
        const wave=Math.pow(Math.max(0,sin(q*Math.PI)),.48),th=round(wave*weight);
        im.line(x,y-th-1,x,y+1.5,ice);im.line(x,y-th-1,x,y+.1,slate);
        if(th>0)im.line(x,y-th-1,x,y-1,snow);if(th>1&&q<.76)im.p(x,y-th-1,white);
        if(q>.67&&q<.82&&th>=2)im.p(x,y+2,slate);
      }
    }
    cur+=width+gap;
  }
  return {cel:im.finish(),ox,oy};
}
function trunk(g,root,tip,width,col){
  const [x,y]=root,[xx,yy]=tip,n=Math.max(1,Math.abs(xx-x),Math.abs(yy-y)),k0=width*.5;
  g.fillStyle=P[col];
  for(let j=0;j<=n;j++){const u=j/n,k=Math.max(.35,k0*(1-u)),cx=round(x+(xx-x)*u),cy=round(y+(yy-y)*u);
    for(let v=-Math.floor(k);v<=Math.floor(k);v++){const rw=round(Math.sqrt(Math.max(0,k*k-v*v)));g.fillRect(cx-rw,cy+v,2*rw+1,1);}}
}
function line(g,x,y,xx,yy,k,width=1){
  g.fillStyle=P[k];x=round(x);y=round(y);xx=round(xx);yy=round(yy);
  const dx=Math.abs(xx-x),dy=-Math.abs(yy-y),sx=x<xx?1:-1,sy=y<yy?1:-1;let err=dx+dy;
  for(;;){g.fillRect(x,y,width,width);if(x===xx&&y===yy)break;const d=2*err;if(d>=dy){err+=dy;x+=sx;}if(d<=dx){err+=dx;y+=sy;}}
}
const bulbRamps=[[22,23,24,25,26],[27,28,29,30,31],[32,33,34,35,36],[37,38,39,40,41],[42,43,44,45,46],[47,48,49,50,51]];
function ornament(g,x,y,l,lit){
  x=round(x);y=round(y);const q=bulbRamps[l.color];
  const rect=(dx,dy,w,h,c)=>{g.fillStyle=P[c];g.fillRect(x+dx,y+dy,w,h);};
  if(l.big){
    rect(0,-3,1,2,12);rect(-1,-1,3,1,q[1]);rect(-2,0,5,3,q[2]);rect(-1,3,3,1,q[1]);rect(1,2,1,1,q[1]);
    rect(-1,0,2,2,q[3]);rect(-1,0,1,1,lit?q[4]:q[3]);rect(0,3,1,1,q[2]);
  }else{
    rect(0,-1,1,2,q[2]);rect(0,-1,1,1,lit?q[4]:q[3]);
  }
}
// A cedar bears flat, palm-like fans, unlike a black spruce. Draw its leaf mass as
// connected scales, then lay an irregular, load-bearing snow bank over the upper edge.
function cedarSpray(seed,length,drop,dir,frost,rise){
  const r=rng(seed),w=length+15,h=drop+rise+20,ox=dir>0?5:w-6,oy=rise+7,im=pixels(w,h);
  const zz=r()*4,dy=r()*3, arch=2+r()*2,contour=[], widths=[],snows=[];
  const nearWhite=r()>.78, step=3+round(r()*2), offsets=[];
  for(let j=0;j<length+10;j+=step)offsets.push([r()*2, r()*3, r()*1.6]);
  const snowStart=-.15+r()*.23,snowEnd=.75+r()*.25;
  for(let j=-3;j<=length+2;j++){
    const u=(j+3)/(length+5),n=Math.floor((j+3)/step),f=(j+3)%step/step,prev=offsets[n],next=offsets[Math.min(n+1,offsets.length-1)];
    const wave=Math.max(0,sin(Math.PI*Math.pow(u,.85))),cap=Math.pow(wave,.52);
    const cy=oy-rise*u+sin(Math.PI*u)*1.3;
    const top=round(cy-cap*(arch+prev[0]*(1-f)+next[0]*f));
    const bottom=round(cy+cap*(drop*.71+prev[1]*(1-f)+next[1]*f*.9));
    const x=round(ox+dir*j);contour.push([x,top,bottom]);widths.push(cap);
    const border=round(top+(bottom-top)*(.72+sin(u*10+zz)*.10));
    im.line(x,top,x,bottom,2);im.line(x,top,x,border,3);
    if(border-top>2)im.line(x,top,x,border-1,4);
    if(wave>.27&&border-top>3)im.line(x,top,x,round(top+(border-top)*.48+sin(u*11+dy)),5);
    const snowThick=frost>.86?3.5:frost>.7?2.1:frost>.44?.9:0;
    const roof=round(top-snowThick*cap),snEnd=round(top+.2+cap*(1.7+prev[2]));
    snows.push([x,roof,snEnd]);
  }
  // Each offshoot is a little nested chevron, not uncorrelated noisy pixels.
  for(let j=2;j<length+2;j+=2+round(r()*2)){
    let [x,top,bottom]=contour[j],y=round(top+(bottom-top)*(.25+r()*.42)),k=dir*(2+r()*3);
    im.line(x,y,x+k,y+1,4);im.line(x+k,y+1,x+k+dir,y+2,r()>.5?6:5);
    im.line(x+dir,bottom-1,x+dir*(2+r()*3),bottom+1+r()*2,2);
  }
  const t0=r(),covered=t0<Math.min(.99,frost+.13);
  if(covered){
    const chunk=frost>.82?1:frost>.63?.8:.35+r()*.27;
    const gap=r()>.55?.25+r()*.42:2, gapW=.05+r()*.12;
    for(let j=0;j<snows.length;j++){
      const u=j/(snows.length-1),[x,top,bottom]=snows[j];if(u<snowStart||u>snowEnd||u>chunk||u>gap&&u<gap+gapW||widths[j]<.16)continue;
      const lip=round(bottom-(1-widths[j])*1.5);
      im.line(x,top,x,lip,8);if(lip>=top)im.line(x,top,x,Math.max(top,lip-1),9);
      if(lip>top+1)im.line(x,top,x,lip-2,10);
      if(nearWhite&&u>.22&&u<.57&&lip>top+2)im.p(x,top,11);
    }
  }
  return {cel:im.finish(),ox,oy};
}
let serial=65097;
function piece(a,x,y,len,d,dir,frost,far,rise,u,orn){
  const next=()=>((serial=Math.imul(serial,1664525)+1013904223>>>0));
  const s=far?spray(next(),Math.max(3,round(len)),Math.max(2,round(d)),dir,frost,true,round(rise)):cedarSpray(next(),Math.max(3,round(len)),Math.max(2,round(d)),dir,frost,round(rise));
  a.parts.push({x,y,u,phase:(next()%999)/177,...s,orn});
}
function arm(tree,baseX,baseY,x,y,depth,idx){
  const arm={baseX,baseY,x,y,depth,idx,phase:(idx*2.39996+tree.phase)%TAU,parts:[]};tree.arms.push(arm);return arm;
}
function pine(x,y,h,w,seed,amp, snowiness=1){
  const r=rng(seed),phase=r()*TAU,tip=x-2+r()*4,top=y-h;
  const tr={x,y,phase,amp,arms:[],wood:[[x,y,tip,top,Math.max(2,round(w/9)),15]],far:true,stem:[x,y,tip,top,w,h,seed]};
  const count=Math.round(h/9);
  for(let j=count-1;j>=0;j--){
    // Bottom boughs are more open. Work upwards so upper, snow-laden fans overlap them.
    const v=(j+.6)/count,side0=r()>.5?1:-1;
    for(const side of [side0,-side0]){
      const bX=x+(tip-x)*(1-v), by=top+h*(.06+v*.88)+r()*3;
      const len=Math.max(3,w*Math.pow(v,.8)*(.68+r()*.31))*(side<0?1.04:1);
      const lift=(3+len*.20)*(.55+r()*.9), idx=j*2+(side>0?1:0),a=arm(tr,bX,by,bX+len*side,by-lift,v,idx);
      for(const u of [.06+r()*.08,.25+r()*.17,.52+r()*.13,.77+r()*.08]){
        const xx=bX+side*len*u, yy=by+sin(Math.PI*u)*(len*.065+1.6)-lift*u, n=len*(u>.8?.24:.34)+1;
        piece(a,xx,yy,n,2+len*.10,side,(u<.22?.06:.22+.48*r())*snowiness,true,lift*(n/len)*(u>.6?1.4:.8)+r()*1.5,u,null);
      }
      if(j%3!==2&&len>12)piece(a,bX+side*len*.42,by+1,len*.25,3+len*.08,side,.25*snowiness,true,-1,.45,null);
    }
  }
  // Foreshortened boughs face the viewer, crossing the centre line at uneven heights
  // instead of leaving a stack of symmetrical holes above the trunk.
  for(let u=.1,j=0;u<.89;u+=.055+r()*.064,j++){
    const bx=x+(tip-x)*(1-u),by=top+u*h,d=r()>.48?1:-1,len=2+w*u*(.18+r()*.22);
    const a=arm(tr,bx,by,bx+d*len,by+2,u,50+j);
    piece(a,bx-d*len*.25,by+2,len,.8+len*.27,d,.13+.35*r(),true,-1,.35,null);
    piece(a,bx+d*len*.33,by+3,len*.65,2+len*.21,d,.2+.41*r(),true,1,.8,null);
  }
  return tr;
}
// Ground plans are hand blocked in scene coordinates. The little cedar left of the tall
// garden cedar has its own trunk, crown and wind phase; their overlapping sprays aren't one mask.
const GARDENS=[
  {x:82,y:233,phase:.77,amp:2.25, seed:7167,
    wood:[[82,233,77,190,10],[80,232,44,201,7],[78,229,113,195,7],[82,230,142,203,5],[77,230,22,210,4],[83,228,156,188,3],[80,230,67,176,4]],
    // attachment, twig tip, canopy thickness, snow cover
    fans:[[63,164,12,145,10,.99],[62,162,36,141,11,.98],[74,157,54,140,11,.99],[77,159,96,140,11,.99],[100,159,128,143,10,.98],[131,161,158,145,11,.98],[149,167,186,151,10,.96],
    [70,177,28,143,12,.94],[72,174,89,137,13,1],[88,173,139,141,13,.97],[122,176,174,148,13,.94],
    [45,176,-10,148,13,.9],[130,175,201,157,12,.82],[65,183,9,159,15,.91],[77,179,66,149,15,.95],[82,183,116,149,14,.98],
    [109,182,160,157,14,.9],[135,190,216,169,13,.79],[30,192,-12,166,15,.8],[63,194,20,169,14,.77],[80,193,59,161,15,.82],[85,193,103,166,15,.83],
    [95,190,147,171,14,.76],[124,194,187,177,15,.63],[88,198,53,180,15,.6],[55,198,-8,182,14,.39],[76,203,15,188,15,.39],
    [92,204,73,179,14,.49],[94,204,123,181,13,.47],[101,205,164,187,14,.45],[130,202,208,182,11,.49],
    [37,205,-9,195,12,.22],[72,204,42,194,13,.34],[98,205,112,191,13,.24],
    [53,209,0,195,12,.29],[76,212,26,196,14,.23],[88,212,58,190,13,.27],[94,210,116,193,14,.24],[108,212,150,196,13,.29]],
  },
  {x:381,y:191,phase:2.67,amp:1.5,seed:2954,
    wood:[[381,191,381,152,5],[382,188,363,164,4],[380,186,399,162,4]],
    fans:[[379,165,380,150,8,.9],[381,163,394,147,8,.95],[376,165,359,152,8,.92],[381,167,406,153,9,.8],
    [378,170,341,160,9,.78],[381,173,362,157,10,.77],[383,172,409,161,9,.71],[380,175,350,165,9,.50],[386,174,413,166,8,.5]]},
  {x:460,y:200,phase:4.51,amp:2.0,seed:78371,
    wood:[[460,200,458,126,6],[460,193,441,152,4],[459,184,481,147,4],[459,189,421,161,3],[459,186,497,156,3]],
    fans:[[458,132,449,111,8,.96],[458,131,467,111,8,1],[455,139,432,120,8,.93],[461,137,481,119,9,.97],
    [454,146,420,129,10,.96],[457,144,444,125,9,.94],[460,144,472,125,9,.97],[465,147,492,132,10,.87],
    [451,155,409,142,10,.85],[455,152,431,135,10,.87],[459,153,462,134,9,.88],[464,153,487,137,10,.90],[470,156,504,145,10,.84],
    [449,164,397,152,11,.83],[454,162,428,146,11,.81],[461,163,455,145,10,.85],[465,164,484,149,10,.83],[472,165,514,153,11,.8],
    [452,172,399,162,10,.63],[455,171,437,153,11,.69],[462,172,474,155,10,.77],[470,172,506,160,10,.65],
    [453,177,422,166,9,.58],[462,177,450,163,9,.62],[467,177,486,166,9,.64]]}
];
function garden(spec){
  const r=rng(spec.seed),tr={...spec,far:false,arms:[]};
  for(let i=0;i<spec.fans.length;i++){
    const [bx,by,ex,ey,d,frost]=spec.fans[i], dir=ex>bx?1:-1, dx=ex-bx,dy=ey-by;
    const a=arm(tr,bx,by,ex,ey,d,i), small=spec.x===381,n=small?3:4;
    for(let j=0;j<n;j++){
      const u=(j+.22+r()*.2)/n, fx=bx+dx*u, fy=by+dy*u-sin(Math.PI*u)*(small?1.1:2.5),fork=(j%2===0)?-dir:dir;
      const k=(small?.7:1)*(.8+r()*.34);
      piece(a,fx,fy,(6+Math.abs(dx)*.17)*k,d*(.53+.31*r()),fork,frost*.76,false,1+r()*2,u,null);
      const lamp = r()<(small?.02:.05)?{color:Math.floor(r()*bulbRamps.length),big:!small&&r()<.24,lit:r()*TAU,dx:dir*(4+r()*4),dy:3+r()*3}:null;
      piece(a,fx,fy-1,(7+Math.abs(dx)*.22)*k,d*(.61+.34*r()),dir,frost,false,2+r()*3,u,lamp);
    }
    piece(a,ex-dir*3,ey,4+r()*4,d*.41,dir,frost*.75,false,2,1,null);
  }
  const strings=spec.x===82?[
    [[0,159],[26,164],[57,153],[90,157],[115,149],[147,157],[169,151],[201,164]],
    [[0,171],[26,180],[53,178],[78,168],[105,179],[130,175],[150,165],[177,178],[208,174]],
    [[4,193],[35,204],[57,201],[83,188],[113,198],[141,196],[167,181],[192,185]]
  ]:spec.x===460?[
    [[417,133],[433,137],[454,125],[471,129],[486,126]],
    [[407,145],[427,151],[447,145],[465,149],[481,140],[500,148]],
    [[401,160],[421,166],[441,157],[462,166],[484,155],[506,160]]
  ]:[[[345,159],[366,168],[379,162],[395,167],[409,163]]];
  tr.lights=[];
  for(const pts of strings){
    for(let i=1;i<pts.length;i++){const [x0,y0]=pts[i-1],[x1,y1]=pts[i],n=Math.max(2,round((x1-x0)/5));
      for(let j=0;j<n;j++){
        const v=j/n, x=x0+(x1-x0)*v,y=y0+(y1-y0)*v+sin(v*Math.PI)*1.4;
        // Attach to an actual nearby flexible twig, rather than overlaying a still garland.
        let near,dist=Infinity;for(const a of tr.arms)for(const p of a.parts){const dd=(p.x-x)**2+(p.y-y+2)**2;if(dd<dist){dist=dd;near=[a,p];}}
        if(dist>130)continue;
        const color=Math.floor(r()*bulbRamps.length), big=j===1&&r()<(spec.x===381?.5:.98);
        tr.lights.push({x,y,a:near[0],p:near[1],o:{color,big,lit:r()*TAU}});
      }
    }
  }
  return tr;
}
let scene=null;
function init(){
  // Tall, iced black spruce; small outlying conifers form the deeper forest on either side.
  const back=[[4,112,57,19,321,.94,.58],[36,114,83,26,1244,1.14,.71],[148,104,94,31,6791,1.2,.88],
    [275,85,75,34,4416,1.1,.7],[553,108,85,32,87,1.3,.83],[671,105,74,24,549,1.1,.78],
    [605,112,136,43,5424,1.85,.94],[624,106,116,32,7886,1.6,.87],
    [98,139,174,63,790,2.65,1.2],[223,90,146,77,33451,2.55,1.18],[520,91,140,64,72715,2.75,1.24]].map(v=>pine(...v));
  const front=GARDENS.map(garden), wood={};
  for(const sheet of sheets){sheet.g.putImageData(sheet.image,0,0);sheet.image=null;}
  for(const [name,trees] of Object.entries({back,front})){
    const img=canvas(W,H),g=img.getContext('2d');
    for(const tree of trees)if(tree.stem){
      // The sheltered side of the spruce retains needles between its long hanging
      // limbs. A dark, ragged core keeps starlight out of thick central foliage.
      const [x,y,tip,top,w,h,seed]=tree.stem,random=rng(seed+39);
      let a=.6,b=.72,da=0,db=0;
      for(let j=0;j<h*.96;j++){
        const u=j/h;if(j%4===0){da=(.38+random()*.87-a)/4;db=(.38+random()*.93-b)/4;}a+=da;b+=db;
        const width=w*Math.min(u,Math.max(0,(.97-u)*3))*.68,xc=tip+(x-tip)*u,left=round(xc-width*a),right=round(xc+width*b),cy=top+j;
        g.fillStyle=P[15];g.fillRect(left,cy,Math.max(1,right-left),1);
        if(width>2){g.fillStyle=P[16];const offset=round(width*(.28+.17*sin(j*.16)));g.fillRect(left,cy,Math.max(1,round(width*.49)),1);g.fillRect(round(xc+offset),cy,Math.max(1,round(width*.14)),1);}
      }
    }
    for(const tr of trees)for(const [x,y,xx,yy,w,k] of tr.wood){trunk(g,[x,y],[xx,yy],w,k||22);if(!tr.far){line(g,x-1,y-1,xx,yy,12);if(w>=4)line(g,x+1,y-3,xx,yy+5,13);}}
    wood[name]=img;
  }
  return {back,front,wood};
}
function drawTree(c,tr,t){
  const wind=.76*sin(t*.97-tr.x*.004)+.36*sin(t*1.62+tr.phase)+.17*sin(t*2.68+tr.phase*.61);
  const parked=[];
  for(const a of tr.arms){
    const limb=tr.amp*(wind+.42*sin(t*1.51+a.phase)+.17*sin(t*2.09+a.phase*.67));
    const vert=tr.amp*(.27*sin(t*1.56-tr.x*.004+a.phase*.21)+.29*sin(t*1.96+a.phase));
    // The elbow takes a little wind; each distal shoot bends farther and at its own lag.
    for(const p of a.parts){
      const u=p.u,v=u*u, flex=sin(t*1.88+p.phase+a.phase*.31);
      const dx=round((.19+u*.81)*limb+v*.5*flex),dy=round((.12+.88*v)*vert+v*.34*flex);
      const x=round(p.x)+dx,y=round(p.y)+dy;p.dx=dx;p.dy=dy;
      const {sheet,sx,sy,w,h}=p.cel;c.drawImage(sheet.cel,sx,sy,w,h,x-p.ox,y-p.oy,w,h);
      if(p.orn)parked.push([x+p.orn.dx,y+p.orn.dy,p.orn]);
    }
  }
  if(tr.lights)for(const l of tr.lights)parked.push([l.x+l.p.dx,l.y+l.p.dy,l.o]);
  for(const [x,y,o] of parked)ornament(c,x,y,o,sin(t*1.65+o.lit)>.02);
}
// Cached poses cap pixel animation at 12fps; display, physics and control loops are independent.
const cache={};
export function drawHouseTrees(c,t,layer,reduce=false){
  if(layer!=='front'&&layer!=='back')return;
  if(!scene)scene=init();
  const tick=reduce?0:Math.floor((Number.isFinite(t)?t:0)*12);
  let slot=cache[layer];if(!slot){const image=canvas(W,H);slot=cache[layer]={image,ctx:image.getContext('2d'),tick:NaN};slot.ctx.imageSmoothingEnabled=false;}
  if(slot.tick!==tick){slot.ctx.clearRect(0,0,W,H);slot.ctx.drawImage(scene.wood[layer],0,0);for(const tree of scene[layer])drawTree(slot.ctx,tree,tick/12);slot.tick=tick;}
  c.drawImage(slot.image,0,0);
}
