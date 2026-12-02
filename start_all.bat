@echo off
title Mass Video Editor Launcher
echo ========================================================
echo         MASS VIDEO EDITOR - EDITOR EM MASSA
echo ========================================================
echo.
echo Iniciando Backend e Frontend...
echo.

start "Mass Video Editor - Backend" cmd /k "cd /d %~dp0backend && python run.py"
timeout /t 2 /nobreak > nul
start "Mass Video Editor - Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo Servicos iniciados!
echo Backend:  http://localhost:8000
echo Frontend: http://localhost:5173
echo ========================================================
pause
