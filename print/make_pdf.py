from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import letter
from reportlab.lib.units import inch
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import Color, black
from PIL import Image
import os, math
F='/usr/share/fonts/truetype/sand-box/google/Comic Relief/'
pdfmetrics.registerFont(TTFont('CR',F+'ComicRelief-Regular.ttf'))
pdfmetrics.registerFont(TTFont('CRB',F+'ComicRelief-Bold.ttf'))
RED=Color(.75,.12,.15); GREEN=Color(.1,.45,.2)
FACES='/workspace/projects/xmas-family-brawl/public/img/faces/'
SRC='/workspace/projects/ares-src/public/previews/'
TMP='/workspace/projects/xmas-scratch/cs/'
def portrait(key):
    # returns image path or None
    m={'Gracie':FACES+'gracy.webp'}
    p=m.get(key) or FACES+key.lower()+'.webp'
    if key in('Inna','Slavic'):
        im=Image.open(SRC+key.lower()+'.webp').convert('RGB')
        w,h=im.size; im=im.crop((0,0,w,int(h*0.72))); out=TMP+key+'_crop.png'; im.save(out); return out
    if key=='Grandpa-K': p=FACES+'grandpa.webp'
    if os.path.exists(p):
        out=TMP+os.path.basename(p)+'.png'; Image.open(p).convert('RGB').save(out); return out
    return None
STAS=['Yuriy','Inna','Ares','Mars','Grandpa','Grandma','Vasily','Ally B','Esther','Abby','Gracie','Esty','Roman','Slavic','Alla S','Harper','Nora','Shiloh']
KIB=['Yuriy','Inna','Ares','Mars','Faya','Matt','Em','Phoebe','Remi','Grandpa','Grandma','Bella','Elizabeth','Paul','Liliya']
def pkey(fam,n):
    if fam=='S' and n in('Grandpa','Grandma'): return None
    if fam=='K' and n=='Grandma': return None
    if n in('Ally B','Roman','Alla S','Faya','Matt','Paul','Liliya'): return None
    return n
W,H=letter
c=canvas.Canvas('fighter-worksheet.pdf',pagesize=letter)
c.setTitle('Jingle Brawl — Fighter Notes'); c.setAuthor('Jingle Brawl')
def holly(x,y,rot):
    c.saveState(); c.translate(x,y); c.rotate(rot)
    c.setFillColor(GREEN)
    for a in(-35,15,65):
        c.saveState(); c.rotate(a)
        p=c.beginPath(); p.moveTo(0,0)
        p.curveTo(8,10,14,22,0,38); p.curveTo(-14,22,-8,10,0,0); c.drawPath(p,fill=1,stroke=0)
        c.restoreState()
    c.setFillColor(RED)
    for dx,dy in((-4,-3),(5,-2),(0,5)): c.circle(dx,dy,4.2,fill=1,stroke=0)
    c.restoreState()
def page_frame(title_big,fam_name,pg,total):
    m=.3*inch
    c.setStrokeColor(RED); c.setLineWidth(1.2); c.roundRect(m,m,W-2*m,H-2*m,10,stroke=1,fill=0)
    c.setStrokeColor(GREEN); c.setLineWidth(.6); c.roundRect(m+4,m+4,W-2*m-8,H-2*m-8,8,stroke=1,fill=0)
    for x,y,r in((m+10,m+10,45),(W-m-10,m+10,135),(W-m-10,H-m-10,225),(m+10,H-m-10,315)):
        holly(x,y,r-45)
    c.setFillColor(RED); c.setFont('CRB',22); c.drawCentredString(W/2,H-.82*inch,title_big)
    c.setFillColor(GREEN); c.setFont('CRB',15); c.drawCentredString(W/2,H-1.1*inch,fam_name)
    c.setFillColor(black); c.setFont('CR',9)
    c.drawCentredString(W/2,.42*inch,f'Page {pg} of {total}')
def rule(x1,x2,y):
    c.setStrokeColor(Color(.35,.35,.35)); c.setLineWidth(.8); c.line(x1,y,x2,y)
def entry(top,name,img):
    left=.75*inch; right=W-.75*inch
    c.setStrokeColor(Color(.8,.8,.8)); c.setLineWidth(.5); c.setDash(2,3); c.line(left,top+.08*inch,right,top+.08*inch); c.setDash()
    ph=1.3*inch; pw=ph*.8
    py=top-.1*inch-ph
    if img:
        c.drawImage(img,left,py,pw,ph,preserveAspectRatio=True,anchor='c')
        c.setStrokeColor(GREEN); c.setLineWidth(1.2); c.rect(left,py,pw,ph)
    else:
        c.setStrokeColor(GREEN); c.setLineWidth(1.2); c.setDash(4,3); c.rect(left,py,pw,ph); c.setDash()
        c.setFillColor(Color(.4,.4,.4)); c.setFont('CR',8.5)
        c.drawCentredString(left+pw/2,py+ph/2+4,'draw or paste'); c.drawCentredString(left+pw/2,py+ph/2-7,'photo')
    c.setFillColor(black); c.setFont('CRB',26)
    c.drawString(left+pw+.3*inch,top-.42*inch,name)
    x1=left+pw+.3*inch
    fields=[('Hobby / thing they love:',1),('Funny special move idea:',2),('Special move name:',1)]
    y=top-.82*inch
    for lab,n in fields:
        c.setFont('CRB',10.5); c.setFillColor(black); c.drawString(x1,y,lab)
        for i in range(n):
            y-=.36*inch; rule(x1,right,y)
        y-=.2*inch
def build(fam,names,start,total,title,famname):
    pages=math.ceil(len(names)/3)
    for p in range(pages):
        page_frame('Jingle Brawl — Fighter Notes',famname,start+p,total)
        chunk=names[p*3:(p+1)*3]
        for i,n in enumerate(chunk):
            entry(H-1.35*inch-i*3.1*inch,n,portrait(pkey(fam,n)) if pkey(fam,n) else None)
        c.showPage()
    return pages
tot=math.ceil(len(STAS)/3)+math.ceil(len(KIB)/3)
a=build('S',STAS,1,tot,'', 'Stasyuk Family')
b=build('K',KIB,1+a,tot,'','Kibitskiy Family')
c.save(); print(a+b)
