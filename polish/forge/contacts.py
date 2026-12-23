import sys, glob
from PIL import Image, ImageDraw
id = sys.argv[1]; rows = sys.argv[2].split(","); ims = []
for r in rows:
    fs = sorted(glob.glob(f"{id}/set/actions/{r}/takes/t*/finished/review-contact.png"))
    if fs:
        i = Image.open(fs[-1]).convert("RGB"); i = i.resize((1024, int(i.height * 1024 / i.width))); ImageDraw.Draw(i).text((4, 4), r + " " + fs[-1].split("takes")[1][1:4], fill="yellow"); ims.append(i)
o = Image.new("RGB", (1024, sum(i.height for i in ims))); y = 0
for i in ims: o.paste(i, (0, y)); y += i.height
o.save(f"_review/{id}_contacts_{sys.argv[3]}.png")
