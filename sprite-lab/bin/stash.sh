#!/bin/bash
# usage: stash.sh <destdir> name=hash ...   (copies tool outputs from the asset store into gen dir by friendly name)
A=/cursor/stores/user/grok-bot/agents/fad35547-ec7b-4b6c-a25d-55fbd06a73f1/assets
d=$1; shift; mkdir -p $d
for kv in "$@"; do n=${kv%%=*}; h=${kv##*=}; cp $A/$h.jpg $d/$n.jpg; done
