import sys
from PIL import Image
d,pfx,out=sys.argv[1:4]
names=['idle','jab','jab-hit','punch','punch-hit','kick','bigkick','bigkick-hit','special','hit-reaction','run','ko']
ims=[Image.open(f'{d}/{pfx}-{n}.png') for n in names]
w,h=ims[0].size; sh=Image.new('RGB',(w*3,h*4))
for i,im in enumerate(ims): sh.paste(im,((i%3)*w,(i//3)*h))
sh.save(out)
