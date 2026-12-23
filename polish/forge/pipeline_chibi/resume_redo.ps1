# Resume the Dec 4 chibi full redo (run from anywhere). Idempotent: batch.py skips every sheet that already has sheet_raw.png and
# a full processed/ frame set, so only missing rows are generated (<= 4 parallel Luna calls). Then installs every COMPLETE fighter
# that passes qa (install.py refuses kept_old/incomplete ones), re-derives heights/body extents, runs the game tests and
# rebuilds the review images. Needs the Luna daily quota (it reset at Sat Dec 5 10:49 AM PT after the Dec 4 run).
$ErrorActionPreference = "Stop"
$py = "C:\Users\ystasyuk\AppData\Local\Programs\Python\Python312\python.exe"
$repo = "C:\Users\ystasyuk\Apps\KIDS\JingleBash_forge_wt"; $run = "polish\forge\_pipeline_chibi_runs\redo"
Set-Location "$repo\polish\forge"
$ids = @((Get-Content pipeline_chibi\people.json -Raw | ConvertFrom-Json).PSObject.Properties.Name | ? { $_ -ne "_doc" })  # the 29 fighters
& $py pipeline_chibi\batch.py @ids --out _pipeline_chibi_runs\redo --workers 4 *>> "_pipeline_chibi_runs\redo\batch_resume.out"
Set-Location $repo
$ready = @(); foreach ($i in $ids) {
  $q = "$run\$i\qa.json"; $b = "$run\$i\${i}_build.json"
  if ((Test-Path $q) -and (Test-Path $b)) { if ((Get-Content $q -Raw | ConvertFrom-Json).PASS -and -not (Get-Content $b -Raw | ConvertFrom-Json).kept_old) { $ready += $i } } }
"ready ($($ready.Count)/$($ids.Count)): $($ready -join ' ')"
& $py polish\forge\pipeline_chibi\install.py $run @ready
Push-Location game; npm test 2>&1 | Select-String "^. (tests|pass|fail)"; Pop-Location
foreach ($i in $ready) { & $py polish\forge\pipeline_chibi\contact.py "$run\$i\pixel\$i" "$run\contacts\$i.png" --title "$i (chibi, baked height)" }
& $py polish\forge\pipeline_chibi\roster_sheet.py "$run\roster_full.png"