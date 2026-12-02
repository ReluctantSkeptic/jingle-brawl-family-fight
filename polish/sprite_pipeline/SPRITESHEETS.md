# Jingle Brawl spritesheets: research picks and how we use them

## Online picks (Dec 2026)
| Pick | Link | What we took from it |
|---|---|---|
| OpenAI game-studio `sprite-pipeline` skill | https://github.com/openai/plugins/blob/main/plugins/game-studio/skills/sprite-pipeline/SKILL.md | Start from an approved seed sprite, generate a whole strip in one pass (not frame by frame), one shared scale, bottom-centre anchor, preview before shipping. |
| 2dimg2motion | https://github.com/WU-HAOTIAN34/2dimg2motion | Identity lock + topology lock (which limb strikes), chroma key, normalise, contact sheet + preview GIF + manifest for every action. |
| omh-sprite-forge | https://github.com/rlaope/oh-my-hermes/blob/main/.claude/agent-skills/omh-sprite-forge/SKILL.md | Flat key colour background, numeric QC (scale drift, foot baseline); regenerate the strip instead of hand-patching frames. |
| dotomata | https://github.com/zeikar/dotomata | Per-action frame counts + strike frame in a motion JSON; checks that feet sit on the floor row and nothing touches the cell edge. |
| agent-sprite-forge | https://github.com/0x0funky/agent-sprite-forge | "Approve one still, then every action" flow for agent hosts. |
| Aseprite CLI | https://imrecsige.dev/snippets/export-a-sprite-sheet-from-aseprites-command-line | `aseprite -b ... --sheet --data --sheet-type packed --format json-array` if we ever want hand edits in Aseprite. |
| Free Texture Packer | https://github.com/odrick/free-tex-packer | Trim + dedupe identical frames + JSON atlas (our packer does the same, simpler). |
| BentoPack | https://github.com/oktailb/BentoPack | Headless TexturePacker-compatible CLI (MaxRects, padding, extrude) as a drop-in if our shelf packer gets too wasteful. |

## Our pipeline (`/workspace/projects/jb-battle-sheets/tools`)
1. `setup_fighter.py`: reference = the fighter's own approved sprite at 4x nearest-neighbour on cyan + their own portrait (never anyone else's). Writes 20 strip prompts (guard pose + 2 move poses each), standard moves only.
2. GenerateImage, one strip per call, 16:9, flat #00FFFF.
3. `extract.py`: chroma key, one shared scale from each strip's guard frame, rear-foot anchor for idle/strike strips, centre of mass for run/jump/hit, clamp into the 256x208 cell.
4. `pack_duel.py`: duel v2 atlas (`<id>.webp` + `.json`: cell 256x208, pivot 128,203, strike frames, right + mirrored left).
5. `contact.py`, `anim_gif.py`, `test_game.sh`: contact sheet, moves GIF, real in-game duel via Playwright against a local wrangler dev (screenshots grid + mp4/gif).
`sp` is a placeholder that reuses the big punch until real specials are designed.
Existing in-game sheets (Astra's fixes, Ares, Vasily, Yuriy, etc.) are never re-processed.
