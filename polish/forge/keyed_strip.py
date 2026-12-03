import sys, glob
from PIL import Image, ImageDraw
# usage: py keyed_strip.py <id> <row> <take tNN> [start stop step]
id, row, t = sys.argv[1:4]; a, b, c = (int(x) for x in (sys.argv[4:7] or (0, 145, 12)))
fs = sorted(glob.glob(f"{id}/set/actions/{row}/takes/{t}/keyed/frames-clean/*.png"))[a:b:c]
o = Image.new("RGB", (200 * len(fs), 220), (52, 56, 68)); d = ImageDraw.Draw(o)
for k, f in enumerate(fs):
    i = Image.open(f).convert("RGBA"); i = i.crop(i.getbbox()); i.thumbnail((196, 200)); o.paste(i, (k * 200 + 2, 218 - i.height), i); d.text((k * 200 + 4, 2), f[-8:-4], fill="white")
o.save(f"_review/{id}_{row}_{t}_keyed.png"); print(len(fs))
