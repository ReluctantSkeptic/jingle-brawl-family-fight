#!/usr/bin/env python3
"""Turn a forge sprite_set plan (idle,run,jump,attack,hurt,victory,defeat) into Jingle Brawl's battle rows.
Battle poses stay in strict right-facing profile. attack becomes lp/hp/lk/hk with their own motions;
hurt->hit, victory->wave, defeat->fail. sp is not generated (the sheet reuses hp).
usage: py patch_plan.py <set/set_plan.json>"""
import copy, json, sys

PROFILE = ("The body stays in a strict side profile facing RIGHT for the whole clip: the face, nose and chest point right, "
           "only the near eye is visible, the head never turns toward the camera and the eyes stay open.")
MOTION = {
    "idle": "stands in place in a relaxed fighting guard with both fists up in front of the chest as a looping game idle: slow, clearly visible breathing with the chest and shoulders rising and falling and a slight bob in the knees. No steps, no attack, no gestures, no head turn. The feet stay planted on the same ground line.",
    "lp": "starts in the fighting guard, then throws ONE quick straight jab: the front fist shoots straight forward to the right at shoulder height until the arm is fully extended, holds for an instant, then snaps back to the guard. The feet stay planted.",
    "hp": "starts in the fighting guard, twists back a little for a short wind-up, then throws ONE powerful straight punch with the rear fist straight forward to the right at chest height, the arm fully extended and the body leaning into it, holds for an instant, then returns to the guard. The feet stay planted.",
    "lk": "starts in the fighting guard, then snaps ONE quick low kick: the front leg lifts and kicks straight forward to the right at knee height, the leg fully extended, then the foot comes back down into the guard stance.",
    "hk": "starts in the fighting guard, then throws ONE big high side kick: the body leans back and the leg kicks straight forward to the right at chest height, the leg fully extended, holds for an instant, then the foot lands back in the guard stance.",
    "wave": "stands in place and happily waves one hand high above the head, side to side a few times, smiling, then keeps waving. No jumping, no spinning, no steps.",
}
RENAME = {"hurt": "hit", "victory": "wave", "defeat": "fail"}


def set_motion(e, motion):
    p = e["prompt"]; head = "never turning around, "
    a = p.index(head) + len(head); b = p.index(e["negatives"]) if e["negatives"] and e["negatives"] in p else p.index("camera locked")
    pin = " The clip starts AND ends in exactly the same pose as the still." if e.get("pinLastFrame") else ""
    e["motion"] = motion
    e["prompt"] = p[:a] + motion + " " + PROFILE + pin + " " + p[b:]


def main():
    path = sys.argv[1]; plan = json.load(open(path, encoding="utf-8")); out = []
    for e in plan["actions"]:
        if e["id"] == "attack":
            for k in ("lp", "hp", "lk", "hk"):
                c = copy.deepcopy(e); c["id"] = k; set_motion(c, MOTION[k]); out.append(c)
            continue
        e["id"] = RENAME.get(e["id"], e["id"])
        if e["id"] in MOTION: set_motion(e, MOTION[e["id"]])
        else: set_motion(e, e["prompt"][e["prompt"].index("never turning around, ") + 22:e["prompt"].index(e["negatives"])].replace(" The clip starts AND ends in exactly the same pose as the still.", "").strip())
        out.append(e)
    plan["actions"] = out
    json.dump(plan, open(path, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(json.dumps({e["id"]: e["prompt"][:90] for e in out}))

main()
