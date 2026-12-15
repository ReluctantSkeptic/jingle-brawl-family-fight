# polish 2p: 16 sheets' sp / sp2 left rows mirrored their tips as 256 - x while every other row (and the drawn cells) use the
# pixel mirror 255 - x. Re-mirror those left tips from the right row (json only, sprite pixels untouched).
import json, sys
root = "public/img/duel/"
idx = json.load(open(root + "index.json"))
changed = 0
for cid in idx["chars"]:
    p = root + idx.get("aliases", {}).get(cid, cid) + ".json"
    raw = open(p).read()
    m = json.loads(raw)
    cw = m["cell"][0]
    touched = False
    for row in m["directions"]["right"]:
        R = m["directions"]["right"][row]["frames"]; L = m["directions"]["left"][row]["frames"]
        for a, b in zip(R, L):
            if a.get("tip") and b.get("tip") and a["tip"][0] + b["tip"][0] != cw - 1:
                b["tip"][0] = cw - 1 - a["tip"][0]; changed += 1; touched = True
    if touched:
        out = json.dumps(m, separators=(",", ":"))
        open(p, "w").write(out + ("\n" if raw.endswith("\n") else ""))
print("left tips re-mirrored:", changed)
