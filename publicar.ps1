# Compila la página de Zedria Online y la sube a la rama gh-pages de tu repo
# (GitHub Pages la sirve). Un solo push, sin importar cuántos archivos sean.
#
# Uso (desde esta carpeta):  powershell -ExecutionPolicy Bypass -File publicar.ps1
param([string]$Repo = "https://github.com/ZetaDreing/zedria-online.git")
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
if (-not (Test-Path ".env")) { throw "Falta el archivo .env (copia .env.example y pon la direccion de tu servidor)" }
npm run build
Set-Location dist
if (Test-Path ".git") { Remove-Item ".git" -Recurse -Force }
New-Item ".nojekyll" -ItemType File -Force | Out-Null
git init -q -b gh-pages
git add -A
git commit -q -m "Zedria Online $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
git push -f $Repo gh-pages
Set-Location ..
Write-Host "Listo: GitHub Pages tarda 1-2 minutos en mostrar la version nueva."
