#!/bin/bash
# takep.sh <fighter> <strip>=<hashprefix> ...  (prefix version of take.sh)
A=/cursor/stores/user/grok-bot/agents/fad35547-ec7b-4b6c-a25d-55fbd06a73f1/assets
F=$1; shift; D="$(dirname "$0")/../fighters/$F/raw"; mkdir -p "$D"
for kv in "$@"; do m=( $A/${kv#*=}*.jpg ); [ ${#m[@]} -eq 1 ] || { echo "ambiguous/missing ${kv}"; exit 1; }; cp "${m[0]}" "$D/${kv%%=*}.jpg"; done
ls "$D" | wc -l
