$ErrorActionPreference = "Stop"

Write-Host "Starting CoolMatch Kerala v2..." -ForegroundColor Cyan

$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$backend = Join-Path $root "backend"
$frontend = Join-Path $root "frontend"

# Backend setup
if (-not (Test-Path (Join-Path $backend ".venv"))) {
    Write-Host "Creating Python virtual environment..."
    python -m venv (Join-Path $backend ".venv")
}
$py = Join-Path $backend ".venv\Scripts\python.exe"
& $py -m pip install -r (Join-Path $backend "requirements.txt") -q

# Start backend on port 8000
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$backend'; .\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000"

# Frontend setup & start on port 5173
if (-not (Test-Path (Join-Path $frontend "node_modules"))) {
    Write-Host "Installing frontend packages..."
    Push-Location $frontend
    npm install
    Pop-Location
}
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$frontend'; npm run dev"

Write-Host "Backend:  http://localhost:8000/docs" -ForegroundColor Green
Write-Host "Frontend: http://localhost:5173" -ForegroundColor Green
