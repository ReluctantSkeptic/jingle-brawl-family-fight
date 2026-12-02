"""Build a duel idle from a reviewed Luna PNG and the original 58040b6 sheet.

Run from the repo root: py polish/regen/build.py FIGHTER [FIGHTER ...].
Use --candidate with one fighter to render a scratch preview without installing it.
"""

import argparse
import io
import json
import subprocess
import sys
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageOps
from scipy.spatial import cKDTree

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from headsize import figure_height
from metrics import DUEL, ROOT, cell, crop, sole
from rebuild import append_mirrored_tiles, mirror_frame, tile
from sprite_pipeline.make_sprite import key_background

BASE = "58040b6"
RAW = ROOT / "polish/review/regen/raw"
SCRATCH = ROOT / "polish/tmp/regen"
STEP = (0, 0, 1, 1, 1, 0)  # Alternate two whole-pose sizes, one pixel apart at the crown.
BG = "#263449"


def baseline(fighter):
    def blob(ext):
        path = DUEL.relative_to(ROOT).as_posix() + f"/{fighter}.{ext}"
        return subprocess.check_output(["git", "show", f"{BASE}:{path}"], cwd=ROOT)

    webp = blob("webp")
    with Image.open(io.BytesIO(webp)) as image:
        return json.loads(blob("json")), image.convert("RGBA"), len(webp)


def key_art(path):
    with Image.open(path) as image:
        rgb = np.asarray(image.convert("RGB"))
    mask, background = key_background(rgb, 96)
    if background[0] > 80 or min(background[1:]) < 150:
        raise ValueError(f"Expected a cyan border, got {background}")
    # Clear cyan within enclosed gaps and fringe before downsampling.
    distance = np.linalg.norm(rgb.astype(np.float32) - background, axis=2)
    mask &= distance >= 76
    rgba = Image.fromarray(np.dstack([rgb, mask.astype(np.uint8) * 255]))
    return rgba.crop(rgba.getchannel("A").getbbox())


def lab(rgb):
    return cv2.cvtColor(rgb.reshape(1, -1, 3), cv2.COLOR_RGB2LAB).reshape(-1, 3)


def level_art(art, angle):
    # Correct minor camera tilt on the whole key pose before reducing to game resolution.
    if angle:
        art = art.rotate(angle, resample=Image.Resampling.BICUBIC, expand=True)
        art = art.crop(art.getchannel("A").point(lambda a: 255 if a >= 128 else 0).getbbox())
    return art


def idle_cells(meta, atlas, raw):
    right = meta["directions"]["right"]
    width, height = meta["cell"]
    floor = meta["pivot"][1]
    idle_height = figure_height(crop(atlas, right["idle"]["frames"][0]))
    guard = np.asarray(cell(atlas, right["lp"]["frames"][0], meta["cell"]))
    stand_x = foot_center(guard[..., 3])
    frames = right["run"]["frames"] + right["lp"]["frames"][:1]
    samples = [np.asarray(crop(atlas, frame)) for frame in frames]
    palette = np.unique(np.concatenate([p[p[..., 3] == 255, :3] for p in samples]), axis=0)
    tree = cKDTree(lab(palette))
    placement = raw.with_suffix(".json")
    angle = json.loads(placement.read_text(encoding="utf-8"))["rotation_deg"] if placement.exists() else 0
    art = level_art(key_art(raw), angle)
    poses = []
    for bob in sorted(set(STEP)):
        h = idle_height - bob
        w = round(art.width * h / art.height)
        rgba = np.array(art.resize((w, h), Image.Resampling.LANCZOS))
        mask = rgba[..., 3] >= 128
        _, nearest = tree.query(lab(rgba[mask, :3]))
        rgba[mask, :3] = palette[nearest]
        rgba[..., 3] = mask * 255
        rgba[~mask] = 0
        local_floor = sole(rgba[..., 3])
        x = round(stand_x - foot_center(rgba[..., 3]))
        y = floor - local_floor
        if x < 0 or x + w > width or y < 0 or y + h > height:
            raise ValueError("Idle exceeds the logical cell")
        result = Image.new("RGBA", (width, height))
        result.paste(Image.fromarray(rgba), (x, y))
        poses.append(result)
    return poses


def foot_center(alpha):
    bottom = sole(alpha)
    _, x = np.where(alpha[bottom-7:bottom+1] >= 128)
    return (x.min() + x.max()) / 2


def pack(meta, original, size, poses):
    directions = meta["directions"]
    old = {tile(f) for direction in directions.values() for f in direction["idle"]["frames"]}
    kept = {tile(f) for direction in directions.values() for row, data in direction.items()
            if row != "idle" for f in data["frames"]}
    atlas = original.copy()
    for x, y, w, h in old - kept:
        atlas.paste((0, 0, 0, 0), (x, y, x + w, y + h))
    mirrored = {}
    atlas, frames = append_mirrored_tiles(atlas, poses, mirrored)
    directions["right"]["idle"]["frames"] = [frames[i] for i in STEP]
    left = [dict(mirror_frame(f, meta["cell"][0]), x=mirrored[tile(f)][0])
            for f in frames]
    directions["left"]["idle"]["frames"] = [left[i] for i in STEP]

    for quality in range(90, 73, -2):
        buf = io.BytesIO()
        atlas.save(buf, "WEBP", quality=quality, method=6)
        if buf.tell() <= size * 1.25:
            return buf.getvalue(), quality
    raise ValueError("Re-encoded atlas exceeds 1.25x the original size")


def verify(meta, original, atlas):
    dirs = meta["directions"]
    widest_drift = 0
    seen = set()
    for direction in dirs.values():
        for row, data in direction.items():
            if row == "idle":
                continue
            for f in data["frames"]:
                if tile(f) in seen:
                    continue
                seen.add(tile(f))
                before = np.asarray(crop(original, f))
                after = np.asarray(crop(atlas, f))
                if not np.array_equal(before[..., 3], after[..., 3]):
                    raise ValueError(f"Original {row} alpha changed")
                mask = before[..., 3] >= 128
                delta = np.abs(before[mask, :3].astype(np.int16) - after[mask, :3]).mean()
                widest_drift = max(widest_drift, delta)
    mirror_drift = 0
    for right, left in zip(dirs["right"]["idle"]["frames"],
                           dirs["left"]["idle"]["frames"], strict=True):
        expected = np.asarray(ImageOps.mirror(crop(atlas, right)))
        actual = np.asarray(crop(atlas, left))
        mask = expected[..., 3] != 0
        if (left["ox"] != meta["cell"][0] - right["ox"] - right["w"]
                or left["oy"] != right["oy"]
                or not np.array_equal(expected[..., 3], actual[..., 3])
                or not np.isin(actual[..., 3], (0, 255)).all()
                or sole(np.asarray(cell(atlas, right, meta["cell"]))[..., 3]) != meta["pivot"][1]):
            raise ValueError("Idle alpha, mirror or baseline mismatch")
        delta = np.abs(expected[mask, :3].astype(np.int16) - actual[mask, :3]).mean()
        mirror_drift = max(mirror_drift, delta)
    return widest_drift, mirror_drift


def review_row(path, labels, cels, scale):
    # Logical cells share the same crop and origin, so handoff motion stays visible.
    bounds = [im.getchannel("A").getbbox() for im in cels]
    left = min(box[0] for box in bounds) - 8
    right = max(box[2] for box in bounds) + 8
    height = cels[0].height
    w, h = (right - left) * scale, height * scale
    canvas = Image.new("RGB", (w * len(cels), h + 28), BG)
    draw = ImageDraw.Draw(canvas)
    draw.line((0, 28 + 203 * scale, canvas.width, 28 + 203 * scale), fill="#697c90")
    for j, (label, im) in enumerate(zip(labels, cels, strict=True)):
        view = im.crop((left, 0, right, height)).resize((w, h), Image.Resampling.NEAREST)
        canvas.paste(view, (j * w, 28), view)
        draw.text((j * w + 5, 5), label, fill="white", font_size=14)
    canvas.save(path, optimize=True)


def review(fighter, path, meta, before, old_idle, atlas, idle):
    path.mkdir(parents=True, exist_ok=True)
    right = meta["directions"]["right"]
    run = [cell(before, right["run"]["frames"][i], meta["cell"]) for i in (0, 3)]
    jab = [cell(before, f, meta["cell"]) for f in right["lp"]["frames"]]
    for scale in (1, 2):
        review_row(path / f"{fighter}_{scale}x.png",
                   ["Before 0", "Before 3", "After 0", "After 3", "Run 0", "Run 3"],
                   [old_idle[0], old_idle[3], idle[0], idle[3], *run], scale)
    review_row(path / f"{fighter}_handoff_2x.png",
               ["Before 0", "After 0", *[f"Jab {i}" for i in range(len(jab))]],
               [old_idle[0], idle[0], *jab], 2)
    left = [cell(atlas, f, meta["cell"]) for f in meta["directions"]["left"]["idle"]["frames"]]
    for side, cels in (("right", idle), ("left", left)):
        review_row(path / f"{fighter}_idle_{side}_2x.png",
                   [f"{side.title()} {i}" for i in range(len(cels))], cels, 2)
    frames = []
    w, h = meta["cell"]
    for r, l in zip(idle, left, strict=True):
        frame = Image.new("RGB", (2 * w, h), BG)
        frame.paste(r, (0, 0), r)
        frame.paste(l, (w, 0), l)
        frames.append(frame.resize((4 * w, 2 * h), Image.Resampling.NEAREST))
    frames[0].save(path / f"{fighter}_idle.gif", save_all=True, append_images=frames[1:],
                   duration=[170, 170, 160, 170, 170, 160], loop=0)


def build(fighter, raw, out, review_dir):
    meta, original, size = baseline(fighter)
    before = [cell(original, f, meta["cell"]) for f in meta["directions"]["right"]["idle"]["frames"]]
    poses = idle_cells(meta, original, raw)
    data, quality = pack(meta, original, size, poses)
    with Image.open(io.BytesIO(data)) as image:
        atlas = image.convert("RGBA")
    old_drift, mirror_drift = verify(meta, original, atlas)
    idle = [cell(atlas, f, meta["cell"]) for f in meta["directions"]["right"]["idle"]["frames"]]
    if review_dir is not None:
        review(fighter, review_dir, meta, original, before, atlas, idle)
    out.mkdir(parents=True, exist_ok=True)
    (out / f"{fighter}.webp").write_bytes(data)
    (out / f"{fighter}.json").write_text(json.dumps(meta, separators=(",", ":")) + "\n",
                                       encoding="utf-8", newline="\n")
    print(f"{fighter}: q{quality}, {size:,} → {len(data):,} bytes ({len(data) / size:.3f}×), "
          f"max retained tile RGB mean error {old_drift:.2f}/255, "
          f"idle mirror RGB mean error {mirror_drift:.2f}/255")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("fighters", nargs="+")
    parser.add_argument("--candidate", type=Path)
    parser.add_argument("--out", type=Path)
    parser.add_argument("--review", type=Path)
    args = parser.parse_args()
    if args.candidate and (len(args.fighters) != 1 or args.out):
        parser.error("--candidate previews one fighter and writes to scratch")
    for fighter in args.fighters:
        if args.candidate:
            preview = SCRATCH / fighter / args.candidate.stem
            build(fighter, args.candidate, preview, preview)
        else:
            build(fighter, RAW / fighter / "idle.png", args.out or DUEL, args.review)
