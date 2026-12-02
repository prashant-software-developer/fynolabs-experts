@echo off
title Expert Hub: register the Discord /verify, /code and /help commands
cd /d "%~dp0"
echo.
echo  Adds the /verify, /code and /help commands to the FynoLabs Discord server.
echo  Needs DISCORD_BOT_TOKEN and DISCORD_APPLICATION_ID (in .env.local, or the token in FynoLabs\.env).
echo.
where node >nul 2>nul
if not "%ERRORLEVEL%"=="0" (
  echo Node.js is not installed. Install the LTS version from https://nodejs.org and run this again.
  pause
  exit /b 1
)
if not exist node_modules\.bin\tsx.cmd (
  echo Installing packages ^(first run^). This takes a few minutes...
  call npm ci
)
call npm run -s discord:commands
echo.
if not "%ERRORLEVEL%"=="0" (
  echo Something needs a look: see the lines above. Send Claude the text ^(it has no token^).
) else (
  echo Done. In Discord, type /verify in #verify to try it.
)
pause
