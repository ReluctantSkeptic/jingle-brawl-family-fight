# Jingle Brawl: photo -> sprite pipeline (matches the original fighters)

The original fighters were made with the Codex **hatch-pet** skill (Codex built-in `image_gen`), using one
style prompt, a cyan key and a **1x LANCZOS fit into a 192x208 cell**. This folder re-creates that method,
adds a measured "proportion lock" so the head and eyes cannot shrink, and adds an automatic style check
against the real in-game sprites. Why the old rounds failed: ../jb-sprite-review/diagnosis/DIAGNOSIS.md

## Files
| file | what |
|---|---|
| `prompt_template.md` | the prompt. hatch-pet base-pet text verbatim + proportion lock. Placeholders {NAME} {WHO} {OUTFIT} |
| `fill_prompt.py` | fills the template -> prompt text |
| `make_sprite.py` | raw render -> 192x208 RGBA cell (border-sampled cyan key, enclosed-pocket + spill cleanup, premultiplied LANCZOS fit to 182x198 at 1x, binary alpha, feet on y=203, centred x). NO palette quantize, NO nearest-neighbour upscale |
| `style_check.py` (+ `sprite_metrics.py`) | measures head ratio, eye size, face area, outline, pixel size, colours; compares to `refs/` and prints PASS/FAIL |
| `compare_sheet.py` | portrait / original / old / new side-by-side, body 2x + face 4x |
| `refs/` | idle frame 0 of every original fight atlas (`game/public/img/fight/<id>.webp`) = the style target |
| `prompts/`, `raw/`, `out/`, `proof/` | the Yuriy / Ares / Vasily proof run (`*_v1` = verbatim hatch prompt without the lock) |

## Steps for any person
1. **Reference** = that person's own approved portrait only (`jb-portrait-review/final_crops/<id>.png`).
   Never another person's image. No props.
2. **Prompt**: `python3 fill_prompt.py "Nora" "a little girl" "the same floral cream top, olive shorts and brown sandals" > prompts/nora.txt`
   - {WHO}: age/gender + one defining feature (beard, glasses).
   - {OUTFIT}: the top from the portrait + plain lower body + shoes (the portrait only shows shoulders).
3. **Generate ONE image** with the prompt + the portrait as the only reference, **aspect 1:1**
   (bot: GenerateImage `aspect_ratio "1:1"`; or Codex `image_gen` via hatch-pet = exact original model).
   Save it as `raw/<id>.jpg`. Reject and regenerate it if the head is under about half the height, the eyes are not big with white sclera, or any part is cropped.
4. **Process**: `python3 make_sprite.py raw/<id>.jpg out/<id>.png`
5. **Check**: `python3 style_check.py out/<id>.png`. It must say PASS. FAIL on head/eyes/face means regenerate (step 3); do not fix it in processing.
   Targets (from the originals): height 188-198 px, head >=38% (originals median 55%), each eye >=80 px,
   face >=2300 px, dark outline >=90% of the edge, pixel run <=1.2 (true 1x pixels), >=1500 colours.
6. **Review**: `python3 compare_sheet.py proof/<id>.png "<Name>:<portrait>:refs/<id>.png|-:<old>|-:out/<id>.png"`
7. Approved cell -> later the spritesheet uses the SAME hatch-pet row prompts (`prompts/rows/*.md` in
   AresBdaySmash/design/hatch-runs/<id>/) with this approved image as the canonical base reference.

## Rules that caused the old failures (don't do these)
- Don't write "head one third of height" or "16-bit RPG": it gives small heads and realistic tiny eyes.
- Don't downscale to ~99 px then 2x nearest, and don't quantize: that halves face resolution and muddies the eyes.
- Don't use a #0000FF blue key: it eats navy/blue clothing and the flag patch. Use cyan.
- Don't use a 3:4 frame; generate 1:1 like hatch-pet so the figure is drawn larger.

## Proof (Dec 1)
`proof/side_by_side.png` (also `../jb-sprite-review/diagnosis/proof.png`): Yuriy, Ares and Vasily all PASS. Their round-2 versions fail 5-6 of 7 checks.
