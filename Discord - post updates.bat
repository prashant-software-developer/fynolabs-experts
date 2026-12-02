@echo off
title Expert Hub: post the FynoLabs bot's Discord updates
cd /d "%~dp0"
echo.
echo  Posts every message waiting in FynoLabs\Company\Discord bot\outbox as the FynoLabs bot.
echo  Needs DISCORD_BOT_TOKEN (FynoLabs\.env). Results: Company\Discord bot\discord_post.log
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
call npm run -s discord:post
echo.
if not "%ERRORLEVEL%"=="0" (
  echo Something needs a look: see the lines above. Tell Claude ^(it reads the log^).
) else (
  echo Done. Check Discord.
)
pause
