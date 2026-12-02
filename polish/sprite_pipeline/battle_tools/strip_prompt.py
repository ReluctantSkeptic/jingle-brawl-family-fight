#!/usr/bin/env python3
"""strip_prompt.py <fighter_dir> <strip>  -> writes <fighter_dir>/prompts/<strip>.txt
fighter.json in <fighter_dir>: {"name": "Yuriy", "who": "adult man with a short brown beard", "outfit": "..."}"""
import sys, json, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from moves import STRIPS, GUARD
fd, strip = sys.argv[1], sys.argv[2]
f = json.load(open(os.path.join(fd, 'fighter.json')))
poses = [GUARD] + STRIPS[strip]
n = len(poses)
lines = "\n".join(f"- Frame {i+1}: {p}." for i, p in enumerate(poses))
txt = f"""Create a single horizontal sprite strip of exactly {n} animation frames for the fighting-game character {f['name']}, {f['who']}.

Identity lock: the FIRST attached image is the approved in-game sprite of {f['name']}; the second is {f['name']}'s own portrait. Draw exactly this same chibi character in every frame: same face, big readable eyes with white sclera and dark iris, same hairstyle and hair colour, skin tone, outfit ({f['outfit']}), colours and proportions (head about half of the total height). Do not redesign the character; only the pose changes.

Style contract: Codex digital pet sprite style: pixel-art-adjacent low-resolution mascot sprite, compact chibi proportions, chunky whole-body silhouette, thick dark 1-2 px outline, visible stepped/pixel edges, limited palette, flat cel shading with at most one small highlight and one shadow step, simple readable face, tiny limbs, and no detail that disappears at 192x208. Avoid polished illustration, painterly rendering, anime key art, 3D render, glossy lighting, soft gradients and anti-aliased high-detail edges.

Facing: classic 2D fighting game side view, the character faces and attacks toward the RIGHT side of the image in every frame.

Frames, left to right, each centred in its own equal-width slot, all standing on the same invisible floor line, all drawn at the same scale:
{lines}

Layout: exactly {n} complete full-body poses in one row, evenly spread across the full width, generous empty space around each pose, no pose touching or overlapping another or the image edge.
Background: perfectly flat pure cyan #00FFFF across the whole image. Do not use cyan or colours close to it in the character.
No text, labels, numbers, grid lines, borders, shadows, floor, speed lines, motion trails, sparks, energy effects, props or scenery."""
os.makedirs(os.path.join(fd, 'prompts'), exist_ok=True)
open(os.path.join(fd, 'prompts', f'{strip}.txt'), 'w').write(txt)
print(os.path.join(fd, 'prompts', f'{strip}.txt'))
