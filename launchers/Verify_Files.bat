@echo off
echo Checking the Eko-DT files ...
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Verify_Files.ps1"
pause
