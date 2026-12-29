@echo off
setlocal EnableExtensions
rem The Windows INSTALLER's launcher (scripts/installer.ts installs it as Start_Viewer_Windows.bat when the bundled backend was built). backend\eko-backend.exe holds
rem Python and every package, compiled by scripts/buildBackend.ts, so nothing is downloaded for Eko-DT itself; only the optional local AI setup still downloads.
rem The installed app's shortcuts do NOT use this file: they run `eko-backend.exe open`, which runs Eko-DT in the background without a window. This file stays for
rem diagnosis: it runs the same steps in this window, so their output can be seen. Stop the background copy first: backend\eko-backend.exe stop
title EKO Digital Twin
echo ============================================
echo   EKO Digital Twin Viewer + FIN Backend
echo ============================================
echo.
echo Starting Eko-DT. The first start also prepares the AI assistant and downloads its model
echo (this can take a while); later starts take a few seconds.
echo.
set "EKO_DATA=%LOCALAPPDATA%\EKO-DT"
if defined EKO_DT_DATA set "EKO_DATA=%EKO_DT_DATA%"
set "EKO_DT_DATA=%EKO_DATA%"
cd /d "%~dp0backend"
"%~dp0backend\eko-backend.exe" run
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
echo Eko-DT stopped with an error. Please check the diagnostic log:
echo   %EKO_DATA%\logs\setup.log
pause
exit /b 1
:done
pause
exit /b 0
