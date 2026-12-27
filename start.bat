@echo off
setlocal
set ROOT=%~dp0
set BACKEND=%ROOT%backend
set FRONTEND=%ROOT%frontend

if not exist "%BACKEND%\.venv\Scripts\python.exe" (
    echo Creating Python virtual environment...
    python -m venv "%BACKEND%\.venv"
)
"%BACKEND%\.venv\Scripts\python.exe" -m pip install -r "%BACKEND%\requirements.txt" -q

start "CoolMatch Backend" cmd /k "cd /d %BACKEND% && .venv\Scripts\uvicorn.exe app.main:app --reload --port 8000"

if not exist "%FRONTEND%\node_modules" (
    echo Installing frontend packages...
    pushd "%FRONTEND%"
    call npm install
    popd
)
start "CoolMatch Frontend" cmd /k "cd /d %FRONTEND% && npm run dev"

echo CoolMatch Kerala v2 launched:
echo   Backend:  http://localhost:8000/docs
echo   Frontend: http://localhost:5173
endlocal
