"""Shared Fireside Den v2 palette: 44 median-cut colours of the room + sky, plus fixed holiday colours. Nearest-colour mapping, no dither."""
from PIL import Image
import numpy as np
HOLIDAY = ["#0b0d1e","#151a36","#22305e","#3a4f8c","#f6f2e8","#d7dbe6","#a8b4cc",
           "#b31d2a","#e0393e","#ff7a6b","#1f6b33","#2f9a45","#7fd36b","#123d22",
           "#f2b632","#ffe48a","#3b78e7","#8fd0ff","#9b3fd8","#d58cff","#ff9a3c","#5a2e1a","#2a1610"]
def hexrgb(h): return tuple(int(h[i:i+2],16) for i in (1,3,5))
def build(images, n=44):
    w=max(i.width for i in images); h=sum(i.height for i in images)
    both=Image.new('RGB',(w,h)); y=0
    for i in images: both.paste(i,(0,y)); y+=i.height
    q=both.quantize(colors=n, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    p=np.array(q.getpalette()[:n*3]).reshape(-1,3)
    return np.vstack([p, np.array([hexrgb(c) for c in HOLIDAY])]).astype(int)
def mapimg(img, pal):
    a=np.asarray(img.convert('RGB')).astype(int)
    flat=a.reshape(-1,3)
    wts=np.array([0.30,0.59,0.11])*3
    best=np.zeros(len(flat),int); bestd=np.full(len(flat),1e18)
    for i,c in enumerate(pal):
        d=(((flat-c)**2)*wts).sum(1)
        m=d<bestd; best[m]=i; bestd[m]=d[m]
    return pal[best].reshape(a.shape).astype(np.uint8)
