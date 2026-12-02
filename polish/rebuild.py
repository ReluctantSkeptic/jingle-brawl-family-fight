"""Repack the mirrored duel sheets and rebuild their matching picker previews."""

import argparse
import json
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps

from metrics import DUEL, crop, cell, load, sole

PREVIEWS = {
    "abby", "alla_s", "ally_b", "faya", "grandma_kb", "grandma_st", "grandpa_st",
    "liliya", "matt", "nora", "paul", "roman", "yuriy",
}
PICKER_ROWS = {"idle": 0, "run": 1, "wave": 2, "jump": 3, "fail": 4}


def round_one(id, meta, atlas):
    pivot_y = meta["pivot"][1]
    for row, data in meta["directions"]["right"].items():
        for i, frame in enumerate(data["frames"]):
            if row in {"fail", "hit"} or (row in {"jump", "hk"} and i not in {0, len(data["frames"]) - 1}):
                continue
            if row in meta["strike"]:
                first, last = meta["strike"][row]
                if first <= i <= last:
                    continue
            dy = pivot_y - frame["oy"] - sole(np.asarray(crop(atlas, frame))[..., 3])
            dx = -1 if id == "nora" and row == "idle" and 0 < i < 5 and dy == -1 else 0
            if dx or dy:
                frame["ox"] += dx
                frame["oy"] += dy
                if "tip" in frame:
                    x, y = frame["tip"]
                    frame["tip"] = [x + dx, y + dy]
                print(f"{id:<12} {row:<4} {i + 1}   dx={dx:+d} dy={dy:+d}")


def check_mirror_source(meta, atlas):
    """Guard the 16 original sheets with independently authored facings."""
    width, _ = meta["cell"]
    right, left = (meta["directions"][side] for side in ("right", "left"))
    for row, data in right.items():
        if data["ms"] != left[row]["ms"]:
            raise ValueError(f"{row} has authored left timing")
        for r, l in zip(data["frames"], left[row]["frames"], strict=True):
            expected = ImageOps.mirror(crop(atlas, r)).getchannel("A")
            actual = crop(atlas, l).getchannel("A")
            if (l["oy"], l["ox"], actual.size, actual.tobytes()) != (
                r["oy"], width - r["ox"] - r["w"], expected.size, expected.tobytes()
            ):
                raise ValueError(f"{row} has authored left geometry")
            if "tip" in r and l["tip"] != [width - 1 - r["tip"][0], r["tip"][1]]:
                raise ValueError(f"{row} has authored left contact")


def repack(meta, atlas):
    # Repeated cels share a crop, including references from different rows.
    tiles = {}
    width, height = meta["cell"]
    right = meta["directions"]["right"]
    left = {}
    for row, data in right.items():
        left[row] = {"frames": [], "ms": data["ms"]}
        for frame in data["frames"]:
            x, y, w, h = (frame[key] for key in ("x", "y", "w", "h"))
            if not (0 <= frame["ox"] <= width - w and 0 <= frame["oy"] <= height - h):
                raise ValueError(f"{row} frame falls outside its logical cell")
            key = (x, y, w, h)
            if key not in tiles:
                pixels = crop(atlas, frame)
                tiles[key] = (pixels, [], ImageOps.mirror(pixels), [])
            _, right_refs, _, left_refs = tiles[key]
            flipped = {**frame, "ox": width - frame["ox"] - w}
            if "tip" in frame:
                flipped["tip"] = [width - 1 - frame["tip"][0], frame["tip"][1]]
            left[row]["frames"].append(flipped)
            right_refs.append(frame)
            left_refs.append(flipped)
    meta["directions"]["left"] = left

    # Even coordinates and a transparent gutter keep lossy chroma isolated.
    tile_width = 2048
    x = y = 2
    shelf = 0
    positions = []
    for pixels, right_refs, flipped, left_refs in sorted(tiles.values(), key=lambda t: -t[0].height):
        for image, refs in ((pixels, right_refs), (flipped, left_refs)):
            if x + image.width + 2 > tile_width:
                x, y, shelf = 2, y + shelf, 0
            positions.append((image, x, y))
            for frame in refs:
                frame.update(x=x, y=y)
            x += image.width + image.width % 2 + 2
            shelf = max(shelf, image.height + image.height % 2 + 2)

    packed = Image.new("RGBA", (tile_width, y + shelf))
    for image, x, y in positions:
        packed.paste(image, (x, y))
    return packed


def picker_preview(id, meta, packed):
    path = DUEL.parent / "atlas" / f"{id}.webp"
    with Image.open(path) as source:
        preview = source.convert("RGBA")
    if preview.size != (768, 1248):
        raise ValueError(f"{id} preview has unexpected dimensions {preview.size}")
    for facing, rows in meta["directions"].items():
        for row, i in PICKER_ROWS.items():
            y = (i + (7 if facing == "left" else 0)) * 104
            preview.paste((0, 0, 0, 0), (0, y, 768, y + 104))
            for j, frame in enumerate(rows[row]["frames"]):
                sprite = cell(packed, frame, meta["cell"])
                x0, _, x1, _ = sprite.getchannel("A").getbbox()
                if x0 < 32 or x1 > 224:
                    raise ValueError(f"{id}/{row} cannot fit centered picker crop")
                sprite = sprite.crop((32, 0, 224, 208)).resize((96, 104), Image.Resampling.BOX)
                preview.paste(sprite, (j * 96, y))
    # The two picker-only rows (waiting/review) retain their authored cels.
    return preview


def save_round_one(id, out):
    meta, atlas = load(id)
    check_mirror_source(meta, atlas)
    round_one(id, meta, atlas)
    packed = repack(meta, atlas)
    check_mirror_source(meta, packed)
    preview = picker_preview(id, meta, packed)
    packed.save(out / "duel" / f"{id}.webp", quality=90, method=6)
    preview.save(out / "atlas" / f"{id}.webp", quality=90, method=6)
    (out / "duel" / f"{id}.json").write_text(
        json.dumps(meta, separators=(",", ":")) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    parser.add_argument("fighters", nargs="*", metavar="fighter")
    args = parser.parse_args()
    if unknown := set(args.fighters) - PREVIEWS:
        parser.error(f"unsupported fighters: {', '.join(sorted(unknown))}")
    (args.out / "duel").mkdir(parents=True, exist_ok=True)
    (args.out / "atlas").mkdir(parents=True, exist_ok=True)
    for id in args.fighters or sorted(PREVIEWS):
        save_round_one(id, args.out)
