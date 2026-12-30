# Stops ONLY the Eko-DT backend that was started from a particular install folder, so an upgrade or uninstall can replace or remove its files. It never touches another
# installation's backend, the user's own Python, Docker, Ollama, or the AI container/model: those are shared and prepared once on the first run.
#
# The installer passes -AppDir "<install folder>" (its {app}). The launcher runs, from <AppDir>\backend, `uv run ... python -m local_ai.cli run`, which starts a Python
# that serves the viewer. We match processes whose command line mentions local_ai.cli AND whose path is inside this AppDir, then stop each with its child tree.
param(
  [Parameter(Mandatory = $true)] [string] $AppDir,
  [switch] $Uninstall
)

$ErrorActionPreference = 'SilentlyContinue'

# Normalise for a case-insensitive "is inside this install" test.
$root = ([System.IO.Path]::GetFullPath($AppDir)).TrimEnd('\')
if (-not $root) { exit 0 }
$rootLower = $root.ToLowerInvariant()

function Stop-Tree([int] $procId) {
  # Depth-first: stop children before the parent so nothing is re-parented and left running.
  foreach ($child in Get-CimInstance Win32_Process -Filter "ParentProcessId = $procId") {
    Stop-Tree ([int] $child.ProcessId)
  }
  Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
}

# The installer's bundled backend (backend\eko-backend.exe, compiled by scripts/buildBackend.ts) runs as that program itself (`run`, then `viewer`, then `serve`): match its exact path.
$bundledExe = ($root + '\backend\eko-backend.exe').ToLowerInvariant()

$targets = @()
foreach ($p in Get-CimInstance Win32_Process) {
  if ($p.ExecutablePath -and $p.ExecutablePath.ToLowerInvariant() -eq $bundledExe) {
    $targets += [int] $p.ProcessId
    continue
  }
  $cmd = $p.CommandLine
  if (-not $cmd) { continue }
  $cmdLower = $cmd.ToLowerInvariant()
  # The launcher's own process, the uv runner, and the Python it starts all carry the install path or the module name on their command line.
  $mentionsEko = ($cmdLower -match 'local_ai\.cli') -or ($cmdLower -match 'start_viewer_windows\.bat')
  if ($mentionsEko -and $cmdLower.Contains($rootLower)) {
    $targets += [int] $p.ProcessId
  }
}

foreach ($procId in ($targets | Select-Object -Unique)) {
  Stop-Tree $procId
}

# An uninstall also stops the shared AI when no other Eko-DT is running to use it. Its wsl.exe and wslhost.exe outlive the app, and those an older version started run from this install
# folder, which Windows then refuses to delete. Nothing of the AI is removed: the next start of any Eko-DT starts it again.
if ($Uninstall) {
  $all = @(Get-CimInstance Win32_Process)
  $others = @($all | Where-Object { $_.Name -eq 'eko-backend.exe' -or $_.CommandLine -match 'local_ai\.cli|start_viewer|uvicorn\S* (main|project_hub):app' })
  $ai = @($all | Where-Object { ($_.Name -eq 'wsl.exe' -and $_.CommandLine -match '-d EkoDT-Ubuntu ') -or ($_.Name -eq 'wslhost.exe' -and $_.CommandLine -match '--distro-id') })
  if ($ai.Count -and -not $others.Count) {
    $end = Start-Process wsl.exe -ArgumentList '--terminate', 'EkoDT-Ubuntu' -WindowStyle Hidden -WorkingDirectory ([Environment]::SystemDirectory) -PassThru
    if ($end) { [void] $end.WaitForExit(20000) }
    Start-Sleep -Seconds 1
  }
}

exit 0
