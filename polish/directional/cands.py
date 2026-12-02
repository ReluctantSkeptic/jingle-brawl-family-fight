import sys,json;from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent));sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from build_idle import load_src,CFG,hybrid,cell
from PIL import Image,ImageDraw
ids=sys.argv[2].split(',')
out=Image.new('RGB',(8*150,len(ids)*180),(236,240,246));d=ImageDraw.Draw(out)
for i,id in enumerate(ids):
    m,a=load_src(id);r=m['directions']['right'];C=m['cell'];c=CFG[id]
    idle0=cell(a,r['idle']['frames'][0],C)
    for k,f in enumerate(r['run']['frames']):
        h=hybrid(cell(a,f,C),idle0,c['s'],c['frac'],c.get('lean',0.4)).crop((48,0,208,208)).resize((150,195))
        out.paste(h,(k*150,i*180),h);d.text((k*150+4,i*180+2),f'{id} {k}',fill=(200,0,0))
out.save(sys.argv[1])
