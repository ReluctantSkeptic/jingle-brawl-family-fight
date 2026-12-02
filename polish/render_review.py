"""Render baseline contact sheets and game-speed GIFs for the duel roster."""

import argparse
import json
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw

from metrics import ATTACKS, ROOT, cell, load, roster

BG = (47, 55, 75)
GUIDE = (118, 161, 176)


def jump_durations():
    # Sample the default jump's game.js physics and cel selection at 60 Hz.
    counts = [0] * 5
    y, vy = 0, -1250
    for _ in range(60):
        vy += 3200 / 60
        y += vy / 60
        if y >= -2:
            break
        if y >= -48:
            cel = 0 if vy < 0 else 4
        else:
            cel = 1 if vy < -320 else 3 if vy > 320 else 2
        counts[cel] += 1
    return [n * 1000 / 60 for n in counts]


def attack_durations(ids):
    # Use the renderer's own startup, active split and recovery mapping.
    js = """
        import { readFileSync } from 'node:fs';
        import { MOVES } from './game/src/roster.js';
        import { attackFrame } from './game/src/fightAtlas.js';
        const result = {};
        for (const id of process.argv.slice(1)) {
          const meta = JSON.parse(readFileSync(`game/public/img/duel/${id}.json`, 'utf8'));
          const rows = meta.directions.right;
          result[id] = {};
          for (const [move, timing] of Object.entries(MOVES)) {
            const {frames, ms} = rows[move];
            const durations = frames.map(() => 0);
            const total = timing.startup + timing.active + timing.recover;
            for (let tick = 0; tick < Math.round(total * 10000); tick++) {
              const i = attackFrame(frames.length, meta.strike[move], timing, tick / 10000, ms);
              durations[i] += 0.1;
            }
            result[id][move] = durations;
          }
          const [start] = meta.strike.sp, n = rows.sp.frames.length;
          result[id].sp = rows.sp.frames.map((_, i) => i < start ? 850 / start : 540 / (n - start));
        }
        console.log(JSON.stringify(result));
    """
    return json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e", js, *ids], cwd=ROOT, encoding="utf-8"
    ))


def durations(row, n, attacks):
    if row in ATTACKS:
        return attacks[row]
    if row == "jump":
        return jump_durations()
    if row == "hit":
        return [90, 150, 110, 100]  # Heavy hit at 450 ms of stun.
    fps = {"idle": 6, "run": 12, "wave": 8, "fail": 9}
    return [1000 / fps[row]] * n


def paint(image, floor=None):
    frame = Image.new("RGB", image.size, BG)
    if floor is not None:
        ImageDraw.Draw(frame).line((0, floor, frame.width, floor), fill=GUIDE)
    frame.paste(image, (0, 0), image)
    return frame


def gif(frames, ms, path, scale):
    rendered = [paint(frame).resize((frame.width * scale, frame.height * scale), Image.Resampling.NEAREST)
                for frame in frames]
    # Browsers play a 10 ms GIF delay at 100 ms. Use at least 20 ms per cel
    # and recover the difference on longer holds to keep the loop on time.
    delays = []
    elapsed = used = 0
    budget = max(20 * len(ms), 10 * round(sum(ms) / 10))
    for i, delay in enumerate(ms):
        elapsed += delay
        latest = budget - 20 * (len(ms) - i - 1)
        stop = max(used + 20, min(latest, 10 * round(elapsed / 10)))
        delays.append(stop - used)
        used = stop
    rendered[0].save(path, save_all=True, append_images=rendered[1:],
                     duration=delays, loop=0, disposal=2)


def review(id, out, attacks, scale):
    meta, atlas = load(id)
    width, height = meta["cell"]
    rows = meta["directions"]
    count = max(len(data["frames"]) for side in rows.values() for data in side.values())
    contact = Image.new("RGB", (count * width, 22 * (height + 18)), (25, 29, 41))
    draw = ImageDraw.Draw(contact)
    y = 0
    for facing, facing_rows in rows.items():
        folder = out / id / facing
        folder.mkdir(parents=True, exist_ok=True)
        for row, data in facing_rows.items():
            frames = [cell(atlas, frame, meta["cell"]) for frame in data["frames"]]
            ms = durations(row, len(frames), attacks)
            gif(frames, ms, folder / f"{row}.gif", scale)
            draw.text((4, y + 2), f"{id}  {facing}  {row}    " + " / ".join(f"{v:.0f}" for v in ms) + " ms",
                      fill="white")
            for i, frame in enumerate(frames):
                contact.paste(paint(frame, meta["pivot"][1]), (i * width, y + 18))
            y += height + 18
    contact.save(out / id / "contact.png")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("out", type=Path)
    parser.add_argument("fighters", nargs="*")
    parser.add_argument("--scale", type=int, default=1)
    args = parser.parse_args()
    ids = args.fighters or roster()
    timings = attack_durations(ids)
    for id in ids:
        review(id, args.out, timings[id], args.scale)
        print(id, flush=True)
