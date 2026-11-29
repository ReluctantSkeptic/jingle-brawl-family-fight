#!/bin/bash
# finish_char.sh <id> [round]  : atlas (256) + fight atlas into the game project + gifs/strips copied to shots folder
set -e
id=$1; r=${2:-round1}; cd /workspace/projects/ares-sprite-lab
d=chars/$id/$r
python3 bin/build_atlas.py --round $d --official-clean chars/$id/official_clean.png --out $d/atlas --cell-w 256 >/dev/null
python3 /workspace/projects/xmas-family-brawl/scripts/build_fight_atlas.py $id $d/atlas/ares-extended-atlas-256.png $d/atlas/ares-extended-atlas-256.json
O=/workspace/projects/xmas-family-brawl-shots/prototype-v2/chars/$id; mkdir -p $O/gifs
cp $d/contact-sheet.png $O/contact-sheet-$r.png; cp $d/gifs/*.gif $O/gifs/ 2>/dev/null || true
cp $d/atlas/ares-extended-atlas-256.png $O/$id-extended-atlas-256.png; cp $d/atlas/ares-extended-atlas-256.json $O/$id-extended-atlas-256.json
echo done $id
