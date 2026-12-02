@echo off
title Auto-Ghost Launcher
echo ========================================================
echo          AUTO-GHOST - EDITOR DE VIDEOS EM MASSA
echo ========================================================
echo.
echo Iniciando Backend e Frontend...
echo.

start "Auto-Ghost - Backend" cmd /k "cd /d %~dp0backend && python run.py"
timeout /t 2 /nobreak > nul
start "Auto-Ghost - Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo Servicos iniciados!
echo Backend:  http://localhost:8000
echo Frontend: http://localhost:5173
echo ========================================================
pause
