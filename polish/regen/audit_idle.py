"""Write the directional-idle baseline evidence from the checked-in duel sheets."""

import csv
import json
import sys
import textwrap
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from metrics import ROOT, cell, crop, load, roster, sole

OUT = ROOT / "polish/review/regen"
NOTES = Path(__file__).with_name("idle_review.json")
CONNECTIVITY = np.ones((3, 3))


def palette(rgba):
    rgb = (rgba[rgba[:, :, 3] >= 128, :3] >> 5).astype(np.int32)
    return np.bincount(rgb @ [64, 8, 1], minlength=512)


def idle_metrics(image, run_palette, pivot_y):
    rgba = np.asarray(image)
    alpha = rgba[:, :, 3]
    mask = alpha >= 128
    edge = mask & ~ndimage.binary_erosion(mask)
    # Count one-pixel protrusions and notches relative to boundary size.
    smoothed = ndimage.binary_opening(ndimage.binary_closing(mask, border_value=0))
    roughness = np.count_nonzero(mask ^ smoothed) / edge.sum()
    labels, count = ndimage.label(mask, structure=CONNECTIVITY)
    detached = int(mask.sum() - np.bincount(labels[mask]).max())
    gray = rgba[edge, :3] @ [0.2126, 0.7152, 0.0722]
    outline = (gray < 70).mean()
    soft = np.count_nonzero((alpha > 0) & (alpha < 255)) / np.count_nonzero(alpha)
    own = palette(rgba)
    distance = np.linalg.norm(np.sqrt(own / own.sum()) - run_palette) / np.sqrt(2)
    bottom = sole(alpha)

    start = max(0, bottom - 25)
    feet, foot_count = ndimage.label(mask[start:], structure=CONNECTIVITY)
    foot_y = [np.where(feet == i)[0].max() + start for i in range(1, foot_count+1)
              if np.count_nonzero(feet == i) >= 20]
    spread = int(abs(foot_y[0] - foot_y[1])) if len(foot_y) == 2 else ""
    return count, detached, roughness, outline, soft, distance, bottom - pivot_y, spread


def before_sheet(path, people, sheets):
    cols, card_width, card_height = 3, 1040, 512
    rows = (len(people) + cols - 1) // cols
    image = Image.new("RGB", (cols*card_width, 64+rows*card_height), "#162131")
    draw = ImageDraw.Draw(image)
    draw.text((19, 7), "Jingle Brawl · directional idle audit", fill="white", font_size=26)
    draw.text((20, 41), "Right-facing · 2x nearest-neighbor · coral rings mark visible defects · floor guide y=203",
              fill="#bdc9db", font_size=17)
    for rank, (fighter, audit) in enumerate(people.items(), 1):
        x = ((rank-1) % cols)*card_width + 12
        y = 65 + ((rank-1) // cols)*card_height
        draw.text((x, y+4), f"{rank:02d} · {audit['name']}", fill="white", font_size=22)
        meta, atlas = sheets[fighter]
        right = meta["directions"]["right"]
        selected = [(row, i, right[row]["frames"][i]) for row, i in (("idle", 0), ("idle", 3), ("run", 0))]
        min_x = min(frame["ox"] for _, _, frame in selected)
        max_x = max(frame["ox"] + frame["w"] for _, _, frame in selected)
        for step, (row, i, frame) in enumerate(selected):
            left = x + step*341
            draw.rectangle((left, y+32, left+334, y+462), fill="#283447")
            draw.text((left+7, y+37), f"{row} {i}", fill="#d4e0ee", font_size=15)
            floor = y+450
            draw.line((left+5, floor, left+329, floor), fill="#758294")
            tile = crop(atlas, frame)
            tile = tile.resize((tile.width*2, tile.height*2), Image.Resampling.NEAREST)
            tx = left+167 - (max_x-min_x) + (frame["ox"]-min_x)*2
            ty = floor + (frame["oy"]-meta["pivot"][1])*2
            image.paste(tile, (tx, ty), tile)
            if row == "idle":
                for mx, my in audit["marks"]:
                    cx, cy = tx+2*mx, ty+2*my
                    draw.ellipse((cx-13, cy-13, cx+13, cy+13), outline="#ff9588", width=3)
        note = "\n".join(textwrap.wrap(audit["idle_note"], width=113))
        draw.multiline_text((x, y+471), note, fill="#e8edf5", font_size=16, spacing=2)
    image.save(path, optimize=True)


def run():
    ids = roster()
    people = json.loads(NOTES.read_text(encoding="utf-8"))
    assert set(ids) == set(people)
    sheets = {fighter: load(fighter) for fighter in ids}
    OUT.mkdir(parents=True, exist_ok=True)
    with (OUT / "idle_before.csv").open("w", newline="", encoding="utf-8") as stream:
        writer = csv.writer(stream, lineterminator="\n")
        writer.writerow(("fighter", "row", "frame", "alpha_components", "detached_pixels",
                         "edge_roughness", "dark_outline_share", "soft_alpha_share",
                         "palette_distance_to_run", "floor_offset_px", "sole_delta_px",
                         "mirror_geometry_and_alpha"))
        for fighter, (meta, atlas) in sheets.items():
            right, left = (meta["directions"][side] for side in ("right", "left"))
            width, pivot_y = meta["cell"][0], meta["pivot"][1]
            run_palette = sum(palette(np.asarray(crop(atlas, frame))) for frame in right["run"]["frames"])
            run_palette = np.sqrt(run_palette / run_palette.sum())
            for row in ("idle", "run"):
                for i, frame in enumerate(right[row]["frames"]):
                    sprite = cell(atlas, frame, meta["cell"])
                    mirror = ""
                    if row == "idle":
                        other = left[row]["frames"][i]
                        flipped = crop(atlas, other).transpose(Image.Transpose.FLIP_LEFT_RIGHT)
                        mirror = (
                            frame["ox"] == width - other["ox"] - other["w"]
                            and frame["oy"] == other["oy"]
                            and (frame["w"], frame["h"]) == (other["w"], other["h"])
                            and crop(atlas, frame).getchannel("A").tobytes() == flipped.getchannel("A").tobytes()
                        )
                    count, detached, rough, outline, soft, dist, floor, spread = idle_metrics(
                        sprite, run_palette, pivot_y)
                    ratios = [f"{v:.4f}" for v in (rough, outline, soft, dist)]
                    writer.writerow((fighter, row, i, count, detached, *ratios, floor, spread, mirror))
    before_sheet(OUT / "before_sheet.png", people, sheets)


if __name__ == "__main__":
    run()
