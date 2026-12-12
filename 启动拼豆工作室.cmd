@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>nul
if not errorlevel 1 (
  node.exe server.mjs --open
) else (
  powershell.exe -NoProfile -Command "$n=Get-AppxPackage '*CodexPrimaryRuntime*' | Sort-Object Version -Descending | ForEach-Object { Join-Path $_.InstallLocation 'dependencies\node\bin\node.exe' } | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1; if ($n) { & $n server.mjs --open } else { Write-Host 'Please install Node.js 22+ from nodejs.org';exit 1 }"
)
if errorlevel 1 pause
