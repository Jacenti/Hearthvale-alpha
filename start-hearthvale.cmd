@echo off
rem Double-click to start Hearthvale: the game server and the Cloudflare tunnel, each in its own window.
rem Close a window (or press Ctrl+C in it) to stop that part.
title Hearthvale launcher
cd /d "%~dp0"

if not exist node_modules (
  echo Installing game files for the first time...
  call npm.cmd install
)

set "CF=C:\Program Files (x86)\cloudflared\cloudflared.exe"
if not exist "%CF%" set "CF=C:\Program Files\cloudflared\cloudflared.exe"
if not exist "%CF%" set "CF=cloudflared"

start "Hearthvale game server" cmd /k npm.cmd start
timeout /t 3 /nobreak >nul
start "Hearthvale tunnel - send friends the trycloudflare.com link shown here" cmd /k ""%CF%" tunnel --url http://localhost:8080"

echo.
echo Hearthvale is starting in two new windows.
echo The friend link (https://....trycloudflare.com) appears in the tunnel window after a few seconds.
echo You can play yourself at http://localhost:8080
echo.
timeout /t 8 >nul
