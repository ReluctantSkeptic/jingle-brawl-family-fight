# Overnight loop: runs Sol (gpt-6.2-sol, xhigh) one polish round per codex exec, at least 10 rounds.
# Stop after the current round:  New-Item C:\Users\ystasyuk\Apps\KIDS\JingleBash_sol_polish_wt\STOP
# Stop right now:                Stop-Process -Id (Get-Content C:\Users\ystasyuk\Apps\KIDS\JingleBash_sol_polish_logs\loop.pid); then kill the codex.exe it started
param([int]$Rounds = 12)
$ErrorActionPreference = 'Continue'
$WT   = 'C:\Users\ystasyuk\Apps\KIDS\JingleBash_sol_polish_wt'
$LOGS = 'C:\Users\ystasyuk\Apps\KIDS\JingleBash_sol_polish_logs'
$PROMPT = Join-Path $WT 'polish\SOL_PROMPT.md'
New-Item -ItemType Directory -Force $LOGS | Out-Null
$PID | Set-Content "$LOGS\loop.pid"
function Log($m){ $l = "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] $m"; Add-Content "$LOGS\loop.log" $l }

# Keep the PC awake only while this script runs (no power settings changed).
Add-Type -Namespace Jb -Name Power -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'
[Jb.Power]::SetThreadExecutionState([uint32]2147483649) | Out-Null   # ES_CONTINUOUS | ES_SYSTEM_REQUIRED

# Guards for the agent session: no Cloudflare deploys, no gh/PR actions, no git push from the agent.
$env:CLOUDFLARE_API_TOKEN = 'disabled-by-sol-loop'
$env:GH_TOKEN = 'disabled-by-sol-loop'
$env:GIT_TERMINAL_PROMPT = '0'
Set-Location $WT
git config remote.origin.pushurl DISABLED-push-from-loop-only

Log "loop start: rounds=$Rounds model=gpt-6.2-sol effort=xhigh wt=$WT"
$k = 1; $fails = 0
while ($k -le $Rounds) {
  if (Test-Path "$WT\STOP") { Log "STOP file found, stopping before round $k"; break }
  $before = git rev-parse HEAD
  $rp = "$LOGS\round_$('{0:D2}' -f $k)_prompt.md"
  "ROUND $k of $Rounds (minimum 10). Today: $(Get-Date -Format 'yyyy-MM-dd HH:mm'). Do exactly one round, commit it, then exit.`r`n`r`n" + (Get-Content $PROMPT -Raw) | Set-Content -Encoding UTF8 $rp
  $rl = "$LOGS\round_$('{0:D2}' -f $k).log"
  Log "round $k start -> $rl"
  cmd /c "codex exec -m gpt-6.2-sol -c model_reasoning_effort=xhigh -s danger-full-access --skip-git-repo-check -C `"$WT`" - < `"$rp`" >> `"$rl`" 2>&1"
  $code = $LASTEXITCODE
  Set-Location $WT
  # Safety net: commit leftovers from the round (never scratch).
  git checkout -q -- game/public/app.js game/public/app.css 2>$null
  if (git status --porcelain -- . ':!polish/tmp') {
    git add -A -- . ':!polish/tmp'
    git -c user.name="Yuriy Stasyuk" -c user.email=ystasyuk@gmail.com commit -q -m "Motion polish round $k (loop safety commit)"
  }
  Push-Location "$WT\game"; $t = cmd /c "npm test 2>&1" | Select-String '^. (pass|fail) '; Pop-Location
  $after = git rev-parse HEAD
  Log "round $k end: exit=$code commits=$(git rev-list --count "$before..$after") tests: $($t -join ' ')"
  if ($before -eq $after) {
    $fails++; Log "round $k produced no commit (fail $fails)"
    if ($fails -ge 4) { Log "too many empty rounds, stopping"; break }
    Start-Sleep -Seconds 600; continue
  }
  $fails = 0; $k++
}

# Push the branch (agent could not push; the loop does it once, at the end).
Remove-Item Env:GH_TOKEN, Env:CLOUDFLARE_API_TOKEN -ErrorAction SilentlyContinue
git config --unset remote.origin.pushurl
$o = cmd /c "git push -u origin art/sol-motion-polish 2>&1"; Log "push: $($o -join ' | ')"
Log "loop done"
[Jb.Power]::SetThreadExecutionState([uint32]2147483648) | Out-Null
Remove-Item "$LOGS\loop.pid" -ErrorAction SilentlyContinue
