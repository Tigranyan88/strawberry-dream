@echo off
chcp 65001 >nul
setlocal
pushd "%~dp0"
where npm >nul 2>&1
if errorlevel 1 (
  echo Для запуска исходников установите Node.js LTS с https://nodejs.org/
  echo Для готового приложения Node.js не нужен: откройте StrawberryDream-1.0.0-Windows.exe.
  pause
  popd
  exit /b 1
)
if not exist "node_modules\electron\dist\electron.exe" (
  echo Подготовка зависимостей. При первом запуске нужен интернет.
  call npm ci --no-audit --no-fund
  if errorlevel 1 (
    echo Не удалось установить зависимости. Проверьте интернет.
    pause
    popd
    exit /b 1
  )
)
call npm start
if errorlevel 1 pause
popd
endlocal
