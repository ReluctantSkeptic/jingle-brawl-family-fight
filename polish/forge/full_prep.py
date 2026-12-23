#!/usr/bin/env python3
"""Prompts + refs for full Luna-stills battle sheets (the approved Yuriy-run method, every row).
Sheets per fighter (rebuild/<id>/<sheet>/): ih = idle 6 + hit 4 (2x5) | run (2x4, run guide) | jw = guard + jump 5 + wave 4 (2x5)
| fail (2x4) | hp (2x4) | hk (3x3) | lp (2x3) | lk = lk 7 + guard (2x4). Cell 0 of every non-run sheet is the fighter's guard stance
(the scale anchor). Proportions: head (top of hair to chin) = HEAD_PX / ladder height, so heads stay in one band across the roster.
usage: py full_prep.py <id> [...] [--sheets ih,jw,...] [--ref-run] [--ref-ih] [--r-ask R]   (--ref-run: identity ref = the fighter's approved Luna run frame, so new rows match its proportions)"""
import json, sys, shutil
from pathlib import Path
from PIL import Image
D = Path("../../game/public/img/duel")
IDS = {
 "liliya": ("woman", "the young woman Liliya (about 28): long wavy caramel-brown hair with golden highlights worn down, warm brown eyes, a fitted long-sleeve burgundy-maroon top, blue jeans, white sneakers"),
 "paul": ("man", "the man Paul (about 35): short spiky ginger-auburn hair, a short trimmed ginger beard, a red-and-black plaid flannel shirt worn open over a dark t-shirt, a brown backpack with tan straps, blue jeans, brown boots"),
 "vasily": ("man", "the man Vasily (about 40): short dark-brown hair, a full trimmed dark-brown beard with a moustache, warm brown eyes, tanned skin, a WHITE short-sleeved polo shirt with a small blue-and-yellow Ukrainian flag patch on the chest, dark charcoal trousers, dark brown shoes; a solid, fully ADULT man's build"),
 "ares": ("boy", "the boy Ares (about 9): spiky tousled brown hair with lighter golden-brown tips, big brown eyes, light skin, a navy-blue pullover hoodie, grey trousers, dark sneakers"),
 "em": ("girl", "the girl Em (about 11): long wavy brown hair, light-blue long-sleeve sweatshirt, blue jeans, white sneakers"),
 "esther": ("woman", "the young woman Esther: long wavy auburn hair with a small dark hair clip, small gold hoop earrings, a denim jacket over a black top, blue jeans, white sneakers"),
 "esty": ("girl", "the girl Esty (about 11): long brown hair in two braids, a beige belted trench coat, brown boots"),
 "elizabeth": ("girl", "the girl Elizabeth (about 8): light-brown hair in two low pigtails with side-swept bangs, a white blouse with small black print, a black skirt, black shoes"),
 "harper": ("girl", "the little girl Harper (about 7): long wavy golden-blonde hair with a cream bow, a cream floral dress, tan shoes"),
 "mars": ("boy", "the boy Mars (about 8): spiky auburn-brown hair, teal eyes, black t-shirt, dark-blue jeans, black sneakers"),
 "remi": ("girl", "the toddler girl Remi (about 3): big curly dark-brown hair gathered in a high puff, a cream ruffled blouse, beige pants, tan shoes"),
 "nora": ("girl", "the little girl Nora (about 5): wavy light-brown hair in two pigtail buns, a cream patterned blouse, olive shorts, tan sandals"),
 "grandpa": ("man", "the elderly grandfather Grandpa (about 70): bald on top with short grey hair at the sides, a grey mustache, navy-blue tank top, blue jeans, brown shoes; he moves like a spry grandfather"),
 "yuriy": ("man", "the man Yuriy: short spiky brown hair, full trimmed brown beard, black crew-neck t-shirt, black trousers, black-and-white sneakers"),
 "faya": ("woman", "the woman Faya: long wavy brown hair, black t-shirt, olive-green scarf, blue jeans, brown boots"),
 "matt": ("man", "the man Matt, a lumberjack: short brown hair, full brown beard, red-and-black plaid flannel shirt worn open over a grey t-shirt, blue jeans, brown work boots"),
 "abby": ("girl", "the girl Abby (about 13): long straight brown hair, white t-shirt, light-blue jeans, white sneakers"),
 "phoebe": ("girl", "the girl Phoebe (about 9): long wavy auburn-brown hair, red hoodie, blue jeans, red-and-white sneakers"),
 "slavic": ("man", "the man Slavic: navy-blue baseball cap, wavy brown hair to the neck, short beard, grey hoodie, black trousers, white sneakers"),
 "bella": ("girl", "the girl Bella (about 10): long brown hair with straight bangs, pink t-shirt, rolled-cuff blue jeans, pink sneakers"),
 "gracy": ("girl", "the girl Gracy (about 11): long strawberry-blonde hair, green eyes, white long-sleeve top with a red X print, rolled-cuff blue jeans, white sneakers"),
 "inna": ("woman", "the woman Inna: dark olive knit beanie, long wavy auburn hair, black crop top, black leggings, black-and-white sneakers"),
 "shiloh": ("girl", "the toddler girl Shiloh (about 2): big curly golden-blonde hair, a cream puff-sleeve dress, small brown shoes"),
 "alla_s": ("woman", "the young woman Ally S: long wavy blonde balayage hair, a bright smile, a CREAM knee-length dress with a MAROON waistband and maroon trim at the collar, short sleeves and hem (the cream dress with maroon trim is clearly visible in every cell), white sneakers"),
 "ally_b": ("woman", "the young woman Ally B: long wavy honey-blonde hair, blue eyes, a cream cable-knit turtleneck sweater, light-blue jeans, beige boots"),
 "grandma_kb": ("woman", "the grandmother Grandma KB (about 60): long straight brown hair past the shoulders, an older woman's face with smile lines and crow's feet, a soft warm smile, a mustard-yellow cable-knit turtleneck sweater, brown trousers, brown boots; a mature fully ADULT woman's figure, clearly a grandmother in her sixties, never a girl or teenager"),
 "grandma_st": ("woman", "the grandmother Grandma St (about 65): chin-length wavy dark-brown bob with soft grey strands at the temples, an older grandmother's face with visible smile lines and crow's feet, soft fuller cheeks, a warm smile, a dusty-mauve knit cardigan, grey trousers, brown low shoes; a soft, slightly fuller, fully ADULT woman's figure, clearly a grandmother, never a girl or teenager"),
 "grandpa_st": ("man", "the grandfather Grandpa St (about 65): short grey-brown hair neatly side-parted, a friendly older face with smile lines, clean-shaven, a black suit jacket, white shirt, black tie, black trousers, black dress shoes"),
}
PORTRAIT = {"alla_s": "alla_s", "ally_b": "ally_b", "grandma_kb": "grandma_kb_v3", "grandma_st": "grandma_st_v3", "grandpa_st": "grandpa_st_v2", "vasily": "vasily_v1", "ares": "ares_v1", "liliya": "liliya", "paul": "paul", "phoebe": "phoebe_v1"}   # approved portrait (<dir>/refs/portrait.png), ih sheet only
ELDER = {"grandpa", "grandma_kb", "grandma_st", "grandpa_st"}
PIXEL = {"em", "esther", "esty", "elizabeth", "harper", "mars", "remi", "nora", "grandpa", "phoebe", "slavic", "bella", "gracy", "inna", "shiloh"}
REF_PX = 189
def ladder_pct(p): return 50 + (p - 66) * 40 / 24 if p <= 90 else p        # kids 66..90 -> 50..90, adults unchanged
def head_px(h): return 44 + 12 * (h - REF_PX / 2) / (REF_PX / 2)          # head band 44 px (shortest) .. 56 px (Roman), ladder px
T = json.loads(Path("tiers.json").read_text(encoding="utf-8")); PCT = {i: t["pct"] for t in T["tiers"] for i in t["ids"]}
PROFILE = ("Strict side profile facing RIGHT in every cell: nose, chest and toes point right, only the near eye is visible; the head and torso "
           "NEVER turn toward the viewer and never face front or three-quarter.")
GUARD = "fighting guard stance (the scale anchor): side profile, fists up at chin height, knees slightly bent, feet apart on the ground line"
SHEETS = {
 "ih": ("guide10", [GUARD, "guard, breathing: shoulders sink a tiny bit (knees and feet unchanged)", "guard, shoulders a little lower (tiny change only)", "guard, lowest point of a SMALL breathing bob (the head only a few pixels lower)",
        "guard, rising", "guard, almost back to the first pose",
        "hit: struck in the face, head and torso snap backward, eyes squeezed shut", "hit: recoil at its furthest, leaning back, arms flung loose",
        "hit: recovering, leaning back less", "hit: almost back in guard"]),
 "jw": ("guide10", [GUARD, "jump crouch: knees deeply bent, both feet flat on the ground line, fists in guard",
        "jump take-off: legs extending, toes pushing off, feet just leaving the ground line",
        "jump apex: high in the air, both feet well above the ground line, knees tucked up, fists in guard",
        "jump falling: still in the air, legs reaching down, feet a little above the ground line",
        "jump landing: both feet back on the ground line, knees bent absorbing the landing",
        "wave, STILL IN STRICT SIDE PROFILE facing right (face, chest and feet keep pointing right, we see the side of the body, NOT the front): standing upright on the ground line, the NEAR arm raised high above the head, open hand seen from the side, tilted back; FAR arm relaxed",
        "wave, same side-profile stance facing right, raised open hand upright", "wave, same side-profile stance facing right, raised open hand tilted forward (toward the right)",
        "wave, same side-profile stance facing right, raised open hand upright again"]),
 "fail": ("guide8", [GUARD, "shoulders drop, arms lowering, deflated", "knees buckle, sinking down, head dropping",
        "down on both knees, hands reaching to the ground, head hanging", "kneeling defeated on all fours, head bowed",
        "kneeling defeated on all fours, head bowed, shoulders rise slightly (breath)", "kneeling defeated on all fours, head bowed lower",
        "kneeling defeated on all fours, head bowed, shoulders rise slightly (breath)"]),
 "hp": ("guide8", [GUARD, "wind-up: rear fist pulls back, weight shifting forward", "stepping into the punch, rear arm starting forward",
        "full straight punch: rear arm fully extended to the right at shoulder height, front knee bent in a lunge", "hold the full extension",
        "arm starting to pull back", "recovering toward guard", "back in fighting guard"]),
 "hk": ("guide9", [GUARD, "weight shifts onto the front leg", "chamber: rear knee lifts up in front of the body", "kick extending forward",
        "full side kick: kicking leg straight, foot pointing right at KICKH height, standing leg planted on the ground line", "hold the full kick",
        "hold the kick, slight wobble", "knee retracts, foot coming down", "back in fighting guard"]),
 "lp": ("guide6", [GUARD, "front fist starts forward", "quick jab: FRONT arm fully extended to the right at face height", "hold the jab extended",
        "jab pulling back", "back in fighting guard"]),
 "lk": ("guide8", [GUARD, "front knee lifts", "snap kick extending forward", "full low front kick: front leg straight, foot at knee height pointing right, standing leg planted",
        "knee retracts", "foot comes down", "back in fighting guard", GUARD]),
}
def cell(i, r, j):
    m = json.load(open(D / f"{i}.json")); at = Image.open(D / f"{i}.webp").convert("RGBA"); f = m["directions"]["right"][r]["frames"][j]
    c = Image.new("RGBA", (256, 208)); c.paste(at.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"])); return c
def ref(i, r, j, out, img=None):
    c = img if img is not None else cell(i, r, j); c = c.crop(c.getbbox()); s = 880 / c.height; c = c.resize((round(c.width * s), 880), Image.NEAREST if i in PIXEL else Image.LANCZOS)
    b = Image.new("RGBA", (1024, 1024), (255, 0, 255, 255)); b.alpha_composite(c, ((1024 - c.width) // 2, 72)); b.convert("RGB").save(out)
def IH(i):
    p = sorted(Path(f"rebuild/{i}/ih/processed").glob("*-[0-9]*.png"), key=lambda q: int(q.stem.split("-")[-1]))[0]; return Image.open(p).convert("RGBA")
def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    REFRUN = "--ref-run" in sys.argv; REFIH = "--ref-ih" in sys.argv; only = None
    if "--sheets" in sys.argv: only = sys.argv[sys.argv.index("--sheets") + 1].split(","); args = [a for a in args if a != ",".join(only)]
    if "--r-ask" in sys.argv: args = [a for a in args if a != sys.argv[sys.argv.index("--r-ask") + 1]]
    for i in args:
        kind, ident = IDS[i]; H = ladder_pct(PCT[i]) / 100 * REF_PX; hp_ = head_px(H); r = hp_ / H
        if "--r-ask" in sys.argv: r = float(sys.argv[sys.argv.index("--r-ask") + 1])   # Luna undershoots big-head asks by ~20%: ask more
        if kind in ("man", "woman") and r > 0.33:
            prop = (f"Body proportions: stylized cartoon game-sprite ADULT with a large head like the other adults in this game: the head alone (top of the hair to the chin) is about {round(r * 100)}% "
                    f"of the total standing height, i.e. about {1 / r:.1f} heads tall, on a fully ADULT body (adult shoulders, torso, hips and legs). Do NOT draw a child or teenager.")
        elif r > 0.42:
            prop = (f"Body proportions: SUPER-DEFORMED chibi (bobblehead) {'toddler' if i in ('remi', 'shiloh') else 'child'}: the head alone (top of the hair to the chin) is about "
                    f"{round(r * 100)}% of {'his' if kind in ('boy', 'man') else 'her'} total standing height, i.e. only about {1 / r:.1f} heads tall; a tiny round body and short stubby arms and legs. "
                    "Do NOT draw an older, taller or slimmer child.")
        elif r > 0.36:
            prop = (f"Body proportions: CHIBI child proportions like the reference: a big head, the head alone (top of the hair to the chin) is about {round(r * 100)}% "
                    f"of the total standing height, i.e. only about {1 / r:.1f} heads tall; short arms and legs, a small body. Do NOT draw an older, taller or slimmer child.")
        else:
            prop = (f"Body proportions: the head (top of the hair to the chin) is about {round(r * 100)}% of the standing height (about {1 / r:.1f} heads tall), "
                    "natural " + ("adult" if kind in ("man", "woman") else "child") + " proportions.")
        if i in PORTRAIT and "--ref-ih" not in sys.argv:
            eye = ("SMALL simple cartoon eyes like the other small children in this game: ONE small solid dark-brown oval eye (only about one tenth of the head width and a little taller than wide), NO big colored iris, NO white of the eye ring, NO thick eyelashes, just one tiny white highlight dot; the eye must be clearly SMALLER than the eye in the portrait reference, a small simple nose and a tiny mouth; " if i == "phoebe" else "a big simple cartoon eye and a simplified cartoon face. ")
            style = ("RENDER STYLE: a clean cel-shaded cartoon game sprite: a THICK solid BLACK outline around every shape (the whole figure, hair, clothes and limbs), FLAT colour fills with at most one hard shadow tone, " + eye +
                     "Do NOT copy the soft painted shading, thin outline or realistic face of the FIRST reference; take only identity, outfit, colours and pose layout from it.")
        else:
            style = None
        if style: pass
        else: style = ("Keep the chunky pixel-art game-sprite look of the reference (hard dark outline, flat colour areas)." if i in PIXEL
                 else "Keep the clean cartoon game-sprite rendering, outline weight and colours of the reference.")
        root = Path(f"rebuild/{i}")
        for sh in (only or ["ih", "run", "jw", "fail", "hp", "hk", "lp", "lk"]):
            w = root / sh; w.mkdir(parents=True, exist_ok=True); ref(i, *(("run", 2) if "--ref-run" in sys.argv else ("idle", 0)), w / "ref_idle.png", img=IH(i) if "--ref-ih" in sys.argv else None)
            if sh == "run":
                shutil.copy("run_stills/yuriy/guide/guide.png", w / "guide.png"); G = open("run_stills/yuriy/prompt.txt", encoding="utf-8").read(); tail = G[G.index("Request aspect 3:2."):]
                body = (f"Art direction for one game sprite sheet of ONE character: {ident}.\nThe FIRST reference is this exact character (her/his own sprite): copy the identity, "
                        f"face, hair, clothing and colours EXACTLY from it" + (" (it is this character's own guard stance in side profile: keep exactly that face, hair, skin tone, head size and body proportions)" if "--ref-ih" in sys.argv else "") + f". {style}\n{prop} Every cell has the SAME head size and body height.\n{PROFILE}\n"
                        "This is a REAL running cycle: the legs pass each other, one foot is planted on the ground line in every contact and down pose, the knees bend, "
                        "the legs are NOT frozen open in a split. Arms swing in opposition to the legs.\nThe SECOND reference (guide.png) is a layout and pose guide only.\n\n" + tail)
            else:
                g, poses = SHEETS[sh]; shutil.copy(f"retakes/{g}/guide.png", w / "guide.png")
                G = open(f"retakes/{g}/prompt.txt", encoding="utf-8").read()
                tail = G[:G.index("After generation")].replace("Background: real transparency, or one flat chroma colour absent from the character.", "Background: one flat pure magenta #FF00FF everywhere outside the character (no gradient, no shadow).")
                poses = [p.replace("KICKH", "chest" if i in ELDER else "head") for p in poses]
                body = (f"Art direction for one game sprite sheet of ONE character: {ident}.\nThe FIRST reference is this exact character (her/his own sprite, identity reference): "
                        f"copy the identity, face, age, hair, clothing and colours EXACTLY" + (" (it shows the character mid-run in side profile; keep exactly that head size and body proportions)" if REFRUN else " (it is this character's own guard stance in side profile: keep exactly that face, hair, head size and body proportions)" if REFIH else "") + f". {style}\n{prop} Every cell has the SAME head size and body scale; "
                        f"cell 0 is the plain guard stance at full scale.\n{PROFILE}\nThe SECOND reference (guide.png) is a layout guide only.\n\n" + tail +
                        "Poses, one per cell, left to right, top row first:\n" + "\n".join(f"{k}. {p}" for k, p in enumerate(poses)) + "\n")
            pr = w / "ref_portrait.png"
            if i in PORTRAIT and sh == "ih" and "--ref-ih" not in sys.argv:
                im = Image.open(f"{PORTRAIT[i]}/refs/portrait.png").convert("RGB"); im.thumbnail((1024, 1024)); im.save(pr)
                body += ("\nThe THIRD reference (portrait.png) is this same person's approved character portrait: use it ONLY for the face likeness, age, hair, skin tone and clothing colours. "
                         "Do NOT copy its front-facing view, its framing or its painted rendering; the sheet stays strict side profile facing right, full body, in the flat cel-shaded cartoon sprite style described above.\n")
            elif pr.exists(): pr.unlink()
            (w / "prompt.txt").write_text(body, encoding="utf-8")
        print(i, f"ladder {H:.1f}px head {hp_:.1f}px r {r:.3f}")
main()
