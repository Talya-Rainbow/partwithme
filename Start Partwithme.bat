@echo off
cd /d "%~dp0"
title Partwithme.exe
where npm >nul 2>nul
if errorlevel 1 (
  echo Node.js and npm were not found.
  echo Install Node.js 18 or newer from https://nodejs.org/ and run this again.
  pause
  exit /b 1
)
if not exist "node_modules\express\package.json" (
  echo First-time setup: downloading Partwithme dependencies...
  call npm install
  if errorlevel 1 (
    echo.
    echo Setup did not finish. Check your internet connection and try again.
    pause
    exit /b 1
  )
)
echo.
echo Starting Partwithme.exe...
echo When the server says it is running, open http://localhost:3000
 echo Keep this window open while playing.
echo.
call npm start
pause
