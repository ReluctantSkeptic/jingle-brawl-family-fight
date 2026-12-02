#!/bin/bash
# build.sh <id> : raw strips -> frames -> contact sheet + moves.gif + duel v2 atlas (fighters/<id>/out/<id>.webp/.json)
set -e; cd "$(dirname "$0")/.."; F=fighters/$1
python3 tools/extract.py $F | grep -v '^ok' || true
python3 tools/contact.py $F; python3 tools/anim_gif.py $F; python3 tools/pack_duel.py $F $1
