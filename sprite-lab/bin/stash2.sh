#!/bin/bash
# usage: stash2.sh <char> name=hashprefix ...  -> gen/<char>/<name>.jpg
A=/cursor/stores/user/grok-bot/agents/fad35547-ec7b-4b6c-a25d-55fbd06a73f1/assets
c=$1; shift; mkdir -p gen/$c
for kv in "$@"; do n=${kv%%=*}; h=${kv##*=}; f=$(ls $A/${h}*.jpg | head -1); cp "$f" gen/$c/$n.jpg || echo "MISSING $n"; done
