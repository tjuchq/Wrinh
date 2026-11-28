@echo off
rem ============================================================
rem  Start the local data server for the rhyme analysis website.
rem  Keep this file ASCII-only to avoid codepage corruption.
rem ============================================================
cd /d "%~dp0"

rem -- try: python on PATH (guards against the MS-Store stub) --
python -c "print(1)" >nul 2>nul
if not errorlevel 1 (
  python server.py
  goto finish
)

rem -- try: py launcher --
py -3 -c "print(1)" >nul 2>nul
if not errorlevel 1 (
  py -3 server.py
  goto finish
)

echo [ERROR] Python 3 not found. Please install Python 3.8 or later.

:finish
pause
