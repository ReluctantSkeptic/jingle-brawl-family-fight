"""Review renders: before/after idle grid, 6-cel idle loops per fighter, 2x GIFs (right + mirrored left),
and an idle->jab->idle strip so the stance-to-attack hand-off can be judged."""
import sys,json,io,subprocess
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from PIL import Image, ImageDraw
from metrics import load, cell, roster
REPO=Path(__file__).resolve().parents[2]; OUT=REPO/'polish/review/directional'; OUT.mkdir(parents=True,exist_ok=True)
GIF=REPO/'polish/tmp/directional_gifs'; GIF.mkdir(parents=True,exist_ok=True)
def base(id):
    b=lambda p: subprocess.run(['git','-C',str(REPO),'show',f'164a952:game/public/img/duel/{id}.{p}'],capture_output=True,check=True).stdout
    return json.loads(b('json')), Image.open(io.BytesIO(b('webp'))).convert('RGBA')
ids=roster(); BG=(236,240,246)
def cels(meta,atlas,row,side='right'): return [cell(atlas,f,meta['cell']) for f in meta['directions'][side][row]['frames']]
# 1) before/after grid
cols=6; W,H=190,222
sheet=Image.new('RGB',(cols*2*W+20,30+((len(ids)+cols-1)//cols)*(H+20)),BG); d=ImageDraw.Draw(sheet)
d.text((8,8),'Duel idle, right-facing: BEFORE (left of each pair) -> AFTER (right). Red line = feet baseline.',fill=(0,0,0))
for n,id in enumerate(ids):
    x=(n%cols)*2*W+(n%cols)*3; y=30+(n//cols)*(H+20)
    for j,(m,a) in enumerate((base(id),load(id))):
        im=cel=cell(a,m['directions']['right']['idle']['frames'][0],m['cell']).crop((33,0,223,208))
        d.line((x+j*W,y+203,x+j*W+W-6,y+203),fill=(220,120,120)); sheet.paste(im,(x+j*W,y),im)
    d.text((x+4,y+H-12),id,fill=(0,0,0))
sheet.save(OUT/'idle_before_after.png')
# 2) idle loop contact sheet + jab hand-off strip, at 1x
strip=Image.new('RGB',(14*128,len(ids)*112),BG); d=ImageDraw.Draw(strip)
for i,id in enumerate(ids):
    m,a=load(id); seq=cels(m,a,'idle')+cels(m,a,'lp')+cels(m,a,'idle')[:2]
    for j,c in enumerate(seq[:14]):
        t=c.crop((0,0,256,208)).resize((128,104)); strip.paste(t,(j*128,i*112),t)
    d.text((2,i*112+2),id,fill=(200,0,0))
strip.save(OUT/'idle_loop_and_jab_handoff.png')
# 3) 2x GIFs
for id in ids:
    m,a=load(id); frames=[]
    for k in range(12):
        r=cels(m,a,'idle','right')[k%6]; l=cels(m,a,'idle','left')[k%6]
        f=Image.new('RGBA',(512,208),BG+(255,)); f.alpha_composite(r,(0,0)); f.alpha_composite(l,(256,0))
        frames.append(f.resize((1024,416),Image.NEAREST).convert('P',palette=Image.ADAPTIVE))
    frames[0].save(GIF/f'{id}_idle_2x.gif',save_all=True,append_images=frames[1:],duration=167,loop=0)
print('ok',OUT)
