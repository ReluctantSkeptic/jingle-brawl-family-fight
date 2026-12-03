#!/usr/bin/env python3
"""Forge master stills for Jingle Brawl fighters, each grounded ONLY on that person's own approved
portrait (identity ref) and own approved sprite frames (style ref). Strict right-facing profile, guard pose.
usage: py make_stills.py <repo_root> <id> [<id> ...]   (writes polish/forge/<id>/{refs,master_gen,spec.json})"""
import json, os, subprocess, sys
from pathlib import Path
from PIL import Image

FORGE = Path(r"C:\Users\ystasyuk\Apps\KIDS\agent-sprite-forge-src\skills")
WHO = {
 "grandpa_st": ("he", "Grandpa Stasyuk, an older man", "short grey-brown hair neatly side-parted, clean-shaven, warm friendly smile, black suit jacket and black trousers, white shirt, black tie, black dress shoes"),
 "grandma_st": ("she", "Grandma Stasyuk, an older woman", "chin-length wavy dark-brown bob, warm smile, dusty-mauve knit cardigan sweater, grey trousers, brown shoes"),
 "alla_s": ("she", "Ally S, a young woman", "long wavy blonde balayage hair, bright smile, a white knee-length dress with a dark-red waistband and dark-red trim, white sneakers"),
 "faya": ("she", "Faya, a young woman", "long wavy brown hair, a sage-green scarf, black top, dark-blue jeans, brown boots"),
 "matt": ("he", "Matt, a young man dressed as a lumberjack", "tousled brown hair, short stubble beard, big grin, a red-and-black buffalo-plaid flannel shirt over a grey t-shirt, blue jeans, brown work boots"),
 "grandma_kb": ("she", "Grandma Kibitskiy, an older woman", "long straight brown hair, gentle smile, a mustard-yellow cable-knit turtleneck sweater, brown trousers, brown boots"),
 "paul": ("he", "Paul, an adult man", "short swept-up ginger-brown hair, a full short ginger beard, a red plaid flannel shirt, a small brown backpack on his back, blue jeans, brown boots"),
 "liliya": ("she", "Liliya, a young woman", "long wavy caramel-brown hair, a big smile, a maroon long-sleeve top, blue jeans, white sneakers"),
 "roman": ("he", "Roman, a tall adult man", "thick curly dark-brown hair, a short dark beard, warm smile, a plain black t-shirt, grey-blue jeans, black sneakers with white soles"),
 "grandma_st_v2": ("she", "Grandma Stasyuk, a grandmother in her sixties (an older ADULT woman, not a child)", "chin-length wavy dark-brown bob with a few soft grey strands, a mature grandmother's face with gentle smile lines and soft cheeks, warm smile, a dusty-mauve knit cardigan over a matching top, grey trousers, brown low shoes; full-grown adult woman body and adult height like the other adult women in the game (not a kid's body)"),
 "grandma_kb_v2": ("she", "Grandma Kibitskiy, a grandmother in her late fifties (an older ADULT woman)", "long straight brown hair past the shoulders, a mature face with gentle smile lines, soft warm smile, a mustard-yellow cable-knit turtleneck sweater, brown trousers, brown boots; full-grown adult woman body (not a young girl)"),
 "grandpa_st_v2": ("he", "Grandpa Stasyuk, a grandfather in his sixties", "short grey-brown hair neatly side-parted, a friendly older face with smile lines, clean-shaven, a black suit jacket and black trousers, white shirt, black tie, black dress shoes; drawn in the same compact cartoon game style as the other adults, not realistic"),
 "grandma_st_v3": ("she", "Grandma Stasyuk, a grandmother about 65 years old", "chin-length wavy dark-brown bob with soft grey strands at the temples, an older grandmother's face: visible smile lines and crow's feet, soft fuller cheeks, warm smile; a dusty-mauve knit cardigan, grey trousers, brown low shoes; a soft, slightly fuller grandma figure", "ADULT"),
 "grandma_kb_v3": ("she", "Grandma Kibitskiy, a grandmother about 60 years old", "long straight brown hair past the shoulders, an older woman's face with visible smile lines and crow's feet, soft warm smile; a mustard-yellow cable-knit turtleneck sweater, brown trousers, brown boots; a mature adult woman's figure", "ADULT"),
 "ally_b": ("she", "Ally B, a young woman", "long wavy honey-blonde hair, blue eyes, a cream cable-knit turtleneck sweater, light-blue jeans, beige boots"),
}
ADULT_STYLE = ("cartoon family-fighting-game sprite style with thick dark outline and cel shading, a slightly large head (about one quarter of the body height) "
               "on a fully ADULT body: long adult torso and legs, adult shoulders, bust and hips, mature adult height - clearly a grandmother, never a child or teenager")
STYLE = "compact chibi kids'-game sprite proportions exactly like the attached sprite (big head about one third of the body height, short body), thick dark outline, cel shading"


def cel(root, id, row, i):
    m = json.load(open(root / f"game/public/img/duel/{id}.json")); a = Image.open(root / f"game/public/img/duel/{id}.webp").convert("RGBA")
    f = m["directions"]["right"][row]["frames"][i]; c = Image.new("RGBA", (256, 208)); c.paste(a.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"])); return c.crop(c.getbbox())


def refs(root, id, d):
    d.mkdir(parents=True, exist_ok=True)
    p = Image.open(root / f"game/public/img/picker/{id}.webp").convert("RGB"); p = p.resize((p.width * 2, p.height * 2), Image.LANCZOS); p.save(d / "portrait.png")
    cs = [cel(root, id, r, i) for r, i in (("idle", 0), ("run", 0), ("lp", 0))]; z = 3
    W = sum(c.width * z + 30 for c in cs) + 30; H = max(c.height for c in cs) * z + 60
    b = Image.new("RGB", (W, H), (0, 255, 255)); x = 30
    for c in cs:
        cc = c.resize((c.width * z, c.height * z), Image.NEAREST); b.paste(cc, (x, H - 30 - cc.height), cc); x += cc.width + 30
    b.save(d / "own_sprite_x3.png")


def main():
    root = Path(sys.argv[1]).resolve()
    for id in sys.argv[2:]:
        pron, subj, ident, *opt = WHO[id]; style = ADULT_STYLE if opt and opt[0] == "ADULT" else STYLE; w = root / "polish/forge" / id; base = id.split("_v")[0]; refs(root, base, w / "refs")
        spec = {"name": base, "subject": subj + ", full body", "identity": f"{ident}; {style}",
                "pose": "relaxed fighting guard: both fists up in front of the chest, both arms and both hands fully visible, knees slightly bent, feet apart on flat ground",
                "facing": "right", "view": "true side profile (pure profile: nose pointing right, only the near eye visible)",
                "class": "hero", "finish": "hd", "genre": "a side-view family fighting game for kids", "pronoun": pron,
                "identity_ref": {"path": "refs/portrait.png", "what": f"the approved character portrait of this exact person ({subj.split(',')[0]})", "copy": "face, hair, skin tone, eye colour and clothing colours"},
                **({} if opt else {"style_ref": {"path": "refs/own_sprite_x3.png", "what": f"this SAME person's own approved in-game sprite frames (idle, run, jab), 3x nearest-neighbour", "do_not_copy": "its front-facing three-quarter head angle (draw a true side profile)"}})}
        (w / "spec.json").write_text(json.dumps(spec, indent=1), encoding="utf-8")
        env = dict(os.environ, PYTHONUTF8="1")
        r = subprocess.run([sys.executable, str(FORGE / "generate2dsprite/scripts/master_still.py"), "generate", "--spec", str(w / "spec.json"),
                            "--takes", "1", "--route", "codex-cli", "--output-dir", str(w / "master_gen")], capture_output=True, text=True, env=env)
        print(id, r.returncode, (r.stdout.strip().splitlines() or [""])[-1][:300], r.stderr[-400:], flush=True)

main()
