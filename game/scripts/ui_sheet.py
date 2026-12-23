"""contact sheet: python3 scripts/ui_sheet.py DIR OUT.jpg [size-prefix,...] [DIR2 label1 label2]  (two dirs -> before/after rows)"""
import sys, os, glob
from PIL import Image, ImageDraw, ImageFont
d1 = sys.argv[1]; out = sys.argv[2]; pref = sys.argv[3].split(",") if len(sys.argv) > 3 and sys.argv[3] else None
d2 = sys.argv[4] if len(sys.argv) > 4 else None
try: font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 15)
except Exception: font = None
names = sorted(os.path.basename(f) for f in glob.glob(os.path.join(d1, "*.png")))
if pref: names = [n for n in names if n.split("_")[0] in pref or n[:-4] in pref]
TW = 300
cells = []
for n in names:
    ims = [Image.open(os.path.join(d1, n)).convert("RGB")]
    if d2 and os.path.exists(os.path.join(d2, n)): ims.append(Image.open(os.path.join(d2, n)).convert("RGB"))
    th = []
    for im in ims: im = im.copy(); im.thumbnail((TW, 330)); th.append(im)
    cells.append((n[:-4], th))
cols = 6 if not d2 else 3
cw = TW * (2 if d2 else 1) + 12 * (2 if d2 else 1); ch = 330 + 26
rows = (len(cells) + cols - 1) // cols
sheet = Image.new("RGB", (cols * cw + 8, rows * ch + 8), (18, 14, 36)); dr = ImageDraw.Draw(sheet)
for i, (n, th) in enumerate(cells):
    x, y = 6 + (i % cols) * cw, 6 + (i // cols) * ch
    label = n + ("   before | after" if d2 else "")
    dr.text((x, y), label, fill=(255, 214, 90), font=font)
    for k, im in enumerate(th): sheet.paste(im, (x + k * (TW + 8), y + 20))
sheet.save(out, quality=82); print(out, sheet.size, len(cells))
