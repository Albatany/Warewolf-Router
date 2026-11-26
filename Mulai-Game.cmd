@echo off
rem Malam di Seberang - start sekali klik (tidak butuh internet).
setlocal
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js belum terpasang. Pasang Node.js 24 LTS ^(installer .msi^), lalu jalankan lagi.
  pause
  exit /b 1
)
node scripts\start.mjs %*
if errorlevel 1 pause
endlocal
