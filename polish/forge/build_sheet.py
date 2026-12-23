#!/usr/bin/env python3
"""Pack an agent-sprite-forge set into a Jingle Brawl duel sheet (version 2: cell 256x208, pivot 128,203).
- rows idle run jump wave fail lp hp lk hk sp hit; frame counts, ms and strike windows copied from the
  standard template sheet; sp reuses hp (no special art).
- ONE scale for the whole fighter (forge registers every clip to the same master, so its pixels share a
  scale): run-row median height -> tier height (pct of Roman's 187.5 px run median).
- every frame placed by forge's registered root anchor (feet) at x=ANCHOR_X, y=203: no per-frame rescale,
  no pixel moving inside a frame. Left = exact mirror (ox' = 256-ox-w, tip' = 255-tip_x).
usage: py build_sheet.py <set_dir> <id> <template.json> <tiers.json> <out_prefix> [--review DIR]"""
import argparse, glob, json, math
from pathlib import Path
import numpy as np
from PIL import Image, ImageOps

ROWS = ["idle", "run", "jump", "wave", "fail", "lp", "hp", "lk", "hk", "sp", "hit"]
ATTACK = {"lp", "hp", "lk", "hk", "sp"}
ANCHOR_X, FOOT_Y, ROMAN_RUN = 120, 203, 187.5


def package(setdir, row):
    st = json.loads((setdir / "set_state.json").read_text(encoding="utf-8"))
    a = st.get("actions", {}).get(row, {}) if isinstance(st.get("actions"), dict) else {}
    ch = a.get("chosen") or a.get("accepted")
    if isinstance(ch, dict): ch = ch.get("take")
    cands = sorted(glob.glob(str(setdir / f"actions/{row}/takes/t*/package/animation.json")))
    if ch:
        pref = [c for c in cands if f"t{int(ch):02d}" in c]
        if pref: return Path(pref[0]).parent
    if not cands: raise SystemExit(f"no package for {row}")
    return Path(cands[-1]).parent


def finish_scale(setdir):
    """forge finishes every clip of a fighter at one scale (scale-ref); registered frames are at master scale"""
    v = [json.loads(Path(f).read_text(encoding="utf-8"))["scale"] for f in glob.glob(str(setdir / "actions/*/takes/t*/finished*/finish.json"))]
    return float(np.median(v)) if v else 1.0


def registered(setdir, row, tdir):
    """registered (master-scale) frames of one take, for takes finish_frames never reached (run stopped or the
    take failed QC). tdir: 'tNN' or 'tNN/registered-xxx'."""
    t = setdir / f"actions/{row}/takes/{tdir}"
    if t.name.startswith("registered"): regs = [t / "registration.json"]; t = t.parent
    else: regs = sorted(t.glob("registered*/registration.json"), key=lambda r: r.parent.name != "registered")
    for r in regs:
        rj = json.loads(r.read_text(encoding="utf-8")); fs = sorted((r.parent / "frames").glob("frame_*.png"))
        if not fs: continue
        idx = list(range(len(fs)))
        if row in ("idle", "run"):
            suf = r.parent.name[len("registered"):]
            for sel in (t / f"motion{suf}/selection.json", t / "motion/selection.json"):
                if sel.exists(): idx = json.loads(sel.read_text(encoding="utf-8")).get("sourceIndices") or idx; break
        return [Image.open(fs[i]).convert("RGBA") for i in idx if i < len(fs)], rj["sourceAnchor"], f"registered:{t.name}/{r.parent.name}"
    return None


def source(setdir, row, override=None):
    """frames + feet anchor + factor into finished space for a row: an explicit override take (registered frames),
    else the chosen take's package atlas, else its finished frames cut to the loop selection, else the chosen (or
    best failed) take's registered frames."""
    if override:
        r = registered(setdir, row, override)
        if not r: raise SystemExit(f"override {override} has no registered frames for {row}")
        return r[0], r[1], r[2] + " (override)", finish_scale(setdir)
    try:
        fr, anc, _ = frames(package(setdir, row)); return fr, anc, "package", 1.0
    except SystemExit:
        pass
    st = json.loads((setdir / "set_state.json").read_text(encoding="utf-8")).get("actions", {}).get(row, {})
    ch = st.get("chosen"); tag = ""
    if isinstance(ch, dict): tag = ch.get("tag") or ""; ch = ch.get("take")
    takes = sorted(glob.glob(str(setdir / f"actions/{row}/takes/t*")), reverse=True)
    if ch: takes = sorted(takes, key=lambda t: not t.endswith(f"t{int(ch):02d}"))
    for t in takes:
        fins = sorted(glob.glob(t + "/finished*/finish.json"), key=lambda f: Path(f).parent.name != "finished" + tag)
        for fin in fins:
            fj = json.loads(Path(fin).read_text(encoding="utf-8")); fd = Path(fin).parent / "frames"
            fs = sorted(fd.glob("frame_*.png"))
            if not fs: continue
            suffix = Path(fin).parent.name[len("finished"):]; sel = Path(t) / f"selection{suffix}/selection.json"
            idx = list(range(len(fs)))
            if row in ("idle", "run", "wave") and sel.exists():
                idx = json.loads(sel.read_text(encoding="utf-8")).get("sourceIndices") or idx
            return [Image.open(fs[i]).convert("RGBA") for i in idx if i < len(fs)], fj["anchor"], f"finished:{Path(t).name}{suffix}", 1.0
    for t in takes:
        r = registered(setdir, row, Path(t).name)
        if r: return r[0], r[1], r[2], finish_scale(setdir)
    raise SystemExit(f"no usable frames for {row}")


def frames(pkg):
    an = json.loads((pkg / "animation.json").read_text(encoding="utf-8"))
    cw, ch = an["fallback"]["cellSize"]; out = []
    for pg in an["fallback"]["pages"]:
        at = Image.open(pkg / pg["file"]).convert("RGBA"); cols = pg["columns"]
        for i in range(pg["frameCount"]):
            out.append(at.crop(((i % cols) * cw, (i // cols) * ch, (i % cols + 1) * cw, (i // cols + 1) * ch)))
    return out, an["encodedAnchor"], an


def reach(f):
    a = np.asarray(f)[..., 3] > 127; xs = np.nonzero(a.any(0))[0]; return xs.max() if len(xs) else 0


def pick(row, n, fr):
    L = len(fr)
    if row in ("idle", "run"):  # loops: evenly over the selected loop
        return [math.floor(k * L / n) for k in range(n)]
    if row == "wave":  # the waving middle of the clip
        a, b = int(L * 0.25), int(L * 0.85); return [a + round(k * (b - a) / n) for k in range(n)]
    if row == "hit":  # rest, into the recoil, recoil peak (largest change from rest), recovering
        a0 = np.asarray(fr[0])[..., 3] > 127
        d = [np.mean((np.asarray(f)[..., 3] > 127) != a0) if f.size == fr[0].size else 0 for f in fr[: max(2, int(L * 0.75))]]
        pk = int(np.argmax(d)); return [0, max(1, pk - 2), pk, min(L - 1, pk + 3)]
    if row in ("jump", "fail"):
        return [round(k * (L - 1) / (n - 1)) for k in range(n)]
    raise ValueError(row)


def pick_attack(n, s0, s1, fr):
    L = len(fr); r = [reach(f) for f in fr]; pk = int(np.argmax(r))
    pre = [round(k * pk / s0) for k in range(s0)] if s0 else []
    hold = [min(L - 1, pk + k) for k in range(s1 - s0 + 1)]
    m = n - len(pre) - len(hold); last = hold[-1]
    post = [round(last + (k + 1) * (L - 1 - last) / m) for k in range(m)]
    return pre + hold + post


def jump_pick(fr):
    """planted crouch -> lift -> tuck (peak) -> unfold -> planted landing, from the clip's foot trajectory"""
    bot = np.array([f.getbbox()[3] if f.getbbox() else 0 for f in fr], float); ground = np.median(bot[:3]); h = fr[0].getbbox()[3] - fr[0].getbbox()[1]
    air = np.nonzero(bot < ground - 0.04 * h)[0]
    if len(air) < 3: return [round(k * (len(fr) - 1) / 4) for k in range(5)], False
    t0, t1 = air[0], air[-1]; pk = t0 + int(np.argmin(bot[t0:t1 + 1]))
    crouch = int(np.argmax([fr[i].getbbox()[1] for i in range(0, t0 + 1)]))  # lowest head before takeoff = deepest dip
    land = min(len(fr) - 1, t1 + 2)
    return [crouch, (t0 + pk) // 2, pk, (pk + t1) // 2, land], True


def place(f, anchor, s, bottom=None):
    w, h = max(1, round(f.width * s)), max(1, round(f.height * s))
    a = np.asarray(f).astype(np.float32) / 255; pm = np.dstack([a[..., :3] * a[..., 3:4], a[..., 3:4]])
    ch = [np.asarray(Image.fromarray(pm[..., k]).resize((w, h), Image.LANCZOS)) for k in range(4)]
    o = np.stack(ch, -1); al = np.clip(o[..., 3], 0, 1); rgb = np.clip(o[..., :3] / np.maximum(al[..., None], 1e-4), 0, 1)
    t = np.zeros((h, w, 4), np.uint8); t[..., :3] = np.rint(rgb * 255); t[..., 3] = (al >= 0.5) * 255
    from scipy import ndimage
    lab, n = ndimage.label(t[..., 3] > 0, structure=np.ones((3, 3)))
    if n > 1:
        sz = ndimage.sum(np.ones_like(lab), lab, range(1, n + 1)); big = sz.max()
        for k, v in enumerate(sz, 1):
            if v < max(60, 0.015 * big): t[lab == k] = 0
    t = Image.fromarray(t, "RGBA"); c = Image.new("RGBA", (256, 208))
    y = round(FOOT_Y + 1 - anchor[1] * s) if bottom is None else bottom + 1 - t.getbbox()[3]
    c.paste(t, (round(ANCHOR_X - anchor[0] * s), y), t)
    return c


def tip_of(c):
    a = np.asarray(c)[..., 3] > 0; cols = np.nonzero(a.any(0))[0]; x = int(cols.max()); ys = np.nonzero(a[:, x])[0]
    return [x, int(round(ys.mean()))]


def stats(c):
    a = np.asarray(c)[..., 3] > 0; ys, xs = np.nonzero(a); top = ys.min()
    hw = xs[(ys >= top) & (ys < top + 0.22 * (ys.max() - top))]
    return int(ys.max() - top + 1), int(hw.max() - hw.min() + 1)


def pack(cells_by_row):
    items = []
    for d in ("right", "left"):
        for row, cells in cells_by_row.items():
            for i, c in enumerate(cells):
                c = c if d == "right" else ImageOps.mirror(c); bb = c.getbbox() or (0, 0, 1, 1)
                items.append((d, row, i, c.crop(bb), bb))
    W = 2048; x = y = sh = 2; place_ = {}
    for it in sorted(items, key=lambda t: -t[3].height):
        im = it[3]
        if x + im.width + 2 > W: x = 2; y += sh + 2; sh = 0
        place_[(it[0], it[1], it[2])] = (x, y, it[3], it[4]); x += im.width + 2; sh = max(sh, im.height)
    H = y + sh + 2; atlas = Image.new("RGBA", (W, H))
    for (x, y, im, bb) in place_.values(): atlas.paste(im, (x, y))
    return atlas, place_


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("set"); ap.add_argument("id"); ap.add_argument("template"); ap.add_argument("tiers"); ap.add_argument("out")
    ap.add_argument("--review"); ap.add_argument("--override", default="{}", help="JSON {row: tNN[/registered-dir]}"); a = ap.parse_args(); ov = json.loads(a.override); setdir = Path(a.set)
    tpl = json.loads(Path(a.template).read_text(encoding="utf-8")); tiers = json.loads(Path(a.tiers).read_text(encoding="utf-8"))
    pct = next(t["pct"] for t in tiers["tiers"] if a.id in t["ids"]); target = ROMAN_RUN * pct / 100
    n = {r: len(tpl["directions"]["right"][r]["frames"]) for r in ROWS}; strike = tpl["strike"]
    src, srcinfo = {}, {}
    for row in ROWS:
        if row == "sp": continue
        fr, anchor, how, k = source(setdir, row, ov.get(row)); src[row] = (fr, anchor, k); srcinfo[row] = how
    run_h = float(np.median([f.getbbox()[3] - f.getbbox()[1] for f in src["run"][0]])) * src["run"][2]; s = target / run_h
    cells, log = {}, {"id": a.id, "tier_pct": pct, "target_run_h": round(target, 1), "scale": round(s, 4), "source_frames": {}, "picked": {}, "source": srcinfo}
    for row in ROWS:
        if row == "sp": continue
        fr, anchor, k = src[row]; log["source_frames"][row] = len(fr)
        if row == "jump":  # the engine lifts the body: jump art stays near the ground (cels 0 and 4 planted)
            idx, ok = jump_pick(fr); log["jump_trajectory_found"] = ok
            cells[row] = [place(fr[i], anchor, s * k, bottom=FOOT_Y if j in (0, 4) else FOOT_Y - 18) for j, i in enumerate(idx)]
        else:
            idx = pick_attack(n[row], *strike[row], fr) if row in ATTACK else pick(row, n[row], fr)
            cells[row] = [place(fr[i], anchor, s * k) for i in idx]
        log["picked"][row] = [int(i) for i in idx]
    hp = cells["hp"]; hs0, hs1 = strike["hp"]; s0, s1 = strike["sp"]   # sp reuses hp: keep the hp strike on sp's strike window
    sp_idx = sorted(set([round(k * hs0 / s0) for k in range(s0)] + list(range(hs0, hs1 + 1))))
    while len(sp_idx) < n["sp"]: sp_idx.append(min(len(hp) - 1, sp_idx[-1] + 2 if sp_idx[-1] + 2 < len(hp) else len(hp) - 1))
    cells["sp"] = [hp[i] for i in sp_idx[:n["sp"]]]; log["picked"]["sp"] = "hp" + str(sp_idx[:n["sp"]])
    cells = {r: cells[r] for r in ROWS}
    # consistency: height and head width per row vs the run-row median
    rs = [stats(c) for c in cells["run"]]; rh, rw = np.median([x[0] for x in rs]), np.median([x[1] for x in rs])
    log["consistency"] = {r: {"h_pct": round(100 * np.median([stats(c)[0] for c in cs]) / rh - 100, 1), "head_w_pct": round(100 * np.median([stats(c)[1] for c in cs]) / rw - 100, 1)} for r, cs in cells.items()}
    atlas, pl = pack(cells); meta = {"version": 2, "cell": [256, 208], "pivot": [128, 203], "strike": strike, "directions": {"right": {}, "left": {}}}
    reachs = {}
    for d in ("right", "left"):
        for row in ROWS:
            fl = []
            for i, c in enumerate(cells[row]):
                x, y, im, bb = pl[(d, row, i)]; e = {"ox": bb[0], "oy": bb[1], "w": im.width, "h": im.height}
                if row in ATTACK:
                    t = tip_of(c); e["tip"] = t if d == "right" else [255 - t[0], t[1]]
                    if d == "right" and strike[row][0] <= i <= strike[row][1]: reachs[row] = max(reachs.get(row, 0), t[0] - 128)
                e.update(x=x, y=y); fl.append(e)
            meta["directions"][d][row] = {"frames": fl, "ms": tpl["directions"]["right"][row].get("ms")}
    log["strike_reach_px"] = reachs; log["reach_ok"] = all(v >= tiers.get("reach_floor", 44) for v in reachs.values())
    out = Path(a.out); atlas.save(str(out) + ".webp", "WEBP", quality=80, method=6)
    Path(str(out) + ".json").write_text(json.dumps(meta, separators=(",", ":")), encoding="utf-8")
    if a.review:
        rv = Path(a.review); rv.mkdir(parents=True, exist_ok=True); bg = (52, 56, 68)
        mx = max(n.values()); z = 1.25; cw, chh = int(256 * z), int(208 * z)
        im = Image.new("RGB", (cw * mx + 60, chh * len(ROWS)), bg)
        for k, row in enumerate(ROWS):
            for i, c in enumerate(cells[row]):
                cc = c.resize((cw, chh), Image.LANCZOS); im.paste(cc, (60 + i * cw, k * chh), cc)
        from PIL import ImageDraw; d = ImageDraw.Draw(im)
        for k, row in enumerate(ROWS): d.text((6, k * chh + 6), row, fill="white"); d.line((60, k * chh + int(203 * z), im.width, k * chh + int(203 * z)), fill=(255, 90, 90))
        im.save(rv / f"{a.id}_sheet_ingame.png")
        for row in ("idle", "run"):
            fs = []
            for c in cells[row]:
                b = Image.new("RGBA", (256, 208), bg + (255,)); b.alpha_composite(c); fs.append(b.resize((512, 416), Image.NEAREST).convert("P", palette=Image.ADAPTIVE))
            fs[0].save(rv / f"{a.id}_{row}_loop.gif", save_all=True, append_images=fs[1:], duration=150 if row == "idle" else 83, loop=0)
    print(json.dumps(log))
    Path(str(out) + "_build_log.json").write_text(json.dumps(log, indent=1), encoding="utf-8") if not a.review else (Path(a.review) / f"{a.id}_build_log.json").write_text(json.dumps(log, indent=1), encoding="utf-8")

main()
