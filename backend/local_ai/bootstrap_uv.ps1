# Makes sure the pinned uv is in Eko-DT's tools folder and prints its path (stdout: that one line; messages go to stderr).
# uv is the only thing the launcher downloads itself: an archive, never an install script, and it is REFUSED unless its SHA-256 equals the value pinned in uv-pins.txt.
param(
  [string]$Pins = (Join-Path $PSScriptRoot 'uv-pins.txt'),
  [string]$Data = $(if ($env:EKO_DT_DATA) { $env:EKO_DT_DATA } else { Join-Path $env:LOCALAPPDATA 'EKO-DT' })
)
$ErrorActionPreference = 'Stop'
function Say($m) { [Console]::Error.WriteLine("[Eko-DT] $m") }
$arch = switch ([System.Runtime.InteropServices.RuntimeInformation]::OSArchitecture) { 'X64' { 'x86_64' } 'Arm64' { 'arm64' } default { throw "This CPU type is not supported." } }
$version = $null; $sha = $null; $url = $null
foreach ($line in Get-Content -LiteralPath $Pins) {
  $t = $line.Trim()
  if ($t -eq '' -or $t.StartsWith('#')) { continue }
  $p = $t -split '\s+'
  if ($p[0] -eq 'version') { $version = $p[1] }
  elseif ($p[0] -eq "windows-$arch") { $sha = $p[1].ToLower(); $url = $p[2] }
}
if (-not $sha -or -not $url) { throw "uv-pins.txt has no entry for windows-$arch." }
if (-not $url.StartsWith('https://')) { throw "Only https downloads are allowed." }
$tools = Join-Path $Data 'tools'
$uv = Join-Path $tools 'uv.exe'
$marker = Join-Path $tools 'uv.pin'
New-Item -ItemType Directory -Force -Path $tools | Out-Null
if ((Test-Path -LiteralPath $uv) -and (Test-Path -LiteralPath $marker) -and ((Get-Content -LiteralPath $marker -Raw).Trim() -eq "$version $sha")) { Write-Output $uv; exit 0 }
Say "Downloading uv $version (the Python installer Eko-DT uses)..."
$zip = Join-Path $tools 'uv-download.zip'
try {
  Invoke-WebRequest -Uri $url -OutFile $zip -UseBasicParsing
} catch {
  if (Test-Path -LiteralPath $zip) { Remove-Item -LiteralPath $zip -Force }
  throw "uv could not be downloaded. Check the internet connection and the proxy settings, then start Eko-DT again."
}
$got = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLower()
if ($got -ne $sha) {
  Remove-Item -LiteralPath $zip -Force
  throw "The downloaded uv does not match its pinned checksum, so it was deleted and not used. Nothing was installed."
}
$tmp = Join-Path $tools 'uv-unpack'
if (Test-Path -LiteralPath $tmp) { Remove-Item -LiteralPath $tmp -Recurse -Force }
Expand-Archive -LiteralPath $zip -DestinationPath $tmp -Force
$exe = Get-ChildItem -LiteralPath $tmp -Recurse -Filter 'uv.exe' | Select-Object -First 1
if (-not $exe) { throw "The uv archive does not contain uv.exe." }
Copy-Item -LiteralPath $exe.FullName -Destination $uv -Force
Remove-Item -LiteralPath $tmp -Recurse -Force
Remove-Item -LiteralPath $zip -Force
Set-Content -LiteralPath $marker -Value "$version $sha" -Encoding ascii
Write-Output $uv
