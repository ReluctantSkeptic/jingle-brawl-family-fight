#!/usr/bin/env python3
"""Build compact 8x7 (96x104 cell) lossless webp atlases for the character select screen.

Source: hatch-pet official 8x9 192x208 sheets. Rows kept, in order:
idle, running-right, waving, jumping, failed, waiting, review.
Nearest-neighbor half-res for pixel-crisp integer scaling (1x/2x/3x/4x).
Inna and Slavic have empty final/ folders in the hatch pack and are skipped.
"""
from pathlib import Path
from PIL import Image

SRC = Path("/workspace/projects/hatchpack/runs")
DST = Path(__file__).resolve().parents[1] / "public/img/atlas"
SKIP = {"anev", "noble", "veve", "inna", "slavic"}  # inna/slavic: no hatch sheet; built from ares-sprite-lab official_clean.png below
EXTRA = {c: Path(f"/workspace/projects/ares-sprite-lab/chars/{c}/official_clean.png") for c in ("inna", "slavic")}
ROW_MAP = [0, 1, 3, 4, 5, 6, 8]
CW, CH = 192, 208
HW, HH = 96, 104


def main() -> None:
    DST.mkdir(parents=True, exist_ok=True)
    items = [(d.name, d / "final" / "spritesheet.webp") for d in sorted(SRC.iterdir()) if d.is_dir() and d.name not in SKIP]
    items += list(EXTRA.items())
    for name, srcp in items:
        class _D: pass
        d = _D(); d.name = name
        if not srcp.exists():
            print("skip missing", d.name)
            continue
        src = Image.open(srcp).convert("RGBA")
        if src.size != (1536, 1872):
            raise SystemExit(f"{d.name} unexpected size {src.size}")
        out = Image.new("RGBA", (8 * HW, 7 * HH), (0, 0, 0, 0))
        for i, r in enumerate(ROW_MAP):
            for c in range(8):
                cell = src.crop((c * CW, r * CH, (c + 1) * CW, (r + 1) * CH))
                out.paste(cell.resize((HW, HH), Image.Resampling.NEAREST), (c * HW, i * HH))
        dest = DST / f"{d.name}.webp"
        out.save(dest, "WEBP", lossless=True, quality=100, method=4)
        print(f"wrote {d.name} {dest.stat().st_size // 1024}KB")


if __name__ == "__main__":
    main()
