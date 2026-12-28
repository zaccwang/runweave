@echo off
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 22 or newer first.
  pause
  exit /b 1
)
start "RouteWeave" cmd /k node tools\serve_site.mjs routeweave --port 8081 --open-as localhost
start "RunWeave" cmd /k node tools\serve_site.mjs runweave --port 8080 --open-as 127.0.0.1
timeout /t 2 >nul
start "" http://127.0.0.1:8080/
