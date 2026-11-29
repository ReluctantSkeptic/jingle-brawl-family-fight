#!/bin/bash
id=$1; r=chars/$id/round1
python3 bin/mk_manifest.py $id >/dev/null
python3 bin/make_attack_rows.py build --manifest $r/manifest.json --out $r --cell-w 256 --despeckle --official chars/$id/official_clean.png 2>&1 | tail -1
python3 bin/review.py --out $r --manifest $r/manifest.json >/dev/null 2>&1; python3 bin/metrics.py $r | tail -2
cp $r/contact-sheet.png /tmp/cs_$id_$(date +%s).png; ls /tmp/cs_$id_* | tail -1
