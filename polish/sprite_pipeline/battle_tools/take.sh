#!/bin/bash
# take.sh <fighter> <strip>=<hash> ...   copy generated strips from the asset store into fighters/<fighter>/raw/<strip>.jpg
A=/cursor/stores/user/grok-bot/agents/fad35547-ec7b-4b6c-a25d-55fbd06a73f1/assets
F=$1; shift; mkdir -p "$(dirname "$0")/../fighters/$F/raw"
for kv in "$@"; do cp "$A/${kv#*=}.jpg" "$(dirname "$0")/../fighters/$F/raw/${kv%%=*}.jpg"; done
ls "$(dirname "$0")/../fighters/$F/raw" | wc -l
