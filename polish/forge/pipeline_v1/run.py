#!/usr/bin/env python3
"""pipeline_v1 runner: one locked recipe for every Jingle Brawl fighter sheet. Run from polish/forge.
  step 1  ih   (guard + breathing + hit, 2x5)  refs: [style kit, guide10, own portrait, (hair photo crop)]
  step 2  rows (jw/hp/fail/hk/lp/lk/run...)    refs: [own step-1 guard (LANCZOS, magenta), guide, style kit]   all rows in ONE parallel round
  post    generate2dsprite process (magenta key, soft, registered scale, lanczos) -> one scale per sheet so the guard is 170 px tall
  qa      qa.py metrics vs thresholds.json + contact sheet
usage:
  py pipeline_v1/run.py <id> --out <scratch_dir> [--rows jw,hp] [--kit pipeline_v1/kit/style_kit.png] [--only ih|rows]
Writes only under --out (scratch). Never touches game/."""
import json, os, shutil, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from PIL import Image
P = Path(__file__).resolve().parent; FORGE = P.parent
GEN = r"C:\Users\ystasyuk\Apps\KIDS\agent-sprite-forge-src\skills\generate2dsprite\scripts\generate2dsprite.py"
T = (P / "template.txt").read_text(encoding="utf-8"); GROUPS = json.loads((P / "groups.json").read_text(encoding="utf-8")); PEOPLE = json.loads((P / "people.json").read_text(encoding="utf-8"))
GUARD = "fighting guard stance (the scale anchor): side profile, fists up at chin height, knees slightly bent, feet apart on the ground line"
SHEETS = {  # name: (guide, rows, cols, poses)  -- pose text frozen from full_prep.py (Dec 4)
 "ih": ("10", 2, 5, [GUARD, "guard, breathing: shoulders sink a tiny bit (knees and feet unchanged)", "guard, shoulders a little lower (tiny change only)", "guard, lowest point of a SMALL breathing bob (the head only a few pixels lower)",
        "guard, rising", "guard, almost back to the first pose", "hit: struck in the face, head and torso snap backward, eyes squeezed shut", "hit: recoil at its furthest, leaning back, arms flung loose",
        "hit: recovering, leaning back less", "hit: almost back in guard"]),
 "jw": ("10", 2, 5, [GUARD, "jump crouch: knees deeply bent, both feet flat on the ground line, fists in guard", "jump take-off: legs extending, toes pushing off, feet just leaving the ground line",
        "jump apex: high in the air, both feet well above the ground line, knees tucked up, fists in guard", "jump falling: still in the air, legs reaching down, feet a little above the ground line",
        "jump landing: both feet back on the ground line, knees bent absorbing the landing",
        "wave, STILL IN STRICT SIDE PROFILE facing right (face, chest and feet keep pointing right, we see the side of the body, NOT the front): standing upright on the ground line, the NEAR arm raised high above the head, open hand seen from the side, tilted back; FAR arm relaxed",
        "wave, same side-profile stance facing right, raised open hand upright", "wave, same side-profile stance facing right, raised open hand tilted forward (toward the right)", "wave, same side-profile stance facing right, raised open hand upright again"]),
 "hp": ("8", 2, 4, [GUARD, "wind-up: rear fist pulls back, weight shifting forward", "stepping into the punch, rear arm starting forward",
        "full straight punch: rear arm fully extended to the right at shoulder height, front knee bent in a lunge", "hold the full extension", "arm starting to pull back", "recovering toward guard", "back in fighting guard"]),
 "fail": ("8", 2, 4, [GUARD, "shoulders drop, arms lowering, deflated", "knees buckle, sinking down, head dropping", "down on both knees, hands reaching to the ground, head hanging", "kneeling defeated on all fours, head bowed",
        "kneeling defeated on all fours, head bowed, shoulders rise slightly (breath)", "kneeling defeated on all fours, head bowed lower", "kneeling defeated on all fours, head bowed, shoulders rise slightly (breath)"]),
 "lp": ("6", 2, 3, [GUARD, "front fist starts forward", "quick jab: FRONT arm fully extended to the right at face height", "hold the jab extended", "jab pulling back", "back in fighting guard"]),
}
KIT_DESC = ("is the STYLE KIT: seven DIFFERENT generic example characters (left to right: a toddler, a small child, a boy, an older girl, a woman, a man, an elderly man). They are NOT this character "
            "and must not be copied as people. Take ONLY their drawing style from them: outline weight, flat colour shading, pixel crispness, the small simple side-profile eye and face, and the head-to-body "
            "proportions of the matching age group. Do NOT copy any of their faces, face shapes, hairstyles, hair colours, hats or caps, clothes or skin tones, and do not make this character resemble any of them.")
def ref_img(src, out, H=880):
    c = Image.open(src).convert("RGBA"); c = c.crop(c.getbbox()); s = H / c.height; c = c.resize((round(c.width * s), H), Image.LANCZOS)
    b = Image.new("RGBA", (1024, 1024), (255, 0, 255, 255)); b.alpha_composite(c, ((1024 - c.width) // 2, 72)); b.convert("RGB").save(out)
def prompt(i, sheet, refs_text):
    p = PEOPLE[i]; g = GROUPS[p["group"]]; guide, r, c, poses = SHEETS[sheet]
    lay = (P / f"kit/layout{guide}.txt").read_text(encoding="utf-8")
    return T.format(who=p["who"], facts=p["facts"], refs=refs_text, group=p["group"], prop=g["prop"], layout=lay, poses="\n".join(f"{k}. {x}" for k, x in enumerate(poses)))
def luna(d, refs):
    t = time.time(); r = subprocess.run([sys.executable, str(FORGE / "luna_still.py"), str(d), str(d / "prompt.txt"), *map(str, refs)], capture_output=True, text=True, encoding="utf-8", errors="replace", cwd=FORGE)
    ok = (d / "sheet_raw.png").exists()
    if not ok:  # one retry, reworded opener only (same as luna_batch.py)
        (d / "prompt_retry.txt").write_text((d / "prompt.txt").read_text(encoding="utf-8").replace("Art direction for one game sprite sheet", "Please draw one game sprite sheet image, following this art direction for a sprite sheet", 1), encoding="utf-8")
        subprocess.run([sys.executable, str(FORGE / "luna_still.py"), str(d), str(d / "prompt_retry.txt"), *map(str, refs)], capture_output=True, text=True, encoding="utf-8", errors="replace", cwd=FORGE)
    return {"dir": str(d), "ok": (d / "sheet_raw.png").exists(), "sec": round(time.time() - t)}
def proc(d, sheet):
    _, r, c, _ = SHEETS[sheet]
    subprocess.run([sys.executable, GEN, "process", "--input", str(d / "sheet_raw.png"), "--target", "player", "--mode", "player_actions", "--output-dir", str(d / "processed"), "--key", "magenta", "--key-quality", "soft",
                    "--rows", str(r), "--cols", str(c), "--cell-size", "384", "--fit-scale", "0.85", "--scale-strategy", "registered", "--grid-rounding", "nearest"], check=True, capture_output=True)
    fr = sorted((d / "processed").glob("player_actions-*.png"), key=lambda q: int(q.stem.split("-")[-1]))
    ims = [Image.open(f).convert("RGBA") for f in fr]; g0 = ims[0].crop(ims[0].getbbox()); s = 170 / g0.height   # ONE scale per sheet: guard = 170 px
    out = d / "frames170"; out.mkdir(exist_ok=True)
    for k, im in enumerate(ims):
        im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS); im.save(out / f"{k:02d}.png")
    return len(ims)
def main():
    i = sys.argv[1]; a = sys.argv; out = Path(a[a.index("--out") + 1]).resolve(); rows = a[a.index("--rows") + 1].split(",") if "--rows" in a else ["jw", "hp"]
    kit = Path(a[a.index("--kit") + 1]).resolve() if "--kit" in a else P / "kit/style_kit.png"; only = a[a.index("--only") + 1] if "--only" in a else None
    p = PEOPLE[i]; root = out / i; root.mkdir(parents=True, exist_ok=True); log = []
    shutil.copy(kit, root / "style_kit.png")
    if only in (None, "ih"):
        d = root / "ih"; d.mkdir(exist_ok=True); shutil.copy(P / "kit/guide10.png", d / "guide.png")
        pr = Image.open(FORGE / p["portrait"].replace("polish/forge/", "")).convert("RGB"); pr.thumbnail((1024, 1024)); pr.save(d / "portrait.png")
        refs = [root / "style_kit.png", d / "guide.png", d / "portrait.png"]
        rt = ("- Reference 1 (style_kit.png) " + KIT_DESC + "\n- Reference 2 (guide.png) is a layout guide only.\n"
              "- Reference 3 (portrait.png) is THIS character's own approved portrait: take ONLY identity from it (face shape, age, hair colour and hairstyle, skin tone, beard or glasses, clothing colours). "
              "Do NOT copy its rendering, painted or 3D shading, front view, framing or eye size; draw it in the STYLE below. Where the IDENTITY FACTS differ from the portrait, the IDENTITY FACTS win.")
        if p.get("hair_ref"):
            shutil.copy(FORGE / p["hair_ref"].replace("polish/forge/", ""), d / "hair.png"); refs.append(d / "hair.png")
            rt += "\n- Reference 4 (hair.png) is a real photo crop of this person's hair, for the HAIRSTYLE ONLY (length, volume, hairline and shape of the cut). Use nothing else from the photo: not the face, not the skin, not the photo rendering."
        (d / "prompt.txt").write_text(prompt(i, "ih", rt), encoding="utf-8"); log.append(luna(d, refs))
        if (d / "sheet_raw.png").exists(): proc(d, "ih")
    if only in (None, "rows"):
        # anchor = cleanest guard cell of the ih sheet (cells 1, 6, 2, 5 = guard variants), by qa spill/outline; never a hit cell
        sys.path.insert(0, str(P)); from qa import measure
        TH = json.loads((P / "thresholds.json").read_text(encoding="utf-8")); cands = []
        for k in (1, 6, 2, 5):
            f = root / f"ih/processed/player_actions-{k}.png"
            if f.exists(): m = measure(Image.open(f)); cands.append((m["spill"] > TH["spill"]["max"], m["ring"] < TH["ring"]["min"], k, f))
        g = sorted(cands)[0][3]; (root / "anchor.txt").write_text(g.name, encoding="utf-8")
        def one(sh):
            d = root / sh; d.mkdir(exist_ok=True); shutil.copy(P / f"kit/guide{SHEETS[sh][0]}.png", d / "guide.png"); ref_img(g, d / "own_guard.png")
            rt = ("- Reference 1 (own_guard.png) is THIS character's own guard stance, already in the final style: copy the identity, face, hair, head size, body proportions, outline weight, shading and colours EXACTLY.\n"
                  "- Reference 2 (guide.png) is a layout guide only.\n- Reference 3 (style_kit.png) " + KIT_DESC)
            (d / "prompt.txt").write_text(prompt(i, sh, rt), encoding="utf-8"); res = luna(d, [d / "own_guard.png", d / "guide.png", root / "style_kit.png"])
            if (d / "sheet_raw.png").exists(): proc(d, sh)
            return res
        with ThreadPoolExecutor(len(rows)) as ex: log += list(ex.map(one, rows))
    with open(root / "run_log.jsonl", "a", encoding="utf-8") as f:
        for r in log: f.write(json.dumps(r) + "\n")
    print(json.dumps(log))
main()
