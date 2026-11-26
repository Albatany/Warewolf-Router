@echo off
rem SEKALI SAJA, SAAT MASIH ONLINE: pasang dependensi dari lockfile dan build versi produksi.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Pasang Node.js 24 LTS dulu dari https://nodejs.org/ lalu jalankan lagi.
  pause
  exit /b 1
)
call npm ci
if errorlevel 1 ( echo Gagal npm ci. Pastikan internet tersambung. & pause & exit /b 1 )
call npm run build
if errorlevel 1 ( echo Build gagal. & pause & exit /b 1 )
echo.
echo Siap. Mulai sekarang cukup jalankan Mulai-Game.cmd, internet boleh dimatikan.
pause
