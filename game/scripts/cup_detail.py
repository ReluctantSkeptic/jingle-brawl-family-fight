import json
from PIL import Image
import numpy as np
root = "public/img/duel/"
idx = json.load(open(root + "index.json"))
for cid in idx["chars"]:
    m = json.load(open(root + cid + ".json")); im = np.array(Image.open(root + cid + ".webp").convert("RGBA"))[:, :, 3]
    R = m["directions"]["right"]; s0, s1 = m["strike"]["cup"]
    out = []
    for i in range(s0, s1 + 1):
        fr = R["cup"]["frames"][i]; tip = fr["tip"]
        sub = im[fr["y"]:fr["y"] + fr["h"], fr["x"]:fr["x"] + fr["w"]] > 40
        ys, xs = np.nonzero(sub); cx = xs + fr["ox"]; cy = ys + fr["oy"]
        top = cy.min(); front = cx.max()
        # the fist: the topmost opaque pixels in the front half of the body
        fm = cx > 128 + 4
        fy = cy[fm].min() if fm.any() else None
        fx = cx[fm][cy[fm] == fy].max() if fm.any() else None
        d = np.sqrt((cx - tip[0]) ** 2 + (cy - tip[1]) ** 2).min()
        out.append(f"f{i} tip{tuple(tip)} d={d:.0f} front={front} top={top} fist~({fx},{fy})")
    print(cid, " | ".join(out))
