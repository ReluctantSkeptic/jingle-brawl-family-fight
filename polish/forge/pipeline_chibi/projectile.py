#!/usr/bin/env python3
"""Projectile sprite for a projectile special (Dec 5, FGDF-22; first user: Roman's laptop), in the chibi 2x-grid style.
gen:   one gpt-6-luna sheet (2x2 flight frames on magenta; refs: the chibi style kit + the fighter's own chibi guard for scale/palette)
build: key magenta -> split the 2x2 grid -> crop -> scale every frame by ONE factor so the median frame width is --w cell px
       -> SpriteGrid (same 2x grid as the fighter sheets) + dark outline -> strip <out>.webp (lossless) + <out>.json
       {version, cell [w,h], pivot [cx,cy], frames [{x,y,w,h}], fps}; drawn right-facing, mirrored for face -1, at the fighter draw scale.
usage (from polish/forge): py pipeline_chibi/projectile.py gen <id> <dir> "<object description>" | @<file with the description>
                           py pipeline_chibi/projectile.py build <dir> <out_prefix> [--w 52]"""
import json, shutil, subprocess, sys
from pathlib import Path
import numpy as np
from PIL import Image
from scipy import ndimage as ndi
P = Path(__file__).resolve().parent; FORGE = P.parent
sys.path.insert(0, str(P)); from sprite_grid import SpriteGrid
PROMPT = """Art direction for one game sprite sheet image: a projectile for a 2D pixel-art fighting game.
Request aspect 1:1. Do not state pixel sizes.
- Reference 1 (style_kit.png) shows the game's chibi pixel-art STYLE only: copy its pixel size, crisp hard pixel edges, dark 1-pixel outline and hard-edged shading.
- Reference 2 (own_guard.png) is the fighter who throws it, in the final style: match its pixel size and outline weight exactly.
Draw {n} frames in {rows} rows x {cols} columns (read left to right, top row first) of ONE object: {obj}.
It is flying through the air toward the RIGHT (thrown like a fireball / hadouken), seen in three-quarter side view so both halves read.
Frame 0: lid open about 110 degrees. Frame 1: lid flapped a little more closed (about 70 degrees). Frame 2: lid open about 110 degrees again, tilted slightly as it spins. Frame 3: lid opened wider (about 140 degrees). The flat keyboard deck with its key rows stays visible in EVERY frame; it is always clearly a laptop, never a phone, tablet or book.
In every frame add SHORT very pale blue / white pixel energy streaks trailing to the LEFT behind it (3-4 short horizontal streaks, light coloured, no dark outline on them), touching the object.
The same object, same size and same position in every cell; it fills about 60% of each cell's width, centred, with empty space around it.
Background: one flat pure magenta #FF00FF everywhere (no gradient, no shadow). No text, labels, grid lines, shadows or checkerboard."""
ROLL = """Art direction for one game sprite sheet image: a rolling projectile for a 2D pixel-art fighting game.
Request aspect 2:1. Do not state pixel sizes.
- Reference 1 (style_kit.png) shows the game's chibi pixel-art STYLE only: copy its pixel size, crisp hard pixel edges, dark 1-pixel outline and hard-edged shading.
- Reference 2 (own_guard.png) is the fighter who rolls it, in the final style: match its pixel size and outline weight exactly.
Draw 8 frames in 2 rows x 4 columns (read left to right, top row first) of ONE object: {obj}.
It ROLLS along the ground toward the RIGHT. View: a slight three-quarter angle, so the near cut end is an upright OVAL facing the viewer (pale tree rings, a dark centre, a crack) and the long bark-covered side stretches back diagonally behind it to the far end: the log is clearly a CYLINDER, about twice as long as it is tall, NOT a circle or a wheel.
It rolls: from frame to frame the log turns a further 45 degrees about its long axis, so the rings' crack, a bark knot and the bark grooves visibly rotate (frames 0-7 make one full turn, looping).
Frames 1 and 5: the log is a little higher (a small bounce). Frames 2, 3, 6, 7: two or three small wood chips and white snow puffs kicked up behind it at the bottom left.
The same log, same size and same position in every cell; it fills about 65% of each cell's width, centred low in the cell, with empty space around it.
Background: one flat pure magenta #FF00FF everywhere (no gradient, no shadow). No text, labels, grid lines, ground line, shadows or checkerboard."""
VINE = """Art direction for one game sprite sheet image: the reaching tip of a magic vine for a 2D pixel-art fighting game.
Request aspect 1:1. Do not state pixel sizes.
- Reference 1 (style_kit.png) shows the game's chibi pixel-art STYLE only: copy its pixel size, crisp hard pixel edges, dark 1-pixel outline and hard-edged shading.
- Reference 2 (own_guard.png) is the fighter who casts it, in the final style: match its pixel size and outline weight exactly.
Draw 4 frames in 2 rows x 2 columns (read left to right, top row first) of ONE object: {obj}.
It shoots LOW along the ground toward the RIGHT, seen from the side. The tendrils wiggle from frame to frame (frames 0-3 loop): frame 0 tendrils spread open, frame 1 curling in a little, frame 2 open again tilted slightly up, frame 3 curling the other way; the leaves flutter.
The same object, same size and same position in every cell; it fills about 60% of each cell's width, the stem entering from the LEFT edge at mid-height, with empty space above and below.
Background: one flat pure magenta #FF00FF everywhere (no gradient, no shadow). No text, labels, grid lines, ground line, shadows or checkerboard."""
BALL = """Art direction for one game sprite sheet image: a rolling ball projectile for a 2D pixel-art fighting game.
Request aspect 2:1. Do not state pixel sizes.
- Reference 1 (style_kit.png) shows the game's chibi pixel-art STYLE only: copy its pixel size, crisp hard pixel edges, dark 1-pixel outline and hard-edged shading.
- Reference 2 (own_guard.png) is the fighter who sends it, in the final style: match its pixel size and outline weight exactly.
Draw 8 frames in 2 rows x 4 columns (read left to right, top row first) of ONE object: {obj}.
It ROLLS along the ground toward the RIGHT, seen from the side: a perfect round ball, the same size in every frame.
It rolls: from frame to frame the ball turns a further 45 degrees clockwise, so its curved panels and dark panel seams visibly rotate (frames 0-7 make one full turn, looping). Keep one small highlight at its top left in every frame (the light does not rotate).
Frames 2, 3, 6, 7: two or three small white snow puffs kicked up behind it at the bottom left.
It fills about 60% of each cell's width, centred low in the cell, with empty space around it.
Background: one flat pure magenta #FF00FF everywhere (no gradient, no shadow). No text, labels, grid lines, ground line, shadows or checkerboard."""
MAT = """Art direction for one game sprite sheet image: the rolling front of an unrolling yoga mat, for a 2D pixel-art fighting game.
Request aspect 2:1. Do not state pixel sizes.
- Reference 1 (style_kit.png) shows the game's chibi pixel-art STYLE only: copy its pixel size, crisp hard pixel edges, dark 1-pixel outline and hard-edged shading.
- Reference 2 (own_guard.png) is the fighter who rolls it, in the final style: match its pixel size and outline weight exactly.
Draw 8 frames in 2 rows x 4 columns (read left to right, top row first) of ONE object: {obj}.
Seen exactly from the side, END-ON: the roll is a ROUND disc showing the SPIRAL of the rolled-up foam mat (three or four turns of the spiral, the mat's thickness visible as light and dark bands), the same size in every frame. It ROLLS along the ground toward the RIGHT.
It rolls: from frame to frame the spiral turns a further 45 degrees clockwise, so the loose outer end of the mat and the spiral visibly rotate (frames 0-7 make one full turn, looping). Keep one small highlight at its top left in every frame (the light does not rotate).
Frames 2, 3, 6, 7: two or three small white snow puffs kicked up at the bottom left.
It fills about 55% of each cell's width, centred low in the cell, with empty space around it. Draw ONLY the round roll: no flat mat, no tail, no strap.
Background: one flat pure magenta #FF00FF everywhere (no gradient, no shadow). No text, labels, grid lines, ground line, shadows or checkerboard."""
BUBBLE = """Art direction for one game sprite sheet image: a paint-bubble projectile for a 2D pixel-art fighting game.
Request aspect 1:1. Do not state pixel sizes.
- Reference 1 (style_kit.png) shows the game's chibi pixel-art STYLE only: copy its pixel size, crisp hard pixel edges, dark 1-pixel outline and hard-edged shading.
- Reference 2 (own_guard.png) is the fighter who flicks it, in the final style: match its pixel size and outline weight exactly.
Draw 4 frames in 2 rows x 2 columns (read left to right, top row first) of ONE object: {obj}.
It flies LOW through the air toward the RIGHT, seen from the side, wobbling like a big water balloon. Frame 0: round. Frame 1: squashed a little wider and flatter. Frame 2: round again, the swirl of colours turned a bit. Frame 3: stretched a little taller and narrower.
In every frame: one big white shine highlight at its top left, and two or three small paint droplets of its colours trailing to the LEFT behind it.
The same object, about the same size and same position in every cell; it fills about 55% of each cell's width, centred, with empty space around it.
Background: one flat pure magenta #FF00FF everywhere (no gradient, no shadow). No text, labels, grid lines, ground line, shadows or checkerboard."""
CRITTER = """Art direction for one game sprite sheet image: a small walking creature for a 2D pixel-art fighting game.
Request aspect 2:1. Do not state pixel sizes.
- Reference 1 (style_kit.png) shows the game's chibi pixel-art STYLE only: copy its pixel size, crisp hard pixel edges, dark 1-pixel outline and hard-edged shading.
- Reference 2 (own_guard.png) is the fighter who builds it, in the final style: match its pixel size and outline weight exactly.
Draw 8 frames in 2 rows x 4 columns (read left to right, top row first) of ONE creature: {obj}.
It is seen from the side, facing and walking toward the RIGHT, standing on the bottom of the cell. The same creature, same size and same position in every cell; it fills about 45% of each cell's width and about 80% of its height.
Frames 0-3: a waddling walk cycle (frame 0 the front feet forward, frame 1 the body bobbing up, frame 2 the back feet forward, frame 3 the body bobbing up again), its fuse spark flickering.
Frames 4-7: about to explode: it stops and puffs up a little (a little wider), the fuse spark big and bright; frames 5 and 7 flash almost all WHITE (the whole creature pale white with only the outline and face dark), frames 4 and 6 in its normal colours, the same dark creeper-style face as the walk (not a cartoon grin).
Background: one flat pure magenta #FF00FF everywhere (no gradient, no shadow). No text, labels, grid lines, ground line, shadows or checkerboard."""
MIC = """Art direction for one game sprite sheet image: a flying stage microphone on its cord, for a 2D pixel-art fighting game.
Request aspect 1:1. Do not state pixel sizes.
- Reference 1 (style_kit.png) shows the game's chibi pixel-art STYLE only: copy its pixel size, crisp hard pixel edges, dark 1-pixel outline and hard-edged shading.
- Reference 2 (own_guard.png) is the fighter who throws it, in the final style: match its pixel size and outline weight exactly.
Draw 4 frames in 2 rows x 2 columns (read left to right, top row first) of ONE object: {obj}.
It flies LOW toward the RIGHT, seen from the side, head first: the round mesh ball head in FRONT (on the right), the black handle behind it, and a short piece of its black cord coming out of the handle's end and leaving the cell at the LEFT edge at mid-height.
It wobbles a little from frame to frame (frames 0-3 loop): frame 0 level, frame 1 tilted slightly up, frame 2 level, frame 3 tilted slightly down; a tiny white shine on the mesh head in every frame.
The same object, same size and same position in every cell; it fills about 60% of each cell's width, with empty space above and below.
Background: one flat pure magenta #FF00FF everywhere (no gradient, no shadow). No text, labels, grid lines, ground line, shadows or checkerboard."""
POT = """Art direction for one game sprite sheet image: a giant soup pot for a 2D pixel-art fighting game.
Request aspect 1:1. Do not state pixel sizes.
- Reference 1 (style_kit.png) shows the game's chibi pixel-art STYLE only: copy its pixel size, crisp hard pixel edges, dark 1-pixel outline and hard-edged shading.
- Reference 2 (own_guard.png) is the fighter who summons it, in the final style: match its pixel size and outline weight exactly.
Draw 4 frames in 2 rows x 2 columns (read left to right, top row first) of ONE object: {obj}.
Seen from the side at a slight three-quarter angle from above, so the round rim and the red soup inside it read. Frame 0: standing upright, full to the brim, steam curling up. Frame 1: tilting about 25 degrees to the LEFT, the red soup sloshing up to the left rim. Frame 2: tipped about 60 degrees to the LEFT, a thick stream of red soup pouring out over the left rim. Frame 3: lying on its side, the opening facing LEFT, the last red soup spilling out of it onto the ground at the left.
The same pot, same size in every cell; it fills about 70% of each cell's height, standing on the bottom of the cell, with empty space around it.
Background: one flat pure magenta #FF00FF everywhere (no gradient, no shadow). No text, labels, grid lines, ground line, shadows or checkerboard."""
WAVE = """Art direction for one game sprite sheet image: a low crawling wave of soup for a 2D pixel-art fighting game.
Request aspect 2:1. Do not state pixel sizes.
- Reference 1 (style_kit.png) shows the game's chibi pixel-art STYLE only: copy its pixel size, crisp hard pixel edges, dark 1-pixel outline and hard-edged shading.
- Reference 2 (own_guard.png) is the fighter who sends it, in the final style: match its pixel size and outline weight exactly.
Draw 4 frames in 2 rows x 2 columns (read left to right, top row first) of ONE object: {obj}.
Seen from the side: a LOW, long puddle-wave flowing along the ground toward the RIGHT, about three times as long as it is tall, its rounded front curling forward on the RIGHT like a small breaking wave, its thin tail trailing off at the LEFT. It ripples from frame to frame (frames 0-3 loop): the curl rises and falls, the chunks bob, little round droplets splash up at the front.
The same wave, same size and same position in every cell; it fills about 85% of each cell's width, flat along the bottom of the cell, with empty space above it.
Background: one flat pure magenta #FF00FF everywhere (no gradient, no shadow). No text, labels, grid lines, ground line, shadows or checkerboard."""
def gen(i, d, obj, kind="fly"):
    d = Path(d); d.mkdir(parents=True, exist_ok=True); shutil.copy(P / "kit/style_kit.png", d / "style_kit.png")
    g = Image.open(Path(sys.argv[sys.argv.index("--guard") + 1]) if "--guard" in sys.argv else Path("_pipeline_chibi_runs/redo") / i / "anchor_guard.png").convert("RGBA"); g = g.crop(g.getbbox()); g = g.resize((g.width * 4, g.height * 4), Image.NEAREST)
    bg = Image.new("RGB", g.size, (255, 0, 255)); bg.paste(g, (0, 0), g); bg.save(d / "own_guard.png")
    (d / "prompt.txt").write_text((ROLL if kind == "roll" else BALL if kind == "ball" else MAT if kind == "mat" else BUBBLE if kind == "bubble" else CRITTER if kind == "critter" else MIC if kind == "mic" else POT if kind == "pot" else WAVE if kind == "wave" else VINE if kind == "vine" else PROMPT).format(obj=obj, n=4, rows=2, cols=2), encoding="utf-8")
    subprocess.run([sys.executable, str(FORGE / "luna_still.py"), str(d), str(d / "prompt.txt"), str(d / "style_kit.png"), str(d / "own_guard.png")], cwd=FORGE)
    print("ok" if (d / "sheet_raw.png").exists() else "FAILED")
def key(im):
    a = np.asarray(im.convert("RGB")).astype(int); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mag = (r > 150) & (b > 150) & (g < 120) & (np.abs(r - b) < 90)
    al = ~ndi.binary_opening(mag, iterations=1) & ~mag; out = np.dstack([a.astype(np.uint8), (al * 255).astype(np.uint8)]); return Image.fromarray(out, "RGBA")
def key_tight(im):
    a = np.asarray(im.convert("RGB")).astype(int); d = np.sqrt(((a - [255, 0, 255]) ** 2).sum(-1))
    soft = d < 130; lab, _ = ndi.label(soft); bg = soft & np.isin(lab, np.unique(lab[d < 45]))   # magenta-ish only where it is the background itself
    return Image.fromarray(np.dstack([a.astype(np.uint8), ((~bg) * 255).astype(np.uint8)]), "RGBA")
def outline(n, dark, cells=0):
    al = n[..., 3] > 0; edge = al & ~ndi.binary_erosion(al, structure=np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]], bool), border_value=0)
    L = 0.299 * n[..., 0] + 0.587 * n[..., 1] + 0.114 * n[..., 2]; r, b = n[..., 0].astype(int), n[..., 2].astype(int)
    glow = (L > 170) & (b >= r + 12)   # pale-blue energy streaks stay light (no dark outline)
    if cells:   # ...and any light pixel trailing behind (left of) the object body in its cell
        cw = n.shape[1] // cells; cols = np.arange(n.shape[1])[None, :].repeat(n.shape[0], 0)
        for k in range(cells):
            sl = (slice(None), slice(k * cw, (k + 1) * cw)); body = (n[sl][..., 3] > 0) & (L[sl] <= 150)
            lab, m = ndi.label(ndi.binary_dilation(body, iterations=1))
            if not m: continue
            big = 1 + int(np.argmax(ndi.sum(body, lab, range(1, m + 1)))); x0 = np.nonzero((lab == big).any(0))[0].min()
            glow[sl] |= (L[sl] > 150) & (cols[sl] - k * cw < x0 + 1)
    n = n.copy(); n[edge & (L > 95) & ~glow, :3] = dark; return n
def build(d, out, W=52, RC=(2, 2), flip=(), minfrac=0.02):   # flip: cells to mirror (keep e.g. a log's cut end on one side); minfrac: drop smaller bits
    im = (key_tight if "--tight" in sys.argv else key)(Image.open(Path(d) / "sheet_raw.png")); w, h = im.size; fr = []
    for r in range(RC[0]):
        for c in range(RC[1]):
            cell = im.crop((c * w // RC[1], r * h // RC[0], (c + 1) * w // RC[1], (r + 1) * h // RC[0])); a = np.asarray(cell)[..., 3] > 0
            lab, n = ndi.label(a); sizes = ndi.sum(a, lab, range(1, n + 1)); keep = np.isin(lab, [k + 1 for k, s in enumerate(sizes) if s > minfrac * sizes.max()])
            t = np.asarray(cell).copy(); t[~keep, 3] = 0; cell = Image.fromarray(t); cell = cell.crop(cell.getbbox())
            fr.append(cell.transpose(Image.FLIP_LEFT_RIGHT) if len(fr) in flip else cell)
    s = W / float(np.median([f.width for f in fr])); fr = [f.resize((max(2, round(f.width * s)), max(2, round(f.height * s))), Image.LANCZOS) for f in fr]
    cw = (max(f.width for f in fr) + 7) // 4 * 4; ch = (max(f.height for f in fr) + 7) // 4 * 4
    cells = []
    for f in fr:
        t = np.asarray(f).copy(); t[..., 3] = np.where(t[..., 3] >= 128, 255, 0); f = Image.fromarray(t)
        c = Image.new("RGBA", (cw, ch)); c.paste(f, ((cw - f.width) // 2 // 2 * 2, (ch - f.height) // 2 // 2 * 2), f); cells.append(c)
    mont = Image.new("RGBA", (cw * len(cells), ch))
    for k, c in enumerate(cells): mont.paste(c, (cw * k, 0))
    grid = SpriteGrid(mont); g = np.array(grid.apply(mont)); op = g[..., 3] > 0; px = g[op][:, :3].astype(int)
    dark = tuple(px[np.argmin(0.299 * px[:, 0] + 0.587 * px[:, 1] + 0.114 * px[:, 2])])
    n = g[0::2, 0::2]; n = outline(n, dark, len(cells)); g = n.repeat(2, 0).repeat(2, 1)
    Image.fromarray(g).save(str(out) + ".webp", "WEBP", lossless=True, method=6)
    meta = {"version": 1, "cell": [cw, ch], "pivot": [cw // 2, ch // 2], "frames": [{"x": cw * k, "y": 0, "w": cw, "h": ch} for k in range(len(cells))], "fps": 12,
            "_doc": "projectile strip (pipeline_chibi/projectile.py): right-facing; drawn at the thrower's fighter draw scale, mirrored for face -1"}
    Path(str(out) + ".json").write_text(json.dumps(meta), encoding="utf-8"); print(json.dumps({"cell": [cw, ch], "scale": round(s, 4), "frames": len(cells)}))
if __name__ == "__main__":
    a = sys.argv
    if a[1] == "gen":   # object text: the rest of argv joined, or a text file (@path) -- PowerShell splits quoted args
        kind = "roll" if "--roll" in a else "ball" if "--ball" in a else "mat" if "--mat" in a else "bubble" if "--bubble" in a else "critter" if "--critter" in a else "mic" if "--mic" in a else "pot" if "--pot" in a else "wave" if "--wave" in a else "vine" if "--vine" in a else "fly"; rest = [x for k, x in enumerate(a[4:], 4) if x not in ("--roll", "--vine", "--ball", "--mat", "--bubble", "--critter", "--mic", "--pot", "--wave", "--guard") and a[k - 1] != "--guard"]   # --roll: 8-frame 2x4 rolling object (ROLL prompt)
        obj = " ".join(rest); obj = Path(obj[1:]).read_text(encoding="utf-8-sig").strip() if obj.startswith("@") else obj
        gen(a[2], a[3], obj, kind)
    else: build(a[2], a[3], int(a[a.index("--w") + 1]) if "--w" in a else 52, tuple(map(int, a[a.index("--grid") + 1].split("x"))) if "--grid" in a else (2, 2),
               tuple(map(int, a[a.index("--flip") + 1].split(","))) if "--flip" in a else (), float(a[a.index("--minfrac") + 1]) if "--minfrac" in a else 0.02)