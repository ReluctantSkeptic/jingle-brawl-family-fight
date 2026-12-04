"""Prompts + refs for Luna-stills retakes of flagged rows. usage: py retake_prep.py <id>:<kind> ...  kind = jw (jump 5 + wave 4, 3x3) | fail | hp (2x4) | hk (3x3) | run (2x4, run guide)
refs written to retakes/<id>_<kind>/: ref_idle.png (own idle frame 0 on magenta), guide.png"""
import json, sys, shutil
from pathlib import Path
from PIL import Image
D = Path("../../game/public/img/duel")
IDS = {
 "alla_s": "the woman Alla: long wavy golden-blonde hair, a white knee-length dress with dark-red trim and a dark-red waistband (she always wears this dress), white sneakers",
 "ally_b": "the young woman Ally: long wavy blonde hair, cream cable-knit sweater, light-blue rolled-cuff jeans, beige ankle boots",
 "grandma_kb": "the woman Grandma K: long straight brown hair, mustard-yellow knit sweater, brown trousers, brown shoes; copy her face exactly from the reference",
 "grandma_st": "the elderly grandmother Grandma S, about 70 years old: short curly dark-brown hair, an older face with soft wrinkles, a mauve-plum button cardigan, grey trousers, brown shoes; she moves like a spry grandmother, never like a young athlete",
 "grandpa_st": "the elderly man Grandpa S: swept grey-brown hair, black suit jacket and trousers, white shirt, black tie, black shoes",
 "liliya": "the woman Liliya: long wavy copper-auburn hair, dark-red long-sleeve top, blue jeans, white sneakers",
 "paul": "the man Paul: swept ginger hair, full ginger beard, red-and-black plaid flannel shirt, tan backpack, blue jeans, brown boots",
 "roman": "the man Roman: curly dark-brown hair, short dark beard, black t-shirt, grey jeans, black sneakers",
}
PROFILE = ("Strict side profile facing RIGHT in every cell: nose, chest and toes point right, only the near eye is visible; the head "
           "and torso NEVER turn toward the viewer and never face front or three-quarter.")
POSES = {
 "jw": (9, "guide9", ["jump 0 crouch: knees deeply bent, both feet flat on the ground line, fists up in guard",
   "jump 1 take-off: legs extending, toes pushing off, body rising, feet just leaving the ground line",
   "jump 2 apex: high in the air, both feet well above the ground line, knees tucked up toward the chest, fists in guard",
   "jump 3 falling: still in the air, legs reaching down to land, feet a little above the ground line",
   "jump 4 landing: both feet back on the ground line, knees bent absorbing the landing, fists in guard",
   "wave 0: standing upright on the ground line, NEAR arm raised high above the head, open hand tilted back; FAR arm relaxed at the side",
   "wave 1: same stance, raised open hand upright",
   "wave 2: same stance, raised open hand tilted forward (toward the right)",
   "wave 3: same stance, raised open hand upright again"]),
 "fail": (8, "guide8", ["standing in fighting guard, fists up (like the reference)",
   "shoulders drop, arms lowering, deflated",
   "knees buckle, sinking down, head dropping",
   "down on both knees, hands reaching to the ground, head hanging",
   "kneeling defeated on all fours, head bowed",
   "kneeling defeated on all fours, head bowed, shoulders rise slightly (breath)",
   "kneeling defeated on all fours, head bowed lower",
   "kneeling defeated on all fours, head bowed, shoulders rise slightly (breath)"]),
 "hp": (8, "guide8", ["fighting guard, fists up, feet apart",
   "wind-up: rear fist pulls back, weight shifting forward",
   "stepping into the punch, rear arm starting forward",
   "full straight punch: rear arm fully extended to the right at shoulder height, front knee bent in a lunge",
   "hold the full extension",
   "arm starting to pull back",
   "recovering toward guard",
   "back in fighting guard"]),
 "hk": (9, "guide9", ["fighting guard, fists up, feet apart",
   "weight shifts onto the front leg",
   "chamber: rear knee lifts up in front of the body",
   "kick extending forward",
   "full side kick: kicking leg straight, foot pointing right at HIGHKICK height, standing leg planted on the ground line",
   "hold the full kick",
   "hold the kick, slight wobble",
   "knee retracts, foot coming down",
   "back in fighting guard"]),
}
for spec in sys.argv[1:]:
    i, kind = spec.split(":"); w = Path(f"retakes/{i}_{kind}"); w.mkdir(parents=True, exist_ok=True)
    m = json.load(open(D / f"{i}.json")); at = Image.open(D / f"{i}.webp").convert("RGBA")
    f = m["directions"]["right"]["idle"]["frames"][0]; c = Image.new("RGBA", (256, 208)); c.paste(at.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"]))
    c = c.crop(c.getbbox()); s = 880 / c.height; c = c.resize((round(c.width * s), 880), Image.LANCZOS)
    b = Image.new("RGBA", (1024, 1024), (255, 0, 255, 255)); b.alpha_composite(c, ((1024 - c.width) // 2, 72)); b.convert("RGB").save(w / "ref_idle.png")
    if kind == "run":
        shutil.copy("run_stills/yuriy/guide/guide.png", w / "guide.png"); G = open("run_stills/yuriy/prompt.txt", encoding="utf-8").read(); tail = G[G.index("Request aspect 3:2."):]
        body = (f"Art direction for one game sprite sheet of ONE character: {IDS[i]}.\nThe FIRST reference is this exact character standing in side profile "
                "(her own sprite): copy the identity, face, age, head size, hair, proportions, clothing and colours EXACTLY from it, in the same clean cartoon "
                f"game-sprite rendering and outline weight. Every cell has the SAME head size and body height.\n{PROFILE}\nThis is a REAL running cycle: "
                "the legs pass each other, one foot is planted on the ground line in every contact and down pose, the knees bend, the legs are NOT frozen "
                "open in a split. Arms swing in opposition. Trousers stay one flat grey, shoes brown; no colour bleeding between the legs.\n"
                "The SECOND reference (guide.png) is a layout and pose guide only.\n\n" + tail)
    else:
        n, g, poses = POSES[kind]; shutil.copy(f"retakes/{g}/guide.png", w / "guide.png")
        G = open(f"retakes/{g}/prompt.txt", encoding="utf-8").read(); tail = G[:G.index("After generation")].replace("Background: real transparency, or one flat chroma colour absent from the character.", "Background: one flat pure magenta #FF00FF everywhere outside the character (no gradient, no shadow).")
        hk_h = "chest" if i == "grandma_st" else "head"
        poses = [p.replace("HIGHKICK", hk_h) for p in poses]
        body = (f"Art direction for one game sprite sheet of ONE character: {IDS[i]}.\nThe FIRST reference is this exact character in her/his own fighting "
                "stance, side profile (identity reference): copy the identity, face, age, head size, hair, proportions, clothing and colours EXACTLY, in the "
                "same clean cartoon game-sprite rendering and outline weight. Every cell has the SAME head size and body scale as the reference.\n"
                f"{PROFILE}\nThe SECOND reference (guide.png) is a layout guide only.\n\n" + tail +
                "Poses, one per cell, left to right, top row first:\n" + "\n".join(f"{k}. {p}" for k, p in enumerate(poses)) + "\n")
    (w / "prompt.txt").write_text(body, encoding="utf-8"); print(spec, "ok")
