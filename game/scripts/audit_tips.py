# Hitbox vs drawn limb: for every strike frame, how far is the gameplay tip from the nearest opaque sprite pixel,
# and how far is it from the frame's forward-most opaque pixel (the fist / foot)? Right-facing rows (left rows are mirrors).
import json, sys, math
from PIL import Image
import numpy as np
root = "public/img/duel/"
idx = json.load(open(root + "index.json"))
rows_out = []
for cid in idx["chars"]:
    stem = idx.get("aliases", {}).get(cid, cid)
    m = json.load(open(root + stem + ".json"))
    im = np.array(Image.open(root + stem + ".webp").convert("RGBA"))
    A = im[:, :, 3]
    R = m["directions"]["right"]
    for row, (s0, s1) in m["strike"].items():
        if row not in R: continue
        for i in range(s0, s1 + 1):
            fr = R[row]["frames"][i]
            tip = fr.get("tip")
            if not tip: rows_out.append((cid, row, i, "notip", 0, 0)); continue
            sub = A[fr["y"]:fr["y"] + fr["h"], fr["x"]:fr["x"] + fr["w"]] > 40
            ys, xs = np.nonzero(sub)
            if not len(xs): rows_out.append((cid, row, i, "empty", 0, 0)); continue
            cx = xs + fr["ox"]; cy = ys + fr["oy"]
            d = np.sqrt((cx - tip[0]) ** 2 + (cy - tip[1]) ** 2).min()
            front = cx.max()
            rows_out.append((cid, row, i, "ok", round(float(d), 1), int(tip[0] - front)))
bad = [r for r in rows_out if r[3] != "ok" or r[4] > 10 or abs(r[5]) > 14]
print("strike frames", len(rows_out), "off-limb (>10px from sprite or >14px from the front)", len(bad))
by = {}
for r in bad: by.setdefault(r[1], []).append(r)
for k, v in sorted(by.items()): print(k, len(v), v[:8])
json.dump(rows_out, open("/tmp/tips_audit.json", "w"))
