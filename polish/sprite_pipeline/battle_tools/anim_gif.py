#!/usr/bin/env python3
"""anim_gif.py <fighter_dir> -> preview/moves.gif : idle, run, jump, lp, hp, lk, hk, hit, wave, fail played at game timings."""
import sys, os
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from moves import ROWS, MS
fd = sys.argv[1]; out = []; dur = []
for row in ('idle', 'run', 'jump', 'lp', 'hp', 'lk', 'hk', 'hit', 'wave', 'fail'):
    ms = MS[row] or [110] * len(ROWS[row])
    for (st, i), m in zip(ROWS[row], ms):
        bg = Image.new('RGBA', (256, 208), (52, 58, 82, 255)); d = ImageDraw.Draw(bg)
        d.line([0, 203, 256, 203], fill=(120, 200, 120, 255)); d.text((6, 4), row, fill=(255, 255, 255, 255))
        bg.alpha_composite(Image.open(os.path.join(fd, 'frames', f'{st}_{i}.png')))
        out.append(bg.convert('RGB').resize((384, 312), Image.NEAREST)); dur.append(max(m * 2, 60))  # 2x slow-mo for strikes
p = os.path.join(fd, 'preview', 'moves.gif'); out[0].save(p, save_all=True, append_images=out[1:], duration=dur, loop=0); print(p, len(out))
