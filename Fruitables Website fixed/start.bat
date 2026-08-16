@echo off
setlocal enabledelayedexpansion
title Fruitables Website Server

cd /d "%~dp0"

echo ================================================
echo   Fruitables Website Server  (with backend API)
echo ================================================
echo.

REM ---------- Find a working Python interpreter ----------
set "PYTHON="
where python >nul 2>&1 && set "PYTHON=python"
if not defined PYTHON (
    where py >nul 2>&1 && set "PYTHON=py -3"
)
if not defined PYTHON (
    where python3 >nul 2>&1 && set "PYTHON=python3"
)

if not defined PYTHON (
    echo [ERROR] Python was not found on this system.
    echo         Please install Python 3 from https://www.python.org/downloads/
    echo         and tick "Add Python to PATH" during installation.
    echo.
    pause
    exit /b 1
)
echo   Using Python: %PYTHON%
echo.

REM ---------- Pick a free port (8000-8010) ----------
set PORT=8000
for /L %%p in (0,1,10) do (
    set /a try=8000+%%p
    netstat -ano | findstr /r /c:":!try! .*LISTENING" >nul 2>&1
    if errorlevel 1 (
        set PORT=!try!
        goto :found
    )
)
:found
set PORT=%PORT%

echo   Site:   http://127.0.0.1:%PORT%/index.html
echo   Shop:   http://127.0.0.1:%PORT%/shop.html
echo   Admin:  http://127.0.0.1:%PORT%/admin.html
echo   API:    http://127.0.0.1:%PORT%/api/health
echo   Admin password: admin123
echo.
echo   Close this window or press Ctrl+C to stop.
echo ================================================
echo.

REM ---------- Open the site in the default browser ----------
start "" /b cmd /c "timeout /t 2 /nobreak >nul & start "" http://127.0.0.1:%PORT%/index.html"

REM ---------- Run the server ----------
set HOST=127.0.0.1
set PORT=%PORT%
%PYTHON% server.py

echo.
echo Server stopped.
pause
