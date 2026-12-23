import sys, glob
from PIL import Image, ImageDraw
ids = sys.argv[2:]; out = sys.argv[1]
im = Image.new("RGB", (len(ids) * 600, 560), (52, 56, 68)); d = ImageDraw.Draw(im)
for k, id in enumerate(ids):
    p = Image.open(f"../../game/public/img/picker/{id.split('_v')[0]}.webp").convert("RGB"); p.thumbnail((200, 270)); im.paste(p, (k * 600 + 5, 20))
    g = glob.glob(f"{id}/master_gen/takes/take-01/generated.png")
    if g:
        s = Image.open(g[0]).convert("RGB"); s = s.crop((150, 80, s.width - 150, s.height - 60)); s.thumbnail((380, 540)); im.paste(s, (k * 600 + 210, 15))
    d.text((k * 600 + 5, 3), id, fill="white")
im.save(out)
