# Loop: runs Sol (gpt-6.2-sol, xhigh) one regen round per codex exec, at least 8 rounds.
# Stop after the current round:  New-Item C:\Users\ystasyuk\Apps\KIDS\JingleBash_sol_regen_wt\STOP
# Stop right now:                Stop-Process -Id (Get-Content C:\Users\ystasyuk\Apps\KIDS\JingleBash_sol_regen_logs\loop.pid); then kill the codex.exe it started
param([int]$Rounds = 12, [int]$Start = 1)
$ErrorActionPreference = 'Continue'
$WT   = 'C:\Users\ystasyuk\Apps\KIDS\JingleBash_sol_regen_wt'
$LOGS = 'C:\Users\ystasyuk\Apps\KIDS\JingleBash_sol_regen_logs'
$BRANCH = 'art/sol-directional-regen'
$PROMPT = Join-Path $WT 'polish\SOL_REGEN_PROMPT.md'
New-Item -ItemType Directory -Force $LOGS | Out-Null
$PID | Set-Content "$LOGS\loop.pid"
function Log($m){ $l = "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $m"; Add-Content "$LOGS\loop.log" $l }

Add-Type -Namespace Jb -Name Power -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'
[Jb.Power]::SetThreadExecutionState([uint32]2147483649) | Out-Null   # keep awake while running

# Guards: no Cloudflare deploys, no gh/PR actions, no git push from the agent.
$env:CLOUDFLARE_API_TOKEN = 'disabled-by-sol-loop'
$env:GH_TOKEN = 'disabled-by-sol-loop'
$env:GIT_TERMINAL_PROMPT = '0'
Set-Location $WT
git config remote.origin.pushurl DISABLED-push-from-loop-only

Log "loop start: rounds=$Rounds model=gpt-6.2-sol effort=xhigh wt=$WT branch=$BRANCH"
$k = $Start; $fails = 0; $credit = $false
while ($k -le $Rounds) {
  if (Test-Path "$WT\STOP") { Log "STOP file found, stopping before round $k"; break }
  $before = git rev-parse HEAD
  $rp = "$LOGS\round_$('{0:D2}' -f $k)_prompt.md"
  "ROUND $k of $Rounds (minimum 8). Today: $(Get-Date -Format 'yyyy-MM-dd HH:mm'). Do exactly one round, commit it, then exit. Read POLISH_LOG.md first for where the previous rounds left off.`r`n`r`n" + (Get-Content $PROMPT -Raw) | Set-Content -Encoding UTF8 $rp
  $rl = "$LOGS\round_$('{0:D2}' -f $k).log"
  Log "round $k start -> $rl"
  cmd /c "codex exec -m gpt-6.2-sol -c model_reasoning_effort=xhigh -s danger-full-access --skip-git-repo-check -C `"$WT`" - < `"$rp`" >> `"$rl`" 2>&1"
  $code = $LASTEXITCODE
  Set-Location $WT
  git checkout -q -- game/public/app.js game/public/app.css 2>$null
  if (git status --porcelain -- . ':!polish/tmp') {
    git add -A -- . ':!polish/tmp'
    git -c user.name="Yuriy Stasyuk" -c user.email=ystasyuk@gmail.com commit -q -m "Directional regen round $k (loop safety commit)"
  }
  Push-Location "$WT\game"; $t = cmd /c "npm test 2>&1" | Select-String '^. (pass|fail) '; Pop-Location
  $after = git rev-parse HEAD
  Log "round $k end: exit=$code commits=$(git rev-list --count "$before..$after") tests: $($t -join ' ')"
  if (Select-String -Path $rl -Pattern '^\s*(ERROR|Error|error)\b.{0,40}(out of credits|usage limit|quota|insufficient)|^Your workspace is out of credits' -CaseSensitive -Quiet) {
    $credit = $true; Log "credit/usage limit detected in $rl, stopping loop cleanly (round counted only if it committed)"; break
  }
  if ($before -eq $after) {
    $fails++; Log "round $k produced no commit (fail $fails)"
    if ($fails -ge 3) { Log "3 empty/failed rounds in a row, stopping"; break }
    Start-Sleep -Seconds 300; continue
  }
  $fails = 0; $k++
}

Remove-Item Env:GH_TOKEN, Env:CLOUDFLARE_API_TOKEN -ErrorAction SilentlyContinue
git config --unset remote.origin.pushurl
$o = cmd /c "git push -u origin $BRANCH 2>&1"; Log "push: $($o -join ' | ')"
Log "loop done (credit_stop=$credit)"
[Jb.Power]::SetThreadExecutionState([uint32]2147483648) | Out-Null
Remove-Item "$LOGS\loop.pid" -ErrorAction SilentlyContinue
