"""Generate cohesive 16-bit pixel-art portraits for ALL 30 characters directly from their NEW /img/duel/{id}.webp sheets.
Updates:
  - public/img/picker/{id}.webp  (480x640 RGBA, shoulders-up bust, nearest-neighbor)
  - public/img/faces/{id}.webp   (240x300 RGB, arcade HUD headshot on retro navy backdrop)
  - public/img/win/{id}.webp     (360x360 RGB, full-body wave/victory sprite on festive pixel starburst)
Also outputs a 30-character contact sheet at fireside/v5/portraits_contact.jpg for visual inspection.
"""
import json, math, os, random
from PIL import Image, ImageDraw
import numpy as np

GAME = "/workspace/projects/jb-polish-2p-2026-12-15/game"
DUEL = f"{GAME}/public/img/duel"
idx = json.load(open(f"{DUEL}/index.json"))
chars = sorted(idx["chars"])

# Pre-render a crisp 240x300 retro arcade HUD backdrop (pixel-stepped radial indigo glow)
def make_hud_bg(w=240, h=300):
    yy, xx = np.mgrid[0:h, 0:w]
    # Work at 1/4 res (60x75) then nearest-scale 4x for authentic chunky pixel backdrop
    sw, sh = w // 4, h // 4
    sy, sx = np.mgrid[0:sh, 0:sw]
    dist = np.hypot((sx - sw * 0.5) / (sw * 0.65), (sy - sh * 0.42) / (sh * 0.65))
    t = np.clip(dist, 0, 1)
    # Quantize to 6 clean bands
    tb = np.floor(t * 6) / 6.0
    c_in = np.array([58, 92, 168], float)
    c_out = np.array([18, 24, 54], float)
    rgb = (c_in * (1 - tb[..., None]) + c_out * tb[..., None]).astype(np.uint8)
    # Subtle pixel scanline every 2 art rows
    rgb[::2] = np.clip(rgb[::2].astype(int) - 6, 0, 255).astype(np.uint8)
    return Image.fromarray(rgb, "RGB").resize((w, h), Image.Resampling.NEAREST)

# Pre-render a crisp 360x360 festive 16-bit golden starburst + pixel confetti backdrop for /img/win/
def make_win_bg(w=360, h=360):
    sw, sh = w // 4, h // 4  # 90x90 art px
    sy, sx = np.mgrid[0:sh, 0:sw]
    ang = np.arctan2(sy - sh * 0.48, sx - sw * 0.5)
    ray = (np.floor((ang + math.pi) / (math.pi / 8)).astype(int) % 2) == 0
    rgb = np.zeros((sh, sw, 3), dtype=np.uint8)
    rgb[ray] = [255, 224, 118]
    rgb[~ray] = [245, 182, 58]
    im = Image.fromarray(rgb, "RGB")
    d = ImageDraw.Draw(im)
    rng = random.Random(2026)
    colors = [(224, 57, 62), (31, 107, 51), (59, 120, 231), (255, 255, 255), (255, 130, 60)]
    for _ in range(42):
        cx, cy = rng.randint(2, sw - 4), rng.randint(2, sh - 4)
        if 22 < cx < 68 and 18 < cy < 76:
            continue
        col = rng.choice(colors)
        d.rectangle([cx, cy, cx + rng.randint(1, 2), cy + rng.randint(1, 2)], fill=col)
    return im.resize((w, h), Image.Resampling.NEAREST)

HUD_BG = make_hud_bg()
WIN_BG = make_win_bg()

def get_frame(sheet, meta, row_name):
    rows = meta["directions"]["right"]
    row = rows.get(row_name) or rows["idle"]
    f = row["frames"][0]
    crop = sheet.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"]))
    # Trim exact transparent margins
    bbox = crop.getbbox()
    return crop.crop(bbox) if bbox else crop

def make_bust(sprite, tw, th, keep_frac=0.66, top_pad_frac=0.07, side_pad_frac=0.06):
    """Crop shoulders-up bust from pixel sprite and scale cleanly with NEAREST into (tw, th) bottom-aligned."""
    w, h = sprite.size
    # If very compact sprite (e.g. swaddled baby Aura), keep more of the height
    frac = 0.86 if (h / max(1, w) < 1.15) else keep_frac
    ch = max(1, int(round(h * frac)))
    bust = sprite.crop((0, 0, w, ch))
    # Find horizontal bounds of the head (top 55% of bust) to center the face cleanly
    head_band = bust.crop((0, 0, w, max(1, int(round(ch * 0.58)))))
    hb = head_band.getbbox()
    face_cx = (hb[0] + hb[2]) / 2.0 if hb else w / 2.0
    # Trim bust horizontally around its non-empty pixels
    bb = bust.getbbox()
    if bb:
        bust = bust.crop((bb[0], bb[1], bb[2], ch))
        face_cx -= bb[0]
    bw, bh = bust.size
    # Compute scale to fill height (leaving top_pad) and fit width (leaving side_pad)
    max_w = tw * (1.0 - 2 * side_pad_frac)
    max_h = th * (1.0 - top_pad_frac)
    scale = min(max_w / max(1, bw), max_h / max(1, bh))
    nw = max(1, int(round(bw * scale)))
    nh = max(1, int(round(bh * scale)))
    scaled = bust.resize((nw, nh), Image.Resampling.NEAREST)
    out = Image.new("RGBA", (tw, th), (0, 0, 0, 0))
    # Center by face_cx, clamped so bust stays inside canvas
    dx = int(round(tw / 2.0 - face_cx * scale))
    dx = max(0, min(tw - nw, dx))
    dy = th - nh  # flush at bottom so shoulders never float
    out.alpha_composite(scaled, (dx, dy))
    return out

tiles_preview = []
for cid in chars:
    meta = json.load(open(f"{DUEL}/{cid}.json"))
    sheet = Image.open(f"{DUEL}/{cid}.webp").convert("RGBA")
    idle = get_frame(sheet, meta, "idle")
    wave = get_frame(sheet, meta, "wave")

    # 1. /img/picker/{cid}.webp (480x640 RGBA)
    picker = make_bust(idle, 480, 640, keep_frac=0.66, top_pad_frac=0.06, side_pad_frac=0.05)
    picker.save(f"{GAME}/public/img/picker/{cid}.webp", lossless=True, method=6)

    # 2. /img/faces/{cid}.webp (240x300 RGB)
    face_bust = make_bust(idle, 240, 300, keep_frac=0.62, top_pad_frac=0.06, side_pad_frac=0.04)
    face_im = HUD_BG.copy().convert("RGBA")
    face_im.alpha_composite(face_bust)
    face_im.convert("RGB").save(f"{GAME}/public/img/faces/{cid}.webp", lossless=True, method=6)

    # 3. /img/win/{cid}.webp (360x360 RGB)
    ww, wh = wave.size
    sc = min(310 / max(1, ww), 310 / max(1, wh))
    nw, nh = max(1, int(round(ww * sc))), max(1, int(round(wh * sc)))
    wscaled = wave.resize((nw, nh), Image.Resampling.NEAREST)
    win_im = WIN_BG.copy().convert("RGBA")
    win_im.alpha_composite(wscaled, ((360 - nw) // 2, 352 - nh))
    win_im.convert("RGB").save(f"{GAME}/public/img/win/{cid}.webp", lossless=True, method=6)

    # Add thumbnail for contact sheet
    th_im = Image.new("RGB", (120, 160), (38, 48, 86))
    th_im.paste(picker.resize((120, 160), Image.Resampling.NEAREST), (0, 0), picker.resize((120, 160), Image.Resampling.NEAREST))
    ImageDraw.Draw(th_im).text((4, 146), cid.upper(), fill=(255, 255, 255))
    tiles_preview.append(th_im)

# Assemble 10x3 contact sheet
sheet_im = Image.new("RGB", (10 * 124 + 4, 3 * 164 + 4), (16, 20, 34))
for i, im in enumerate(tiles_preview):
    r, c = divmod(i, 10)
    sheet_im.paste(im, (4 + c * 124, 4 + r * 164))
sheet_im.save("/workspace/projects/jb-polish-2p-2026-12-15/fireside/v5/portraits_contact.jpg", quality=92)
print(f"Generated pixel portraits (picker/faces/win) for all {len(chars)} characters!")
