"""Flag possible idle limb loss against each fighter's actual run silhouettes."""

import argparse
import csv
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

from consistency_check import (
    CONNECTIVITY, OUT, REVIEW, crop, head_box, load, primary_mask, read_head_rows, roster, torso_band,
)

FIELDS = ("area", "blobs", "reach", "edge_h", "edge_v", "islands")


def longest_streak(mask):
    padded = np.pad(mask, ((0, 0), (1, 1)))
    rows, changes = np.where(padded[:, 1:] != padded[:, :-1])
    assert np.array_equal(rows[::2], rows[1::2])
    return int(np.max(changes[1::2] - changes[::2], initial=0))


def straight_edge(mask):
    return max(longest_streak(mask[1:] & ~mask[:-1]), longest_streak(mask[:-1] & ~mask[1:]))


def measure_frame(image, row, core_radius=None):
    box = head_box(row, image.size)
    if box is None:
        return None
    x0, _, x1, chin = box
    mask, components = primary_mask(np.asarray(image.getchannel("A")) >= 128)
    if not components.any():
        return None
    top, trunk = torso_band(mask, chin)
    if not trunk.size or not trunk.any():
        return None
    height = int(np.ptp(mask.nonzero()[0])) + 1
    torso_x = np.median(trunk.argmax(axis=1))
    if core_radius is None:
        core_radius = np.median(trunk.max(axis=1)) * 0.85
    bottom = top + trunk.shape[0]
    start = max(0, chin - round(height * 0.035))
    x_distance = abs(np.arange(mask.shape[1]) - torso_x)
    arms = mask[start:bottom] & (x_distance > core_radius)
    arms[:chin-start, x0:x1] = False
    _, x = np.nonzero(arms)
    labels, _ = ndimage.label(arms, structure=CONNECTIVITY)
    counts = np.bincount(labels[arms])[1:]
    blobs = np.count_nonzero(counts >= max(10, round(height**2 * 0.00055)))
    # Measure axial ledges at the arm and waist transition, where the splice can leave cuts.
    waist = mask[top:min(mask.shape[0], bottom + round(height * 0.11))]
    return np.array((arms.sum(), blobs, x_distance[x].max(initial=0), straight_edge(waist),
                     straight_edge(waist.T),
                     components.sum() - components.max())), float(core_radius)


def scan(head_rows):
    records, summaries, examples = [], {}, {}
    for fighter in roster():
        meta, atlas = load(fighter)
        measurements, flags = [], []
        for facing, rows in meta["directions"].items():
            def cels(row):
                for i, frame in enumerate(rows[row]["frames"]):
                    yield crop(atlas, frame), head_rows[fighter, facing, row, i]

            run_frames = list(cels("run"))
            radii = [
                item[1] for image, row in run_frames if row["method"] != "review"
                and (item := measure_frame(image, row)) is not None
            ]
            if not radii:
                raise ValueError(f"No usable run silhouettes for {fighter} {facing}")
            radius = np.median(radii)
            run = np.array([
                item[0] for image, row in run_frames if row["method"] != "review"
                and (item := measure_frame(image, row, radius)) is not None
            ])
            reference = np.median(run, axis=0)
            side_flags = []
            for i, (image, row) in enumerate(cels("idle")):
                item = measure_frame(image, row, radius)
                values = item[0] if item is not None else None
                reasons = []
                if values is None or row["method"] == "review":
                    reasons.append("landmark")
                if values is not None:
                    area, blobs, reach, edge_h, edge_v, islands = values
                    area_ref, blob_ref, reach_ref = reference[:3]
                    if area < 0.50 * area_ref:
                        reasons.append("small area")
                    if blobs < blob_ref and (blobs == 0 or area < 0.72 * area_ref):
                        reasons.append("fewer lobes")
                    if reach < 0.60 * reach_ref and area < 0.80 * area_ref:
                        reasons.append("short reach")
                    if (edge_h >= max(round(image.height * 0.085), np.max(run[:, 3]) + 4)
                            or edge_v >= max(round(image.height * 0.065), np.max(run[:, 4]) + 4)):
                        reasons.append("straight edge")
                    if islands:
                        reasons.append("islands")
                    measurements.append((values, reference))
                records.append((fighter, facing, i, values, reference, reasons))
                if reasons:
                    flags.append((facing, i, reasons))
                    side_flags.append((f"idle {i}", image))
            if side_flags:
                examples[fighter, facing] = side_flags + [(f"run {i}", run_frames[i][0]) for i in (0, 3)]
        summaries[fighter] = measurements, flags
    return records, summaries, examples


def table(summaries):
    lines = [
        "| Fighter | Lowest area vs run | Lowest lobes / run median | Lowest reach vs run | H edge / V edge / islands, px | Flagged R / both | Reasons |",
        "| --- | ---: | ---: | ---: | ---: | ---: | --- |",
    ]
    for fighter, (measurements, flags) in summaries.items():
        if measurements:
            idle, run = np.asarray(measurements).transpose(1, 0, 2)
            area = f"{min(idle[:, 0] / np.maximum(run[:, 0], 1)):.0%}"
            worst = np.argmin(idle[:, 1] - run[:, 1])
            blobs = f"{idle[worst, 1]:g} / {run[worst, 1]:g}"
            reach = f"{min(idle[:, 2] / np.maximum(run[:, 2], 1)):.0%}"
            edge_islands = " / ".join(f"{v:g}" for v in idle[:, 3:].max(axis=0))
        else:
            area = blobs = reach = edge_islands = "—"
        reasons = ", ".join(sorted({reason for _, _, names in flags for reason in names}))
        right_count = sum(facing == "right" for facing, _, _ in flags)
        lines.append(f"| {fighter} | {area} | {blobs} | {reach} | {edge_islands} | "
                     f"{right_count} / {len(flags)} | {reasons or '—'} |")
    return "\n".join(lines)


def contact(path, examples):
    width = 2 * max((tile.width for frames in examples.values() for _, tile in frames), default=148) + 16
    stride = 452
    sheet = Image.new("RGB", (width * 8, 44 + max(1, len(examples)) * stride), "#192434")
    draw = ImageDraw.Draw(sheet)
    draw.text((12, 10), "Idle limb review · flagged cels · 2x nearest-neighbor",
              fill="white", font_size=22)
    for index, ((fighter, facing), frames) in enumerate(examples.items()):
        top = 44 + stride * index
        draw.text((12, top), f"{fighter} · {facing}", fill="white", font_size=17)
        for i, (label, tile) in enumerate(frames):
            x = i * width
            draw.rectangle((x+2, top+21, x+width-3, top+stride-2), fill="#26364a")
            draw.text((x+10, top+24), label, fill="#dae4f4", font_size=14)
            tile = tile.resize((tile.width*2, tile.height*2), Image.Resampling.NEAREST)
            sheet.paste(tile, (x+(width-tile.width)//2, top+stride-6-tile.height), tile)
    sheet.save(path, optimize=True)


def write_report(records, summaries, examples, output):
    output.mkdir(parents=True, exist_ok=True)
    with (output / "limb_check.csv").open("w", newline="", encoding="utf-8") as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(("fighter", "facing", "frame", *FIELDS, *(f"run_{f}" for f in FIELDS), "review"))
        for fighter, facing, i, values, reference, reasons in records:
            idle_values = [""] * len(FIELDS) if values is None else [f"{v:g}" for v in values]
            writer.writerow((fighter, facing, i, *idle_values, *(f"{v:g}" for v in reference), ", ".join(reasons)))
    (output / "limb_check.md").write_text(
        "# Idle limb check\n\n"
        f"Scanned {len(records)} idle references against same-facing run cels. The shoulder-to-waist band "
        "excludes the head and a torso corridor estimated from the run silhouette. Area counts alpha ≥128 "
        "pixels outside the corridor, lobes count substantial connected regions, and reach is the "
        "largest offset from the torso center. An overlapped arm can disappear from the silhouette, "
        "and hair or clothing can count as a lobe. Check flagged artwork at 2× to confirm anatomy. "
        "Edges are the longest horizontal and vertical alpha ledges in the trunk band. Islands are detached opaque pixels. "
        "The contact sheet shows flagged cels in both facings with same-facing run cels for comparison.\n\n"
        "[2× contact sheet](limb_check.png) · [Per-frame metrics](limb_check.csv)\n\n"
        + table(summaries) + "\n",
        encoding="utf-8",
    )
    contact(output / "limb_check.png", examples)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--heads", type=Path, default=REVIEW / "headsize_after_frames.csv")
    parser.add_argument("--output", type=Path, default=OUT)
    args = parser.parse_args()
    write_report(*scan(read_head_rows(args.heads)), args.output)
