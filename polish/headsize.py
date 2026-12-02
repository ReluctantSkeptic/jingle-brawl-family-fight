"""Measure duel heads from checked landmarks and same-fighter pose matches.

Run from the repository root with py polish/headsize.py. Requires Pillow,
NumPy, SciPy, OpenCV and Matplotlib. Re-mark tiles when the pose changes.
"""

import argparse
import csv
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2 as cv
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

from metrics import DUEL, ROOT, crop

ROWS = ("idle", "run", "lp", "hp", "lk", "hk", "sp", "jump", "wave", "hit", "fail")
SAMPLE = {"jump": 2, "wave": 1, "hit": 1, "fail": 3}
CONTACT_ROWS = ("idle", "run", "guard", *ROWS[2:])
REGEN = ROOT / "polish/regen"
REVIEW = ROOT / "polish/review"
AGES = {"adult": "Adult", "grandparent": "Grandparent", "older-kid": "Older kid",
        "younger-kid": "Younger kid"}
COLORS = {"adult": "#275f91", "grandparent": "#8c4b32", "older-kid": "#217468",
          "younger-kid": "#764597"}
CONNECTIVITY = np.ones((3, 3))


def manual_boxes(path):
    boxes = {}
    with path.open(encoding="utf-8-sig", newline="") as stream:
        for item in csv.DictReader(stream, delimiter="\t"):
            key = item["fighter"], item["facing"], item["row"], int(item["frame"])
            box = np.array([int(item[k]) for k in ("x0", "y0", "x1", "y1")])
            size = np.array([int(item[k]) for k in ("tile_w", "tile_h")])
            boxes[key] = box / np.tile(size, 2)
    return boxes


def head_features(sift, image):
    rgba = np.asarray(image)
    alpha = rgba[:, :, 3] / 255
    gray = cv.cvtColor(rgba, cv.COLOR_RGBA2GRAY)
    gray = np.rint(gray * alpha + 100 * (1 - alpha)).astype("uint8")
    keys, descriptors = sift.detectAndCompute(gray, None)
    return np.array([key.pt for key in keys]).reshape(-1, 2), descriptors


def transfer(features, anchors, size):
    points, descriptors = features
    if descriptors is None or len(descriptors) < 2:
        return None, 0
    matcher = cv.BFMatcher(cv.NORM_L2)
    best_box, best_score = None, 0
    width, height = size
    for box, anchor_points, anchor_descriptors in anchors:
        matches = matcher.knnMatch(anchor_descriptors, descriptors, k=2)
        good = sorted((a for a, b in matches if a.distance < 0.80 * b.distance),
                      key=lambda a: a.distance, reverse=True)
        good = list({a.trainIdx: a for a in good}.values())
        if len(good) < 3:
            continue
        source = np.array([anchor_points[a.queryIdx] for a in good])
        destination = np.array([points[a.trainIdx] for a in good])
        transform, inliers = cv.estimateAffinePartial2D(source, destination, ransacReprojThreshold=3)
        if transform is None:
            continue
        support = source[inliers.ravel().astype(bool)]
        scale = np.linalg.norm(transform[:2, 0])
        angle = np.arctan2(transform[1, 0], transform[0, 0])
        if len(support) < 3 or not (0.65 < scale < 1.4 and abs(angle) < np.pi / 3):
            continue
        dimension = (box[2:] - box[:2]) * scale
        center = transform[:, :2] @ ((box[:2] + box[2:]) / 2) + transform[:, 2]
        guess = np.r_[center - dimension / 2, center + dimension / 2]
        x0, y0, x1, y1 = guess
        if not (-18 < x0 < width-30 and -26 < y0 < height-45 and
                0 < x1 < width+18 and 0 < y1 < height+9):
            continue
        coverage = np.minimum(0.8, np.ptp(support, axis=0) / (box[2:] - box[:2]))
        score = len(support) * coverage.sum()
        if score > best_score:
            best_box, best_score = guess, score
    return best_box, best_score


def figure_height(image):
    mask = np.asarray(image.getchannel("A")) >= 128
    labels, _ = ndimage.label(mask, structure=CONNECTIVITY)
    largest = np.bincount(labels[mask]).argmax()
    y, _ = np.where(labels == largest)
    return int(y.max() - y.min() + 1)


def measure(fighter, duel, marks):
    meta = json.loads((duel / f"{fighter}.json").read_text(encoding="utf-8"))
    with Image.open(duel / f"{fighter}.webp") as source:
        atlas = source.convert("RGBA")
    sift = cv.SIFT_create(contrastThreshold=0.018)
    cache = {}
    keys = {}
    checked = {}
    for facing, rows in meta["directions"].items():
        for row, data in rows.items():
            for i, frame in enumerate(data["frames"]):
                key = facing, row, i
                tile = (facing, *(frame[k] for k in ("x", "y", "w", "h")))
                keys[key] = tile
                if tile not in cache:
                    image = crop(atlas, frame)
                    if facing == "left":
                        image = image.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                    cache[tile] = image, figure_height(image), head_features(sift, image)
                landmark = marks.get((fighter, *key))
                if landmark is not None:
                    size = np.tile(cache[tile][0].size, 2)
                    box = landmark * size
                    if facing == "left":
                        box[[0, 2]] = frame["w"] - box[[2, 0]]
                    checked[tile] = box

    anchors = []
    for tile, box in checked.items():
        _, _, (points, descriptors) = cache[tile]
        inside = ((box[:2] <= points) & (points < box[2:])).all(axis=1)
        if inside.sum() >= 3:
            anchors.append((box, points[inside], descriptors[inside]))

    estimates = {}
    for tile, (image, height, features) in cache.items():
        box = checked.get(tile)
        method, score = "checked", None
        if box is None:
            box, score = transfer(features, anchors, image.size)
            method = "estimate" if score >= 5 else "review"
        if box is not None:
            box = np.clip(np.rint(box), 0, np.tile(image.size, 2)).astype(int)
            if tile[0] == "left":
                box[[0, 2]] = image.width - box[[2, 0]]
        estimates[tile] = box, height, method, score

    measurements = {key: estimates[tile] for key, tile in keys.items()}
    previews = {}
    for label in CONTACT_ROWS:
        row = "lp" if label == "guard" else label
        i = 0 if label == "guard" else meta["strike"].get(row, [SAMPLE.get(row, 0)])[0]
        key = "right", row, i
        previews[label] = i, cache[keys[key]][0], measurements[key][0]
    return measurements, previews


def dimensions(box, height):
    return int(box[3]-box[1]), int(box[2]-box[0]), height


def summaries(measurements):
    per_row = {}
    for row in ROWS:
        values = [dimensions(box, height) for (facing, name, _), (box, height, method, _) in
                  measurements.items() if facing == "right" and row == name and method != "review"]
        per_row[row] = np.median(values, axis=0)
    guard_box, guard_height, _, _ = measurements["right", "lp", 0]
    neutral = np.median([per_row["idle"], per_row["run"], dimensions(guard_box, guard_height)], axis=0)
    return neutral, per_row


def chart(path, figures, people, head_median):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    sorted_ids = sorted(figures, key=lambda f: (figures[f][0], figures[f][2], f))
    fig, (scatter, ranked) = plt.subplots(
        1, 2, figsize=(13, 9), width_ratios=(1, 1.25), layout="constrained")
    fig.suptitle("Jingle Brawl · duel head and figure height", fontsize=20, fontweight="bold")
    for ax, span in ((scatter, scatter.axhspan), (ranked, ranked.axvspan)):
        span(head_median * 0.70, head_median * 1.30, color="#faead9", zorder=0)
        span(head_median * 0.85, head_median * 1.15, color="#e5efe4", zorder=0)
        ax.spines[["top", "right"]].set_visible(False)
    scatter.axhline(head_median, color="#33475b", ls="--", lw=1.2, label=f"Median {head_median:g} px")
    ranked.axvline(head_median, color="#33475b", ls="--", lw=1.2)
    for age, label in AGES.items():
        h, _, height = np.array([figures[f] for f in figures if people[f]["age"] == age]).T
        scatter.scatter(height, h, color=COLORS[age], edgecolor="white", s=65, label=label, zorder=4)
    scatter.set(xlabel="Neutral figure height · px", ylabel="Neutral head height · px",
                ylim=(head_median*0.66, head_median*1.40))
    scatter.set_title("Standing-scale comparison", loc="left", fontsize=12, fontweight="bold")
    scatter.grid(lw=0.45, alpha=0.4)
    scatter.legend(loc="upper left", frameon=False)
    for y, name in enumerate(sorted_ids):
        h, _, height = figures[name]
        color = COLORS[people[name]["age"]]
        ranked.plot([head_median, h], [y, y], color=color, lw=1.5, alpha=0.64)
        ranked.scatter(h, y, color=color, s=24, zorder=3)
        ranked.text(max(h, head_median)+1.3, y, f"{h:g} / {height:g}",
                    color="#253344", va="center", fontsize=8)
    ranked.set(yticks=range(len(sorted_ids)), yticklabels=[people[f]["name"] for f in sorted_ids],
               xlabel="Head height · px", ylim=(-0.8, len(sorted_ids)-0.2),
               xlim=(head_median*0.66, head_median*1.51))
    ranked.set_title("Fighter · head / figure height in pixels", loc="left", fontsize=12, fontweight="bold")
    ranked.tick_params(axis="y", length=0)
    fig.supxlabel("Green ±15% from the roster median    ·    Sand ±30%", fontsize=10)
    fig.savefig(path, dpi=160)
    plt.close(fig)


def contact(path, people, results):
    order = tuple(results)
    tiles = {}
    for fighter in order:
        for row, (i, tile, box) in results[fighter][1].items():
            if box is not None:
                x0, y0, x1, y1 = box
                left, top = max(0, x0-11), max(0, y0-10)
                tile = tile.crop((left, top, min(tile.width, x1+11), min(tile.height, y1+16)))
                box = box - [left, top, left, top]
            tiles[fighter, row] = i, tile, box
    widths = [max(106, *(tiles[f, row][1].width + 6 for f in order)) for row in CONTACT_ROWS]
    row_height = max(tile.height for _, tile, _ in tiles.values()) + 22
    top, label_width = 58, 126
    image = Image.new("RGB", (label_width+sum(widths)+8, top+len(order)*row_height+7), "#172233")
    draw = ImageDraw.Draw(image)
    draw.text((9, 8), "Duel head boxes · right-facing reference poses", fill="white", font_size=18)
    draw.text((9, 33), "Cels are cropped around the head. Labels show the frame index and width x height in pixels.",
              fill="#bccadd", font_size=13)
    for j, fighter in enumerate(order):
        y = top + j*row_height
        draw.text((9, y+8), people[fighter]["name"], fill="white", font_size=15)
        x = label_width
        for row, width in zip(CONTACT_ROWS, widths, strict=True):
            i, tile, box = tiles[fighter, row]
            draw.rectangle((x, y, x+width-3, y+row_height-3), fill="#283447")
            tx, ty = x+(width-tile.width)//2, y+17
            image.paste(tile, (tx, ty), tile)
            if box is not None:
                x0, y0, x1, y1 = box
                draw.rectangle((tx+x0, ty+y0, tx+x1-1, ty+y1-1), outline="#69e5ee")
                draw.text((x+4, y+2), f"{row} {i} · {x1-x0} x {y1-y0}", fill="white", font_size=11)
            x += width
    image.save(path, optimize=True)


def write_report(path, ids, people, figures, row_stats, measurements, head_median, figure_median):
    lines = [
        f"# Duel head-size audit · {path.stem.split('_')[-1]}",
        "",
        f"Neutral roster median **{head_median:g} px head height** and **{figure_median:g} px figure height**.",
        "The neutral value is the median of the right-facing idle row median, run row median, and first jab "
        "guard cel. The per-row table uses all measured right-facing "
        "cels in playback order, including holds. The frame CSV includes both facings.",
        "",
        "Head height runs from the visible crown to the chin or beard. A cap or high bun counts where it "
        "forms the crown. Trailing locks, braids and raised limbs are excluded from the head outline. "
        "Figure height comes from the largest 8-connected silhouette at alpha ≥128. Foreground gloves "
        "and boots count toward figure height in active poses. All coordinates refer to the trimmed tile.",
        "",
        "Manually checked landmarks anchor each right-facing row and the poorly matched poses. Other "
        "boxes use same-fighter SIFT correspondences and a robust similarity fit. The fit carries head "
        "width and height before the pose rotation. Color and foreshortening changes can move a box by "
        "several pixels. Weak or missing fits are flagged for review and excluded from medians.",
        "",
        "An age marked with * is a sprite-design inference. The roster supplies family groups and "
        "grandparent roles, with no exact ages.",
        "",
        "| Fighter | Age group | Head h, px | Head w, px | Figure h, px | Head / figure | Δ median head |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: |",
    ]
    for f in ids:
        h, w, figure = figures[f]
        age = AGES[people[f]["age"]] + ("*" if people[f].get("inferred") else "")
        lines.append(f"| {people[f]['name']} | {age} | {h:g} | {w:g} | {figure:g} | "
                     f"{h/figure:.1%} | {(h/head_median-1):+.1%} |")
    lines.extend(["", "## Row medians", "",
                  "Each value is head height / head width / figure height in pixels.",
                  "", "| Fighter | " + " | ".join(ROWS) + " |",
                  "| --- | " + " | ".join(["---:"] * len(ROWS)) + " |"])
    for f in ids:
        stats = [" / ".join(f"{v:g}" for v in row_stats[f][row]) for row in ROWS]
        lines.append(f"| {people[f]['name']} | " + " | ".join(stats) + " |")
    methods = [item[2] for f in ids for item in measurements[f].values()]
    lines.extend(["", f"Coverage over {len(methods):,} frame references. {methods.count('checked'):,} "
                  f"use checked landmarks, {methods.count('estimate'):,} use transfers, "
                  f"and {methods.count('review'):,} are flagged for review.", "",
                  f"[Both-facing frame data]({path.stem}_frames.csv) · "
                  f"[Checked reference boxes]({path.stem}_boxes.png) · [Roster chart]({path.stem}.png)", ""])
    path.write_text("\n".join(lines), encoding="utf-8")


def run(duel, marks_path, output, stage):
    cv.setNumThreads(1)
    ids = json.loads((duel / "index.json").read_text(encoding="utf-8"))["chars"]
    people = json.loads((REGEN / "idle_review.json").read_text(encoding="utf-8"))
    marks = manual_boxes(marks_path)
    regenerated_path = REGEN / "head_boxes_regen.tsv"
    if stage != "before" and regenerated_path.exists():
        regenerated = manual_boxes(regenerated_path)
        updated_fighters = {key[0] for key in regenerated if key[2] == "idle"}
        marks = {key: box for key, box in marks.items()
                 if key[2] != "idle" or key[0] not in updated_fighters}
        marks.update(regenerated)
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = dict(zip(ids, pool.map(lambda f: measure(f, duel, marks), ids), strict=True))
    measurements = {f: results[f][0] for f in ids}
    figures, row_stats = {}, {}
    for f in ids:
        figures[f], row_stats[f] = summaries(measurements[f])
    head_median, _, figure_median = np.median(list(figures.values()), axis=0)
    output.mkdir(parents=True, exist_ok=True)
    stem = output / f"headsize_{stage}"
    with stem.with_name(stem.name + "_frames.csv").open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(("fighter", "facing", "row", "frame", "x0", "y0", "x1", "y1",
                         "head_h", "head_w", "figure_h", "method", "support_score"))
        for f in ids:
            for key, (box, height, method, score) in measurements[f].items():
                head_h, head_w, _ = dimensions(box, height) if box is not None else ("", "", height)
                writer.writerow((f, *key, *(box if box is not None else [""] * 4),
                                 head_h, head_w, height, method, f"{score:.2f}" if score is not None else ""))
    write_report(stem.with_suffix(".md"), ids, people, figures, row_stats, measurements,
                 head_median, figure_median)
    chart(stem.with_suffix(".png"), figures, people, head_median)
    contact(stem.with_name(stem.name + "_boxes.png"), people, results)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--duel", type=Path, default=DUEL)
    parser.add_argument("--marks", type=Path, default=REGEN / "head_boxes.tsv")
    parser.add_argument("--output", type=Path, default=REVIEW)
    parser.add_argument("--stage", choices=("before", "after", "final"), default="before")
    args = parser.parse_args()
    run(args.duel, args.marks, args.output, args.stage)
