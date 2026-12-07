@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"

if not exist "node_modules\" (
  echo [preview] Installing dependencies...
  call npm.cmd install
  if errorlevel 1 (
    echo [preview] Dependency install failed.
    pause
    exit /b 1
  )
)

if not exist "dist\index.html" (
  echo [preview] Building static site into dist\...
  call npm.cmd run build
  if errorlevel 1 (
    echo [preview] Build failed.
    pause
    exit /b 1
  )
)

node scripts/local-preview.mjs --open
if errorlevel 1 pause
