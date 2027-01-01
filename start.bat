@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo.
echo  正在构建并启动「旅行否姐」单机版……
echo  启动后请打开 http://127.0.0.1:3000
echo  按 Ctrl+C 可以结束本地预览。
echo.
node build-static.cjs
if errorlevel 1 (
  pause
  exit /b 1
)
node serve-static.cjs
if errorlevel 1 pause
