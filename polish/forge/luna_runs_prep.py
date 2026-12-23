import json, sys
from pathlib import Path
from PIL import Image
D=Path("../../game/public/img/duel")
IDS={
 "faya":"the woman Faya: long wavy brown hair, black t-shirt, olive-green scarf, blue jeans, brown boots",
 "matt":"the man Matt, a lumberjack: short brown hair, full brown beard, red-and-black plaid flannel shirt worn open over a grey t-shirt, blue jeans, brown work boots",
 "abby":"the girl Abby: long straight brown hair, white t-shirt, light-blue jeans, white sneakers",
 "yuriy":"the man Yuriy: short spiky brown hair, full trimmed brown beard, black crew-neck t-shirt, black trousers, black-and-white sneakers",
 "phoebe":"the girl Phoebe: long wavy auburn-brown hair, red hoodie, blue jeans, red-and-white sneakers",
 "slavic":"the man Slavic: navy-blue baseball cap, wavy brown hair to the neck, short beard, grey hoodie, black trousers, white sneakers",
 "bella":"the girl Bella: long brown hair with straight bangs, pink t-shirt, rolled-cuff blue jeans, pink sneakers",
 "gracy":"the girl Gracy: long strawberry-blonde hair, green eyes, white long-sleeve top with a red X print, rolled-cuff blue jeans, white sneakers",
 "inna":"the woman Inna: dark olive knit beanie, long wavy auburn hair, black crop top, black leggings, black-and-white sneakers",
 "shiloh":"the toddler girl Shiloh: big curly golden-blonde hair, cream puff-sleeve dress, small brown shoes",
}
PIXEL=("phoebe","slavic","bella","gracy","inna","shiloh")
GUIDE=open("run_stills/yuriy/prompt.txt",encoding="utf-8").read()
tail=GUIDE[GUIDE.index("Request aspect 3:2."):]
def cell(i,r,j):
    m=json.load(open(D/f"{i}.json")); at=Image.open(D/f"{i}.webp").convert("RGBA")
    f=m["directions"]["right"][r]["frames"][j]; c=Image.new("RGBA",(256,208)); c.paste(at.crop((f["x"],f["y"],f["x"]+f["w"],f["y"]+f["h"])),(f["ox"],f["oy"])); return c
for i in sys.argv[1:]:
    w=Path(f"luna_runs/{i}"); w.mkdir(parents=True,exist_ok=True)
    for name,(r,j) in {"ref_run":("run",0),"ref_idle":("idle",0)}.items():
        c=cell(i,r,j); c=c.crop(c.getbbox()); s=880/c.height; c=c.resize((round(c.width*s),880),Image.NEAREST if i in PIXEL else Image.LANCZOS)
        b=Image.new("RGBA",(1024,1024),(255,0,255,255)); b.alpha_composite(c,((1024-c.width)//2,72)); b.convert("RGB").save(w/f"{name}.png")
    style=("Keep the same chunky pixel-art game-sprite look as the references (hard outline, flat colour areas)." if i in PIXEL
           else "Keep the same clean cartoon game-sprite rendering, outline weight and colours as the references.")
    p=f"""Art direction for one game sprite sheet of ONE character: {IDS[i]}.
The FIRST reference is this exact character already running in side profile (his/her own sprite): copy the identity,
head size, head shape, face, hair, proportions, clothing and colours EXACTLY from it. The SECOND reference is the same
character standing (identity check only). {style}
Every cell has the SAME head size and the same body height as the first reference. Strict side profile facing RIGHT in
every cell: nose, chest and toes point right, only the near eye is visible, the head never turns toward the viewer.
This is a REAL running cycle: the legs pass each other, one foot is planted on the ground line in every contact and down
pose, the knees bend, and the legs are NOT frozen open in a split. Arms swing in opposition to the legs.
The THIRD reference (guide.png) is a layout and pose guide only.

"""+tail
    (w/"prompt.txt").write_text(p,encoding="utf-8"); print(i,"ok")
