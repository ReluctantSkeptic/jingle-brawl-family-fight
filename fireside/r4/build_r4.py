"""Fireside Den round 4: rebuild from the freshly generated cohesive room (room_layer_r4.png, from r4_gen3.jpg via prep_r4.py).
No splices: the room is one image. Only the animated pieces are lifted (wreath, 3 stockings) and the glass panes are
cut out so the yard layer shows through. Same atlas layout/manifest keys as v2 so the runtime is unchanged."""
import json, math, random, sys
from PIL import Image, ImageDraw
import numpy as np
from scipy import ndimage
sys.path.insert(0,'../v2')
import palette as P
GAME='/workspace/projects/jb-polish-2p-2026-12-15/game'
pal=np.load('../v2/pal.npy')
def snap1(rgb):
    rgb=np.array(rgb,int); d=(((pal-rgb)**2)*np.array([.9,1.77,.33])).sum(1); return tuple(int(v) for v in pal[d.argmin()])
def snap(a):
    d=((a.reshape(-1,1,3).astype(float)-pal[None])**2*np.array([.9,1.77,.33])).sum(2); return pal[d.argmin(1)].reshape(a.shape)
def hexs(h): return snap1(P.hexrgb(h))
R=np.asarray(Image.open('room_layer_r4.png').convert('RGB')).astype(int)   # 512x270, scene x = layer x - 16
SKY=np.asarray(Image.open('../v2/sky_layer.png').convert('RGB')).astype(int)
H,W,_=R.shape; YF=223; M=16; MS=32
YY,XX=np.mgrid[0:H,0:W]
mx=R.max(2); mn=R.min(2); Sat=np.where(mx>0,(mx-mn)/np.maximum(mx,1),0); Val=mx/255
r,g,b=R[...,0],R[...,1],R[...,2]
def box(x0,y0,x1,y1): m=np.zeros((H,W),bool); m[y0:y1,x0:x1]=True; return m
from masks_r4 import pane_mask
glass,panes,treeocc,right=pane_mask(R)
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
# ---- wreath + stockings lifted off the chimney breast; breast behind them = smooth polynomial fit of the breast
wall=R.copy()
sprites={}; pos={}
L=R.mean(2)
def polyfit(samp,deg,cx,cy,sx,sy):
    xs=(XX-cx)/sx; ys=(YY-cy)/sy
    feats=[(xs**i)*(ys**j) for i in range(deg+1) for j in range(deg+1-i)]
    A=np.stack(feats,-1); out=np.zeros(R.shape,float)
    for c in range(3):
        coef,_,_,_=np.linalg.lstsq(A[samp],R[...,c][samp],rcond=None); out[...,c]=A@coef
    return snap(out).astype(int)
wm=np.load('wreath_m.npy'); wmf=ndimage.binary_fill_holes(wm)
breast=(XX>=273)&(XX<=308)&(YY>=57)&(YY<=111)
isbgw=(L>50)&(R[...,0]>R[...,2]+25)&(R[...,0]<195)
bgW=polyfit(breast&~ndimage.binary_dilation(wmf,iterations=3)&isbgw,2,290,84,20,28)
wall[wmf]=bgW[wmf]
def sprite(mask,x0,y0,x1,y1):
    a=np.zeros((y1-y0,x1-x0,4),np.uint8); m=mask[y0:y1,x0:x1]
    a[...,:3]=R[y0:y1,x0:x1]; a[...,3]=m*255; return Image.fromarray(a,'RGBA')
WX0,WY0,WX1,WY1=268,57,313,112
sprites['wreath']=sprite(wm,WX0,WY0,WX1,WY1); pos['wreath']=[WX0-M,WY0]
sm=np.load('stock_sprite_m.npy'); sfm=np.load('stock_fill_m2.npy')
isbgs=(L>62)&(L<92)&(R[...,0]>R[...,2]+20)
reg=(XX>=265)&(XX<=312)&(YY>=111)&(YY<=140)
bgS=polyfit(reg&~ndimage.binary_dilation(sfm,iterations=2)&isbgs,3,288,125,24,15)
wall[sfm]=bgS[sfm]
# split the stocking mask into 3 sprites at the gaps
lab,n=ndimage.label(sm,structure=np.ones((3,3)))
comps=sorted(range(1,n+1),key=lambda i: np.nonzero(lab==i)[1].mean())
comps=[i for i in comps if (lab==i).sum()>20]
assert len(comps)==3, len(comps)
SY0,SY1=106,140
for k,i in enumerate(comps):
    m=lab==i
    xs=np.nonzero(m)[1]; x0=xs.min(); x1=xs.max()+1
    sprites['stock%d'%k]=sprite(m,x0,SY0,x1,SY1); pos['stock%d'%k]=[int(x0-M),int(SY0)]
sprites['stock3']=Image.new('RGBA',(1,1),(0,0,0,0)); pos['stock3']=[0,-10]
# ---- string-light bulbs (twinkle at runtime)
bulbm=(Sat>0.45)&(Val>0.62)&~box(266,138,318,170)&~box(264,30,316,142)&~glass
bulbm&=~((r>150)&(b>150)&(g<120))       # purple LED
lab,n=ndimage.label(bulbm)
bulbs=[]
for i,sl in enumerate(ndimage.find_objects(lab)):
    ys,xs=np.nonzero(lab[sl]==i+1)
    if len(xs)<1 or len(xs)>14: continue
    cy=int(round(ys.mean()))+sl[0].start; cx=int(round(xs.mean()))+sl[1].start
    c=R[cy,cx]; bulbs.append([int(cx-M),int(cy)]+[int(v) for v in snap1(c)])
# ---- fire: 4 flicker frames of the firebox
FX0,FY0,FX1,FY1=268,146,312,167
base=wall[FY0:FY1,FX0:FX1].copy()
fr=base[...,0]; flame=(fr>120)&(fr>base[...,2]+60)
hot=np.array(hexs('#ffe48a')); red=np.array(hexs('#b31d2a')); org=np.array(hexs('#ff9a3c'))
fires=[]
rng=random.Random(5)
for k in range(4):
    f=base.copy()
    for yy,xx in zip(*np.nonzero(flame)):
        nn=math.sin(xx*1.7+k*2.1)+math.sin(yy*2.3-k*1.3+xx*.4)+rng.uniform(-.6,.6)
        if nn>0.9: f[yy,xx]=hot
        elif nn<-1.0: f[yy,xx]=red
    for yy,xx in zip(*np.nonzero(flame)):
        if yy>0 and not flame[yy-1,xx] and rng.random()<0.35: f[yy-1,xx]=org if rng.random()<.6 else red
    fires.append(Image.fromarray(f.astype(np.uint8)))
pos['fire']=[FX0-M,FY0]
# ---- layers
wallA=np.zeros((YF,W,4),np.uint8); wallA[...,:3]=wall[:YF]; wallA[...,3]=255
wallA[glass[:YF]]=0
floor=wall[YF:].copy()
# low layer: things standing on the floor that belong to the wall plane (the left return wall + oak cabinet corner,
# the tree and its presents) stay locked to the wall; plain floor rows are line-scrolled.
low=np.zeros((H-YF,W,4),np.uint8); low[...,:3]=wall[YF:]
lm=np.zeros((H,W),bool)
for y in range(YF,H):
    xb=60
    while xb<150:
        c=wall[y,xb]
        if c[0]>=0x73 and c[0]-c[2]>=0x30 and c.mean()>80 and xb>95: break
        xb+=1
    lm[y,:xb+2]=True
lm[:YF]=False
lm=ndimage.binary_opening(lm,iterations=1)
low[...,3]=lm[YF:]*255
TRY=YF+9
rail=hexs('#5a2e1a'); tie=hexs('#2a1610')
for x in range(W):
    floor[TRY-YF,x]=rail
    if x%4==0: floor[TRY-YF+1,x]=tie
floor=P.mapimg(Image.fromarray(floor.astype(np.uint8)),pal)
np.save('lowmask_r4.npy',lm)

CATPOS=[200,176]
ORN_POS=[]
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
        cc=hexs(c); dk=snap1(np.array(cc)*0.6); rbc=hexs(rb)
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
     'cat':CATPOS,'orn':ORN_POS,
     'glassTop':80}
js='// Generated by fireside/r4/build_r4.py: atlas rects and positions for the Fireside Den v2 stage (art px, 480x270 grid).\nexport const FIRESIDE = '+json.dumps(man,separators=(',',':'))+';\n'
open(GAME+'/src/firesideAtlas.js','w').write(js)
print('atlas',atlas.size,'colours',len(cols),'bulbs',len(bulbs),'glass',int(glass.sum()))
