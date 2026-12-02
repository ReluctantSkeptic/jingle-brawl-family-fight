#!/usr/bin/env python3
"""contact.py <fighter_dir> -> preview/contact.png : every duel row (right-facing) laid out from frames/, on a checker floor line."""
import sys, os
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from moves import ROWS
fd = sys.argv[1]; W, H = 256, 208
cols = max(len(v) for v in ROWS.values())
sheet = Image.new('RGBA', (90 + cols * W, len(ROWS) * H), (40, 44, 60, 255)); d = ImageDraw.Draw(sheet)
for r, (row, fr) in enumerate(ROWS.items()):
    d.text((8, r * H + 90), row, fill=(255, 255, 255, 255))
    for c, (st, i) in enumerate(fr):
        x, y = 90 + c * W, r * H
        d.rectangle([x, y, x + W - 1, y + H - 1], outline=(70, 76, 96, 255)); d.line([x, y + 203, x + W, y + 203], fill=(120, 200, 120, 255))
        im = Image.open(os.path.join(fd, 'frames', f'{st}_{i}.png')); sheet.alpha_composite(im, (x, y))
os.makedirs(os.path.join(fd, 'preview'), exist_ok=True)
sheet.convert('RGB').save(os.path.join(fd, 'preview', 'contact.png')); print(os.path.join(fd, 'preview', 'contact.png'), sheet.size)
