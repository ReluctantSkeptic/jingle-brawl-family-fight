# Resume the round2 chibi pass once the Codex image limit resets (429 usage_limit_reached, resets 10:47 AM PT Fri Dec 4 2026).
# Run from polish/forge. Generates only the 15 missing sheets (hk, lp, lk for remi shiloh nora mars grandpa), then builds to %TEMP%\jbfull_r2 for review.
$ErrorActionPreference = "Stop"
foreach ($i in "remi","shiloh","nora","mars","grandpa") {
  if (Test-Path rebuild/_round2_partial/$i) { Move-Item rebuild/$i rebuild/_test/${i}_round1b -Force; Move-Item rebuild/_round2_partial/$i rebuild/$i -Force }
  foreach ($s in "hk","lp","lk") { if ((Test-Path rebuild/$i/$s) -and -not (Test-Path rebuild/$i/$s/sheet_raw.png)) { Remove-Item -Recurse -Force rebuild/$i/$s } }
}
py full_prep.py remi --sheets lp,lk --ref-ih --r-ask 0.58; py full_prep.py shiloh --sheets hk,lp,lk --ref-ih --r-ask 0.58
py full_prep.py nora mars --sheets hk,lp,lk --ref-ih --r-ask 0.5
py full_prep.py grandpa --sheets hk,lp,lk --ref-ih --r-ask 0.25
$dirs = foreach ($s in "hk","lp","lk") { foreach ($i in "remi","shiloh","nora","mars","grandpa") { "rebuild/$i/$s" } }
$env:LUNA_JOBS = "5"; py luna_batch.py rebuild/batch_r2.jsonl @dirs
New-Item -ItemType Directory -Force $env:TEMP\jbfull_r2 | Out-Null
foreach ($i in "remi","shiloh","nora","mars","grandpa") { py build_full.py $i --out $env:TEMP\jbfull_r2\$i --review _pack2/rebuild }

