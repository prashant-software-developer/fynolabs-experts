@echo off
title Expert Hub
cd /d "%~dp0"
rem Live mode (14 Dec 2026, Prashant: "how can we make it dynamic?"): when the code changes, open pages update by
rem themselves within a second or two, with no restart. "Start Expert Hub (fast).bat" builds the fast version
rem once instead: pages open instantly, but it only shows changes after a restart.
where node >nul 2>nul
if not "%ERRORLEVEL%"=="0" (
  echo Node.js is not installed. Install the LTS version from https://nodejs.org and run this again.
  pause
  exit /b 1
)
node -e "require('net').createServer().once('error',function(){process.exit(1)}).once('listening',function(){this.close(function(){process.exit(0)})}).listen(3000,'127.0.0.1')"
if not "%ERRORLEVEL%"=="0" (
  echo Another Expert Hub window is still running on http://localhost:3000.
  echo Close that black window first, then double-click this file again.
  pause
  exit /b 1
)
node -e "const f=require('fs');try{process.exit(f.existsSync('node_modules/.bin/tsx.cmd')&&f.existsSync('node_modules/next/package.json')&&f.statSync('node_modules/.package-lock.json').mtimeMs>=f.statSync('package-lock.json').mtimeMs?0:1)}catch(e){process.exit(1)}"
if not "%ERRORLEVEL%"=="0" (
  echo.
  echo Installing packages ^(first run, or after an update^). This takes a few minutes...
  call npm ci
  if errorlevel 1 (
    echo Installing packages failed. Close any other Expert Hub window and try again, or send Claude the text above.
    pause
    exit /b 1
  )
)
node -e "try{process.loadEnvFile('.env.local')}catch{};process.exit((process.env.DATABASE_URL||'').trim()?0:1)"
if not "%ERRORLEVEL%"=="0" (
  echo The database isn't set up on this computer yet: .env.local has no DATABASE_URL. Ask Claude to fill it in, then run this again.
  pause
  exit /b 1
)
echo Checking the database tables ^(adds any new ones; never deletes anything^)...
set CONFIRM_DB=yes
call npm run -s db:migrate
if not "%ERRORLEVEL%"=="0" (
  set CONFIRM_DB=
  echo Setting up the database tables failed. Send Claude the text above.
  pause
  exit /b 1
)
set CONFIRM_DB=
echo.
echo Starting Expert Hub at http://localhost:3000 ^(sign in at /signin^). This computer only.
echo Live: when Claude changes something, the open page updates by itself. No restart needed.
echo The first visit to each page takes a few seconds while it is prepared.
echo Keep this window open while you use the app. Close it to stop.
start "" cmd /c "timeout /t 8 >nul & start http://localhost:3000"
call npx next dev --turbopack --hostname 127.0.0.1 --port 3000
pause
