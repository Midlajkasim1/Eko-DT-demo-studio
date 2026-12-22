# LEGACY: acceptance kit of the old offline distribution and its installer (kept until its retirement is approved).
# Collects the evidence of a clean-VM acceptance test of the Eko-DT distribution (see vm_acceptance_runbook.txt). Run it inside the VM after the test, from the
# folder the distribution was extracted to (or pass -Root). It only reads: nothing is installed, changed or stopped. Output: a folder and a ZIP on the Desktop.
param(
  [string]$Root = (Get-Location).Path,
  [string]$Out = (Join-Path ([Environment]::GetFolderPath('Desktop')) ('eko-dt-vm-evidence-' + (Get-Date -Format 'yyyyMMdd-HHmmss')))
)
$ErrorActionPreference = 'Continue'
New-Item -ItemType Directory -Force -Path $Out | Out-Null
function Save([string]$name, [scriptblock]$body) {
  try { (& $body 2>&1 | Out-String) } catch { $_ | Out-String } | Set-Content -Encoding UTF8 -LiteralPath (Join-Path $Out $name)
}

Save '01-system.txt' {
  Get-ComputerInfo | Select-Object WindowsProductName, WindowsVersion, OsBuildNumber, CsTotalPhysicalMemory, HyperVisorPresent | Format-List
  Get-CimInstance Win32_Processor | Select-Object Name, VirtualizationFirmwareEnabled, SecondLevelAddressTranslationExtensions | Format-List
  Get-PSDrive C | Select-Object Used, Free | Format-List
  'Uptime / last boot: ' + (Get-CimInstance Win32_OperatingSystem).LastBootUpTime
}
Save '02-prerequisites-state.txt' {
  'python on PATH      : ' + [bool](Get-Command python -ErrorAction SilentlyContinue)
  'pip on PATH         : ' + [bool](Get-Command pip -ErrorAction SilentlyContinue)
  'ollama on PATH      : ' + [bool](Get-Command ollama -ErrorAction SilentlyContinue)
  'docker on PATH      : ' + [bool](Get-Command docker -ErrorAction SilentlyContinue)
  '--- wsl --status'; wsl --status
  '--- wsl -l -v'; wsl -l -v
  '--- Docker Desktop installed?'; Get-ChildItem 'C:\Program Files\Docker\Docker\Docker Desktop.exe' -ErrorAction SilentlyContinue | Select-Object FullName, LastWriteTime
  '--- RunOnce (should be empty after the resumed run)'; reg query 'HKCU\Software\Microsoft\Windows\CurrentVersion\RunOnce'
  '--- member of docker-users?'; net localgroup docker-users
  '--- optional features'; Get-WindowsOptionalFeature -Online -ErrorAction SilentlyContinue | Where-Object { $_.FeatureName -match 'Subsystem-Linux|VirtualMachinePlatform|Hyper-V$' } | Select-Object FeatureName, State
}
Save '03-docker.txt' {
  docker version; '---'; docker ps -a --format '{{.Names}} | {{.Image}} | {{.Status}} | {{.Ports}}'; '---'; docker image ls; '---'; docker volume ls
  '--- container labels'; docker inspect eko-dt-ollama --format 'restart={{.HostConfig.RestartPolicy.Name}} labels={{json .Config.Labels}} ports={{json .HostConfig.PortBindings}}'
  '--- gpu in container'; docker exec eko-dt-ollama nvidia-smi -L
}
$localCfg = Join-Path $Root 'backend\config.local.json'
$base = 'http://127.0.0.1:11434'
if (Test-Path $localCfg) { try { $c = (Get-Content -Raw $localCfg | ConvertFrom-Json).chat; if ($c.base_url) { $base = $c.base_url -replace '/v1$', '' } } catch {} }
Save '04-config-local-chat-block.txt' { if (Test-Path $localCfg) { (Get-Content -Raw $localCfg | ConvertFrom-Json).chat | ConvertTo-Json } else { 'no config.local.json' } }
Save '05-ollama-api.txt' {
  "base_url used: $base"
  '--- GET /api/version'; Invoke-RestMethod "$base/api/version" -TimeoutSec 10 | ConvertTo-Json
  '--- GET /api/tags';    Invoke-RestMethod "$base/api/tags" -TimeoutSec 10 | ConvertTo-Json -Depth 5
  '--- POST /api/chat (real inference)'
  $sw = [Diagnostics.Stopwatch]::StartNew()
  $body = @{ model = 'qwen3:4b-instruct'; stream = $false; think = $false; messages = @(@{ role = 'user'; content = 'Reply with the single word: pong' }); options = @{ num_predict = 16 } } | ConvertTo-Json -Depth 5
  $r = Invoke-RestMethod "$base/api/chat" -Method Post -Body $body -ContentType 'application/json' -TimeoutSec 600
  "answered in $([int]$sw.Elapsed.TotalSeconds)s: " + ($r.message.content | Out-String)
  '--- GET /api/ps (size_vram > 0 means the GPU is used)'; Invoke-RestMethod "$base/api/ps" -TimeoutSec 10 | ConvertTo-Json -Depth 5
}
Save '06-backend.txt' {
  '--- GET /api/auth/status'; (Invoke-WebRequest 'http://127.0.0.1:8000/api/auth/status' -UseBasicParsing -TimeoutSec 10 | Select-Object StatusCode, Content | Format-List)
  '--- listeners on 8000 / 11434-11443'; Get-NetTCPConnection -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.LocalPort -eq 8000 -or ($_.LocalPort -ge 11434 -and $_.LocalPort -le 11443) } | Select-Object LocalAddress, LocalPort, OwningProcess
  '--- which python runs the backend'; Get-CimInstance Win32_Process -Filter "Name='python.exe'" | Select-Object ProcessId, ExecutablePath, CommandLine | Format-List
}
Save '07-distribution-files.txt' { & (Join-Path $Root 'Verify_Files.ps1') }
$logs = Join-Path $env:LOCALAPPDATA 'EKO-DT\logs'
if (Test-Path $logs) { Copy-Item -Recurse -Force $logs (Join-Path $Out 'logs') }
try {
  Add-Type -AssemblyName System.Windows.Forms, System.Drawing
  $b = [Windows.Forms.SystemInformation]::VirtualScreen
  $bmp = New-Object Drawing.Bitmap $b.Width, $b.Height
  [Drawing.Graphics]::FromImage($bmp).CopyFromScreen($b.Location, [Drawing.Point]::Empty, $b.Size)
  $bmp.Save((Join-Path $Out 'screenshot.png'))
} catch { "screenshot failed: $_" | Set-Content (Join-Path $Out 'screenshot-failed.txt') }
Compress-Archive -Path "$Out\*" -DestinationPath "$Out.zip" -Force
Write-Host "Evidence: $Out.zip"
