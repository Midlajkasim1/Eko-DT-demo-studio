"""Windows 10 (2004+) and 11: Docker Engine CE inside a DEDICATED WSL 2 distro, EkoDT-Ubuntu, imported from Canonical's official Ubuntu image (pinned, SHA-256 verified).

What it touches: Windows' WSL feature (only if missing, one administrator approval, maybe one restart) and the one distro it creates itself. What it never touches: any other WSL
distro (your own Ubuntu, docker-desktop), Docker Desktop, or a native Windows Ollama. It never unregisters or deletes a distro. Inside EkoDT-Ubuntu, systemd runs the Docker daemon,
Windows interop and the Windows PATH are switched off (so no Windows docker.exe can be reached from there) and the Windows drives are not mounted.

Every command in the distro goes through `wsl.exe --exec` (no shell, so no quoting surprises); the docker CLI prefix handed to the shared code is
    wsl.exe -d EkoDT-Ubuntu -u root --exec docker
The container's port is published on the distro's 127.0.0.1:11435 and reaches Windows through WSL's localhost forwarding.

With an offline AI pack (ai_pack.py) the distro is imported from the pack instead (Docker, the image and the model already in it) and a missing WSL is installed from the
pack's wsl.msi: nothing is downloaded.
"""
import os
import re
import shutil
import subprocess
import tempfile
import time
from dataclasses import dataclass, field
from typing import Optional

from . import ai_pack
from . import constants as C
from .docker_install import ubuntu_install_script
from .downloader import pin_for
from .errors import ApprovalDeclined, PortConflict, RestartRequired, SetupError
from .runner import Result
from .setup_manager import Context

DISTRO = C.WSL_DISTRO
GIB = 1024 ** 3
MIN_RAM = int(7.5 * GIB)
MIN_FREE = 15 * GIB
PREFIX = ["wsl.exe", "-d", DISTRO, "-u", "root", "--exec", "docker"]
# CREATE_NEW_PROCESS_GROUP | CREATE_NO_WINDOW: a console of its own that is never shown, so it outlives this program. Not DETACHED_PROCESS: Windows then ignores
# CREATE_NO_WINDOW, and wsl.exe (which starts a second wsl.exe) opened an empty black window.
HIDDEN = 0x200 | 0x08000000
KEEPALIVE = ["sleep", "2147483646"]                    # a process that keeps the distro (and its Docker daemon) running; a distro with nothing running is shut down by WSL
WSL_CONF = "[boot]\nsystemd=true\n\n[interop]\nenabled=false\nappendWindowsPath=false\n\n[automount]\nenabled=false\n"
VIRT_TEXT = "Hardware virtualization is turned off on this PC and WSL 2 needs it. Ask IT to turn on Intel VT-x / AMD-V in the BIOS/UEFI settings, then start Eko-DT again."
CIM = ('$c = Get-CimInstance Win32_ComputerSystem; $p = Get-CimInstance Win32_Processor | Select-Object -First 1; '
       '"$($c.HypervisorPresent)|$($p.VirtualizationFirmwareEnabled)|$($c.TotalPhysicalMemory)"')
MEMORY = '$o = Get-CimInstance Win32_OperatingSystem; "$($o.FreePhysicalMemory)|$($o.TotalVisibleMemorySize)"'          # both in KB; read-only
NO_RESOURCES = "ERROR_NO_SYSTEM_RESOURCES"             # what WSL says when Windows cannot give its virtual machine the resources it asks for
RETRY_WAITS = (10, 20, 30)                             # seconds before each new try when it does: a moment later Windows usually can
WSL_SERVICE_ERROR = re.compile(r"Error code:\s*Wsl/|Wsl/Service/")           # WSL's OWN failure (it could not run the command at all), as opposed to the command's own answer
OWNER = ("Get-NetTCPConnection -State Listen -LocalPort {port} -ErrorAction SilentlyContinue | ForEach-Object "
         "{{ (Get-Process -Id $_.OwningProcess -ErrorAction SilentlyContinue).ProcessName }}")
FOREIGN_OWNERS = ("com.docker", "docker", "vpnkit", "ollama")      # programs that must never be mistaken for Eko-DT's container
FEATURE_WSL, FEATURE_VMP = "Microsoft-Windows-Subsystem-Linux", "VirtualMachinePlatform"
# Read-only and needs no administrator rights: Win32_OptionalFeature.InstallState is 1 enabled, 2 disabled, 3 absent. LastBootUpTime tells whether Windows restarted since the install.
FEATURES = ('Get-CimInstance Win32_OptionalFeature -Filter "Name=\'Microsoft-Windows-Subsystem-Linux\' OR Name=\'VirtualMachinePlatform\'" | '
            'ForEach-Object { "$($_.Name)=$($_.InstallState)" }')
BOOT = '(Get-CimInstance Win32_OperatingSystem).LastBootUpTime.ToString("s")'
# Runs elevated, once. `wsl --install --no-distribution` (or, with an offline AI pack, the pack's wsl.msi) installs only the WSL components (never a distribution); then each of the two Windows features is verified and, if it is
# still not enabled (older Windows 10 builds do not know `wsl --install`, which can also exit 0 having done nothing), enabled with DISM. Everything it prints goes to the log file.
# 3010 = a restart is needed. It never restarts Windows itself.
ELEVATED_WSL = r"""$ErrorActionPreference = 'Continue'
$log = '__LOG__'
function Say($t) { Add-Content -LiteralPath $log -Value $t -Encoding UTF8 }
try {
  $env:WSL_UTF8 = '1'
  $msi = '__MSI__'
  if ($msi) {
    Say "> msiexec.exe /i $msi /qn /norestart"
    $p = Start-Process -FilePath msiexec.exe -ArgumentList @('/i', ('"' + $msi + '"'), '/qn', '/norestart') -Wait -PassThru
    $wslCode = $p.ExitCode
    if ($wslCode -eq 1641) { $wslCode = 3010 }
  } else {
    Say '> wsl.exe --install --no-distribution'
    & wsl.exe --install --no-distribution 2>&1 | Out-String | ForEach-Object { Say $_ }
    $wslCode = $LASTEXITCODE
  }
  $restart = ($wslCode -eq 3010)
  foreach ($f in 'Microsoft-Windows-Subsystem-Linux', 'VirtualMachinePlatform') {
    $s = (Get-WindowsOptionalFeature -Online -FeatureName $f -ErrorAction SilentlyContinue).State
    Say "$f : $s"
    if ($s -eq 'Enabled') { continue }
    if ($s -eq 'EnablePending') { $restart = $true; continue }
    Say "> dism.exe /online /enable-feature /featurename:$f"
    & dism.exe /online /enable-feature /featurename:$f /all /norestart 2>&1 | Out-String | ForEach-Object { Say $_ }
    $d = $LASTEXITCODE
    if ($d -eq 3010) { $restart = $true } elseif ($d -ne 0) { Say "dism exit code $d"; exit $d }
  }
  if ($restart) { exit 3010 }
  if ($wslCode -ne 0) { exit $wslCode }
  exit 0
} catch { Say $_.Exception.Message; exit 2 }
"""
IT_HINT = ("If you cannot approve administrator prompts on this PC, ask IT to run `wsl --install --no-distribution` once as administrator, then restart Windows and start Eko-DT again.")
POLICY_CODES = {0x800F0954, 0x800F0950, 0x800F0906, 0x800F081F, 0x800F0922}      # Windows Update / WSUS / a policy stops "Features on Demand" from being installed
POLICY_TEXT = re.compile(r"group policy|WSUS|blocked by|disabled by (your|an) administrator|administrator has|not allowed", re.I)
VM_START_FAILED = re.compile(r"0x80370102|0x80370114|0x80370110|Virtual Machine Platform|virtualization", re.I)       # what `wsl --import --version 2` says when WSL 2 cannot start a VM
APPROVE_WSL = ("Eko-DT needs Windows' WSL 2 (a built-in Windows feature) for its private AI environment. Windows will ask for administrator approval once and may need to "
               "restart. Nothing else on this PC is changed. Continue?")
APPROVE_DISTRO = (f"Eko-DT will create its own private Linux environment named {DISTRO} for the AI service (about 350 MB to download, about 6 GB on disk), install Docker Engine "
                  "in it and download the AI model (about 2.5 GB). Your own WSL distributions, Docker Desktop and any Ollama on this PC are not used or changed. Continue?")
APPROVE_DISTRO_PACK = (f"Eko-DT will create its own private Linux environment named {DISTRO} for the AI service from the offline AI pack (nothing is downloaded; about "
                       "{size} GB on disk). Your own WSL distributions, Docker Desktop and any Ollama on this PC are not used or changed. Continue?")


@dataclass
class WindowsState:
    virtualization: Optional[bool] = None          # None: could not be read (never reported as off)
    ram: Optional[int] = None
    free: int = 0
    wsl_ok: bool = False
    wsl_version: Optional[tuple] = None
    distros: list = field(default_factory=list)
    features: dict = field(default_factory=dict)   # Windows optional feature -> True enabled / False disabled or absent; a feature that could not be read is missing (never "off")
    boot: Optional[str] = None                     # when Windows last started, "YYYY-MM-DDTHH:MM:SS" local time (None: could not be read)

    @property
    def has_distro(self) -> bool:
        return DISTRO in self.distros

    @property
    def needs_wsl_install(self) -> bool:
        """WSL does not work, or it works but Virtual Machine Platform (which every WSL 2 distro needs) is off. The older Microsoft-Windows-Subsystem-Linux feature is only needed
        when WSL does not work at all: the Store version of WSL runs without it, so it being off is not a reason to ask for administrator rights."""
        return not self.wsl_ok or self.features.get(FEATURE_VMP) is False


def clean(text: str) -> str:
    """wsl.exe may answer in UTF-16 (NULs between letters) or with a BOM when WSL_UTF8 is not honoured."""
    return (text or "").replace("\x00", "").replace("ï»¿", "")


class Strategy:
    name = "windows-wsl"
    mem: Optional[tuple] = None          # (available, total) bytes as last read by report_memory, for the messages

    # â”€â”€ wsl.exe â”€â”€
    def wsl(self, ctx: Context, args: list, *, root: bool = False, distro: bool = True, timeout: float = 120, stdin: Optional[str] = None) -> Result:
        cmd = ["wsl.exe"] + (["-d", DISTRO] if distro else []) + (["-u", "root"] if root and distro else []) + [str(a) for a in args]
        env = dict(ctx.env)
        env["WSL_UTF8"] = "1"
        ctx.rep.debug("wsl: " + " ".join(cmd[1:]))
        for wait in (*RETRY_WAITS, None):
            try:
                got = ctx.run(cmd, timeout=timeout, env=env, stdin=stdin)
            except subprocess.TimeoutExpired:
                raise SetupError("Windows' WSL did not respond in time. Restart the computer and start Eko-DT again; if it keeps failing, see the diagnostic log.") from None
            except OSError:
                return Result(1, "", "wsl.exe could not be run")
            result = Result(got.returncode, clean(got.stdout), clean(got.stderr))
            if wait is None or result.returncode == 0 or NO_RESOURCES not in result.stdout + result.stderr:
                break
            ctx.rep.info(f"WSL could not start its virtual machine ({NO_RESOURCES}); trying again in {wait} s")
            time.sleep(wait)                               # (the virtual machine never started, so the command did not run: running it again is safe)
        self.guard(ctx, result, in_distro=distro)
        return result

    def guard(self, ctx: Context, got: Result, in_distro: bool) -> None:
        """WSL's own failure to start (its virtual machine, or the distro) is not the answer of the command that was run, so it must never be read as "no systemd", "Docker is not
        installed" or the like. It stops the setup with the real reason, and WSL's original message goes to the log. Windows without enough free resources
        (ERROR_NO_SYSTEM_RESOURCES) gets its own clear message."""
        if got.returncode == 0:
            return
        text = (got.stdout + "\n" + got.stderr).strip()
        if NO_RESOURCES in text:
            ctx.rep.error("WSL could not start its virtual machine; WSL's own message: " + text[-1200:])
            raise SetupError(self.no_resources_message())
        if in_distro and WSL_SERVICE_ERROR.search(text):
            ctx.rep.error("WSL could not run a command in the private Linux environment; WSL's own message: " + text[-1200:])
            raise SetupError(self.start_failed_message(text))

    def no_resources_message(self) -> str:
        note = f" Windows reports about {self.mem[0] / GIB:.1f} GB of memory available right now." if self.mem else ""
        return ("Windows does not have enough free resources right now to start the private Linux environment (WSL reported ERROR_NO_SYSTEM_RESOURCES)." + note
                + " Nothing else was changed. Close programs you do not need, such as web browsers, and start Eko-DT again.")

    def start_failed_message(self, text: str) -> str:
        first = next((l.strip() for l in (text or "").splitlines() if l.strip()), "WSL gave no details")
        return (f"Windows' WSL could not start the private Linux environment ({first[:160]}). Nothing else was changed. Restart the computer and start Eko-DT again; "
                "if it keeps failing, see the diagnostic log.")

    def elevated(self, ctx: Context, script: str) -> int:
        """Runs the script as administrator (one UAC prompt). 1223 when the prompt was declined."""
        fd, path = tempfile.mkstemp(suffix=".ps1", prefix="eko-dt-setup-")
        with os.fdopen(fd, "w", encoding="utf-8-sig") as f:
            f.write(script)
        try:
            outer = ("try { $p = Start-Process -FilePath powershell.exe -Verb RunAs -Wait -PassThru -WindowStyle Hidden "
                     "-ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('\"' + $env:EKO_ELEVATED_SCRIPT + '\"')); exit $p.ExitCode } catch { exit 1223 }")
            done = ctx.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", outer], timeout=3600, env=dict(ctx.env, EKO_ELEVATED_SCRIPT=path), stdin=None)
            return done.returncode
        except (OSError, subprocess.SubprocessError):
            return 2
        finally:
            try:
                os.remove(path)
            except OSError:
                pass

    # â”€â”€ read-only inspection (also used by `doctor` and the real-machine test plan) â”€â”€
    def free_bytes(self, path: str) -> int:
        probe = path
        while probe and not os.path.exists(probe):
            parent = os.path.dirname(probe)
            if parent == probe:
                break
            probe = parent
        try:
            return shutil.disk_usage(probe or ".").free
        except OSError:
            return 1 << 62

    def inspect(self, ctx: Context) -> WindowsState:
        s = WindowsState(free=self.free_bytes(ctx.data_dir))
        got = ctx.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", CIM], timeout=60, env=None, stdin=None)
        parts = (got.stdout or "").strip().split("|") if got.returncode == 0 else []
        if len(parts) == 3:
            s.virtualization = True if "True" in parts[:2] else (False if parts[0] == "False" and parts[1] == "False" else None)
            s.ram = int(parts[2]) if parts[2].isdigit() else None
        feats = ctx.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", FEATURES], timeout=60, env=None, stdin=None)
        for line in (feats.stdout or "").splitlines() if feats.returncode == 0 else []:
            name, _, value = line.strip().partition("=")
            if name in (FEATURE_WSL, FEATURE_VMP) and value.strip() in ("1", "2", "3"):
                s.features[name] = value.strip() == "1"
        boot = ctx.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", BOOT], timeout=60, env=None, stdin=None)
        text = (boot.stdout or "").strip() if boot.returncode == 0 else ""
        s.boot = text if re.fullmatch(r"\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d", text) else None
        status = self.wsl(ctx, ["--status"], distro=False, timeout=60)
        version = self.wsl(ctx, ["--version"], distro=False, timeout=60)
        m = re.search(r"(\d+)\.(\d+)\.(\d+)", version.stdout) if version.returncode == 0 else None
        s.wsl_version = tuple(int(x) for x in m.groups()) if m else None
        s.wsl_ok = status.returncode == 0 and bool(self.wsl(ctx, ["--list", "--quiet"], distro=False, timeout=60).returncode == 0)
        if s.wsl_ok:
            s.distros = [l.strip() for l in self.wsl(ctx, ["--list", "--quiet"], distro=False, timeout=60).stdout.splitlines() if l.strip()]
        return s

    # â”€â”€ the steps â”€â”€
    def check_prerequisites(self, ctx: Context, s: WindowsState, pack: Optional[ai_pack.Pack] = None) -> None:
        if s.virtualization is False:
            raise SetupError(VIRT_TEXT)
        if s.ram is not None and s.ram < MIN_RAM:
            raise SetupError(f"This PC has {s.ram / GIB:.1f} GB of memory; the AI environment needs at least 8 GB. Nothing was installed.")
        need = MIN_FREE if pack is None or s.has_distro else max(MIN_FREE, int(pack.unpacked * 1.1) + 2 * GIB)
        if s.free < need:
            raise SetupError(f"There is not enough free disk space ({s.free / GIB:.1f} GB): about {-(-need // GIB)} GB are needed for the AI environment and the model. Nothing was installed.")

    def restarted_since_install(self, ctx: Context, s: WindowsState) -> Optional[bool]:
        """After an installation that asked for a restart: has Windows restarted since? None when there is no such request, or it cannot be told."""
        pending = ctx.state.restart_pending
        if not pending or not s.boot or not pending.get("at"):
            return None
        return s.boot >= pending["at"]

    def wait_for_restart(self, ctx: Context, s: WindowsState) -> None:
        """Started again without restarting Windows: nothing is asked or installed a second time, the person is only told to restart."""
        if self.restarted_since_install(ctx, s) is False:
            raise RestartRequired("WSL 2 was installed, but Windows has not been restarted since.")

    def install_wsl(self, ctx: Context, s: WindowsState, pack: Optional[ai_pack.Pack] = None) -> None:
        if self.restarted_since_install(ctx, s):
            ctx.rep.error(f"WSL is still not usable after the restart (wsl ok={s.wsl_ok}, features={s.features}); the installation is not repeated")
            raise SetupError("WSL 2 was installed and Windows was restarted, but WSL 2 still does not work on this PC (the installation is not repeated). Open a command prompt and run "
                             "`wsl --update` and `wsl --status`, or ask IT to check that 'Windows Subsystem for Linux' and 'Virtual Machine Platform' are enabled and not blocked by a policy. "
                             "Details are in the diagnostic log.")
        if not ctx.approve(APPROVE_WSL):
            raise ApprovalDeclined("Administrator approval was not given, so Windows' WSL 2 was not installed. Nothing was changed. " + IT_HINT)
        ctx.rep.info(f"installing WSL 2: wsl ok={s.wsl_ok}, Windows features={s.features or 'not readable'}")
        ctx.rep.user(C.MSG_INSTALLING)
        msi = ""
        if pack is not None and pack.wsl_msi is not None:
            ai_pack.check(pack.wsl_msi, ctx.rep, "wsl.msi")
            msi = pack.wsl_msi.path
            ctx.rep.info(f"WSL is installed from the offline AI pack: {msi}")
        fd, log = tempfile.mkstemp(suffix=".log", prefix="eko-dt-wsl-install-")
        os.close(fd)
        try:
            code = self.elevated(ctx, ELEVATED_WSL.replace("__LOG__", log.replace("'", "''")).replace("__MSI__", msi.replace("'", "''")))
            try:
                with open(log, encoding="utf-8-sig", errors="replace") as f:
                    text = f.read().strip()
            except OSError:
                text = ""
        finally:
            try:
                os.remove(log)
            except OSError:
                pass
        ctx.rep.info(f"WSL installation exit code {code}" + (f"; its output: {text[-1500:]}" if text else ""))
        if code == 1223:
            raise ApprovalDeclined("Administrator approval was not given, so Windows' WSL 2 was not installed. Nothing was changed. " + IT_HINT)
        if code not in (0, 3010):
            raise SetupError(self.install_failure(code, text))
        after = self.inspect(ctx)
        if code == 3010 or not after.wsl_ok or after.features.get(FEATURE_VMP) is False:
            raise RestartRequired("WSL 2 was installed and Windows must restart to finish.")

    def install_failure(self, code: int, text: str) -> str:
        """The installer's own failure, in words: a policy or update server that blocks the Windows features, missing administrator rights, an unsupported Windows, or just the code."""
        tag = f"(code {code})"
        if (code & 0xFFFFFFFF) in POLICY_CODES or POLICY_TEXT.search(text):
            return (f"Windows would not install WSL 2 on this PC {tag}: a company policy or an update server is blocking the Windows features it needs. Nothing else was changed. "
                    "Ask IT to enable 'Windows Subsystem for Linux' and 'Virtual Machine Platform' (or to run `wsl --install --no-distribution` as administrator), then restart Windows "
                    "and start Eko-DT again. Details are in the diagnostic log.")
        if code in (5, 740) or (code & 0xFFFFFFFF) == 0x80070005:
            return f"Windows did not give the installer administrator rights {tag}, so WSL 2 was not installed. Nothing was changed. " + IT_HINT
        if code == 50:
            return f"This edition or version of Windows does not support WSL 2 {tag}. Nothing was changed. Details are in the diagnostic log."
        return (f"Installing WSL 2 stopped (code {code}). Details are in the diagnostic log. Ask IT to enable 'Windows Subsystem for Linux' and 'Virtual Machine Platform', "
                "or to run `wsl --install --no-distribution` as administrator.")

    def update_wsl_if_needed(self, ctx: Context) -> None:
        """After a restart on an older Windows 10 the WSL package may still be missing: `wsl --update` needs no administrator rights."""
        self.wsl(ctx, ["--update"], distro=False, timeout=900)

    def create_distro(self, ctx: Context, pack: Optional[ai_pack.Pack] = None) -> None:
        ask = APPROVE_DISTRO if pack is None else APPROVE_DISTRO_PACK.replace("{size}", f"{pack.unpacked / GIB:.0f}")
        if not ctx.approve(ask):
            raise ApprovalDeclined(f"Nothing was installed: the private Linux environment {DISTRO} was not created. Start Eko-DT again when you are ready.")
        ctx.rep.user(C.MSG_INSTALLING)
        if pack is not None:                                    # the offline AI pack: the distro with Docker, the image and the model in it (checked first: a copy can be cut short)
            ai_pack.check(pack.distro, ctx.rep, "Linux environment")
            rootfs = pack.distro.path
        else:
            arch = "windows-x86_64" if ctx.platform.arch == "x86_64" else "windows-arm64"
            pin = pin_for("ubuntu-rootfs", arch)
            rootfs = ctx.downloader(pin, os.path.join(ctx.data_dir, "downloads", "ubuntu-rootfs.tar.gz"), ctx.rep, label="the Ubuntu image")
        where = os.path.join(ctx.data_dir, "wsl", DISTRO)
        os.makedirs(where, exist_ok=True)
        got = self.wsl(ctx, ["--import", DISTRO, where, rootfs, "--version", "2"], distro=False, timeout=1800)
        if got.returncode != 0:
            said = (got.stderr or got.stdout).strip()
            ctx.rep.error("wsl --import failed: " + said[-600:])
            if VM_START_FAILED.search(said):                    # nothing was created: WSL 2 cannot run a virtual machine here
                raise SetupError("WSL 2 could not start a virtual machine, so the private Linux environment was not created. Either hardware virtualization (Intel VT-x / AMD-V) is turned "
                                 "off in the BIOS/UEFI settings, or Windows' 'Virtual Machine Platform' feature is not active yet (restart Windows once). Nothing was installed.")
            raise SetupError(f"The private Linux environment could not be created. If WSL 2 was just installed, restart Windows and start Eko-DT again; details are in the diagnostic log.")
        if pack is None:
            try:
                os.remove(rootfs)                               # the image is in the distro now (the pack's file is never removed)
            except OSError:
                pass
        self.write_wsl_conf(ctx)
        self.wsl(ctx, ["--terminate", DISTRO], distro=False)    # so that systemd starts at the next use

    def write_wsl_conf(self, ctx: Context) -> None:
        got = self.wsl(ctx, ["--exec", "sh", "-c", "cat > /etc/wsl.conf"], root=True, stdin=WSL_CONF)
        if got.returncode != 0:
            ctx.rep.error("writing /etc/wsl.conf failed: " + (got.stdout + got.stderr).strip()[-600:])
            raise SetupError(f"The private Linux environment could not be configured ({((got.stderr or got.stdout).strip() or 'no details')[:200]}). See the diagnostic log.")

    def pid1_comm(self, ctx: Context) -> str:
        """What runs as PID 1 in the distro. A query that did not work says nothing about systemd, so it is an error here, never "not systemd"."""
        got = self.wsl(ctx, ["--exec", "cat", "/proc/1/comm"], root=True)
        comm = got.stdout.strip()
        if got.returncode != 0 or not comm:
            ctx.rep.error(f"PID 1 of {DISTRO} could not be read (exit {got.returncode}): " + (got.stdout + got.stderr).strip()[-600:])
            raise SetupError(self.start_failed_message(got.stdout + "\n" + got.stderr))
        return comm

    def pid1_is_systemd(self, ctx: Context) -> bool:
        return self.pid1_comm(ctx) == "systemd"

    def ensure_systemd(self, ctx: Context) -> bool:
        """True when systemd runs the distro. Microsoft's page lists the [boot] settings as Windows 11 only while the Store WSL supports systemd on Windows 10 in practice: if it does not
        run here, that is not an error: Docker's daemon is then started directly (dockerd as the process that also keeps the distro alive)."""
        if self.pid1_is_systemd(ctx):
            return True
        self.write_wsl_conf(ctx)
        self.wsl(ctx, ["--terminate", DISTRO], distro=False)
        ok = self.pid1_is_systemd(ctx)
        ctx.rep.info(f"systemd in {DISTRO}: {'running' if ok else 'not available, dockerd will be started directly'}")
        return ok

    def docker_installed(self, ctx: Context) -> bool:
        return self.wsl(ctx, ["--exec", "docker", "--version"], root=True).returncode == 0

    def docker_active(self, ctx: Context) -> bool:
        """The daemon answers (works with or without systemd)."""
        return self.wsl(ctx, ["--exec", "docker", "info"], root=True, timeout=30).returncode == 0

    def start_dockerd(self, ctx: Context) -> None:
        """No systemd: run dockerd itself in a detached wsl.exe. It is a process of the distro, so it also keeps the distro running; its output goes to /var/log/dockerd.log."""
        flags = HIDDEN
        ctx.popen(["wsl.exe", "-d", DISTRO, "-u", "root", "--exec", "sh", "-c", "exec dockerd > /var/log/dockerd.log 2>&1"], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                  stderr=subprocess.DEVNULL, creationflags=flags, close_fds=True)

    def ensure_docker_engine(self, ctx: Context, systemd: bool = True) -> None:
        if not self.docker_installed(ctx):
            ctx.rep.user(C.MSG_INSTALLING)
            proxy = [f"{k}={v}" for k, v in sorted(ctx.env.items()) if k in C.PROXY_VARS and v]
            got = self.wsl(ctx, ["--exec"] + (["env"] + proxy if proxy else []) + ["sh", "-s"], root=True, stdin=ubuntu_install_script(upgrade=True, systemd=systemd), timeout=3600)
            ctx.rep.info("docker install script: " + (got.stdout + got.stderr).strip()[-1200:])
            if got.returncode == 22:
                raise SetupError("Docker's signing key could not be verified, so Docker Engine was not installed. Nothing was changed outside the private Linux environment.")
            if got.returncode != 0:
                raise SetupError("Docker Engine could not be installed in the private Linux environment. Check the internet connection and the proxy settings, then start Eko-DT again; "
                                 "details are in the diagnostic log.")
        if not self.docker_active(ctx):
            if systemd:
                self.wsl(ctx, ["--exec", "systemctl", "start", "docker"], root=True, timeout=120)
            else:
                self.start_dockerd(ctx)
        deadline = time.monotonic() + 60
        while not self.docker_active(ctx):
            if time.monotonic() > deadline:
                raise SetupError("Docker Engine did not start in the private Linux environment. Restart the computer and start Eko-DT again; see the diagnostic log.")
            time.sleep(1.0)

    def keepalive_running(self, ctx: Context) -> bool:
        return self.wsl(ctx, ["--exec", "pgrep", "-f", " ".join(KEEPALIVE)], root=True).returncode == 0

    def ensure_keepalive(self, ctx: Context) -> None:
        """WSL stops a distro that has nothing running, and its Docker daemon with it: one quiet background process keeps it up until the user signs out."""
        if self.keepalive_running(ctx):
            return
        flags = HIDDEN
        ctx.popen(["wsl.exe", "-d", DISTRO, "-u", "root", "--exec"] + KEEPALIVE, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=flags, close_fds=True)
        deadline = time.monotonic() + 15
        while not self.keepalive_running(ctx) and time.monotonic() < deadline:
            time.sleep(0.5)

    # ── available memory: a diagnostic only (nothing is closed, changed or required) ──
    def memory_status(self, ctx: Context) -> Optional[tuple]:
        """(available, total) physical memory in bytes, read from Windows, or None."""
        got = ctx.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", MEMORY], timeout=30, env=None, stdin=None)
        parts = [p.strip() for p in (got.stdout or "").strip().split("|")] if got.returncode == 0 else []
        return (int(parts[0]) * 1024, int(parts[1]) * 1024) if len(parts) == 2 and all(p.isdigit() for p in parts) else None

    def wsl_memory_limit(self, ctx: Context, total: int) -> int:
        """What WSL's virtual machine may use: `memory=` in %USERPROFILE%\\.wslconfig when it is set (read only), else WSL's own default, half of this PC's memory."""
        try:
            with open(os.path.join(ctx.env.get("USERPROFILE") or os.path.expanduser("~"), ".wslconfig"), encoding="utf-8", errors="replace") as f:
                text = f.read()
        except OSError:
            text = ""
        m = re.search(r"(?im)^\s*memory\s*=\s*([0-9]+(?:\.[0-9]+)?)\s*(GB|MB|G|M)?\s*$", text)
        if m:
            return int(float(m.group(1)) * (GIB if (m.group(2) or "GB").upper().startswith("G") else 1024 ** 2))
        return total // 2

    def report_memory(self, ctx: Context) -> None:
        """Logs the available memory before WSL is started and, when the distro is not running yet and less is available than WSL's virtual machine may use, adds a warning to the log.
        There is no minimum of Eko-DT's own: the figure compared with is WSL's own limit. It only informs, and only in setup.log unless EKO_DT_SHOW_MEMORY_WARNING=1 puts it on the screen
        too; the start is attempted anyway, and a start that really fails is always reported on the screen (guard)."""
        mem = self.mem = self.memory_status(ctx)
        if mem is None:
            ctx.rep.info("memory: available memory could not be read")
            return
        free, total = mem
        limit = self.wsl_memory_limit(ctx, total)
        listed = self.wsl(ctx, ["--list", "--running", "--quiet"], distro=False, timeout=60)
        running = listed.returncode == 0 and DISTRO in [l.strip() for l in listed.stdout.splitlines()]
        ctx.rep.info(f"memory: {free / GIB:.1f} GB available of {total / GIB:.1f} GB; WSL's virtual machine may use up to {limit / GIB:.1f} GB; {DISTRO} is "
                     f"{'already running' if running else 'not running'}")
        if not running and free < limit:
            note = (f"Windows reports {free / GIB:.1f} GB of memory available, and the private Linux environment may use up to {limit / GIB:.1f} GB while it runs. If it does not "
                    "start, close programs you do not need (for example web browsers) and start Eko-DT again.")
            ctx.rep.warn(note)
            if ctx.env.get("EKO_DT_SHOW_MEMORY_WARNING") == "1":
                ctx.rep.say(note)

    def prepare(self, ctx: Context) -> list:
        state = self.inspect(ctx)
        pack = None if state.has_distro else ai_pack.find(ctx.env, ctx.data_dir, ctx.rep)      # (only read when the distro must still be made)
        self.check_prerequisites(ctx, state, pack)
        self.wait_for_restart(ctx, state)                      # (a repeated launch before the restart: no second installation, no second prompt)
        if not state.wsl_ok and not (pack and pack.wsl_msi):   # (`wsl --update` downloads: not with a pack that brings WSL itself)
            self.update_wsl_if_needed(ctx)                     # (a restart may have just completed an installation)
            state = self.inspect(ctx)
        if state.needs_wsl_install:
            self.install_wsl(ctx, state, pack)
            state = self.inspect(ctx)
        self.report_memory(ctx)                                # (before anything starts WSL's virtual machine)
        if not state.has_distro:
            self.create_distro(ctx, pack)
        ctx.state.mark_done("platform-wsl", DISTRO)
        systemd = self.ensure_systemd(ctx)
        ctx.state.mark_done("systemd", "yes" if systemd else "no")
        self.ensure_docker_engine(ctx, systemd)
        if systemd:
            self.ensure_keepalive(ctx)                         # (without systemd the dockerd process is the keep-alive)
        return list(PREFIX)

    def verify_endpoint(self, ctx: Context) -> None:
        """Who owns 127.0.0.1:11435 on Windows? WSL's localhost forwarding does (a wsl* process). If another program (Docker Desktop's backend, an Ollama) holds the port, Windows
        reaches THAT program, not our container, so the setup stops instead of using it. Anything else is only logged (the owner's name is verified on a real PC)."""
        got = ctx.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", OWNER.format(port=C.HOST_PORT)], timeout=30, env=None, stdin=None)
        names = sorted({l.strip() for l in (got.stdout or "").splitlines() if l.strip()}) if got.returncode == 0 else []
        ctx.rep.info(f"owner of {C.HOST}:{C.HOST_PORT} on Windows: {names or 'not readable'}")
        foreign = [n for n in names if n.lower().startswith(FOREIGN_OWNERS)]
        if foreign:
            raise PortConflict(f"Port {C.HOST_PORT} on this computer belongs to {', '.join(foreign)}, not to Eko-DT's container, so Windows would talk to that program. Eko-DT will not use it. "
                               f"Close it (or stop its container), then start Eko-DT again.")

    def hint_unreachable(self, ctx: Context) -> str:
        """Why Windows may not reach the container: WSL's localhost forwarding switched off in %USERPROFILE%\\.wslconfig."""
        try:
            with open(os.path.join(ctx.env.get("USERPROFILE") or os.path.expanduser("~"), ".wslconfig"), encoding="utf-8", errors="replace") as f:
                text = f.read()
        except OSError:
            text = ""
        if re.search(r"(?im)^\s*localhostForwarding\s*=\s*false", text):
            return "Your .wslconfig turns off WSL's localhost forwarding (localhostForwarding=false), which Windows needs to reach the AI service. Remove that line, run 'wsl --shutdown' and start Eko-DT again."
        return "Windows could not reach the AI service inside WSL through localhost; check .wslconfig and VPN software that changes WSL networking."
