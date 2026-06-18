@echo off
cd /d "%~dp0"
echo Starting AI-to-Ai server...
node server.js
if errorlevel 1 (
  echo Server failed to start. Press any key to exit.
  pause >nul
)
