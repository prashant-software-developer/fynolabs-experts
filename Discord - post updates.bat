@echo off
title Expert Hub: Discord project roles and bot updates
cd /d "%~dp0"
echo.
echo  Gives project roles (P101...) to everyone due, then posts every message waiting in FynoLabs\Company\Discord bot\outbox as the FynoLabs bot.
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
call npm run -s discord:roles
call npm run -s discord:post
echo.
if not "%ERRORLEVEL%"=="0" (
  echo Something needs a look: see the lines above. Tell Claude ^(it reads the log^).
) else (
  echo Done. Check Discord.
)
pause
