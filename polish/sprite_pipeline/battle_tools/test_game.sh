#!/bin/bash
# test_game.sh <id> <family> <opponent> : copy the new atlas into the throwaway worktree (gametest/, origin/main), run the
# 2-phone + TV playwright fight on the local wrangler server (port 8797), save screenshots, grid and in-game clip.
set -e; cd "$(dirname "$0")/.."; R=$PWD; F=$R/fighters/$1; G=$R/gametest/game; P=$F/preview
cp $F/out/$1.webp $F/out/$1.json $G/public/img/duel/
rm -rf $P/e2e; cd $G; FAM=$2 timeout 240 python3 $R/tools/e2e_duel.py http://127.0.0.1:8797 $P/e2e $1 $1 $3 --video | tail -2
V=$(ls -t $P/e2e/_vid/*.webm | head -1); mv $V $P/e2e/_vid/tv.webm; V=$P/e2e/_vid/tv.webm
python3 - $P $1 <<'PY'
import sys; from PIL import Image
P, c = sys.argv[1:]; names = ['idle','jab','punch','kick','bigkick','special','hit-reaction','run','jump']
ims = [Image.open(f'{P}/e2e/{c}-{n}.png') for n in names]; W, H = ims[0].size; s = Image.new('RGB', (W*3, H*3))
for i, im in enumerate(ims): s.paste(im, ((i%3)*W, (i//3)*H))
s.save(f'{P}/e2e_grid.png')
PY
ffmpeg -loglevel error -y -ss 7 -i $V -vf "crop=440:260:390:390" -c:v libx264 -pix_fmt yuv420p -an $P/ingame.mp4
ffmpeg -loglevel error -y -ss 7 -t 15 -i $V -vf "fps=12,crop=440:260:390:390,split[a][b];[a]palettegen=max_colors=128[p];[b][p]paletteuse" $P/ingame.gif
echo "$P"
