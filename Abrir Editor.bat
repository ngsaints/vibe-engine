@echo off
cd /d "%~dp0"
set "NODE=node"
if exist "node\node.exe" set "NODE=node\node.exe"
if not exist "node_modules" call npm install
"%NODE%" servidor\servidor.mjs --abrir
pause
