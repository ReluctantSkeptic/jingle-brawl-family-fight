"""before_after.py <old atlas 192-cell, rows 9..14> <new atlas json> <new atlas png> <out.gif> [scale]
Side-by-side loop of every attack move: left = previous prototype, right = new. Same pixel scale, same timing."""
import sys, json
from PIL import Image, ImageDraw
old = Image.open(sys.argv[1]).convert('RGBA'); meta = json.load(open(sys.argv[2])); new = Image.open(sys.argv[3]).convert('RGBA')
out = sys.argv[4]; S = int(sys.argv[5]) if len(sys.argv) > 5 else 2
CW, CH = meta['cell']; BG = (52, 58, 90)
frames, durs = [], []
for row in meta['rows'][9:]:
    r = row['row']
    for c in range(row['frames']):
        L = old.crop((c*192, r*208, (c+1)*192, (r+1)*208)); R = new.crop((c*CW, r*CH, (c+1)*CW, (r+1)*CH))
        W = (192 + CW) * S + 6; im = Image.new('RGB', (W, 208*S + 16), BG)
        for x, t in ((0, L), (192*S + 6, R)):
            t = t.resize((t.width*S, t.height*S), Image.NEAREST); im.paste(t, (x, 16), t)
        d = ImageDraw.Draw(im); d.text((4, 2), f"BEFORE (prototype v1)", fill=(255,160,160)); d.text((192*S + 10, 2), f"AFTER (v2)  {row['name']} {c+1}/{row['frames']}", fill=(160,255,160))
        d.line([(0, (203)*S+16), (W, 203*S+16)], fill=(120,60,60))
        frames.append(im); durs.append(row['ms'][c])
    for _ in range(1): frames.append(frames[-1]); durs.append(250)
q = [f.quantize(colors=128, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE) for f in frames]
q[0].save(out, save_all=True, append_images=q[1:], duration=durs, loop=0, disposal=1)
print(out, len(frames))
