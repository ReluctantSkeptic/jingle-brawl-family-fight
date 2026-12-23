"""Shared pixel-art sampling for the fighting roster (not the smooth 3-D portraits).

A logical 256x208 cell displays 128x104 actual pixels. All poses keep a fixed
world-space pixel phase and one learned palette per fighter. Never apply a
nearest resize to a tightly trimmed pose: its origin moves as the fighter turns.
"""
import numpy as np
from PIL import Image

STEP = 2
PALETTE_SIZE = 64


def _learn_palette(image, limit):
    # Train on the visible costume only. A color in empty atlas space must not
    # get a vote, and the fixed palette prevents frame-by-frame palette shimmer.
    a = np.asarray(image.convert("RGBA"))
    colors = a[:, :, :3][a[:, :, 3] >= 128]
    if not len(colors):
        raise ValueError("Cannot fit a sprite palette to an empty image")
    sample = colors[::max(1, (len(colors) + 199999) // 200000)]
    # Equalize near-duplicate source values very lightly for palette allocation.
    # Reserve up to eight slots for rare costume / effect accents separated from
    # the base colors. A small red stripe should survive a mostly brown coat.
    bins = sample.astype(np.int32) >> 3
    codes = bins[:, 0] * 1024 + bins[:, 1] * 32 + bins[:, 2]
    _, idx, counts = np.unique(codes, return_index=True, return_counts=True)
    if len(idx) <= limit:
        # Especially useful for directly drawn toy costumes: preserve actual ink.
        exact = np.unique(sample, axis=0)
        if len(exact) <= limit:
            return exact
    train = Image.fromarray(sample.reshape((-1, 1, 3)))
    base_n = max(1, limit - min(limit // 8, 8))
    q = train.quantize(colors=base_n, method=Image.Quantize.MEDIANCUT,
                       dither=Image.Dither.NONE)
    # PIL can return fewer entries than requested for low-color art.
    base = np.array(q.getpalette(), dtype=np.uint8).reshape(-1, 3)
    used = np.unique(np.asarray(q))
    pal = np.unique(base[used], axis=0).tolist()
    # Only repeatable colors, not one damaged texel. Iterate in a deterministic
    # bin order to ensure a reproducible palette across CPUs and build workers.
    candidates = sample[idx[counts >= max(2, round(len(sample) * .00005))]].astype(float)
    if len(candidates):
        def dist(c):
            return np.sum((candidates - c) ** 2 * [2., 3., 2.], axis=1)
        error = np.min(np.stack([dist(c) for c in pal]), axis=0)
        while len(pal) < limit and error.max() > 0:
            c = candidates[np.argmax(error)]
            pal.append(c.astype(int).tolist())
            error = np.minimum(error, dist(c))
    return np.asarray(pal, dtype=np.uint8)


# Only the measured high-texture tail uses these palette ceilings. One fixed
# palette per fighter keeps their colors stable across directions and moves.
STYLE_PALETTE_LIMITS = {
    "ally_b": 48, "esther": 52, "gracy": 48, "harper": 48,
    "remi": 46, "shiloh": 46,
}


def sprite_grid_for_fighter(samples, fighter):
    return SpriteGrid(samples, limit=STYLE_PALETTE_LIMITS.get(fighter, PALETTE_SIZE))


def settle_sprite_detail(cell, fighter):
    """Merge similar one-pixel transitions, only deep inside the painted cels."""
    if fighter not in STYLE_PALETTE_LIMITS:
        return cell
    pixels = np.array(cell)[::STEP, ::STEP].copy()
    ink = pixels[..., 3] > 0
    rgb = pixels[..., :3].astype(np.int16)
    pad = np.pad(rgb, ((1,1),(1,1),(0,0)), mode="edge")
    neighbors = np.stack([pad[1:-1,:-2], pad[1:-1,2:], pad[:-2,1:-1], pad[2:,1:-1]])
    alpha = np.pad(ink, 1)
    interior = ink & alpha[1:-1,:-2] & alpha[1:-1,2:] & alpha[:-2,1:-1] & alpha[2:,1:-1]
    channel_span = np.maximum(neighbors.max(axis=0), rgb) - np.minimum(neighbors.min(axis=0), rgb)
    # Slightly wider ramps on the busiest curls and cloth folds.
    span, max_shift = (54, 31) if fighter in {"esther", "remi", "shiloh"} else (45, 26)
    textural = interior & (channel_span.max(axis=2) <= span)
    center = np.median(neighbors, axis=0)
    current_error = ((rgb-center)**2).sum(axis=2)
    errors = ((neighbors-center)**2).sum(axis=3)
    chosen = np.argmin(errors, axis=0)
    best = np.take_along_axis(neighbors, chosen[None,:,:,None], axis=0)[0]
    best_error = np.take_along_axis(errors, chosen[None,:,:], axis=0)[0]
    # Do not shift a strong edge, a rare saturated accent, or a silhouette.
    mask = textural & (current_error > best_error + 70) & (np.abs(best-rgb).max(axis=2) <= max_shift)
    pixels[mask,:3] = best[mask]
    return Image.fromarray(pixels).resize(cell.size, Image.Resampling.NEAREST)


class SpriteGrid:
    def __init__(self, samples, limit=PALETTE_SIZE):
        if not 1 <= limit <= 256:
            raise ValueError("A sprite palette must contain 1 to 256 colors")
        self.palette = _learn_palette(samples, limit)
        # Precompute nearest colors on a 5-bit lattice, then pin unshared ink
        # buckets to their real source colors (important for small costume accents).
        r, g, b = np.indices((32, 32, 32), dtype=np.int32).reshape(3, -1)
        lookup_colors = np.stack((r, g, b), axis=1) * 8 + 4
        cost = np.full(len(r), 2**30, np.int32)
        self.lookup = np.zeros(len(cost), np.uint8)
        for idx, c in enumerate(self.palette):
            diff = lookup_colors - c
            dsq = 2*diff[:,0]**2 + 3*diff[:,1]**2 + 2*diff[:,2]**2
            better = dsq < cost
            self.lookup[better] = idx
            np.minimum(cost, dsq, out=cost)
        colors = self.palette.astype(np.int32) >> 3
        keys = colors[:,0]*1024 + colors[:,1]*32 + colors[:,2]
        # Distinct inks sharing a bucket keep the closer entry in the normal LUT.
        uniques, ct = np.unique(keys, return_counts=True)
        for key in uniques[ct==1]:
            self.lookup[key] = np.flatnonzero(keys == key)[0]

    def apply(self, cell):
        if cell.mode != "RGBA" or cell.width % STEP or cell.height % STEP:
            raise ValueError("SpriteGrid expects an even-sized logical RGBA cell")
        # BOX uses premultiplied alpha. This prevents invisible color leaking
        # into hair, hands, or footwear. Coverage >= 1.5/4 keeps fine contours
        # without signposting single, almost invisible pixels as hit targets.
        small = np.asarray(cell.resize((cell.width//STEP, cell.height//STEP),
                                       Image.Resampling.BOX))
        rgb = small[:,:,:3].astype(np.int32) >> 3
        q = self.lookup[rgb[:,:,0]*1024 + rgb[:,:,1]*32 + rgb[:,:,2]]
        pix = np.empty_like(small)
        pix[:,:,:3] = self.palette[q]
        pix[:,:,3] = (small[:,:,3] >= 96).astype(np.uint8)*255
        pix[pix[:,:,3] == 0] = 0
        return Image.fromarray(pix).resize(cell.size, Image.Resampling.NEAREST)

