# PS-04: copiar la base local desde un emulador con root y comprobar que no se abre sin clave.
# Requisitos: emulador "Google APIs" (SIN Google Play) encendido, app instalada y con datos FICTICIOS.
# Uso:  powershell -ExecutionPolicy Bypass -File .\ps04_emulador_root.ps1 -TextoBuscado "Paciente Ficticio"
param([string]$TextoBuscado = "Ficticio")

$adb = Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe"
$paquete = "com.anonymous.toclinica"
$salida = Join-Path $PSScriptRoot ("ps04_resultado_{0}.txt" -f (Get-Date -Format "yyyyMMdd_HHmm"))
$copia = Join-Path $env:TEMP "ps04_to_clinica"

function Anotar($t) { Write-Host $t; Add-Content -Path $salida -Value $t }

if (-not (Test-Path $adb)) { Write-Host "No se encontro adb en $adb"; exit 1 }
Anotar ("PS-04  " + (Get-Date -Format "dd-MM-yyyy HH:mm"))
# -e usa solo el emulador: no toca un telefono conectado
Anotar ("Emulador: " + (& $adb -e shell getprop ro.product.model) + " / Android " + (& $adb -e shell getprop ro.build.version.release))

$root = (& $adb -e root 2>&1) -join " "
Anotar ("adb root: " + $root)
if ($root -match "cannot run as root") { Anotar "RESULTADO: no ejecutado (el emulador no permite root)"; exit 1 }
Start-Sleep -Seconds 3

$archivos = @(& $adb -e shell "find /data/data/$paquete -name 'to_clinica*'")
if (-not $archivos -or "$archivos" -match "No such") { Anotar "RESULTADO: no ejecutado (no se encontro la base; abre la app e inicia sesion)"; exit 1 }

& $adb -e shell am force-stop $paquete | Out-Null
New-Item -ItemType Directory -Force -Path $copia | Out-Null
foreach ($a in $archivos) { Anotar ("Archivo: " + $a.Trim()); & $adb -e pull $a.Trim() $copia | Out-Null }

$encontrado = $false
foreach ($f in Get-ChildItem $copia -File) {
  $bytes = [IO.File]::ReadAllBytes($f.FullName)
  $n = [Math]::Min(16, $bytes.Length)
  if ($n -gt 0) {
    $cab = [Text.Encoding]::ASCII.GetString($bytes, 0, $n)
    Anotar ("{0}: {1} bytes; primeros bytes: {2}; cabecera SQLite sin cifrar: {3}" -f $f.Name, $bytes.Length, [BitConverter]::ToString($bytes, 0, $n), $cab.StartsWith("SQLite format 3"))
    if ([Text.Encoding]::UTF8.GetString($bytes).Contains($TextoBuscado)) { $encontrado = $true }
  } else { Anotar ($f.Name + ": vacio") }
}
Anotar ("Texto '" + $TextoBuscado + "' legible en los archivos: " + $encontrado)

$base = Join-Path $copia "to_clinica.db"
if ((Test-Path $base) -and (Get-Command python -ErrorAction SilentlyContinue)) {
  $codigo = "import sqlite3,sys`ntry:`n    print(sqlite3.connect(sys.argv[1]).execute('select count(*) from sqlite_master').fetchone())`n    print('ABRE SIN CLAVE')`nexcept Exception as e:`n    print('NO ABRE SIN CLAVE:', e)"
  $py = Join-Path $copia "abrir.py"
  Set-Content -Path $py -Value $codigo -Encoding ascii
  Anotar ((& python $py $base) -join " | ")
} else { Anotar "No se intento abrir con Python (falta Python o to_clinica.db)" }

Remove-Item -Recurse -Force $copia
Anotar "Copia temporal eliminada."
Write-Host "Resultado guardado en $salida"
