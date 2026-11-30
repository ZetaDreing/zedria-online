# Traspaso automatico del mundo a Zedria Online (pasos 1-5 de TRASPASO.md).
# Uso, desde la carpeta Zedria-Online:
#   powershell -ExecutionPolicy Bypass -File traspaso.ps1
# Si algo falla, corrige y vuelve a correrlo desde ese paso:
#   powershell -ExecutionPolicy Bypass -File traspaso.ps1 -Desde 3
param(
  [int]$Desde = 1,
  [string]$SuperApp = "$PSScriptRoot\..\Super-App-twich-Interactive"
)
$ErrorActionPreference = "Continue"
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
$env:FORCE_COLOR = "0"
$Zedria = $PSScriptRoot
$Cf = Join-Path $SuperApp "cloudflare"
$Srv = Join-Path $Zedria "server"
$Estado = Join-Path $Zedria ".traspaso-estado.txt"

function Titulo($t) { Write-Host ""; Write-Host "=== $t ===" -ForegroundColor Yellow }
function Falla($t) { Write-Host ""; Write-Host "ALTO: $t" -ForegroundColor Red; Write-Host "Copia lo de arriba y pasaselo a Claude."; exit 1 }
function Ok($t) { Write-Host $t -ForegroundColor Green }

function Desplegar($carpeta, [string[]]$extra = @()) {
  for ($intento = 1; $intento -le 4; $intento++) {
    Push-Location $carpeta
    $lineas = @()
    npx wrangler deploy @extra 2>&1 | ForEach-Object {
      $s = "$_"
      if ($s -ne "System.Management.Automation.RemoteException") { Write-Host $s; $lineas += $s }
    }
    $code = $LASTEXITCODE
    Pop-Location
    $txt = ($lineas -join "`n")
    if ($code -eq 0) { return $txt }
    if ($intento -lt 4 -and $txt -match '503|502|504|malformed response|disconnect/reset|ECONNRESET|ETIMEDOUT|fetch failed') {
      Write-Host ""
      Write-Host "Cloudflare no respondio bien (falla de su lado). Reintento $($intento + 1) de 4 en 20 segundos..." -ForegroundColor Yellow
      Start-Sleep -Seconds 20
      continue
    }
    Falla "wrangler deploy fallo en $carpeta"
  }
}

function Subdominio {
  if (Test-Path $Estado) { $s = (Get-Content $Estado -Raw).Trim(); if ($s) { return $s } }
  return $null
}

if (-not (Test-Path $Cf)) { Falla "No encuentro la Super App en $SuperApp (usa -SuperApp RUTA)" }

# --- Preparacion ---
Titulo "Revisando herramientas"
foreach ($d in @($Cf, $Srv)) {
  Push-Location $d
  if (-not (Test-Path "node_modules")) { Write-Host "npm install en $d"; npm install; if ($LASTEXITCODE -ne 0) { Pop-Location; Falla "npm install fallo en $d" } }
  $v = (npx wrangler --version 2>&1 | Out-String)
  Pop-Location
  if ($v -match '(\d+)\.(\d+)\.(\d+)') {
    $maj = [int]$Matches[1]; $min = [int]$Matches[2]
    Write-Host "wrangler $($Matches[0]) en $d"
    if ($maj -lt 4 -or ($maj -eq 4 -and $min -lt 167)) {
      Push-Location $d; npm install wrangler@latest; Pop-Location
    }
  } else { Falla "No pude leer la version de wrangler en $d" }
}

# --- Paso 1: respaldo ---
if ($Desde -le 1) {
  Titulo "Paso 1/5 - Super App: publicar el servidor viejo con la ruta de respaldo"
  $out = Desplegar $Cf
  if ($out -match 'https://album-login\.([a-z0-9-]+)\.workers\.dev') {
    $sub = $Matches[1]; Set-Content $Estado $sub -NoNewline
  } else {
    $sub = Read-Host "No vi la direccion en la salida. Escribe tu subdominio de workers.dev (lo que va entre album-login. y .workers.dev)"
    Set-Content $Estado $sub -NoNewline
  }
  Ok "Servidor viejo: https://album-login.$sub.workers.dev"

  Write-Host ""
  Write-Host "Ahora la clave de anfitrion de la Super App (la que usa para conectarse al club)."
  Write-Host "No se muestra mientras la escribes y no se guarda en ningun lado."
  $sec = Read-Host "Clave de anfitrion" -AsSecureString
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
  $clave = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b)
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b)
  $dest = Join-Path $HOME ("Documents\zedria-respaldo-" + (Get-Date -Format "yyyyMMdd-HHmm") + ".json")
  try {
    Invoke-WebRequest ("https://album-login.$sub.workers.dev/hotel/backup?key=" + [uri]::EscapeDataString($clave)) -OutFile $dest -UseBasicParsing
  } catch { $clave = $null; Falla "No se pudo bajar el respaldo: $($_.Exception.Message)" }
  $clave = $null
  $tam = (Get-Item $dest).Length
  $ini = [IO.File]::ReadAllText($dest).TrimStart().Substring(0, 1)
  if ($tam -lt 1000 -or $ini -ne "{") { Falla "El respaldo se ve vacio o raro ($tam bytes): $dest" }
  Ok ("Respaldo guardado: $dest  (" + [math]::Round($tam / 1MB, 2) + " MB)")
}

$sub = Subdominio
if (-not $sub) { $sub = Read-Host "Escribe tu subdominio de workers.dev"; Set-Content $Estado $sub -NoNewline }

# --- Paso 2: Zedria espera el mundo ---
if ($Desde -le 2) {
  Titulo "Paso 2/5 - Zedria: el servidor nuevo se prepara para recibir el mundo"
  $out = Desplegar $Srv
  Ok "Servidor nuevo publicado (esperando el traspaso)."
}

# --- Paso 3: la Super App entrega el mundo ---
if ($Desde -le 3) {
  Titulo "Paso 3/5 - Super App: entregar el mundo a Zedria"
  Write-Host "Este es el paso importante: despues de esto el mundo vive en Zedria."
  Write-Host "(El respaldo del paso 1 queda en tu carpeta Documentos por si acaso.)"
  $r = Read-Host "Escribe SI para seguir"
  if ($r -ne "SI") { Falla "Cancelado por ti. Para retomar: traspaso.ps1 -Desde 3" }
  $toml = Join-Path $Cf "wrangler.toml"
  $antes = Join-Path $Cf "wrangler.antes-del-traspaso.toml"
  if (-not (Test-Path $antes)) { Copy-Item $toml $antes }
  Copy-Item (Join-Path $Cf "wrangler.traspasado.toml") $toml -Force
  $out = Desplegar $Cf
  Ok "El servidor viejo entrego el mundo."
}

# --- Paso 4: Zedria recibe el mundo ---
if ($Desde -le 4) {
  Titulo "Paso 4/5 - Zedria: recibir el mundo"
  $j = Join-Path $Srv "wrangler.jsonc"
  $esp = Join-Path $Srv "wrangler.esperando.jsonc"
  if (-not (Test-Path $esp)) { Copy-Item $j $esp }
  Copy-Item (Join-Path $Srv "wrangler.despues-del-traspaso.jsonc") $j -Force
  $out = Desplegar $Srv
  $zurl = "https://zedria-online.$sub.workers.dev"
  Start-Sleep -Seconds 5
  try {
    $res = Invoke-WebRequest "$zurl/club/rankings" -UseBasicParsing
    Ok "Prueba: $zurl/club/rankings respondio $($res.StatusCode) ($($res.Content.Length) bytes)"
  } catch { Write-Host "Aviso: la prueba de rankings no respondio todavia ($($_.Exception.Message)). Abrela en el navegador en un minuto." -ForegroundColor Yellow }
}

# --- Paso 5: la pagina ---
if ($Desde -le 5) {
  Titulo "Paso 5/5 - Publicar la pagina de Zedria"
  $zurl = "https://zedria-online.$sub.workers.dev"
  $envf = Join-Path $Zedria ".env"
  if (Test-Path $envf) { $txt = Get-Content $envf -Raw } else { $txt = Get-Content (Join-Path $Zedria ".env.example") -Raw }
  $txt = [regex]::Replace($txt, '(?m)^VITE_WORKER_URL=.*$', "VITE_WORKER_URL=$zurl")
  [IO.File]::WriteAllText($envf, $txt, (New-Object Text.UTF8Encoding($false)))
  Ok ".env listo con $zurl"
  Push-Location $Zedria
  if (-not (Test-Path "node_modules")) { npm install; if ($LASTEXITCODE -ne 0) { Pop-Location; Falla "npm install fallo" } }
  & (Join-Path $Zedria "publicar.ps1")
  Pop-Location

  $gh = Get-Command gh -ErrorAction SilentlyContinue
  $pagesOk = $false
  if ($gh) {
    gh api -X POST repos/ZetaDreing/zedria-online/pages -f "source[branch]=gh-pages" -f "source[path]=/" 2>&1 | Out-Null
    if ($LASTEXITCODE -eq 0) { $pagesOk = $true; Ok "GitHub Pages activado en la rama gh-pages." }
  }
  if (-not $pagesOk) {
    Write-Host ""
    Write-Host "Falta activar GitHub Pages: se abre la pagina de ajustes." -ForegroundColor Yellow
    Write-Host "En 'Build and deployment' elige: Deploy from a branch -> gh-pages -> / (root) -> Save"
    Start-Process "https://github.com/ZetaDreing/zedria-online/settings/pages"
  }
  Write-Host ""
  Write-Host "Ultimo: en tu app de Kick (portal de desarrolladores) agrega la direccion de regreso:" -ForegroundColor Yellow
  Write-Host "   https://zetadreing.github.io/zedria-online/"
}

Titulo "Traspaso terminado"
Ok "Juego:    https://zetadreing.github.io/zedria-online/  (tarda 1-2 min la primera vez)"
Ok "Servidor: https://zedria-online.$sub.workers.dev"
Write-Host "Avisale a Claude para quitar el club del servidor viejo."
