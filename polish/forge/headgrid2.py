import json, sys
from PIL import Image, ImageDraw
out, D, rowj = sys.argv[1], sys.argv[2], sys.argv[3].split(","); ids = sys.argv[4:]
z = 0.6; cw, ch = int(216 * z), int(208 * z); per = 10
b = Image.new("RGBA", (per * cw, ((len(ids) + per - 1) // per) * ch * len(rowj)), (52, 56, 68, 255)); d = ImageDraw.Draw(b)
for k, i in enumerate(ids):
    m = json.load(open(f"{D}/{i}.json")); at = Image.open(f"{D}/{i}.webp").convert("RGBA")
    for q, rj in enumerate(rowj):
        row, j = rj.split(":"); f = m["directions"]["right"][row]["frames"][int(j)]; c = Image.new("RGBA", (256, 208)); c.paste(at.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"]))
        c = c.crop((40, 0, 256, 208)) if row in ('lk','hk','fail','run') else c.crop((53, 0, 203, 150)).resize((cw, ch), Image.LANCZOS); X, Y = (k % per) * cw, ((k // per) * len(rowj) + q) * ch; b.alpha_composite(c, (X, Y)); d.text((X + 2, Y + 2), i, fill="white")
b.save(out)

