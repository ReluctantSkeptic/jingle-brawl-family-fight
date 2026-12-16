"""Fireside Den v2: chunky 480x270 pixel art (4 screen px per art px), shared ~61-colour palette, parallax layers,
sprites for the alive details. Writes the atlas webp, a still composite and src/firesideAtlas.js.
Inputs: room_layer.png / sky_layer.png / pal.npy from cuts.py (Grok image art, quantized)."""
import json, math, random
from PIL import Image, ImageDraw
import numpy as np
from scipy import ndimage
import palette as P
import r3_edit
GAME='/workspace/projects/jb-polish-2p-2026-12-15/game'
pal=np.load('pal.npy')
def snap(rgb):
    rgb=np.array(rgb,int); d=(((pal-rgb)**2)*np.array([.9,1.77,.33])).sum(1); return tuple(int(v) for v in pal[d.argmin()])
def hexs(h): return snap(P.hexrgb(h))
R=np.asarray(Image.open('room_layer.png').convert('RGB')).astype(int)   # 512x270, scene x = layer x - 16
SKY=np.asarray(Image.open('sky_layer.png').convert('RGB')).astype(int) # 544x270, scene x = sky x - 32
R,_tm=r3_edit.edit(R)   # round 3: right door floor-to-ceiling, tree moved in front of it, left corner window restored
H,W,_=R.shape; YF=222; M=16; MS=32
mx=R.max(2); mn=R.min(2); Sat=np.where(mx>0,(mx-mn)/np.maximum(mx,1),0); Val=mx/255
r,g,b=R[...,0],R[...,1],R[...,2]
def box(x0,y0,x1,y1): m=np.zeros((H,W),bool); m[y0:y1,x0:x1]=True; return m
# ---- windows -> transparent (the yard layer shows through)
glass=(box(24,56,48,142)|box(66,80,174,176)|box(369,90,428,206)|box(7,60,46,173)|box(369,58,428,90)) & (b>r+10) & (mx<120)
glass=ndimage.binary_closing(glass,iterations=1) & (box(24,56,48,142)|box(66,80,174,176)|box(369,90,428,206)|box(7,60,46,173)|box(369,58,428,90))
# ---- moon on the sky layer, only where the sky is open
sky=SKY.copy(); smx=sky.max(2)
mxc,myc,mr=140,74,8
moon=hexs('#f6f2e8'); moon2=hexs('#d7dbe6'); moon3=hexs('#a8b4cc')
for y in range(myc-mr-1,myc+mr+2):
    for x in range(mxc-mr-1,mxc+mr+2):
        d=math.hypot(x-mxc,y-myc)
        if d<=mr and smx[y,x]<90 and sky[y,x,2]>sky[y,x,0]:
            c=moon if d<mr-2 else moon2
            if (x-mxc+2)**2+(y-myc-1)**2<5 or (x-mxc-3)**2+(y-myc+3)**2<3: c=moon3
            sky[y,x]=c
# ---- wreath + stockings: lift off the hood (they jiggle), fill the hood behind them
def lift(x0,y0,x1,y1,thr=30):
    reg=R[y0:y1,x0:x1].copy(); mask=np.zeros(reg.shape[:2],bool); fill=reg.copy()
    for yy in range(y1-y0):
        L=np.median(R[y0+yy,292:297],0); Rr=np.median(R[y0+yy,362:368],0)
        for xx in range(x1-x0):
            t=(x0+xx-294)/(365-294); bg=L*(1-t)+Rr*t
            if np.abs(reg[yy,xx]-bg).sum()>thr: mask[yy,xx]=True
            fill[yy,xx]=bg
    mask=ndimage.binary_opening(mask,iterations=1); mask=ndimage.binary_fill_holes(ndimage.binary_closing(mask,iterations=1))
    return reg,mask,fill
wall=R.copy()
sprites={}; pos={}
def cut(name,x0,y0,x1,y1,thr=30):
    reg,mask,fill=lift(x0,y0,x1,y1,thr)
    rgba=np.zeros((y1-y0,x1-x0,4),np.uint8); rgba[...,:3]=reg; rgba[...,3]=mask*255
    wall[y0:y1,x0:x1][mask]=P.mapimg(Image.fromarray(fill.astype(np.uint8)),pal)[mask]
    sprites[name]=Image.fromarray(rgba,'RGBA'); pos[name]=[x0-M,y0]
# the wreath's inner hole is hood too: mask keeps only the ring/bow
cut('wreath',306,55,361,119,34)
for i,(a,bb) in enumerate([(297,314),(314,332),(332,350),(350,368)]): cut('stock%d'%i,a,106,bb,147,30)
# ---- string-light bulbs: saturated bright clusters (twinkle at runtime)
bulbm=(Sat>0.45)&(Val>0.62)&~box(288,146,372,178)&~box(300,50,370,150)&~box(428,0,512,270)&~glass
bulbm&=~((r>150)&(b>150)&(g<120))       # purple LED
lab,n=ndimage.label(bulbm)
bulbs=[]
for i,sl in enumerate(ndimage.find_objects(lab)):
    ys,xs=np.nonzero(lab[sl]==i+1)
    if len(xs)<1 or len(xs)>14: continue
    cy=int(round(ys.mean()))+sl[0].start; cx=int(round(xs.mean()))+sl[1].start
    c=R[cy,cx]; bulbs.append([cx-M,cy]+[int(v) for v in snap(c)])
# extra multicolour string on the sliding door frame
cols=['#e0393e','#2f9a45','#f2b632','#3b78e7','#ff9a3c']
wire=hexs('#123d22'); k=0
pts=[(x,54) for x in range(368,432,5)]+[(367,y) for y in range(59,200,6)]+[(431,y) for y in range(59,200,6)]
for (x,y) in pts:
    yy=y+(1 if (k%2) else 0) if y==54 else y
    wall[yy,x]=snap(P.hexrgb(cols[k%5])); bulbs.append([x-M,yy]+list(snap(P.hexrgb(cols[k%5])))); k+=1
for x in range(368,432):
    if not any(p[0]==x and p[1] in (54,55) for p in pts): wall[54,x]=wire
lp=[(x,55) for x in range(4,46,5)]+[(3,y) for y in range(60,172,6)]+[(46,y) for y in range(60,172,6)]
for (x,y) in lp:
    yy=y+(1 if (k%2) else 0) if y==55 else y
    wall[yy,x]=snap(P.hexrgb(cols[k%5])); bulbs.append([x-M,yy]+list(snap(P.hexrgb(cols[k%5])))); k+=1
for x in range(4,46):
    if not any(p[0]==x and p[1] in (55,56) for p in lp): wall[55,x]=wire
# ---- fire: 4 flicker frames of the firebox
FX0,FY0,FX1,FY1=290,148,371,177
base=wall[FY0:FY1,FX0:FX1].copy()
fr=base[...,0]; flame=(fr>140)&(fr>base[...,2]+60)
hot=np.array(hexs('#ffe48a')); red=np.array(hexs('#b31d2a')); org=np.array(hexs('#ff9a3c'))
fires=[]
rng=random.Random(5)
for k in range(4):
    f=base.copy()
    for yy,xx in zip(*np.nonzero(flame)):
        n=math.sin(xx*1.7+k*2.1)+math.sin(yy*2.3-k*1.3+xx*.4)+rng.uniform(-.6,.6)
        if n>0.9: f[yy,xx]=hot
        elif n<-1.0: f[yy,xx]=red
    # tips: random flame pixels lick one row up
    for yy,xx in zip(*np.nonzero(flame)):
        if yy>0 and not flame[yy-1,xx] and rng.random()<0.35: f[yy-1,xx]=org if rng.random()<.6 else red
    fires.append(Image.fromarray(f.astype(np.uint8)))
pos['fire']=[FX0-M,FY0]
# ---- layers
wallA=np.zeros((YF,W,4),np.uint8); wallA[...,:3]=wall[:YF]; wallA[...,3]=255
wallA[glass[:YF]]=0
# left cluster (tree + presents) continues below the floor split: it moves with the wall, floor-like pixels stay floor
floorlike=(Sat<0.33)&(Val>0.5)
low=np.zeros((H-YF,W,4),np.uint8); low[...,:3]=wall[YF:]; 
lm=box(r3_edit.TREE_DX-24,YF,r3_edit.TREE_DX+92,H)[YF:]&~floorlike[YF:]
lm=ndimage.binary_opening(lm,iterations=1); low[...,3]=lm*255
floor=wall[YF:].copy()
# floor behind the presents: copy floor rows from the right of the pile
# toy-train track along the back edge of the floor
TRY=YF+9
rail=hexs('#5a2e1a'); tie=hexs('#2a1610')
for x in range(W):
    floor[TRY-YF,x]=rail
    if x%4==0: floor[TRY-YF+1,x]=tie
floor=P.mapimg(Image.fromarray(floor.astype(np.uint8)),pal)
# ---- ASCII sprites
KEY={'s':'#d8e2f2','k':'#2a1610','o':'#ff9a3c','O':'#5a2e1a','w':'#f6f2e8','p':'#ff7a6b','g':'#7fd36b','n':'#0b0d1e','r':'#e0393e','y':'#f2b632',
     'R':'#b31d2a','G':'#1f6b33','b':'#3b78e7','B':'#22305e','s':'#d7dbe6','z':'#f6f2e8','m':'#a8b4cc','x':'#123d22','c':'#8fd0ff'}
def art(rows):
    w=max(len(s) for s in rows); a=np.zeros((len(rows),w,4),np.uint8)
    for y,s in enumerate(rows):
        for x,ch in enumerate(s):
            if ch in KEY: a[y,x,:3]=hexs(KEY[ch]); a[y,x,3]=255
    return Image.fromarray(a,'RGBA')
CAT_SLEEP=[
"......................",
"...k...k..............",
"..kok.kok.kkkkkk......",
"..kooooookooooOOkk....",
".kooooooooOoooooOOk...",
".kokkookkooOooooooOk..",
".koooooooooooOooooOk..",
".kowwwwoooooooOoooOk..",
"..kwwpwkoooooooooOkk..",
"...kkkkooooooooooOkook",
"....kkkkkkkkkkkkkkkkk."]
CAT_BREATH=[CAT_SLEEP[0],
"...k...k..kkkkkk......",
"..kok.kokkooooOOkk....",
"..kooooookoooooOOOk...",
".kooooooooOooooooOk...",
".kokkookkooOooooooOk..",
".koooooooooooOooooOk..",
".kowwwwoooooooOoooOk..",
"..kwwpwkoooooooooOkk..",
"...kkkkooooooooooOkook",
"....kkkkkkkkkkkkkkkkk."]
CAT_TWITCH=list(CAT_SLEEP); CAT_TWITCH[1]="........k............."; CAT_TWITCH[2]="..kkk..kok.kkkkkk....."
CAT_AWAKE=[
"..k....k..............",
".kok..kok.............",
".koookoook............",
"kooooooook............",
"kogkoogkok............",
"koooppoooOk...........",
".kowwwwook.......k....",
"..kwwwwoook.....kok...",
"..kooooooookkkk.kok...",
".koooOoooOoooooOkok...",
".koooOoooOooooooOk....",
".koooooooooooooooOk...",
".kowwkooooooooowwOk...",
"..kkk.kkkkkkkkkkkk...."]
ZZZ=["zzz",".z.","zzz"]
BANG=["r","r","r",".","r"]
SLEIGH=[
"...............................s.s...s.s.",
"...............................ss....ss..",
".....s.....................s.s.ssssr.ssss",
"....sss.......s.s..........ss..sss...sss.",
"...sssss......ss.........ssss.sssssssss..",
".ssssssssss..ssss.......ssssssss.s.s..s..",
"sssssssssssssssss.......s.s...s...s.s.s..",
".ssssssssssssss..ssssssssssssssssssssss..",
"..s.........s............................",
"yyyyyyyyyyyyyy..........................."]
ENGINE=[
"..kk............",
"..kk......kkkk..",
".kkkk.....kcck..",
"krrrrrrrrrkcck..",
"krryrrryrrkrrk..",
"kRRRRRRRRRkRRkk.",
"kyyyyyyyyyyyyyyk",
"kkkkkkkkkkkkkkkk",
".kmk..kmk..kmk..",
"..k....k....k..."]
ENGINE2=[r for r in ENGINE[:8]]+[".kk...kk...kk...","..m....m....m..."]
CAR1=[
"...r.......",
"..rrr.ggg..",
"kkkkkkkkkkk",
"kgggggggggk",
"kgyygggyygk",
"kGGGGGGGGGk",
"kkkkkkkkkkk",
".kmk...kmk.",
"..k.....k.."]
CAR2=[s.replace('g','b').replace('G','B') for s in CAR1]
CAR2[1]="..yyy.rrr.."
ORN=[ ".y.", "rrr", "rRr", ".r."]
ORNG=[".y.","ggg","gGg",".g."]
ORNB=[".y.","bbb","bBb",".b."]
for name,a in [('cat0',CAT_SLEEP),('cat1',CAT_BREATH),('cat2',CAT_TWITCH),('cat3',CAT_AWAKE),('zzz',ZZZ),('bang',BANG),('sleigh',SLEIGH),
               ('eng0',ENGINE),('eng1',ENGINE2),('car1',CAR1),('car2',CAR2),('ornR',ORN),('ornG',ORNG),('ornB',ORNB)]:
    sprites[name]=art(a)
# foreground present piles (bottom corners, in front of the fighters but under their feet line)
def pile(seed,flip=False):
    im=Image.new('RGBA',(46,22),(0,0,0,0)); d=ImageDraw.Draw(im); rnd=random.Random(seed)
    specs=[(0,8,16,14,'#b31d2a','#f2b632'),(13,4,14,18,'#1f6b33','#e0393e'),(25,10,13,12,'#22305e','#f6f2e8'),(35,13,11,9,'#b31d2a','#7fd36b')]
    for (x,y,w,h,c,rb) in specs:
        cc=hexs(c); dk=snap(np.array(cc)*0.6); rbc=hexs(rb)
        d.rectangle([x,y,x+w-1,y+h-1],fill=cc+(255,)); d.rectangle([x,y+h-3,x+w-1,y+h-1],fill=dk+(255,))
        d.line([(x+w//2,y),(x+w//2,y+h-1)],fill=rbc+(255,)); d.line([(x,y+h//2-1),(x+w-1,y+h//2-1)],fill=rbc+(255,))
        d.point([(x+w//2-1,y-1),(x+w//2+1,y-1),(x+w//2-2,y-2),(x+w//2+2,y-2)],fill=rbc+(255,))
        d.rectangle([x,y,x+w-1,y+h-1],outline=hexs('#2a1610')+(255,))
    a=np.asarray(im).copy(); m=a[...,3]>0; a[m,:3]=(a[m,:3]*0.78).astype(np.uint8)   # foreground sits in shadow
    a[m,:3]=P.mapimg(Image.fromarray(a[...,:3]),pal)[m]
    im=Image.fromarray(a,'RGBA'); return im.transpose(Image.FLIP_LEFT_RIGHT) if flip else im
sprites['fgL']=pile(1); sprites['fgR']=pile(2,True)
# ---- assemble atlas
pieces=[('sky',Image.fromarray(sky.astype(np.uint8))),('wall',Image.fromarray(wallA,'RGBA')),('floor',Image.fromarray(floor.astype(np.uint8))),
        ('low',Image.fromarray(low,'RGBA'))]+[('fire%d'%i,f) for i,f in enumerate(fires)]+list(sprites.items())
AW=544; x=y=rowh=0; rects={}
place=[]
for name,im in pieces:
    if x+im.width>AW: x=0; y+=rowh+1; rowh=0
    rects[name]=[x,y,im.width,im.height]; place.append((name,im,x,y)); x+=im.width+1; rowh=max(rowh,im.height)
atlas=Image.new('RGBA',(AW,y+rowh),(0,0,0,0))
for name,im,px,py in place: atlas.paste(im.convert('RGBA'),(px,py))
atlas.save(GAME+'/public/img/stages/fireside-v2.webp',lossless=True,method=6)
cols=set(map(tuple,np.asarray(atlas)[np.asarray(atlas)[...,3]>0][:,:3]))
# still composite at rest (preview / fallback)
still=Image.new('RGBA',(480,270)); still.paste(Image.fromarray(sky.astype(np.uint8)).crop((MS,0,MS+480,270)),(0,0))
fl=Image.fromarray(floor.astype(np.uint8)).crop((M,0,M+480,H-YF)); still.paste(fl,(0,YF))
wc=Image.fromarray(wallA,'RGBA').crop((M,0,M+480,YF)); still.alpha_composite(wc,(0,0))
still.alpha_composite(Image.fromarray(low,'RGBA').crop((M,0,M+480,H-YF)),(0,YF))
still.paste(fires[0],(FX0-M,FY0))
for nm in ['wreath','stock0','stock1','stock2','stock3']: still.alpha_composite(sprites[nm],tuple(pos[nm]))
still.convert('RGB').save(GAME+'/public/img/stages/fireside-v2-still.webp',lossless=True)
still.convert('RGB').save('still_v2.png')
man={'W':480,'H':270,'YF':YF,'M':M,'MS':MS,'trackY':TRY,'rects':rects,'pos':pos,'bulbs':bulbs,
     'cat':[196,178],'orn':[[200,52,12,'ornR'],[228,58,16,'ornG'],[258,50,10,'ornB'],[273,54,14,'ornR'],[86,62,9,'ornG'],[118,48,11,'ornB']],
     'glassTop':80}
js='// Generated by tools/stages/fireside_v2/build_v2.py: atlas rects and positions for the Fireside Den v2 stage (art px, 480x270 grid).\nexport const FIRESIDE = '+json.dumps(man,separators=(',',':'))+';\n'
open(GAME+'/src/firesideAtlas.js','w').write(js)
print('atlas',atlas.size,'colours',len(cols),'bulbs',len(bulbs),'glass',int(glass.sum()))
