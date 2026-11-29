#!/usr/bin/env python3
"""review.py: contact sheet (with floor/centre guides + per-frame bbox), per-move GIFs at game timing, combo GIF, jitter metrics."""
import sys, json, argparse
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFont
BG = (52, 58, 84)
def load_moves(out, manifest):
    man = json.load(open(manifest)); res = {}
    for mv, d in man['moves'].items():
        fr = sorted((Path(out) / 'frames' / mv).glob('*.png'))
        res[mv] = ([Image.open(f).convert('RGBA') for f in fr], [f.get('ms', 100) for f in d['frames']])
    return res
def on_bg(im, scale=1, guides=False, bg=BG):
    c = Image.new('RGBA', im.size, bg + (255,)); c.alpha_composite(im)
    c = c.resize((im.width * scale, im.height * scale), Image.NEAREST)
    if guides:
        d = ImageDraw.Draw(c); d.line([(0, 203 * scale), (c.width, 203 * scale)], fill=(255, 80, 80, 255), width=1)
        d.line([(c.width // 2, 0), (c.width // 2, c.height)], fill=(80, 255, 120, 90), width=1)
        a = np.array(im)[..., 3] > 0
        ys, xs = np.where(a)
        if len(xs): d.rectangle([xs.min() * scale, ys.min() * scale, (xs.max() + 1) * scale - 1, (ys.max() + 1) * scale - 1], outline=(255, 220, 0, 160))
    return c.convert('RGB')
def contact(moves, path, scale=2, guides=True):
    rows = []
    font = ImageFont.load_default()
    for mv, (frames, ms) in moves.items():
        w = frames[0].width * scale; h = frames[0].height * scale
        row = Image.new('RGB', (w * len(frames) + 4 * (len(frames) - 1), h + 14), (20, 20, 28))
        ImageDraw.Draw(row).text((2, 1), f'{mv}  {len(frames)}f  ' + '/'.join(map(str, ms)) + 'ms  total ' + str(sum(ms)) + 'ms', fill=(255, 255, 255), font=font)
        for i, f in enumerate(frames): row.paste(on_bg(f, scale, guides), (i * (w + 4), 14))
        rows.append(row)
    W = max(r.width for r in rows); sheet = Image.new('RGB', (W, sum(r.height + 4 for r in rows)), (10, 10, 14)); y = 0
    for r in rows: sheet.paste(r, (0, y)); y += r.height + 4
    sheet.save(path)
def gif(frames, ms, path, scale=3, bg=BG, loop=True):
    fs = [on_bg(f, scale, False, bg) for f in frames]
    fs[0].save(path, save_all=True, append_images=fs[1:], duration=ms, loop=0 if loop else 1, disposal=2)
def metrics(moves):
    out = {}
    for mv, (frames, ms) in moves.items():
        rows = []
        for f in frames:
            a = np.array(f)[..., 3] > 0; ys, xs = np.where(a)
            rows.append(dict(x0=int(xs.min()), x1=int(xs.max()), y0=int(ys.min()), y1=int(ys.max()), area=int(a.sum())))
        out[mv] = rows
    return out
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--out'); ap.add_argument('--manifest'); a = ap.parse_args()
    moves = load_moves(a.out, a.manifest); o = Path(a.out)
    contact(moves, o / 'contact-sheet.png'); (o / 'gifs').mkdir(exist_ok=True)
    allf, allms = [], []
    for mv, (fr, ms) in moves.items():
        gif(fr, ms, o / 'gifs' / f'{mv}.gif'); allf += fr + [fr[-1]]; allms += ms + [200]
    gif(allf, allms, o / 'gifs' / 'combo.gif', loop=True)
    json.dump(metrics(moves), open(o / 'metrics.json', 'w'))
