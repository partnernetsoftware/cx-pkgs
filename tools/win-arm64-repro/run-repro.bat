@echo off
setlocal
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0run-repro.ps1" %*
exit /b %ERRORLEVEL%
