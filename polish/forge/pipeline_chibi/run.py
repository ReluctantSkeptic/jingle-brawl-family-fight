#!/usr/bin/env python3
"""pipeline_chibi runner: Nov 30 chibi look, current row/frame/contact contracts. Run from polish/forge. Writes only under --out.
  step 1  ih  (guard + breathing + hit, 2x5)  refs: [chibi style kit, guide10, own portrait, (hair photo crop)]
  step 2  rows (jw hp lp lk hk fail ...)       refs: [own step-1 guard on the chibi 2x grid (NEAREST), guide, style kit]  -- all in ONE parallel round
  post    build.py: current duel contract (build_full.py: guard 170 px, feet 203, pivot [128,203], sp=hp, mirror left, tips)
          + Nov 29 SpriteGrid (BOX 1/2 -> one learned palette per fighter -> binary alpha -> NEAREST x2)
  run     8-frame run cycle (2x4, player_walk): the run_stills/yuriy NEAR/FAR guide (kit/guide_run.png) + its pose list, three-quarter running stance
usage: py pipeline_chibi/run.py <id> --out <dir> [--rows jw,hp,run,...] [--only ih|rows]   (batch: pipeline_chibi/batch.py)"""
import json, shutil, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image
P = Path(__file__).resolve().parent; FORGE = P.parent
GEN = r"C:\Users\ystasyuk\Apps\KIDS\agent-sprite-forge-src\skills\generate2dsprite\scripts\generate2dsprite.py"
T = (P / "template.txt").read_text(encoding="utf-8"); GROUPS = json.loads((P / "groups.json").read_text(encoding="utf-8")); PEOPLE = json.loads((P / "people.json").read_text(encoding="utf-8"))
# guard = the Nov 30 / Dec 1 battle-sheet guard (jb-battle-sheets moves.GUARD), the scale anchor of every sheet
GUARD = "fighting guard stance (the scale anchor): body turned three-quarters toward the right, knees slightly bent, feet apart, both fists raised up near the chin, elbows tucked, confident focused face"
RUN = "running toward the right (a run cycle, not a fighting pose), body and face turned three-quarters toward the right like the guard, arms pumping in opposition to the legs, fists loosely closed;"
SHEETS = {  # name: (guide, rows, cols, poses) -- same cells/order as full_prep.py (build_full.py MAP), stance wording = three-quarter
 "ih": ("10", 2, 5, [GUARD, "guard, breathing: shoulders sink a tiny bit (knees and feet unchanged)", "guard, shoulders a little lower (tiny change only)", "guard, lowest point of a SMALL breathing bob (the head only a few pixels lower)",
        "guard, rising", "guard, almost back to the first pose", "hit: struck in the face, head and torso snap backward, eyes squeezed shut", "hit: recoil at its furthest, leaning back, arms flung loose",
        "hit: recovering, leaning back less", "hit: almost back in guard"]),
 "jw": ("10", 2, 5, [GUARD, "jump crouch: knees deeply bent, both feet flat on the ground line, fists in guard", "jump take-off: legs extending, toes pushing off, feet just leaving the ground line",
        "jump apex: high in the air, both feet well above the ground line, knees tucked up, fists in guard", "jump falling: still in the air, legs reaching down, feet a little above the ground line",
        "jump landing: both feet back on the ground line, knees bent absorbing the landing",
        "wave, same three-quarter stance facing right: standing upright on the ground line, the near arm raised high above the head with an open hand, big smile; far arm relaxed",
        "wave, same stance, raised open hand upright", "wave, same stance, raised open hand tilted forward (toward the right)", "wave, same stance, raised open hand upright again"]),
 "hp": ("8", 2, 4, [GUARD, "wind-up: rear fist pulls back, weight shifting forward", "stepping into the punch, rear arm starting forward",
        "full straight punch: rear arm fully extended to the right at shoulder height, front knee bent in a lunge", "hold the full extension", "arm starting to pull back", "recovering toward guard", "back in fighting guard"]),
 "fail": ("8", 2, 4, [GUARD, "shoulders drop, arms lowering, deflated", "knees buckle, sinking down, head dropping", "down on both knees, hands reaching to the ground, head hanging", "kneeling defeated on all fours, head bowed",
        "kneeling defeated on all fours, head bowed, shoulders rise slightly (breath)", "kneeling defeated on all fours, head bowed lower", "kneeling defeated on all fours, head bowed, shoulders rise slightly (breath)"]),
 "lp": ("6", 2, 3, [GUARD, "front fist starts forward", "quick jab: FRONT arm fully extended to the right at face height", "hold the jab extended", "jab pulling back", "back in fighting guard"]),
 "lk": ("8", 2, 4, [GUARD, "front knee lifts", "snap kick extending forward", "full low front kick: front leg straight, foot at knee height pointing right, standing leg planted", "knee retracts", "foot comes down", "back in fighting guard", GUARD]),
 "hk": ("9", 3, 3, [GUARD, "weight shifts onto the front leg", "chamber: rear knee lifts up in front of the body", "kick extending forward",
        "full side kick: kicking leg straight, foot pointing right at KICKH height, standing leg planted on the ground line", "hold the full kick", "hold the kick, slight wobble", "knee retracts, foot coming down", "back in fighting guard"]),
 "run": ("_run", 2, 4, [  # full_prep.py run recipe (run_stills/yuriy guide, NEAR/FAR poses), in the chibi three-quarter running stance
        RUN + " contact: NEAR leg reaches forward, heel on the ground line; FAR leg trails, foot lifted.", RUN + " down: NEAR leg under the body, knee bent, carrying the weight; FAR leg folds up behind.",
        RUN + " passing: NEAR leg pushes off behind; FAR knee swings forward past it.", RUN + " flight: both feet off the ground; FAR leg reaches forward for the next contact, NEAR leg trails.",
        RUN + " contact: FAR leg reaches forward, heel on the ground line; NEAR leg trails, foot lifted.", RUN + " down: FAR leg under the body, knee bent, carrying the weight; NEAR leg folds up behind.",
        RUN + " passing: FAR leg pushes off behind; NEAR knee swings forward past it.", RUN + " flight: both feet off the ground; NEAR leg reaches forward for the next contact, FAR leg trails.\n"
        "Frames 4-7 must not repeat frames 0-3: the leg drawn in front swaps between NEAR and FAR. This is a REAL running cycle: the legs pass each other, the knees bend, the legs are NOT frozen open in a split."]),
}
SP_THROW = [GUARD, "special: a PROP appears with a tiny sparkle, held open in front of him by its keyboard deck with both hands",
            "special: holding the PROP open with BOTH hands under its keyboard deck in front of the chest, lid up, knees bent, gathering power",
            "special: wind-up: the open PROP pulled back beside the rear hip with both hands (lid and keyboard deck both visible), torso twisted back, front foot planted",
            "special: release (hadouken push): both arms thrust straight forward to the right at chest height, palms open; the PROP has LEFT his hands, draw NO prop in this pose",
            "special: follow-through: arms still forward but relaxing, EMPTY hands (no prop), weight on the front leg"]
SHEETS["sp"] = ("6", 2, 3, SP_THROW)
# rush specials (Dec 5, FGDF-23: Vasily's venik hurricane kick): people.json "sp_kind": "rush" -> an 8-frame sp row
# (0 guard, 1 prop appears, 2 wind-up | 3-6 spin loop | 7 landing); build.py: strike.sp = [3, 6] = the loop
SPIN = ("special: HELICOPTER VENIK WHIRL like a spinning top: he spins on the spot hovering just above the ground (both feet slightly OFF the ground line, "
        "legs together pointing straight down, NO kick, no leg sticking out), upright torso, BOTH arms stretched straight out sideways at shoulder height like helicopter blades, "
        "a PROP gripped in EACH hand at the ends of his arms, green leaves flying off them; ")
SP_RUSH = [GUARD, "special: a PROP appears with a tiny sparkle in EACH hand (two of them, one per fist), held up by their tied handles, the green leafy bundles clearly visible; still in fighting guard",
           "special: wind-up: knees bent in a crouch, torso twisted back, both arms swung out wide to the sides, one PROP in each hand, about to whirl",
           SPIN + "spin phase 1 of 4: facing the viewer, the left arm and its PROP straight out to the LEFT, the right arm and its PROP straight out to the RIGHT, both leafy bundles fanned out",
           SPIN + "spin phase 2 of 4: turned a quarter (side-on), one arm and its PROP swinging toward the viewer (foreshortened, big), the other arm and its PROP behind him, curved motion streaks",
           SPIN + "spin phase 3 of 4: seen from the back, both arms straight out to the LEFT and RIGHT with a PROP in each hand, leaves trailing",
           SPIN + "spin phase 4 of 4: turned a quarter more (side-on the other way), one PROP swinging away behind him, the other PROP swinging toward the viewer, curved motion streaks",
           "special: landing: both feet back on the ground line, knees bent absorbing the landing, a PROP lowered in each hand at his sides"]
# roll specials (Dec 5: Matt's log): 6 frames like the throw, release on frame 4, the PROP launched along the ground with a shove
SP_ROLL = [GUARD, "special: a PROP appears with a tiny sparkle, lying on the ground line in front of his front foot",
           "special: crouching low behind the PROP, both hands planted on it, ready to shove",
           "special: big shove: both arms pushing the PROP forward along the ground to the right, front leg bent, rear leg driving",
           "special: release: arms and body fully extended forward to the right at waist height, hands open; the PROP has rolled away, draw NO prop in this pose",
           "special: follow-through: straightening up, arms still forward, EMPTY hands (no prop), weight on the front leg"]
def spec(i, sh):
    alt = PEOPLE.get(i, {}).get("poses", {}).get(sh) if i and sh != "sp" else None   # (t197u) per-fighter pose wording for a regular sheet, same grid ("GUARD" = the guard pose)
    if alt: g_, r_, c_, base = SHEETS[sh]; assert len(alt) == len(base), (sh, len(alt)); return (g_, r_, c_, [GUARD if x == "GUARD" else x for x in alt])
    own = PEOPLE.get(i, {}).get("sp_poses") if i and sh == "sp" else None   # per-fighter 8-frame special row (people.json sp_poses; "GUARD" = the guard pose)
    if own: return ("8", 2, 4, [GUARD if x == "GUARD" else x for x in own])
    kind = PEOPLE.get(i, {}).get("sp_kind") if i and sh == "sp" else None
    return ("8", 2, 4, SP_RUSH) if kind == "rush" else ("6", 2, 3, SP_ROLL) if kind == "roll" else SHEETS[sh]   # dedicated special row (Dec 5, FGDF-22): only for fighters with people.json "sp_prop"; build.py uses it instead of sp = hp
KIT_IDS = json.loads((P / "kit/exemplars.json").read_text(encoding="utf-8")); KIT_IDS = KIT_IDS["kids"] + KIT_IDS["adults"]
KIT_DESC = ("is the STYLE KIT: fourteen existing game characters (children, and on the right of the bottom row adults), used for STYLE only. "
            "Take ONLY their drawing style from them: the chibi proportions of the matching age, the pixel size and crisp pixel edges, the dark outline, the hard-edged pixel shading, the eye style, and the three-quarter fighting stance. "
            "Do NOT copy any of their faces, face shapes, hairstyles, hair colours, hats or caps, clothes, skin tones or accessories, and do not make this character look like any of them or like a mix of them.")
def nearest_ref(src, out, H=880):
    c = Image.open(src).convert("RGBA"); c = c.crop(c.getbbox()); k = max(1, H // c.height)          # integer NEAREST: keeps the pixel grid
    c = c.resize((c.width * k, c.height * k), Image.NEAREST); b = Image.new("RGBA", (1024, 1024), (255, 0, 255, 255)); b.alpha_composite(c, ((1024 - c.width) // 2, max(0, 952 - c.height))); b.convert("RGB").save(out)
def kit_desc(i):
    """the style kit never gives identity; a kit figure that IS this fighter (own Nov 30 sprite) is named so it is not read as a stranger"""
    return KIT_DESC + (" (One kit figure is this character's own older sprite; the identity still comes ONLY from the identity facts and portrait.)" if i in KIT_IDS else " NONE of them is this character.")
def prompt(i, sheet, refs_text):
    p = PEOPLE[i]; g = GROUPS[p["group"]]; guide, r, c, poses = spec(i, sheet)
    lay = (P / f"kit/layout{guide}.txt").read_text(encoding="utf-8")
    poses = [x.replace("KICKH", "chest" if p["group"] == "elder" else "head").replace("PROP", p.get("sp_prop", "PROP")) for x in poses]
    t = T if sheet != "run" else T.replace("cell 0 is the plain guard stance at full scale.", "every cell is a running pose at full scale (no guard cell).")
    return t.format(who=p["who"], facts=p["facts"], refs=refs_text, group=p["group"], prop=g["prop"], layout=lay, poses="\n".join(f"{k}. {x}" for k, x in enumerate(poses)))
def luna(d, refs):
    t = time.time(); subprocess.run([sys.executable, str(FORGE / "luna_still.py"), str(d), str(d / "prompt.txt"), *map(str, refs)], capture_output=True, text=True, encoding="utf-8", errors="replace", cwd=FORGE)
    if not (d / "sheet_raw.png").exists():  # one retry, reworded opener only
        (d / "prompt_retry.txt").write_text((d / "prompt.txt").read_text(encoding="utf-8").replace("Art direction for one game sprite sheet", "Please draw one game sprite sheet image, following this art direction for a sprite sheet", 1), encoding="utf-8")
        subprocess.run([sys.executable, str(FORGE / "luna_still.py"), str(d), str(d / "prompt_retry.txt"), *map(str, refs)], capture_output=True, text=True, encoding="utf-8", errors="replace", cwd=FORGE)
    return {"dir": str(d), "ok": (d / "sheet_raw.png").exists(), "sec": round(time.time() - t)}
def proc(d, sheet, i=None):
    _, r, c, _ = spec(i, sheet)
    if (d / "processed").exists(): shutil.rmtree(d / "processed")
    subprocess.run([sys.executable, GEN, "process", "--input", str(d / "sheet_raw.png"), "--target", "player", "--mode", "player_walk" if sheet == "run" else "player_actions", "--output-dir", str(d / "processed"), "--key", "magenta", "--key-quality", "soft",
                    "--rows", str(r), "--cols", str(c), "--cell-size", "384", "--fit-scale", "0.85", "--scale-strategy", "registered", "--grid-rounding", "nearest"], check=True, capture_output=True)
def chibi_guard(root):
    """guard cell 0 of the ih sheet -> contract scale (170 px) -> chibi grid; used as the rows' identity anchor"""
    sys.path.insert(0, str(P)); from sprite_grid import SpriteGrid
    g = Image.open(root / "ih/processed/player_actions-1.png").convert("RGBA"); g = g.crop(g.getbbox()); s = 170 / g.height
    g = g.resize((round(g.width * s), 170), Image.LANCZOS); c = Image.new("RGBA", (256, 208)); c.paste(g, (128 - g.width // 2, 204 - 170), g)
    c = SpriteGrid(c).apply(c); c.save(root / "anchor_guard.png"); return root / "anchor_guard.png"
def step_ih(i, root):
    p = PEOPLE[i]; root.mkdir(parents=True, exist_ok=True); shutil.copy(P / "kit/style_kit.png", root / "style_kit.png")
    if True:
        d = root / "ih"; d.mkdir(exist_ok=True); shutil.copy(P / "kit/guide10.png", d / "guide.png")
        pr = Image.open(FORGE / p["portrait"].replace("polish/forge/", "")).convert("RGB"); pr.thumbnail((1024, 1024)); pr.save(d / "portrait.png")
        refs = [root / "style_kit.png", d / "guide.png", d / "portrait.png"]
        rt = ("- Reference 1 (style_kit.png) " + kit_desc(i) + "\n- Reference 2 (guide.png) is a layout guide only.\n"
              "- Reference 3 (portrait.png) is THIS character's own approved portrait: take the IDENTITY ONLY from it (face, age, hair colour and hairstyle, skin tone, beard or glasses, clothing colours). "
              "Do NOT copy its 3D or painted rendering, lighting or framing; redraw the person in the chibi pixel STYLE below. Where the IDENTITY FACTS differ from the portrait, the IDENTITY FACTS win.")
        if p.get("hair_ref"):
            shutil.copy(FORGE / p["hair_ref"].replace("polish/forge/", ""), d / "hair.png"); refs.append(d / "hair.png")
            rt += "\n- Reference 4 (hair.png) is a real photo crop of this person's hair, for the HAIRSTYLE ONLY (length, volume, hairline and shape of the cut). Use nothing else from the photo."
        if p.get("style_ref"):   # (Dec 5, t150u) a sibling's approved chibi sheet as the STYLE target (face rendering, eyes, proportions, shading), never identity
            shutil.copy(FORGE / p["style_ref"].replace("polish/forge/", ""), d / "style_ref.png"); refs.append(d / "style_ref.png")
            rt += f"\n- Reference {len(refs)} (style_ref.png) " + p.get("style_ref_note", "is the approved chibi sprite of a related character: match its drawing style only (face rendering, eye size and shape, proportions, shading); do NOT copy its face, hair or clothes.")
        for f in ("sheet_raw.png",):
            if (d / f).exists(): (d / f).rename(d / f"sheet_raw_prev{int(time.time())}.png")
        (d / "prompt.txt").write_text(prompt(i, "ih", rt), encoding="utf-8"); res = luna(d, refs)
        if (d / "sheet_raw.png").exists(): proc(d, "ih"); chibi_guard(root)
        return res
def step_row(i, root, sh):
    """one row sheet from the fighter's own chibi guard (anchor_guard.png); a re-run keeps the previous raw as sheet_raw_prev*.png"""
    g = root / "anchor_guard.png"
    if not (root / "style_kit.png").exists(): shutil.copy(P / "kit/style_kit.png", root / "style_kit.png")   # reused ih (no step_ih in this run)
    if True:
        def one(sh):
            d = root / sh; d.mkdir(exist_ok=True); shutil.copy(P / f"kit/guide{spec(i, sh)[0]}.png", d / "guide.png"); nearest_ref(g, d / "own_guard.png")
            rt = ("- Reference 1 (own_guard.png) is THIS character's own guard stance, already in the final chibi pixel style: copy the identity, face, hair, head size, body proportions, pixel size, outline, shading and colours EXACTLY.\n"
                  "- Reference 2 (guide.png) is a layout guide only.\n- Reference 3 (style_kit.png) " + kit_desc(i))
            if (d / "sheet_raw.png").exists(): (d / "sheet_raw.png").rename(d / f"sheet_raw_prev{int(time.time())}.png")
            (d / "prompt.txt").write_text(prompt(i, sh, rt), encoding="utf-8"); res = luna(d, [d / "own_guard.png", d / "guide.png", root / "style_kit.png"])
            if (d / "sheet_raw.png").exists(): proc(d, sh, i)
            return res
        return one(sh)
def main():
    i = sys.argv[1]; a = sys.argv; out = Path(a[a.index("--out") + 1]).resolve(); rows = a[a.index("--rows") + 1].split(",") if "--rows" in a else ["jw", "hp"]
    only = a[a.index("--only") + 1] if "--only" in a else None; root = out / i; log = []
    if only in (None, "ih"): log.append(step_ih(i, root))
    if only in (None, "rows"):
        with ThreadPoolExecutor(min(5, len(rows))) as ex: log += list(ex.map(lambda sh: step_row(i, root, sh), rows))
    with open(root / "run_log.jsonl", "a", encoding="utf-8") as f:
        for r in log: f.write(json.dumps(r) + "\n")
    print(json.dumps(log))
if __name__ == "__main__": main()
