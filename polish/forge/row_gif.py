"""usage: py row_gif.py <out_base> <row> <label=prefix> ... (prefix = path without .webp/.json); writes <out_base>.gif and <out_base>_strip.png"""
import json, sys
from PIL import Image, ImageDraw
out, row, specs = sys.argv[1], sys.argv[2], [a.split("=",1) for a in sys.argv[3:]]
def cells(p,r):
    m=json.load(open(p+".json")); at=Image.open(p+".webp").convert("RGBA"); out=[]
    for f in m["directions"]["right"][r]["frames"]:
        c=Image.new("RGBA",(256,208)); c.paste(at.crop((f["x"],f["y"],f["x"]+f["w"],f["y"]+f["h"])),(f["ox"],f["oy"])); out.append(c)
    ms=m["directions"]["right"][r].get("ms"); return out, ms
seqs=[(l,)+cells(p,row) for l,p in specs]
z=1.25; W,H=int(256*z),int(208*z); n=max(len(s[1]) for s in seqs)
dur=seqs[0][2][0] if isinstance(seqs[0][2],list) else (90 if row in ("run","idle") else 110)
frames=[]
for t in range(n*3):
    b=Image.new("RGBA",(W*len(seqs),H+18),(52,56,68,255)); d=ImageDraw.Draw(b)
    for k,(l,cs,_) in enumerate(seqs):
        c=cs[t%len(cs)].resize((W,H),Image.NEAREST); b.alpha_composite(c,(k*W,18)); d.text((k*W+6,3),l,fill="white"); d.line((k*W,18+int(203*z),(k+1)*W,18+int(203*z)),fill=(255,90,90))
    frames.append(b.convert("P",palette=Image.ADAPTIVE))
frames[0].save(out+".gif",save_all=True,append_images=frames[1:],duration=dur,loop=0)
cw=176; st=Image.new("RGB",(80+cw*n,208*len(seqs)),(52,56,68)); d=ImageDraw.Draw(st)
for k,(l,cs,_) in enumerate(seqs):
    d.text((4,k*208+100),l[:12],fill="white")
    for j,c in enumerate(cs): cc=c.crop((40,0,216,208)); st.paste(cc,(80+j*cw,k*208),cc)
    d.line((80,k*208+203,st.width,k*208+203),fill=(255,90,90))
st.save(out+"_strip.png"); print(out, n, dur)
