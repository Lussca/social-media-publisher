@echo off
chcp 65001 >nul
title Painel DelukhaTCG
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Falta instalar o Node. Baixe a versao LTS em https://nodejs.org e abra este arquivo de novo.
  pause
  exit /b 1
)
node scripts\local.mjs
pause
