"""Rebuild duel sheets and their matching picker previews."""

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
KICK_RETRACTION_X = {"ally_b": -8, "grandma_kb": 0, "grandma_st": -2, "grandpa_st": 1, "yuriy": -3}
RUN_GROUND_LIMIT = {
    "ares": 2, "em": 1, "esther": 2, "harper": 2, "inna": 2,
    "remi": 1, "shiloh": 1, "slavic": 2, "vasily": 2,
}
RUN_X = {
    "abby": (0, -1, 0, -1),
    "alla_s": (0, -1, 0, -1),
    "nora": (0, 0, -1, -1),
    "paul": (0, 0, -1, -1),
    "yuriy": (0, 1, 1, -1),
}
KICK_RECOVERY_X = {
    "abby": (5, 5, -8),
    "alla_s": (12, 7, -12),
    "ally_b": (12, 5, -3),
    "faya": (12, 12, -12),
    "grandma_kb": (12, 6, 0),
    "grandma_st": (8, 4, -7),
    "grandpa_st": (2, 0, -12),
    "liliya": (12, 12, -12),
    "matt": (10, 12, -12),
    "nora": (12, 6, -3),
    "paul": (9, 12, -12),
    "roman": (12, 12, -12),
    "yuriy": (4, 0, -5),
}
# Upper-body (x, y) shifts for landing, retraction and crouch.
KICK_RECOVERY_SHIFTS = {
    "abby": ((25, 4), (-17, 8), (-12, -8)),
    "alla_s": ((25, 0), (20, 4), (-2, -4)),
    "ally_b": ((21, -4), (5, -4), (-7, -4)),
    "faya": ((22, -4), (19, 8), (-10, -8)),
    "grandma_kb": ((12, 0), (-5, -2), (-7, -2)),
    "grandma_st": ((25, 0), (-6, -4), (-12, -4)),
    "grandpa_st": ((25, 0), (-7, 0), (-12, -4)),
    "liliya": ((25, 4), (25, 8), (-12, -8)),
    "matt": ((25, 4), (25, 0), (-12, -4)),
    "nora": ((17, 0), (25, 4), (-12, -8)),
    "paul": ((21, -4), (17, -4), (-11, -8)),
    "roman": ((25, 0), (15, 0), (-11, -8)),
    "yuriy": ((25, 0), (-12, -8), (-9, -4)),
}
# Knee-lift source row and upper-body shifts for the dip, lift and takeoff.
HEAVY_KICK_STARTUP = {
    "abby": ("lk", (-18, -8), (24, 5), (-15, 0)),
    "alla_s": ("hk", (-18, -8), (6, 10), (-15, 4)),
    "ally_b": ("lk", (-18, -8), (24, 10), (-10, 0)),
    "faya": ("lk", (-6, -8), (12, 5), (-22, 0)),
    "grandma_kb": ("hk", (-18, -8), (24, 5), (-10, 0)),
    "grandma_st": ("lk", (-18, -8), (24, 10), (-15, 0)),
    "grandpa_st": ("hk", (-18, -8), (24, 10), (0, 0)),
    "liliya": ("lk", (-18, -8), (24, 10), (-10, 0)),
    "matt": ("lk", (-18, -8), (24, 0), (-5, 0)),
    "nora": ("hk", (-18, -8), (24, 0), (-15, 0)),
    "paul": ("lk", (-10, -8), (18, 5), (-24, 0)),
    "roman": ("lk", (-18, -8), (24, 0), (-15, 4)),
    "yuriy": ("lk", (-14, -8), (24, 0), (-15, 0)),
}
# Upper-body x/y and heel x shifts for the light kick's lift and extension.
LIGHT_KICK_STARTUP = {
    "abby": ((10, 2, -6), (-9, 2, -7)),
    "alla_s": ((20, 1, -2), (6, 1, -3)),
    "ally_b": ((16, 0, -4), (-4, 0, -4)),
    "faya": ((13, 3, -1), (-16, 3, 1)),
    "grandma_kb": ((18, 1, -7), (-6, 1, -8)),
    "grandma_st": ((23, 2, -6), (3, 2, -6)),
    "grandpa_st": ((19, 1, 2), (-6, 2, 3)),
    "liliya": ((21, 1, -10), (-2, 0, -11)),
    "matt": ((16, 0, 1), (-4, 0, 0)),
    "nora": ((20, 2, -8), (0, 1, -7)),
    "paul": ((25, 2, 3), (1, 2, 4)),
    "roman": ((15, 2, 2), (-13, 1, 1)),
    "yuriy": ((11, 2, 1), (-10, 3, 1)),
}
# Destination cel, source row/cel, and the same three offsets as above.
HEAVY_KICK_TRANSITIONS = {
    "abby": ((7, "lk", 2, (14, 6, -1)), (8, "hk", 8, (-6, -6, 0))),
    "ally_b": ((7, "lk", 2, (24, 0, 0)),),
    "faya": ((1, "hk", 1, (-10, 0, 0)), (2, "hk", 2, (-4, 0, 0)), (3, "hk", 3, (-22, 0, 0))),
    "grandpa_st": ((7, "lk", 2, (10, 0, 0)), (8, "hk", 8, (-6, 0, 0))),
    "liliya": ((7, "lk", 4, (30, 6, 5)), (8, "hk", 8, (0, -6, 0))),
    "paul": ((1, "hk", 1, (-14, 0, 0)), (3, "hk", 3, (-24, 0, 0))),
    "yuriy": ((7, "lk", 2, (22, 0, 1)),),
}
# Same-fighter retraction source row, cel index and horizontal alignment.
PUNCH_RETRACTIONS = {
    "abby": ("hp", 1, -5),
    "alla_s": ("lp", 4, 4),
    "ally_b": ("lp", 4, 5),
    "faya": ("lp", 4, 6),
    "grandma_kb": ("lp", 4, 0),
    "grandma_st": ("lp", 4, 1),
    "grandpa_st": ("lp", 4, 0),
    "liliya": ("lp", 4, 2),
    "matt": ("lp", 4, 0),
    "nora": ("lp", 4, 5),
    "paul": ("lp", 4, 6),
    "roman": ("lp", 4, 3),
    "yuriy": ("hp", 1, -5),
}
# Upper-body x shift on the knee tuck, then x/y shift on the landing from guard.
LIGHT_KICK_RECOVERY = {
    "abby": (9, -18, 0),
    "alla_s": (0, -12, 3),
    "ally_b": (15, -12, 3),
    "faya": (3, -18, 0),
    "grandma_kb": (9, -18, 0),
    "grandma_st": (9, -21, 0),
    "grandpa_st": (3, -18, 0),
    "liliya": (6, -21, 0),
    "matt": (6, -21, 3),
    "nora": (12, -18, 3),
    "paul": (9, -24, 0),
    "roman": (-4, -21, 0),
    "yuriy": (-10, -24, 0),
}
# Source row, cel index and horizontal shift for the special's first recovery cel.
SPECIAL_RECOVERY = {
    "abby": ("hp", 6, 0),
    "ally_b": ("hp", 6, 3),
    "faya": ("hp", 6, 1),
    "grandma_kb": ("hp", 6, 4),
    "grandma_st": ("lp", 3, 0),
    "grandpa_st": ("hp", 6, -1),
    "liliya": ("hp", 5, -3),
    "matt": ("hp", 6, 4),
    "paul": ("hp", 6, 1),
}
# These poses need upper-body alignment while the source shoes stay planted.
SPECIAL_RECOVERY_LEANS = {
    "alla_s": ("hp", 1, -10),
    "nora": ("sp", 5, 20),
    "roman": ("sp", 5, 18),
    "yuriy": ("sp", 5, 20),
}
# Rise and unfold share a forward shift and the first y offset.
# The remaining values place the apex cel independently.
ORIGINAL_JUMP_OFFSETS = {
    "ares": (16, 2, 16),
    "bella": (16, -8, 16),
    "elizabeth": (16, -5, 16),
    "em": (16, -2, 16),
    "esther": (13, -8, 8),
    "esty": (16, -7, 16),
    "gracy": (12, -8, 14),
    "grandpa": (16, -4, 16),
    "harper": (12, -7, 12),
    "inna": (16, -6, 16),
    "mars": (16, 0, 15),
    "phoebe": (15, -5, 14),
    "remi": (13, -8, 16),
    "shiloh": (13, 0, 16),
    "slavic": (16, -4, 16),
    "vasily": (13, -4, 16),
}
# Source cel index, progress toward the other end of the seam, and whether
# the bridge also brings the contacting shoe toward its next position.
RUN_BRIDGES = {
    "abby": (0, 0.75, False),
    "alla_s": (0, 0.60, True),
    "ally_b": (0, 0.60, False),
    "faya": (0, 0.60, True),
    "grandma_kb": (3, 0.75, False),
    "grandma_st": (0, 0.65, True),
    "grandpa_st": (3, 0.60, False),
    "liliya": (0, 0.65, True),
    "matt": (3, 0.60, True),
    "paul": (3, 0.50, False),
    "roman": (3, 0.65, False),
    "yuriy": (0, 0.25, True),
}
ORIGINAL_RUN_X = {
    "inna": (-3, 0, 2, 0) * 2,
    "mars": (0, -2, 0, -2, 0, -1, -1, 0),
    "remi": (0, 1, 0, 0, 2, 0, 0, 0),
    "shiloh": (-1, -2, 0, 0, -2, -2, 0, 1),
    "slavic": (0, 5, -1, 0) * 2,
    "vasily": (0, 5, 1, -1, -3, 4, 4, 0),
}
RUN_REFINEMENTS = {
    "ares": (0, 1, 1, 0) * 2,
    "elizabeth": (0, 0, 0, 1, 0, 0, 0, 0),
    "esther": (0, 0, -1, -1, 0, 0, -1, 0),
    "esty": (0, 0, 0, 1, 1, -1, 0, 0),
    "grandpa": (-1, 3, 0, 0, -1, 1, 1, -1),
    "harper": (1, 0, 0, 0, 0, 1, 0, -1),
    "mars": (0, 0, 0, 0, 0, -1, -1, 0),
    "phoebe": (-1, -1, 0, -1, 0, 0, 0, 1),
    "slavic": (0, 2, 1, 1, -1, 1, 0, 0),
    "vasily": (0, 2, 0, -1, -1, 1, 1, 0),
}
# Upper-body (x, y) shifts for crouch, rise and unfold. The apex stays intact.
JUMP_REFINEMENTS = {
    "ally_b": ((0, 0), (0, 5), (0, 2)),
    "faya": ((0, 0), (1, 3), (0, 1)),
    "grandma_st": ((-1, -5), (0, 8), (0, 0)),
    "grandpa_st": ((-1, -3), (0, 6), (0, 0)),
    "liliya": ((0, 0), (0, 6), (0, 0)),
}
# Crouch x and head lift, then x/y shifts for rise, tuck and unfold.
JUMP_TRANSITIONS = {
    "abby": (-2, 9, (0, 4), (3, 11), (-1, 3)),
    "alla_s": (-1, 12, (1, 4), (1, 11), (-5, 2)),
    "ally_b": (-4, 14, (1, 4), (1, 8), (-1, -2)),
    "faya": (-3, 14, (0, 4), (1, 7), (-3, -1)),
    "grandma_kb": (-5, 13, (0, 2), (0, 14), (-5, 4)),
    "grandma_st": (-4, 14, (0, 4), (3, 9), (-3, 0)),
    "grandpa_st": (-5, 14, (0, 4), (1, 8), (-2, 0)),
    "liliya": (-3, 14, (-1, 4), (3, 7), (-1, -5)),
    "matt": (0, 14, (3, 3), (3, 14), (-5, 3)),
    "nora": (0, 11, (1, 4), (-2, 8), (0, 1)),
    "paul": (-1, 14, (3, 4), (5, 11), (-2, 2)),
    "roman": (0, 14, (0, 2), (0, 14), (-5, 3)),
    "yuriy": (-4, 13, (0, 4), (2, 8), (1, -1)),
}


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
                shift(frame, dx, dy)
                print(f"{id:<12} {row:<4} {i + 1}   dx={dx:+d} dy={dy:+d}")


def shift(frame, dx, dy):
    frame["ox"] += dx
    frame["oy"] += dy
    if "tip" in frame:
        x, y = frame["tip"]
        frame["tip"] = [x + dx, y + dy]


def round_two(id, meta, atlas):
    rows = meta["directions"]["right"]
    kick = rows["hk"]
    frames = kick["frames"]
    if len(frames) != 9 or meta["strike"]["hk"] != [4, 5]:
        raise ValueError(f"{id} has unexpected big-kick phases")
    if id in KICK_RETRACTION_X:
        # Reuse the wind-up tuck on the way down, then settle into the crouch.
        frames[8] = frames[7]
        frames[7] = frames[3].copy()
        shift(frames[7], KICK_RETRACTION_X[id], 0)
    for i in (1, 2, 6, 7, 8):
        frame = frames[i]
        dy = meta["pivot"][1] - frame["oy"] - sole(np.asarray(crop(atlas, frame))[..., 3])
        shift(frame, 0, dy)

    frames.append(frames[0].copy())
    # The renderer divides the same recovery interval equally across its cels.
    # Keep the stored recovery budget and the active split from the source row.
    duration, remainder = divmod(sum(kick["ms"][6:]), 4)
    kick["ms"][6:] = [duration + (i < remainder) for i in range(4)]


def round_three(meta, atlas):
    rows = meta["directions"]["right"]
    takeoff, rise, tuck, unfold, land = rows["jump"]["frames"]
    idle_top = rows["idle"]["frames"][0]["oy"]
    _, height = meta["cell"]
    pivot_y = meta["pivot"][1]

    # World physics already moves the fighter up and down. Ease the artwork
    # between the planted crouches and the standing head height, while keeping
    # the entire airborne cel inside the logical cell.
    def place(frame, top):
        bottom = sole(np.asarray(crop(atlas, frame))[..., 3])
        frame["oy"] = min(top, pivot_y - bottom, height - frame["h"])

    place(rise, (takeoff["oy"] + idle_top) // 2)
    place(unfold, (land["oy"] + idle_top) // 2)
    place(tuck, min(idle_top, rise["oy"], unfold["oy"]))


def ground_original_run(id, meta, atlas):
    # These sheets already store approved artwork for each facing. Place each
    # original crop against the same floor without substituting a different pose.
    floor = meta["pivot"][1]
    limit = RUN_GROUND_LIMIT[id]
    for rows in meta["directions"].values():
        for frame in rows["run"]["frames"]:
            bottom = frame["oy"] + sole(np.asarray(crop(atlas, frame))[..., 3])
            dy = floor - bottom
            if not 0 <= dy <= 2:
                raise ValueError(f"{id} has an unexpected run sole at y={bottom}")
            shift(frame, 0, min(dy, limit))


def round_four(id, meta):
    frames = meta["directions"]["right"]["run"]["frames"]
    if len(frames) != 8 or frames[:4] != frames[4:]:
        raise ValueError(f"{id} does not have a repeated four-cel run")
    for frame, dx in zip(frames, RUN_X[id] * 2, strict=True):
        shift(frame, dx, 0)
    if id == "nora":
        # The lower fourth cel now leads back through the third before reset.
        frames[2], frames[3] = frames[3], frames[2]
        frames[6], frames[7] = frames[7], frames[6]


def round_five(id, meta):
    frames = meta["directions"]["right"]["hk"]["frames"]
    if len(frames) != 10 or meta["strike"]["hk"] != [4, 5]:
        raise ValueError(f"{id} has unexpected big-kick phases")
    # Keep the planted sole height and align the landing, retraction and crouch.
    for frame, dx in zip(frames[6:9], KICK_RECOVERY_X[id], strict=True):
        shift(frame, dx, 0)


def align_original_jump(id, meta, atlas):
    rise_y, tuck_x, tuck_y = ORIGINAL_JUMP_OFFSETS[id]
    width, height = meta["cell"]
    floor = meta["pivot"][1]
    # Preserve both authored facings. Mirror the alignment offsets.
    for facing, sign in (("right", 1), ("left", -1)):
        frames = meta["directions"][facing]["jump"]["frames"]
        if len(frames) != 5:
            raise ValueError(f"{id}/{facing} has unexpected jump cels")
        for frame, (dx, dy) in zip(frames[1:4], ((8, rise_y), (tuck_x, tuck_y), (8, rise_y)), strict=True):
            shift(frame, sign * dx, dy)
            bottom = frame["oy"] + sole(np.asarray(crop(atlas, frame))[..., 3])
            if not (0 <= frame["ox"] <= width - frame["w"] and 0 <= frame["oy"] <= height - frame["h"]
                    and bottom <= floor):
                raise ValueError(f"{id}/{facing} jump placement exceeds the logical cell or floor")


def align_original_run(id, meta, offsets):
    width = meta["cell"][0]
    for facing, sign in (("right", 1), ("left", -1)):
        frames = meta["directions"][facing]["run"]["frames"]
        for frame, dx in zip(frames, offsets, strict=True):
            shift(frame, sign * dx, 0)
            if not 0 <= frame["ox"] <= width - frame["w"]:
                raise ValueError(f"{id}/{facing} run placement exceeds the logical cell")


def run_landmarks(image):
    alpha = image[..., 3]
    ys, xs = np.nonzero(alpha >= 128)
    top = int(np.flatnonzero((alpha >= 128).sum(axis=1) >= 3)[0])
    head = xs[(ys >= ys.min() + 8) & (ys < ys.min() + 40)].mean()
    floor = sole(alpha)
    shoe = xs[(ys >= floor - 4) & (ys <= floor)].mean()
    return top, head, floor, shoe


def run_bridge(source, neighbor, progress, move_shoe):
    top, crown, floor, shoe = run_landmarks(np.asarray(source))
    next_top, next_crown, next_floor, next_shoe = run_landmarks(np.asarray(neighbor))
    if floor != next_floor:
        raise ValueError("Run bridge endpoints must share the same floor")
    dy = round((next_top - top) * progress)
    head_dx = round((next_crown - crown) * progress)
    shoe_dx = round((next_shoe - shoe) * progress) if move_shoe else 0
    shoulders, ankle = min(top + 86, 149), floor - 12
    return warp_to_ankles(source, shoulders, ankle, head_dx, dy, shoe_dx)


def warp_to_ankles(source, shoulders, ankle, head_dx, dy, shoe_dx=0):
    # Translate the head rigidly and taper through the torso and legs. A
    # nearest-pixel sample keeps the source colors and avoids blended outlines.
    pixels = np.asarray(source)
    height, width = pixels.shape[:2]
    rows = np.interp(np.arange(height), [0, shoulders + dy, ankle, height],
                     [-dy, shoulders, ankle, height])
    dx = np.interp(rows, [0, shoulders, ankle], [head_dx, head_dx, shoe_dx])
    y = np.rint(rows).astype(int)[:, None]
    x = np.rint(np.arange(width) - dx[:, None]).astype(int)
    valid = (0 <= x) & (x < width) & (0 <= y) & (y < height)
    result = pixels[y.clip(0, height - 1), x.clip(0, width - 1)]
    result[~valid] = 0
    if sole(result[..., 3]) != sole(pixels[..., 3]):
        raise ValueError("Pose warp moved the contacting shoe off the floor")
    return Image.fromarray(result)


def append_mirrored_tile(atlas, image, mirrored_tiles):
    packed, (frame,) = append_mirrored_tiles(atlas, [image], mirrored_tiles)
    return packed, frame


def append_mirrored_tiles(atlas, images, mirrored_tiles):
    # Share one shelf while retaining the original tiles' coordinates.
    boxes = [image.getchannel("A").getbbox() for image in images]
    x, y = 2, atlas.height + atlas.height % 2 + 2
    packed = Image.new("RGBA", (atlas.width, y + max(b[3] - b[1] for b in boxes) + 2))
    packed.paste(atlas)
    frames = []
    for image, box in zip(images, boxes, strict=True):
        cropped = image.crop(box)
        w, h = cropped.size
        stride = w + w % 2 + 2  # Even coordinates and a transparent WebP gutter.
        mirror_x = x + stride
        if mirror_x + w + 2 > atlas.width:
            raise ValueError("Mirrored cels do not fit on the appended shelf")
        packed.paste(cropped, (x, y))
        packed.paste(ImageOps.mirror(cropped), (mirror_x, y))
        frame = dict(x=x, y=y, w=w, h=h, ox=box[0], oy=box[1])
        mirrored_tiles[tile(frame)] = (mirror_x, y, w, h)
        frames.append(frame)
        x += 2 * stride
    return packed, frames


def add_run_bridge(id, meta, atlas, mirrored_tiles):
    run = meta["directions"]["right"]["run"]
    frames = run["frames"]
    if len(frames) != 8 or frames[:4] != frames[4:]:
        raise ValueError(f"{id} does not have a repeated four-cel run")
    source, progress, move_shoe = RUN_BRIDGES[id]
    bridge = run_bridge(cell(atlas, frames[source], meta["cell"]),
                        cell(atlas, frames[3 - source], meta["cell"]), progress, move_shoe)
    packed, bridge_frame = append_mirrored_tile(atlas, bridge, mirrored_tiles)
    cycle = [frames[0], frames[2], frames[3], bridge_frame]
    run["frames"] = [frame.copy() for frame in cycle * 2]
    return packed


def ease_jump_transitions(id, meta, atlas, mirrored_tiles):
    frames = meta["directions"]["right"]["jump"]["frames"]
    crouch, rise, tuck, unfold, land = frames
    if crouch != land:
        raise ValueError(f"{id} takeoff and landing cels differ")
    dx, lift, *air_shifts = JUMP_TRANSITIONS[id]
    height = meta["cell"][1]
    source = np.asarray(cell(atlas, crouch, meta["cell"]))
    # Translate the face and upper body together. Taper through the bent legs
    # to fixed ankles and take only source pixels, with no blended outline.
    taper_start = crouch["oy"] + 91
    ankle = meta["pivot"][1] - 19
    rows = np.rint(np.interp(np.arange(height), [0, taper_start - lift, ankle, height],
                            [lift, taper_start, ankle, height])).astype(int)
    shallower_crouch = Image.fromarray(source[rows])
    if sole(np.asarray(shallower_crouch)[..., 3]) != meta["pivot"][1]:
        raise ValueError(f"{id} crouch moved off the floor")
    atlas, eased = append_mirrored_tile(atlas, shallower_crouch, mirrored_tiles)
    shift(eased, dx, 0)
    for frame, offset in zip((rise, tuck, unfold), air_shifts, strict=True):
        shift(frame, *offset)
    frames[0], frames[-1] = eased, eased.copy()
    return atlas


def refine_jump_transitions(id, meta, atlas, mirrored_tiles):
    frames = meta["directions"]["right"]["jump"]["frames"]
    if len(frames) != 5 or frames[0] != frames[-1]:
        raise ValueError(f"{id} has unexpected jump cels")
    # Ease the change in head height at takeoff and landing. The head and
    # raised hands move together while the original shoe pixels stay pinned.
    for i, (dx, dy) in zip((0, 1, 3), JUMP_REFINEMENTS[id], strict=True):
        if dx or dy:
            source = cell(atlas, frames[i], meta["cell"])
            top, _, shoe, _ = run_landmarks(np.asarray(source))
            eased = warp_to_ankles(source, top + 80, shoe - 12, dx, dy)
            atlas, frames[i] = append_mirrored_tile(atlas, eased, mirrored_tiles)
    frames[-1] = frames[0].copy()
    return atlas


def ease_fail_transitions(id, meta, atlas, mirrored_tiles):
    frames = meta["directions"]["right"]["fail"]["frames"]
    if len(frames) != 8 or frames[:2] != [frames[0]] * 2 or frames[2:] != [frames[-1]] * 6:
        raise ValueError(f"{id} does not have a two-pose defeat sequence")
    floor = meta["pivot"][1]
    start, end = frames[0].copy(), frames[-1].copy()
    for frame in (start, end):
        shift(frame, 0, floor - sole(np.asarray(cell(atlas, frame, meta["cell"]))[..., 3]))
    standing, seated = (cell(atlas, frame, meta["cell"]) for frame in (start, end))
    top, crown, _, _ = run_landmarks(np.asarray(standing))
    end_top, end_crown, _, _ = run_landmarks(np.asarray(seated))
    dx, dy = round((end_crown - crown) / 3), round((end_top - top) / 3)
    bend = warp_to_ankles(standing, top + 78, floor - 12, dx, dy)
    settle = warp_to_ankles(seated, end_top + 78, floor - 12, -dx, -dy)
    atlas, bend = append_mirrored_tile(atlas, bend, mirrored_tiles)
    atlas, settle = append_mirrored_tile(atlas, settle, mirrored_tiles)
    # Results screens enter at cel 3. Keep the original seated pose from there on.
    frames[:] = [start, bend, settle, *(end.copy() for _ in range(5))]
    return atlas


def ease_kick_recovery(id, meta, atlas, mirrored_tiles):
    frames = meta["directions"]["right"]["hk"]["frames"]
    if len(frames) != 10 or meta["strike"]["hk"] != [4, 5]:
        raise ValueError(f"{id} has unexpected big-kick phases")
    # Move the head and shoulders together. Taper the shift above the ankles
    # so the original shoe positions survive the landing and return to guard.
    for i, (dx, dy) in enumerate(KICK_RECOVERY_SHIFTS[id], start=6):
        original = frames[i]
        source = cell(atlas, original, meta["cell"])
        top, _, floor, _ = run_landmarks(np.asarray(source))
        shoulders, ankle = top + 86, floor - 12
        eased = warp_to_ankles(source, shoulders, ankle, dx, dy)
        atlas, frame = append_mirrored_tile(atlas, eased, mirrored_tiles)
        if "tip" in original:
            x, y = original["tip"]
            carry = float(np.interp(y, [shoulders, ankle], [1, 0]))
            frame["tip"] = [x + round(dx * carry), y + round(dy * carry)]
        frames[i] = frame
    return atlas


def ease_punch_recovery(id, meta, atlas):
    rows = meta["directions"]["right"]
    frames = rows["hp"]["frames"]
    if len(frames) != 8 or meta["strike"]["hp"] != [3, 4]:
        raise ValueError(f"{id} has unexpected big-punch phases")
    row, index, dx = PUNCH_RETRACTIONS[id]
    retraction = rows[row]["frames"][index].copy()
    shift(retraction, dx, 0)
    if retraction["oy"] + sole(np.asarray(crop(atlas, retraction))[..., 3]) != meta["pivot"][1]:
        raise ValueError(f"{id} big-punch retraction is off the floor")
    frames[6] = retraction


def ease_heavy_kick_startup(id, meta, atlas, mirrored_tiles):
    rows = meta["directions"]["right"]
    frames = rows["hk"]["frames"]
    if len(frames) != 10 or meta["strike"]["hk"] != [4, 5]:
        raise ValueError(f"{id} has unexpected heavy-kick phases")
    knee_row, dip, lift, takeoff = HEAVY_KICK_STARTUP[id]
    knee = rows["lk"]["frames"][1] if knee_row == "lk" else frames[2]
    sources = (frames[1], knee, frames[3])
    images, updates = [], []
    for index, (original, (dx, dy)) in enumerate(zip(sources, (dip, lift, takeoff), strict=True), start=1):
        if dx == dy == 0:
            continue
        source = cell(atlas, original, meta["cell"])
        top, _, floor, _ = run_landmarks(np.asarray(source))
        shoulders, ankle = top + 78, floor - 12
        images.append(warp_to_ankles(source, shoulders, ankle, dx, dy))
        x, y = original["tip"]
        carry = np.interp(y, [shoulders, ankle], [1, 0])
        updates.append((index, [x + round(dx * carry), y + round(dy * carry)]))
    packed, revised = append_mirrored_tiles(atlas, images, mirrored_tiles)
    for (index, tip), frame in zip(updates, revised, strict=True):
        frames[index] = {**frame, "tip": tip}
    return packed


def ease_light_kick_recovery(id, meta, atlas, mirrored_tiles):
    frames = meta["directions"]["right"]["lk"]["frames"]
    if len(frames) != 7 or meta["strike"]["lk"] != [3, 3] or frames[5] != frames[6]:
        raise ValueError(f"{id} has unexpected kick phases")
    tuck_dx, landing_dx, landing_dy = LIGHT_KICK_RECOVERY[id]
    images = []
    updates = []
    for index, dx, dy in ((4, tuck_dx, 0), (5, landing_dx, landing_dy)):
        if dx == dy == 0:
            continue
        original = frames[index]
        source = cell(atlas, original, meta["cell"])
        top, _, floor, _ = run_landmarks(np.asarray(source))
        shoulders, ankle = min(top + 82, 145), floor - 12
        images.append(warp_to_ankles(source, shoulders, ankle, dx, dy))
        tip_x, tip_y = original["tip"]
        carry = float(np.interp(tip_y, [shoulders, ankle], [1, 0]))
        updates.append((index, [tip_x + round(dx * carry), tip_y + round(dy * carry)]))
    packed, revised = append_mirrored_tiles(atlas, images, mirrored_tiles)
    for (index, tip), frame in zip(updates, revised, strict=True):
        frames[index] = {**frame, "tip": tip}
    return packed


def ease_kick_transitions(id, meta, atlas, mirrored_tiles):
    rows = meta["directions"]["right"]
    if (len(rows["lk"]["frames"]) != 7 or meta["strike"]["lk"] != [3, 3]
            or len(rows["hk"]["frames"]) != 10 or meta["strike"]["hk"] != [4, 5]):
        raise ValueError(f"{id} has unexpected kick phases")

    edits = [("lk", i, "lk", i, offsets)
             for i, offsets in enumerate(LIGHT_KICK_STARTUP[id], start=1)]
    edits.extend(("hk", *edit) for edit in HEAVY_KICK_TRANSITIONS.get(id, ()))
    images, tips = [], []
    for _, _, row, i, (dx, dy, shoe_dx) in edits:
        source_frame = rows[row]["frames"][i]
        source = cell(atlas, source_frame, meta["cell"])
        top, _, floor, _ = run_landmarks(np.asarray(source))
        shoulders, ankle = top + 78, floor - 12
        images.append(warp_to_ankles(source, shoulders, ankle, dx, dy, shoe_dx))
        x, y = source_frame["tip"]
        tips.append([x + round(np.interp(y, [shoulders, ankle], [dx, shoe_dx])),
                     y + round(np.interp(y, [shoulders, ankle], [dy, 0]))])

    packed, frames = append_mirrored_tiles(atlas, images, mirrored_tiles)
    for (row, i, *_), frame, tip in zip(edits, frames, tips, strict=True):
        frame["tip"] = tip
        rows[row]["frames"][i] = frame
    return packed


def ease_special_recovery(id, meta, atlas, mirrored_tiles):
    rows = meta["directions"]["right"]
    frames = rows["sp"]["frames"]
    if len(frames) != 6 or meta["strike"]["sp"] != [2, 3]:
        raise ValueError(f"{id} has unexpected special phases")
    leans = id in SPECIAL_RECOVERY_LEANS
    row, index, dx = (SPECIAL_RECOVERY_LEANS if leans else SPECIAL_RECOVERY)[id]
    frame = rows[row]["frames"][index].copy()
    source = cell(atlas, frame, meta["cell"])
    if sole(np.asarray(source)[..., 3]) != meta["pivot"][1]:
        raise ValueError(f"{id} special recovery is off the floor")
    if leans:
        top, _, floor, _ = run_landmarks(np.asarray(source))
        shoulders = top + 84
        pose = warp_to_ankles(source, shoulders, floor - 12, dx, 0)
        atlas, retraction = append_mirrored_tile(atlas, pose, mirrored_tiles)
        x, y = frame["tip"]
        retraction["tip"] = [x + round(dx * np.interp(y, [shoulders, floor - 12], [1, 0])), y]
        frame = retraction
    else:
        shift(frame, dx, 0)
    frames[4] = frame
    return atlas


def tile(frame):
    return tuple(frame[key] for key in ("x", "y", "w", "h"))


def mirror_frame(frame, width):
    flipped = {**frame, "ox": width - frame["ox"] - frame["w"]}
    if "tip" in frame:
        flipped["tip"] = [width - 1 - frame["tip"][0], frame["tip"][1]]
    return flipped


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
            x, y, w, h = tile(frame)
            if not (0 <= frame["ox"] <= width - w and 0 <= frame["oy"] <= height - h):
                raise ValueError(f"{row} frame falls outside its logical cell")
            key = (x, y, w, h)
            if key not in tiles:
                pixels = crop(atlas, frame)
                tiles[key] = (pixels, [], ImageOps.mirror(pixels), [])
            _, right_refs, _, left_refs = tiles[key]
            flipped = mirror_frame(frame, width)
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


def picker_preview(id, meta, packed, rows_to_rebuild=PICKER_ROWS):
    path = DUEL.parent / "atlas" / f"{id}.webp"
    with Image.open(path) as source:
        preview = source.convert("RGBA")
    if preview.size != (768, 1248):
        raise ValueError(f"{id} preview has unexpected dimensions {preview.size}")
    for facing, rows in meta["directions"].items():
        for row in rows_to_rebuild:
            i = PICKER_ROWS[row]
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


def save_round(id, out, round_number):
    meta, atlas = load(id)
    duel_path = out / "duel" / f"{id}.webp"
    preview_path = out / "atlas" / f"{id}.webp"
    if id in PREVIEWS:
        check_mirror_source(meta, atlas)
    if round_number == 1:
        round_one(id, meta, atlas)
        packed = repack(meta, atlas)
        check_mirror_source(meta, packed)
        packed.save(duel_path, quality=90, method=6)
        picker_preview(id, meta, packed).save(preview_path, quality=90, method=6)
    elif round_number == 4 and id in RUN_GROUND_LIMIT:
        ground_original_run(id, meta, atlas)
        duel_path.write_bytes((DUEL / duel_path.name).read_bytes())
    elif round_number == 6:
        align_original_jump(id, meta, atlas)
        duel_path.write_bytes((DUEL / duel_path.name).read_bytes())
    elif round_number == 7 and id in ORIGINAL_RUN_X:
        align_original_run(id, meta, ORIGINAL_RUN_X[id])
        duel_path.write_bytes((DUEL / duel_path.name).read_bytes())
    elif round_number == 11 and id in RUN_REFINEMENTS:
        align_original_run(id, meta, RUN_REFINEMENTS[id])
        duel_path.write_bytes((DUEL / duel_path.name).read_bytes())
    else:
        right, left = (meta["directions"][side] for side in ("right", "left"))
        mirrored_tiles = {
            tile(r): tile(l)
            for row, data in right.items()
            for r, l in zip(data["frames"], left[row]["frames"], strict=True)
        }
        if round_number == 2:
            round_two(id, meta, atlas)
        elif round_number == 3:
            round_three(meta, atlas)
        elif round_number == 4:
            round_four(id, meta)
        elif round_number == 7:
            atlas = add_run_bridge(id, meta, atlas, mirrored_tiles)
        elif round_number == 8:
            atlas = ease_jump_transitions(id, meta, atlas, mirrored_tiles)
        elif round_number == 9:
            atlas = ease_fail_transitions(id, meta, atlas, mirrored_tiles)
        elif round_number == 10:
            atlas = ease_kick_recovery(id, meta, atlas, mirrored_tiles)
        elif round_number == 11:
            atlas = refine_jump_transitions(id, meta, atlas, mirrored_tiles)
        elif round_number == 12:
            ease_punch_recovery(id, meta, atlas)
        elif round_number == 13:
            atlas = ease_light_kick_recovery(id, meta, atlas, mirrored_tiles)
        elif round_number == 14:
            atlas = ease_special_recovery(id, meta, atlas, mirrored_tiles)
        elif round_number == 15:
            atlas = ease_heavy_kick_startup(id, meta, atlas, mirrored_tiles)
        elif round_number == 16:
            atlas = ease_kick_transitions(id, meta, atlas, mirrored_tiles)
        else:
            round_five(id, meta)
        for row, data in right.items():
            mirrored = []
            for frame in data["frames"]:
                if not (0 <= frame["ox"] <= meta["cell"][0] - frame["w"]
                        and 0 <= frame["oy"] <= meta["cell"][1] - frame["h"]):
                    raise ValueError(f"{id}/{row} frame falls outside its logical cell")
                flipped = mirror_frame(frame, meta["cell"][0])
                flipped.update(zip(("x", "y", "w", "h"), mirrored_tiles[tile(frame)], strict=True))
                mirrored.append(flipped)
            left[row] = {"frames": mirrored, "ms": data["ms"]}

        check_mirror_source(meta, atlas)
        if round_number in (7, 8, 9, 10, 11, 13, 15, 16) or (round_number == 14 and id in SPECIAL_RECOVERY_LEANS):
            atlas.save(duel_path, quality=90, method=6)
        else:
            duel_path.write_bytes((DUEL / duel_path.name).read_bytes())
        preview_row = {3: "jump", 4: "run", 7: "run", 8: "jump", 9: "fail", 11: "jump"}.get(round_number)
        if preview_row:
            with Image.open(duel_path) as packed:
                picker_preview(id, meta, packed.convert("RGBA"), (preview_row,)).save(
                    preview_path, quality=90, method=6
                )
        else:
            preview_path.write_bytes((DUEL.parent / "atlas" / preview_path.name).read_bytes())
    (out / "duel" / f"{id}.json").write_text(
        json.dumps(meta, separators=(",", ":")) + "\n", encoding="utf-8"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    parser.add_argument("fighters", nargs="*", metavar="fighter")
    parser.add_argument("--round", type=int, choices=range(1, 17), default=1)
    args = parser.parse_args()
    supported = {
        4: RUN_GROUND_LIMIT.keys() | RUN_X.keys(),
        5: KICK_RECOVERY_X.keys(),
        6: ORIGINAL_JUMP_OFFSETS.keys(),
        7: ORIGINAL_RUN_X.keys() | RUN_BRIDGES.keys(),
        8: JUMP_TRANSITIONS.keys(),
        11: RUN_REFINEMENTS.keys() | JUMP_REFINEMENTS.keys(),
        12: PUNCH_RETRACTIONS.keys(),
        13: LIGHT_KICK_RECOVERY.keys(),
        14: SPECIAL_RECOVERY.keys() | SPECIAL_RECOVERY_LEANS.keys(),
        15: HEAVY_KICK_STARTUP.keys(),
        16: LIGHT_KICK_STARTUP.keys(),
    }.get(args.round, PREVIEWS)
    if unknown := set(args.fighters) - supported:
        parser.error(f"unsupported fighters: {', '.join(sorted(unknown))}")
    (args.out / "duel").mkdir(parents=True, exist_ok=True)
    (args.out / "atlas").mkdir(parents=True, exist_ok=True)
    for id in args.fighters or sorted(supported):
        save_round(id, args.out, args.round)
