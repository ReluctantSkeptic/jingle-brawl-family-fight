#!/usr/bin/env python3
"""Side-by-side proof sheet: portrait | ORIGINAL in-game | OLD (rounds 1-2) | NEW pipeline, full body 2x + face 4x.
usage: compare_sheet.py out.png  id:portrait.png:original.png|-:old.png|-:new.png  [more ...]"""
import sys, numpy as np
from PIL import Image, ImageDraw, ImageFont
from sprite_metrics import metrics
FB='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'; F=ImageFont.truetype(FB,24); FS=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',18)
BG=(30,42,74,255)
def body(p): t=Image.new('RGBA',(192,208),BG); t.alpha_composite(Image.open(p).convert('RGBA')); return t.resize((384,416),Image.NEAREST)
def face(p):
    im=Image.open(p).convert('RGBA'); a=np.array(im)[...,3]>128; ys,xs=np.where(a); cx=(xs.min()+xs.max())//2; y0=ys.min()
    t=Image.new('RGBA',(104,104),BG); t.alpha_composite(im.crop((cx-52,y0-4,cx+52,y0+100))); return t.resize((416,416),Image.NEAREST)
def main(out, specs):
    import os
    cols=os.environ.get('LABELS','ORIGINAL in-game|OLD method (round 2)|NEW pipeline').split('|'); CW=384+416+24; PW=312
    W=PW+30+len(cols)*(CW+20); RH=40+416+60; H=70+len(specs)*(RH+20)
    sh=Image.new('RGB',(W,H),(14,18,34)); d=ImageDraw.Draw(sh)
    d.text((14,16),'Same game scale for every sprite: full body 2x, face 4x (nearest-neighbour)',font=F,fill=(255,255,255))
    y=70
    for s in specs:
        pid,por,*sp=s.split(':')
        d.text((14,y),pid,font=F,fill=(255,206,64))
        p=Image.open(por).convert('RGB'); p=p.resize((PW,int(p.height*PW/p.width))); sh.paste(p.crop((0,0,PW,416)),(10,y+40))
        for i,(lab,path) in enumerate(zip(cols,sp)):
            if path=='-': continue
            x=PW+30+i*(CW+20); col=(120,230,140) if i>=len(cols)-int(os.environ.get('NGOOD','1')) else ((255,120,120) if i==1 and 'NGOOD' not in os.environ else (200,205,215))
            d.text((x,y+6),lab,font=F,fill=col)
            sh.paste(body(path),(x,y+40)); sh.paste(face(path),(x+384+24,y+40))
            m=metrics(path); e=m['eye_blobs'][:2]
            d.text((x,y+40+420),f"head {m['head_ratio']:.0%}   eyes {e} px   face {m['face_px']} px   colours {m['colours']}   outline {m['outline_dark']:.0%}",font=FS,fill=col)
        y+=RH+20
    sh.save(out); print(out,sh.size)
if __name__=='__main__': main(sys.argv[1],sys.argv[2:])
