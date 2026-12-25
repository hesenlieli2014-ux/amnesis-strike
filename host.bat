@echo off
echo Starting Amnesis Strike Development Server...
echo.

cd /d "%~dp0"

echo Checking for Node.js...
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ERROR: Node.js is not installed or not in PATH
    echo Please install Node.js from https://nodejs.org/
    pause
    exit /b 1
)

echo Node.js found: 
node --version

echo.
echo Installing dependencies (if needed)...
call npm install

echo.
echo Starting development server on http://localhost:8080
echo Press Ctrl+C to stop the server
echo.

npm run dev

pause