# DEPRECATED / LEGACY - frozen until a replacement installer for the lightweight distribution exists. It packages the OLD offline distribution
# (eko-llm/, eko-python/, the Docker Desktop based backend/local_ai_setup.py) and cannot package the lightweight ZIP that "Export with FIN Backend" now
# produces. Not adapted, not to be used for new releases.
# Eko-DT installer: system checks, run by Setup before anything is copied. Read-only: it changes nothing on the PC.
# Writes one line per check to -Out as "LEVEL|Check|Text" (ASCII). LEVEL: OK, INFO, WARN, FAIL. FAIL = the local AI assistant cannot be set up on this PC.
param([Parameter(Mandatory)][string]$Out, [switch]$DockerBundled)   # -DockerBundled: the package carries a Docker Desktop installer (see installer/README.md)
$ErrorActionPreference = 'SilentlyContinue'
$GB = 1GB
$lines = New-Object System.Collections.Generic.List[string]
function Add($level, $name, $text) { $lines.Add("$level|$name|$text") }

# Windows version and edition (Home is fine: Docker uses WSL 2). Docker Desktop needs Windows 10 22H2 (build 19045) or Windows 11.
$os = Get-CimInstance Win32_OperatingSystem
$build = [int]$os.BuildNumber
if ($build -lt 19045) { Add FAIL Windows "$($os.Caption) (build $build) is too old; Windows 10 22H2 or Windows 11 is required." }
else { Add OK Windows "$($os.Caption) (build $build)" }

# CPU architecture: the packaged image and Python are x64.
$arch = (Get-CimInstance Win32_Processor | Select-Object -First 1).Architecture
if ($arch -ne 9) { Add FAIL CPU 'A 64-bit Intel/AMD (x64) processor is required.' } else { Add OK CPU 'x64' }

# Memory: 7.5 GB installed is the minimum (same rule as the setup); little FREE memory is what makes Docker Desktop fail to start.
$totalGb = $os.TotalVisibleMemorySize * 1KB / $GB
$freeGb = $os.FreePhysicalMemory * 1KB / $GB
if ($totalGb -lt 7.5) { Add FAIL Memory ("{0:N1} GB of memory is installed; at least 8 GB is required." -f $totalGb) }
elseif ($freeGb -lt 6) { Add WARN Memory ("{0:N1} GB installed, but only {1:N1} GB is free now. Close browsers and other large programs before the AI step, or Docker Desktop may fail to start." -f $totalGb, $freeGb) }
else { Add OK Memory ("{0:N1} GB installed, {1:N1} GB free" -f $totalGb, $freeGb) }

# Docker: installed? Never touched beyond adding Eko-DT's own container, image and volume. Docker Desktop is a PREREQUISITE unless the package bundles its installer.
$dockerExe = (Get-Command docker.exe).Source
if (-not $dockerExe) { $dockerExe = Join-Path $env:ProgramFiles 'Docker\Docker\resources\bin\docker.exe'; if (-not (Test-Path $dockerExe)) { $dockerExe = $null } }
if (-not $dockerExe) { $dockerExe = Join-Path $env:LOCALAPPDATA 'Programs\DockerDesktop\resources\bin\docker.exe'; if (-not (Test-Path $dockerExe)) { $dockerExe = $null } }
if ($dockerExe) { Add INFO Docker 'Docker Desktop is already installed. It is used as it is; your containers, images and volumes are not changed or removed.' }
elseif ($DockerBundled) { Add INFO Docker 'Docker Desktop is not installed; the AI step installs it (Windows asks for administrator approval once and a restart is likely).' }
else { Add FAIL Docker 'Docker Desktop is not installed. It is a prerequisite of the local AI assistant: install Docker Desktop (docker.com) and start it once, then open "Set up the local AI assistant" in the Start menu.' }

# Disk space where Docker keeps its data (LOCALAPPDATA's drive): about 15 GB when Docker must be installed, about 10 GB for the image and model otherwise.
$need = if ($dockerExe -or -not $DockerBundled) { 10 } else { 15 }
$sys = Get-PSDrive -Name (($env:LOCALAPPDATA).Substring(0, 1))
$freeDisk = $sys.Free / $GB
if ($freeDisk -lt $need) { Add FAIL Disk ("{0:N1} GB free on {1}: for the local AI assistant; at least {2} GB are required." -f $freeDisk, $sys.Name, $need) }
else { Add OK Disk ("{0:N1} GB free on {1}:" -f $freeDisk, $sys.Name) }

# Hardware virtualization (needed by WSL 2 / Docker). Already running Hyper-V means it is on.
$cs = Get-CimInstance Win32_ComputerSystem
$virt = [bool]$cs.HypervisorPresent -or [bool](Get-CimInstance Win32_Processor | Select-Object -First 1).VirtualizationFirmwareEnabled
if (-not $virt) {
  $t = 'Hardware virtualization (Intel VT-x / AMD-V) is switched off in the BIOS. Enable it in the BIOS/UEFI settings, then run Setup again.'
  if ($dockerExe -or -not $DockerBundled) { Add WARN Virtualization $t } else { Add FAIL Virtualization $t }
} else { Add OK Virtualization 'on' }

# WSL 2
$wslOk = $false
if (Get-Command wsl.exe) { & wsl.exe --status *> $null; $wslOk = ($LASTEXITCODE -eq 0) }
if ($wslOk) { Add OK WSL 'WSL 2 is available' } elseif ($DockerBundled) { Add INFO WSL 'WSL 2 is not set up yet; the AI step enables it (administrator approval, then a restart).' }
else { Add INFO WSL 'WSL 2 is not set up; Docker Desktop needs it (its installer sets it up).' }

# Native Ollama: never stopped or uninstalled; Eko-DT's container takes the next free port.
$ollama = Get-NetTCPConnection -LocalPort 11434 -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
if ($ollama) { Add INFO Ollama 'Another Ollama already uses port 11434. It is left running; Eko-DT''s own AI container uses the next free port.' }
else { Add OK Ollama 'port 11434 is free' }

# Port 8000 is where Eko-DT's server runs; start_viewer.py ends whatever else is listening there.
if (Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue) { Add WARN Port8000 'Another program is listening on port 8000. Starting Eko-DT ends that program.' }

# Administrator rights: not needed to install Eko-DT; Windows asks (UAC) only for the Docker/WSL step.
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
Add INFO Administrator ($(if ($admin) { 'Setup runs as administrator.' } else { 'Setup runs as a normal user; Windows asks for administrator approval only if something must be installed.' }))

$lines | Set-Content -LiteralPath $Out -Encoding ASCII
exit 0
