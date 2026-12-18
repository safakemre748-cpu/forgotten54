@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Node.js 22 veya daha yeni bir surum kurup bu dosyayi yeniden acin.
  pause
  exit /b 1
)
node server/launch.js
if errorlevel 1 pause

