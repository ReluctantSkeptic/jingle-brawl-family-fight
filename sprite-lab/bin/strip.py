"""strip.py <roundDir> <move> [scale] : 1-row strip of a move's frames (trimmed to union width, floor line drawn) for frame-by-frame review"""
import sys, glob
from PIL import Image, ImageDraw
d, mv = sys.argv[1], sys.argv[2]; sc = int(sys.argv[3]) if len(sys.argv) > 3 else 2
fs = [Image.open(p).convert('RGBA') for p in sorted(glob.glob(f'{d}/frames/{mv}/*.png'))]
W, H = fs[0].size
x0 = min(f.getbbox()[0] for f in fs) - 4; x1 = max(f.getbbox()[2] for f in fs) + 4
y0 = min(f.getbbox()[1] for f in fs) - 4
cw = (x1 - x0) * sc; ch = (H - y0) * sc
out = Image.new('RGB', (cw * len(fs), ch), (52, 58, 90))
for i, f in enumerate(fs):
    c = f.crop((x0, y0, x1, H)).resize((cw, ch), Image.NEAREST)
    out.paste(c, (i * cw, 0), c)
    dr = ImageDraw.Draw(out); dr.line([(i * cw, (203 - y0) * sc), ((i + 1) * cw, (203 - y0) * sc)], fill=(255, 80, 80)); dr.text((i * cw + 3, 3), str(i), fill=(255, 255, 0))
out.save(f'{d}/strip-{mv}.png'); print(out.size)
