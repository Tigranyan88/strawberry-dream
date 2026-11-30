@echo off
chcp 65001 >nul
setlocal
pushd "%~dp0"
where npm >nul 2>&1
if errorlevel 1 (
  echo Установите Node.js LTS с https://nodejs.org/ и повторите запуск.
  pause
  popd
  exit /b 1
)
call npm ci --no-audit --no-fund
if errorlevel 1 goto failed
call npm run check
if errorlevel 1 goto failed
call npm run build:win
if errorlevel 1 goto failed
echo Готово: release\StrawberryDream-1.0.0-Windows.exe
explorer release
popd
exit /b 0
:failed
echo Сборка не завершена. Ошибка указана выше.
pause
popd
exit /b 1
