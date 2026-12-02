import sys
from PIL import Image, ImageDraw, ImageFont
ids = sys.argv[1:]
picks = ['idle_0','run1_1','jump1_2','wave_1','lp1_2','hp2_2','lk1_2','hk3_2','hit1_2','fail1_2']
W,H,L = 256,208,150
try: font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 22)
except Exception: font = ImageFont.load_default()
sheet = Image.new('RGB', (L+W*len(picks), 40+H*len(ids)), (38,42,56))
d = ImageDraw.Draw(sheet)
for j,p in enumerate(picks): d.text((L+j*W+8,10), p.split('_')[0], fill=(200,200,210), font=font)
for i,fid in enumerate(ids):
    y = 40+i*H
    d.text((10,y+H//2-12), fid, fill=(255,255,255), font=font)
    for j,p in enumerate(picks):
        im = Image.open(f'fighters/{fid}/frames/{p}.png').convert('RGBA')
        cell = Image.new('RGBA',(W,H),(0,0,0,0)); cell.alpha_composite(im, ((W-im.width)//2, H-im.height) if im.size!=(W,H) else (0,0))
        sheet.paste(cell,(L+j*W,y),cell)
    d.line([(0,y+H-1),(sheet.width,y+H-1)], fill=(70,75,90))
sheet.save('review_all_fighters.png'); print(sheet.size)
