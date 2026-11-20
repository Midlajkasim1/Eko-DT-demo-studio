@echo off
rem Retries the local AI assistant setup (Docker, WSL, model) with the Python that comes with Eko-DT. Safe to run again: it continues where it stopped.
cd /d "%~dp0backend"
"%~dp0eko-python\python.exe" local_ai_setup.py
echo.
pause
