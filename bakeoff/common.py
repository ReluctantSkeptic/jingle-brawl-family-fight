"""Shared helpers for the Jingle Brawl sprite bake-off (one row, one fighter)."""
import json, statistics as st
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageOps

PX, PY = 128, 203
HERE = Path(__file__).resolve().parent


def sheet(prefix):
    m = json.loads(Path(prefix + ".json").read_text()); a = Image.open(prefix + ".webp").convert("RGBA")
    return m, a


def cel(m, a, row, i, d="right"):
    f = m["directions"][d][row]["frames"][i]
    c = Image.new("RGBA", (256, 208)); c.paste(a.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (f["ox"], f["oy"]))
    return c


def ref_board(cels, out, zoom=4):
    """Own frames side by side, nearest x4, on flat cyan (the hatch-pet reference convention)."""
    crops = [c.crop(c.getbbox()) for c in cels]
    W = sum(c.width for c in crops) * zoom + 40 * (len(crops) + 1); H = max(c.height for c in crops) * zoom + 80
    b = Image.new("RGB", (W, H), (0, 255, 255)); x = 40
    for c in crops:
        z = c.resize((c.width * zoom, c.height * zoom), Image.NEAREST); b.paste(z, (x, H - 40 - z.height), z); x += z.width + 40
    b.save(out)


def run_stats(m, a):
    """Reference size: median figure height and the torso centre x of the right-facing run row."""
    hs, cx = [], []
    for i in range(len(m["directions"]["right"]["run"]["frames"])):
        al = np.asarray(cel(m, a, "run", i))[..., 3] >= 128
        ys, xs = np.where(al); hs.append(ys.max() - ys.min() + 1); cx.append(xs.mean())
    return st.median(hs), st.median(cx)


def key_cyan(img, thr=90):
    """Border-sampled chroma key with enclosed-pocket cleanup; returns RGBA with binary alpha."""
    from scipy import ndimage as ndi
    rgb = np.asarray(img.convert("RGB")).astype(float)
    border = np.concatenate([rgb[:4].reshape(-1, 3), rgb[-4:].reshape(-1, 3), rgb[:, :4].reshape(-1, 3), rgb[:, -4:].reshape(-1, 3)])
    bg = np.median(border, 0); d = np.sqrt(((rgb - bg) ** 2).sum(-1))
    lab, _ = ndi.label(d <= thr); edge = np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]])
    bgm = np.isin(lab, edge[edge > 0])
    lab2, n2 = ndi.label((d <= thr * 0.6) & ~bgm)
    if n2:
        sz = ndi.sum(np.ones_like(d), lab2, range(1, n2 + 1)); bgm |= np.isin(lab2, 1 + np.flatnonzero(sz >= 30))
    fg = ~bgm
    out = np.zeros((*fg.shape, 4), np.uint8); out[..., :3] = rgb.astype(np.uint8); out[..., 3] = fg * 255
    # despill: pull cyan-tinted edge pixels toward neutral
    e = fg & ~ndi.binary_erosion(fg)
    px = out[e, :3].astype(int); g = np.minimum(px[:, 1], px[:, 2]); px[:, 1] = np.minimum(px[:, 1], np.maximum(px[:, 0], g - 40)); px[:, 2] = np.minimum(px[:, 2], np.maximum(px[:, 0], g - 40))
    out[e, :3] = np.clip(px, 0, 255)
    return Image.fromarray(out, "RGBA")


def components(rgba, min_area=2000):
    """Split a keyed strip into whole-figure crops, left to right (each crop keeps only its own figure)."""
    from scipy import ndimage as ndi
    arr = np.asarray(rgba); al = arr[..., 3] > 0
    lab, n = ndi.label(ndi.binary_dilation(al, iterations=4))
    out = []
    for k, sl in enumerate(ndi.find_objects(lab), 1):
        m = (lab[sl] == k) & al[sl]
        if m.sum() < min_area: continue
        c = arr[sl].copy(); c[~m] = 0
        out.append((sl[1].start, Image.fromarray(c, "RGBA")))
    return [c for _, c in sorted(out, key=lambda t: t[0])]


def fit_cell(fig, target_h, cx, scale=None):
    """Scale a keyed figure (premultiplied Lanczos, binary alpha) so its height = target_h (or a given
    shared scale), feet on y=203, horizontally centred on the run row's torso x. Returns (cell, scale)."""
    fig = fig.crop(fig.getbbox())
    s = scale or target_h / fig.height
    w, h = max(1, round(fig.width * s)), max(1, round(fig.height * s))
    a = np.asarray(fig).astype(np.float32) / 255
    pm = np.dstack([a[..., :3] * a[..., 3:4], a[..., 3:4]])
    ch = [np.asarray(Image.fromarray(pm[..., k]).resize((w, h), Image.LANCZOS)) for k in range(4)]
    o = np.stack(ch, -1); al = np.clip(o[..., 3], 0, 1); rgb = np.clip(o[..., :3] / np.maximum(al[..., None], 1e-4), 0, 1)
    t = np.zeros((h, w, 4), np.uint8); t[..., :3] = np.rint(rgb * 255); t[..., 3] = (al >= 0.5) * 255
    t = Image.fromarray(t, "RGBA"); bb = t.getbbox(); t = t.crop(bb)
    c = Image.new("RGBA", (256, 208))
    c.paste(t, (round(cx - t.width / 2), 204 - t.height), t)
    return c, s


def review(cells, ref_cels, name, outdir, ms=150):
    outdir = Path(outdir); outdir.mkdir(parents=True, exist_ok=True)
    n = len(cells)
    # frame strip at 1x cell + in-game x1.25 and x2.5 contact with run frames for scale
    for z, tag in ((1.25, "ingame"), (2.5, "2x")):
        cw = int(256 * z); ch = int(208 * z)
        row = Image.new("RGB", (cw * (n + len(ref_cels)) + 20, ch + 50), (52, 56, 68)); d = ImageDraw.Draw(row)
        for k, c in enumerate(list(cells) + list(ref_cels)):
            cc = c.resize((cw, ch), Image.NEAREST); x = 10 + k * cw; row.paste(cc, (x, 30), cc)
            d.text((x + 6, 8), (f"{name} idle {k}" if k < n else f"ref run {k - n}"), fill="white")
        d.line((0, 30 + int(203 * z), row.width, 30 + int(203 * z)), fill=(255, 90, 90), width=1)
        row.save(outdir / f"strip_{tag}.png")
    frames = []
    for c in cells:
        bgc = Image.new("RGBA", (256, 208), (60, 64, 80, 255)); bgc.alpha_composite(c)
        frames.append(bgc.resize((640, 520), Image.NEAREST).convert("P", palette=Image.ADAPTIVE))
    frames[0].save(outdir / "loop_2x.gif", save_all=True, append_images=frames[1:], duration=ms, loop=0, disposal=2)
    # cell strip (game format) right + mirrored left
    st_ = Image.new("RGBA", (256 * n, 416))
    for k, c in enumerate(cells):
        st_.paste(c, (256 * k, 0)); st_.paste(ImageOps.mirror(c), (256 * k, 208))
    st_.save(outdir / "row_cells_right_left.png")
