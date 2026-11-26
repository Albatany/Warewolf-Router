@echo off
rem Hentikan server Malam di Seberang.
cd /d "%~dp0"
node scripts\stop.mjs
pause
