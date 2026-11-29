@echo off
rem Deploy Jingle Brawl to Cloudflare (Worker: xmas-family-brawl).
rem First time only: run  npx wrangler login  (opens your browser).
cd /d "%~dp0"
if not exist node_modules (
  echo Installing packages...
  call npm install || goto :err
)
call npm run deploy || goto :err
echo.
echo Deployed: https://xmas-family-brawl.ystasyuk.workers.dev
pause
exit /b 0
:err
echo.
echo DEPLOY FAILED - see messages above. If it says you are not logged in, run:  npx wrangler login
pause
exit /b 1
