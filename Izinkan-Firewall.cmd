@echo off
rem Izinkan HP di LAN membuka game (port 3210) lewat Windows Firewall, profil Private saja.
rem Kembalikan: netsh advfirewall firewall delete rule name="Malam di Seberang (pemain)"
net session >nul 2>&1
if errorlevel 1 (
  powershell -NoProfile -Command "Start-Process -FilePath \"%~f0\" -Verb RunAs"
  exit /b
)
netsh advfirewall firewall delete rule name="Malam di Seberang (pemain)" >nul 2>&1
netsh advfirewall firewall add rule name="Malam di Seberang (pemain)" dir=in action=allow protocol=TCP localport=3210 remoteip=localsubnet profile=private
echo.
echo Profil jaringan saat ini (harus Private agar aturan berlaku):
powershell -NoProfile -Command "Get-NetConnectionProfile ^| Format-Table InterfaceAlias,Name,NetworkCategory -AutoSize"
echo Jika Ethernet masih Public, jalankan di PowerShell admin:
echo   Set-NetConnectionProfile -InterfaceAlias "Ethernet" -NetworkCategory Private
pause
