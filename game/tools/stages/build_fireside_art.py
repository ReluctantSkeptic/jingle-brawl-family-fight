"""Fireside Den stage art: gen2.jpg (Grok image) -> 2px pixel grid at 1376x768, palette-limited, purple toe-kick LED restored."""
from PIL import Image
import numpy as np
src=Image.open('gen2.jpg').convert('RGB')
small=src.resize((688,384), Image.LANCZOS)
q=small.quantize(colors=128, method=Image.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB')
big=np.asarray(q.resize((1376,768), Image.NEAREST)).astype(int).copy()
R,G,B=big[...,0],big[...,1],big[...,2]
# toe-kick LED under the oak kitchen cabinet (right side): the generator drew it pale blue; the photo has a purple strip
region=np.zeros(R.shape,bool); region[545:585,1140:1376]=True
led=region & (B>R-5) & (B>G+20)
lum=(0.3*R+0.5*G+0.2*B)/255
purple=np.stack([np.clip(150+90*lum,0,255), np.clip(40+70*lum,0,255), np.clip(200+55*lum,0,255)],-1)
big[led]=purple[led]
print('recolored', int(led.sum()))
out=Image.fromarray(big.astype(np.uint8))
out.save('fireside_1376.png')
