"""Round-3 check: every fighter's new idle as it stands in a duel, right-facing on the left and
mirrored left-facing on the right, feet on the floor line at the in-game 1.25x scale, 108 px apart."""
import sys;from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from PIL import Image,ImageDraw
from metrics import load,cell,roster
REPO=Path(__file__).resolve().parents[2]
ids=roster(); S=1.25; cols=5; CW,CH=380,300
out=Image.new('RGB',(cols*CW,((len(ids)+cols-1)//cols)*CH+30),(214,226,240)); d=ImageDraw.Draw(out)
d.text((8,8),'In-duel idle standoff: each fighter right-facing (left) vs the same fighter mirrored left-facing (right), 1.25x, centres 108 px apart',fill=(0,0,0))
for n,id in enumerate(ids):
    m,a=load(id); px,py=m['pivot']
    x0=(n%cols)*CW; y0=30+(n//cols)*CH; floor=y0+CH-30
    d.line((x0+10,floor,x0+CW-10,floor),fill=(120,120,140))
    for side,cx in (('right',x0+CW/2-54),('left',x0+CW/2+54)):
        f=m['directions'][side]['idle']['frames'][0]; c=cell(a,f,m['cell'])
        c=c.resize((round(c.width*S),round(c.height*S)),Image.NEAREST)
        out.paste(c,(round(cx-px*S),round(floor-py*S)),c)
    d.text((x0+10,floor+6),id,fill=(0,0,0))
out.save(REPO/'polish/review/directional/idle_standoff_mirrored.png'); print('ok')
