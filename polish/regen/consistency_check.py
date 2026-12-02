"""Compare both facings of every duel row with each fighter's running proportions.

Run headsize.py --stage after first to refresh the checked and transferred boxes.
"""

import argparse
import csv
import sys
from collections import Counter
from pathlib import Path

import numpy as np
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from headsize import CONNECTIVITY, REVIEW
from metrics import crop, load, roster

OUT = REVIEW / "regen"
FIELDS = ("head_h", "head_w", "body_h", "body_w", "torso")
LIMIT = 0.08


def read_head_rows(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return {
            (row["fighter"], row["facing"], row["row"], int(row["frame"])): row
            for row in csv.DictReader(stream)
        }


def head_box(row, size):
    fields = ("x0", "y0", "x1", "y1")
    if not all(row[field] for field in fields):
        return None
    x0, y0, x1, y1 = (int(row[field]) for field in fields)
    if not (0 <= x0 < x1 <= size[0] and 0 <= y0 < y1 <= size[1]):
        raise ValueError(f"Head box exceeds crop {size}. Refresh headsize.py: {row}")
    return x0, y0, x1, y1


def torso_band(mask, chin):
    """Return the neck-to-waist band and the inner-silhouette distance in that band."""
    ys = np.nonzero(mask)[0]
    depth = int(ys.max()) + 1 - chin
    if depth < 8:
        return chin, np.empty((0, mask.shape[1]))
    top = chin + round(depth * 0.12)
    bottom = chin + round(depth * 0.49)
    distance = ndimage.distance_transform_edt(np.pad(mask, 1))[top + 1:bottom + 1, 1:-1]
    return top, distance


def primary_mask(mask):
    labels, _ = ndimage.label(mask, structure=CONNECTIVITY)
    sizes = np.bincount(labels[mask], minlength=1)
    return mask & (labels == sizes.argmax()), sizes


def measure_frame(image, row):
    box = head_box(row, image.size)
    if box is None:
        return None
    x0, y0, x1, chin = box
    mask, _ = primary_mask(np.asarray(image.getchannel("A")) >= 128)
    if not mask.any():
        return None
    body = mask[chin:]
    _, torso = torso_band(mask, chin)
    sideways = not torso.size or body.shape[0] < image.height * 0.18
    if sideways:
        # In a prone cel the torso can sit alongside the head instead of below it.
        body = mask.copy()
        body[y0:chin, x0:x1] = False
        body, _ = primary_mask(body)
    y, x = np.nonzero(body)
    if not len(y):
        return None
    if sideways:
        diameter = 2 * ndimage.distance_transform_edt(np.pad(body, 1)).max()
    else:
        diameter = 2 * np.median(torso.max(axis=1))
    # A core diameter is less sensitive to extending a fist or boot than the body bounding box.
    body_height = int(np.ptp(y)) + 1 if sideways else int(y.max()) + 1
    return np.array((chin - y0, x1 - x0, body_height, int(np.ptp(x)) + 1, diameter))


def scan(head_rows):
    ids = roster()
    records, summaries = [], {}
    for fighter in ids:
        meta, atlas = load(fighter)
        frames = []
        for facing, rows in meta["directions"].items():
            for row, data in rows.items():
                for i, frame in enumerate(data["frames"]):
                    lookup = head_rows[fighter, facing, row, i]
                    values = measure_frame(crop(atlas, frame), lookup)
                    frames.append((facing, row, i, values, lookup["method"]))
        run = [v for _, row, _, v, method in frames if row == "run" and v is not None and method != "review"]
        if not run:
            raise ValueError(f"No usable run measurements for {fighter}")
        reference = np.median(run, axis=0)
        counts, by_row = Counter(), Counter()
        for facing, row, i, values, method in frames:
            delta = values / reference - 1 if values is not None else None
            head = delta is not None and bool(np.any(abs(delta[:2]) > LIMIT))
            torso = delta is not None and bool(abs(delta[4]) > LIMIT)
            uncertain = values is None or method == "review"
            flags = [name for name, hit in (("head", head), ("torso", torso), ("landmark", uncertain)) if hit]
            counts.update(flags)
            if flags:
                by_row[row] += 1
            records.append((fighter, facing, row, i, method, values, delta, flags))
        summaries[fighter] = reference, len(frames), counts, by_row
    return records, summaries


def table(summaries):
    lines = [
        "| Fighter | Run head H × W | Run body H × W | Run torso | Cels | Head >8% | Torso >8% | Landmark review | Flagged rows (cels) |",
        "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
    ]
    for fighter, (ref, total, counts, by_row) in summaries.items():
        rows = ", ".join(f"{row} {count}" for row, count in by_row.items())
        lines.append(f"| {fighter} | {ref[0]:g} × {ref[1]:g} | {ref[2]:g} × {ref[3]:g} | "
                     f"{ref[4]:.1f} | {total} | {counts['head']} | {counts['torso']} | "
                     f"{counts['landmark']} | {rows or '—'} |")
    return "\n".join(lines)


def write_report(records, summaries, output):
    output.mkdir(parents=True, exist_ok=True)
    with (output / "consistency_frames.csv").open("w", encoding="utf-8", newline="") as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(("fighter", "facing", "row", "frame", "landmark_method", *FIELDS,
                         *(f"{field}_delta_pct" for field in FIELDS), "review"))
        for fighter, facing, row, i, method, values, delta, flags in records:
            measurements = [""] * (2 * len(FIELDS)) if values is None else [
                *(f"{v:.2f}" for v in values), *(f"{100*d:+.2f}" for d in delta),
            ]
            writer.writerow((fighter, facing, row, i, method, *measurements, " ".join(flags)))
    (output / "consistency.md").write_text(
        "# Duel sprite proportions\n\n"
        f"Measured {len(records):,} frame references in both facings. Run medians pool both facings "
        "and exclude low-confidence landmarks. All dimensions are in source pixels.\n\n"
        "Head dimensions come from checked boxes or same-fighter image feature transfers. "
        "Body height spans chin to the base of the main silhouette. Body width spans its pixels below the chin. "
        "Torso is the median inner-silhouette diameter in the upper trunk band. If the chin is within the last "
        "18% of the crop, the prone-pose fallback uses the bounds and maximum thickness of the silhouette outside "
        "the head box. Torso values can include overlapped arms or hair. "
        "The body bounds show crouches, tucks and extensions. The head and torso columns use an 8% review threshold. "
        "Flag counts include repeated cels and can overlap. Check neck or limb landmarks visually before changing the art.\n\n"
        "[Measurements and signed deviations for each cel](consistency_frames.csv)\n\n"
        + table(summaries) + "\n",
        encoding="utf-8",
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--heads", type=Path, default=REVIEW / "headsize_after_frames.csv")
    parser.add_argument("--output", type=Path, default=OUT)
    args = parser.parse_args()
    write_report(*scan(read_head_rows(args.heads)), args.output)
