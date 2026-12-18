@echo off
setlocal
title TinyMotion - game server
cd /d "%~dp0"

set PORT=8000

where python >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Python is not installed or not on PATH.
  echo  Install it from https://www.python.org/downloads/ and run this file again.
  echo.
  pause
  exit /b 1
)

cls
echo.
echo  ==========================================================
echo     TinyMotion - movement games for kids
echo  ==========================================================
echo.
echo   ON THIS PC:
echo     http://localhost:%PORT%
echo     (opens automatically in your browser)
echo.
echo   This server is for this PC only.
echo   For a phone, see the HTTPS instructions in HOW_TO_PLAY.md.
echo.
echo   Keep this window open while you play.
echo   Close this window to stop the game.
echo  ==========================================================
echo.

start "" "http://localhost:%PORT%"
python serve.py %PORT%
