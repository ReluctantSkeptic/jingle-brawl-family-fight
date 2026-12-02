"""Measure every duel row in both facings from decoded atlas pixels."""

import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
DUEL = ROOT / "game/public/img/duel"
LOOPS = {"idle", "run", "wave"}
ATTACKS = ("lp", "hp", "lk", "hk", "sp")


def roster():
    return json.loads((DUEL / "index.json").read_text())["chars"]


def load(id):
    with Image.open(DUEL / f"{id}.webp") as source:
        return json.loads((DUEL / f"{id}.json").read_text()), source.convert("RGBA")


def crop(atlas, frame):
    x, y = frame["x"], frame["y"]
    return atlas.crop((x, y, x + frame["w"], y + frame["h"]))


def cell(atlas, frame, size):
    image = Image.new("RGBA", tuple(size))
    image.paste(crop(atlas, frame), (frame["ox"], frame["oy"]))
    return image


def sole(alpha):
    # Ignore translucent fringe and isolated pixels below the sole.
    return int(np.flatnonzero((alpha >= 128).sum(axis=1) >= 3)[-1])


def weighted(image):
    rgba = np.asarray(image, dtype=np.float32) / 255
    rgba[..., :3] *= rgba[..., 3:4]
    return rgba


def pixel_diff(a, b):
    union = np.maximum(a[..., 3], b[..., 3]).sum()
    return float(np.abs(a - b).sum() / (4 * union))


def measure(images, row, pivot_y, idle):
    rgba = [weighted(image) for image in images]
    masks = [np.asarray(im)[..., 3] >= 128 for im in images]
    center = [np.nonzero(mask)[1].mean() for mask in masks]
    bounds = [mask.nonzero() for mask in masks]
    extent = np.array([(np.ptp(x) + 1, np.ptp(y) + 1) for y, x in bounds])
    bottoms = [sole(np.asarray(image)[..., 3]) for image in images]
    feet = [] if row in {"fail", "hit"} else bottoms
    if row == "jump":
        feet = [bottoms[0], bottoms[-1]]
    deltas = np.abs(np.diff(center + (center[:1] if row in LOOPS else [])))
    diffs = [pixel_diff(a, b) for a, b in zip(rgba, rgba[1:])]
    typical = max(0.01, float(np.median([d for d in diffs if d > 0] or [0])))
    seam = pixel_diff(rgba[-1], rgba[0]) / typical if row in LOOPS else None
    jitter = None
    if row in LOOPS:
        neighbors = np.maximum(np.roll(deltas, 1), np.roll(deltas, -1))
        jitter = float(np.max(deltas / np.maximum(1, neighbors)))
    guard = None
    if row in ATTACKS:
        guard = tuple(min(pixel_diff(frame, stance) for stance in idle)
                      for frame in (rgba[0], rgba[-1]))
    return {
        "span": max(feet) - min(feet) if feet else None,
        "floor": max(abs(y - pivot_y) for y in feet) if feet else None,
        "center": float(deltas.max()),
        "jitter": jitter,
        "spike": max(diffs) / typical,
        "seam": seam,
        "scale": float(100 * np.max(extent.std(axis=0) / extent.mean(axis=0))),
        "guard": guard,
        "soles": [y - pivot_y for y in bottoms],
        "diffs": diffs,
    }


def fighter_metrics(meta, atlas):
    for facing, rows in meta["directions"].items():
        idle = [weighted(cell(atlas, frame, meta["cell"])) for frame in rows["idle"]["frames"]]
        for row, data in rows.items():
            images = [cell(atlas, frame, meta["cell"]) for frame in data["frames"]]
            yield facing, row, measure(images, row, meta["pivot"][1], idle)


def penalty(m):
    floor = min(m["floor"] or 0, 40) * 0.5 + min(m["span"] or 0, 40) * 0.25
    motion = min(12, max(0, m["spike"] - 2) * 3)
    seam = min(12, max(0, (m["seam"] or 0) - 1.5) * 4)
    jitter = min(8, max(0, (m["jitter"] or 0) - 2) * 2)
    return floor + motion + seam + jitter


def fmt(value):
    return "-" if value is None else f"{value:.2f}"


def report(ids, stream):
    print("Feet use the last row with at least three alpha >= 128 pixels. "
          "Jump counts takeoff/landing. Fail/hit are exempt. HK includes any airborne poses.", file=stream)
    print("Scale is the larger bbox width/height coefficient of variation. "
          "Diff ratios use premultiplied RGBA, with a 0.01 minimum denominator.", file=stream)
    print("The score is 100 minus mean row penalty for floor error/span and excess diff, seam, and loop jitter. "
          "Pose-driven changes still need visual review. Higher is better.", file=stream)
    print(file=stream)
    print(f"{'fighter':<12} {'side':<5} {'row':<5} {'span px':>7} {'floor px':>8} {'center px':>9} "
          f"{'jitter x':>8} {'spike x':>8} {'seam x':>7} {'scale %':>8} {'guard in/out':>13}  sole y offsets", file=stream)
    penalties = []
    for id in ids:
        for facing, row, m in fighter_metrics(*load(id)):
            numbers = [fmt(m[key]) for key in ("span", "floor", "center", "jitter", "spike", "seam", "scale")]
            guard = "/".join(f"{v:.3f}" for v in m["guard"]) if m["guard"] else "-"
            soles = ",".join(map(str, m["soles"]))
            print(f"{id:<12} {facing:<5} {row:<5} {numbers[0]:>7} {numbers[1]:>8} {numbers[2]:>9} "
                  f"{numbers[3]:>8} {numbers[4]:>8} {numbers[5]:>7} {numbers[6]:>8} {guard:>13}  {soles}", file=stream)
            penalties.append(penalty(m))
    print(f"\nOverall score {100 - np.mean(penalties):.3f} / 100 ({len(ids)} fighters, {len(penalties)} directional rows)", file=stream)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("fighters", nargs="*")
    parser.add_argument("--out", type=Path)
    args = parser.parse_args()
    if args.out:
        args.out.parent.mkdir(parents=True, exist_ok=True)
        with args.out.open("w", encoding="utf-8") as out:
            report(args.fighters or roster(), out)
    else:
        report(args.fighters or roster(), sys.stdout)
