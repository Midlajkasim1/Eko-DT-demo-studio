$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$list = Join-Path $root 'SHA256SUMS.txt'
if (-not (Test-Path -LiteralPath $list)) { Write-Host "SHA256SUMS.txt is missing. Extract the ZIP again."; exit 1 }
$bad = 0; $n = 0
foreach ($line in Get-Content -LiteralPath $list) {
  if (-not $line.Trim()) { continue }
  $hash, $rel = $line -split '  ', 2
  $file = Join-Path $root $rel
  $n++
  if (-not (Test-Path -LiteralPath $file)) { Write-Host "MISSING  $rel"; $bad++ }
  elseif ((Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash -ne $hash.ToUpper()) { Write-Host "DAMAGED  $rel"; $bad++ }
}
if ($n -eq 0) { Write-Host "SHA256SUMS.txt lists no files. Extract the ZIP again."; exit 1 }
if ($bad) { Write-Host "$bad of $n files are missing or damaged. Extract the ZIP again."; exit 1 }
Write-Host "All $n files are intact. (SHA256SUMS.txt is the list itself, so it is not one of them: it holds every other file of the ZIP.)"
