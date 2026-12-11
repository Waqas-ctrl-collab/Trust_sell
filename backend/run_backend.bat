@echo off
title TrustSell Backend Server
cd /d "%~dp0"
echo Starting TrustSell FastAPI Backend on http://localhost:8000 ...
set "PYTHON_EXE=python"
if exist "%~dp0venv\Scripts\python.exe" set "PYTHON_EXE=%~dp0venv\Scripts\python.exe"
"%PYTHON_EXE%" -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
pause
