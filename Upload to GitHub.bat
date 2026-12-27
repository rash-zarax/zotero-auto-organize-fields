@echo off
title Upload Auto-organize Fields to GitHub
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\upload.ps1"
echo.
pause
