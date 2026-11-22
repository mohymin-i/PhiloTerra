@echo off
rem Launch PhiloTerra on Windows. Options: --prod, --lan, --no-open, --help
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo PhiloTerra needs Node.js ^(20.19+ or 22.12+^). Install the LTS version from https://nodejs.org
  pause
  exit /b 1
)
node scripts\launch.mjs %*
