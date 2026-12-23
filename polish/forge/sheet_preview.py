"""usage: py sheet_preview.py <out.png> <prefix> [zoom]  -> all 11 right-facing rows of one duel sheet, pivot line in red"""
import json, sys
from PIL import Image, ImageDraw
out, p = sys.argv[1], sys.argv[2]; z = float(sys.argv[3]) if len(sys.argv) > 3 else 0.75
m = json.load(open(p + ".json")); at = Image.open(p + ".webp").convert("RGBA")
rows = ["idle", "run", "jump", "wave", "fail", "lp", "hp", "lk", "hk", "sp", "hit"]
cw, ch = int(200 * z), int(208 * z); b = Image.new("RGBA", (60 + 9 * cw, ch * len(rows)), (52, 56, 68, 255)); d = ImageDraw.Draw(b)
for r, row in enumerate(rows):
    d.text((4, r * ch + ch // 2), row, fill="white"); d.line((60, r * ch + int(203 * z), b.width, r * ch + int(203 * z)), fill=(255, 90, 90))
    for k, f in enumerate(m["directions"]["right"][row]["frames"]):
        c = Image.new("RGBA", (256, 208)); c.paste(at.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"]))
        c = c.crop((28, 0, 228, 208)).resize((cw, ch), Image.LANCZOS); b.alpha_composite(c, (60 + k * cw, r * ch))
        if "tip" in f: x, y = (f["tip"][0] - 28) * z + 60 + k * cw, f["tip"][1] * z + r * ch; d.ellipse((x - 3, y - 3, x + 3, y + 3), outline=(255, 255, 0))
b.save(out)
