@echo off
rem Renomeia esta pasta para o nome do editor. Roda uma copia do programa fora dela.
chcp 65001 >nul
set "ORIGEM=%~dp0"
set "NODE=node"
if exist "%~dp0node\node.exe" set "NODE=%~dp0node\node.exe"
copy /y "%~dp0servidor\renomear-pasta.mjs" "%TEMP%\renomear-pasta-do-editor.mjs" >nul
cd /d "%~dp0.."
rem O bloco abaixo e lido inteiro antes de rodar: depois de renomear, este arquivo muda de lugar.
(
	"%NODE%" "%TEMP%\renomear-pasta-do-editor.mjs" "%ORIGEM%." %*
	pause
	exit
)
