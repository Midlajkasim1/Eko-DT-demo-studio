@echo off
setlocal EnableExtensions
title EKO Digital Twin
echo ============================================
echo   EKO Digital Twin Viewer + FIN Backend
echo ============================================
echo.
echo Preparing Eko-DT. The first start installs what it needs and downloads the AI model
echo (this can take a while); later starts take a few seconds.
echo.
set "EKO_DATA=%LOCALAPPDATA%\EKO-DT"
if defined EKO_DT_DATA set "EKO_DATA=%EKO_DT_DATA%"
set "EKO_DT_DATA=%EKO_DATA%"
set "EKO_DT_UV="
for /f "usebackq delims=" %%U in (`powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0backend\local_ai\bootstrap_uv.ps1"`) do set "EKO_DT_UV=%%U"
if not defined EKO_DT_UV goto :failed
set "UV_PYTHON_INSTALL_DIR=%EKO_DATA%\python"
set "UV_CACHE_DIR=%EKO_DATA%\uv-cache"
set "UV_PYTHON_PREFERENCE=only-managed"
cd /d "%~dp0backend"
"%EKO_DT_UV%" run --no-project --python 3.12 python -m local_ai.cli run
set "EKO_EXIT=%ERRORLEVEL%"
if "%EKO_EXIT%"=="0" goto :done
if "%EKO_EXIT%"=="3010" goto :restart
goto :failed
:restart
echo.
echo Windows must restart to finish setting up the AI environment. Restart Windows, then
echo start Eko-DT again: the setup continues where it stopped.
pause
exit /b 3010
:failed
echo.
echo Setup could not continue. Please check the diagnostic log:
echo   %EKO_DATA%\logs\setup.log
pause
exit /b 1
:done
pause
exit /b 0
