"""LEGACY - superseded by the automatic setup in backend/local_ai/ and the launchers in launchers/. Kept, unused, until its retirement is approved; it is not part of any export.

Docker path of the local AI step (local_ai_setup.py): Ollama in a container, prepared from the offline package next to Start_Viewer_Windows.bat.

The package is the folder eko-llm/ (built by scripts/build_llm_package.py on a machine with Docker and internet access; nothing here downloads anything):
  manifest.json            the model tag, the image tag and id, and the SHA-256 of every file below
  ollama-image.tar         `docker save` of the pinned Ollama image
  models.tar               Ollama's model store holding only the model, as the tar stream `docker cp` reads and writes (it holds Linux symlinks, which
                           cannot be unpacked on Windows without a privilege; it is only ever unpacked inside the container)
  DockerDesktopInstaller.exe, wsl.msi   optional: only used on a PC without Docker Desktop / WSL

Every start of Eko-DT runs DockerOllama.ensure. Each step checks before it acts, so a second run, and the run after a Windows restart, simply continue:
  1. an Ollama already answering on 127.0.0.1:11434 that is not ours (a native one), with or without the model, is never used and left exactly as it is: with
     this package Docker is the required mode, and Eko-DT's own Ollama takes the first free port of 11434..11443 instead. The port is recorded as the
     container's label and in config.local.json (chat.base_url, chat.local_ai_port), so the backend always connects to the Ollama that was checked.
     If Docker cannot be prepared the setup reports why and stops; it never falls back to the native Ollama
  2. Docker: started if installed, else installed from the package (one administrator prompt; WSL features enabled), then a restart is requested and
     Start_Viewer_Windows.bat is registered to run once at the next sign-in, which resumes here
  3. the image is loaded from the package only when Docker lacks it (checksum first)
  4. one container, eko-dt-ollama: created if missing (NVIDIA GPU when Docker can use it, else CPU), started if stopped, recreated only when the package's
     image changed or its port was taken meanwhile. Its port is published on loopback only. --restart unless-stopped brings it back with Docker
  5. the model is copied into the named volume eko-dt-ollama-data only when Ollama does not list it (checksums first); the volume outlives the container,
     an Eko-DT update and a restart, so the model is never copied twice. Nothing here ever removes the volume
  6. a real test question must be answered, and whether the GPU is really used is read from Ollama (/api/ps), not assumed
"""
from __future__ import annotations

import ctypes
import hashlib
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.parse
from typing import Any, Optional

from local_ai_setup import PORT, PORT_SPAN, SetupError

PACKAGE_DIR = "eko-llm"
MANIFEST = "manifest.json"
CONTAINER = "eko-dt-ollama"
VOLUME = "eko-dt-ollama-data"
GIB = 1024 ** 3
MIN_RAM = int(7.5 * GIB)                # an "8 GB" PC; Docker's VM and the model need it
LOW_FREE_RAM = 6 * GIB                 # below this Docker's WSL VM often cannot be created ("insufficient system resources": seen with 1.5 to 4.2 GB free on a 16 GB PC full of browsers)
MIN_FREE_INSTALL = 15 * GIB             # Docker Desktop, the image and the model
MIN_WINDOWS_BUILD = 19045               # Docker Desktop's minimum: Windows 10 22H2
DOCKER_SIGNER = "Docker Inc"
RUNONCE = r"HKCU\Software\Microsoft\Windows\CurrentVersion\RunOnce"
RUNONCE_NAME = "EKO-DT-LocalAI"
ENGINE_WAIT_S = 240
BAT = "Start_Viewer_Windows.bat"


class RestartNeeded(Exception):
    """Windows must restart before the setup can continue; Start_Viewer_Windows.bat runs again at the next sign-in."""


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(4 * 1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


class Package:
    """eko-llm/manifest.json and the files it lists. Paths in it are relative, with forward slashes, inside the package."""

    def __init__(self, folder: str, data: Any):
        if not isinstance(data, dict) or data.get("format") != 1:
            raise SetupError(f"{PACKAGE_DIR}/{MANIFEST} is not a package manifest this version of Eko-DT understands.")
        files = data.get("files")
        if not isinstance(files, dict) or not files:
            raise SetupError(f"{PACKAGE_DIR}/{MANIFEST} lists no files.")
        for rel, digest in files.items():
            parts = str(rel).split("/")
            if not rel or rel.startswith("/") or ":" in rel or ".." in parts or not (isinstance(digest, str) and len(digest) == 64):
                raise SetupError(f"{PACKAGE_DIR}/{MANIFEST} has an invalid entry ({rel}).")
        for key in ("model", "image", "image_tar", "model_tar"):
            if not isinstance(data.get(key), str) or not data[key]:
                raise SetupError(f"{PACKAGE_DIR}/{MANIFEST} has no {key}.")
        for key in ("image_tar", "model_tar"):
            if data[key] not in files:
                raise SetupError(f"{PACKAGE_DIR}/{MANIFEST} has no checksum for {data[key]}.")
        self.folder, self.files = folder, files
        self.model, self.image, self.image_tar, self.model_tar = data["model"], data["image"], data["image_tar"], data["model_tar"]
        self.docker_installer = data.get("docker_installer") or ""
        self.wsl_installer = data.get("wsl_installer") or ""

    def path(self, rel: str) -> str:
        return os.path.join(self.folder, *rel.split("/"))

    def model_bytes(self) -> int:
        path = self.path(self.model_tar)
        return os.path.getsize(path) if os.path.isfile(path) else 0

    def verify(self, rels: list) -> None:
        """Every file is there and has its checksum. The first bad one is named."""
        for rel in rels:
            path = self.path(rel)
            if rel not in self.files:
                raise SetupError(f"{PACKAGE_DIR}/{MANIFEST} has no checksum for {rel}.")
            if not os.path.isfile(path):
                raise SetupError(f"The Eko-DT AI package is incomplete: {rel} is missing.")
            if sha256_file(path) != self.files[rel].lower():
                raise SetupError(f"The Eko-DT AI package is damaged: {rel} does not match its checksum. Copy the {PACKAGE_DIR} folder again.")


def find_package(root: str) -> Optional[Package]:
    """The package next to the batch file. None only when the folder eko-llm/ is not there (the native Ollama path); when it is there, Docker is required, so a
    missing or unreadable manifest, or an image/model file that is not there, is an error and never "no package"."""
    folder = os.path.join(root, PACKAGE_DIR)
    path = os.path.join(folder, MANIFEST)
    if not os.path.isdir(folder):
        return None
    if not os.path.isfile(path):
        raise SetupError(f"The Eko-DT AI package is incomplete: {PACKAGE_DIR}/{MANIFEST} is missing. Copy the {PACKAGE_DIR} folder again, or delete it to use Ollama without Docker.")
    try:
        with open(path, encoding="utf-8-sig") as f:
            data = json.load(f)
    except (OSError, ValueError):
        raise SetupError(f"{PACKAGE_DIR}/{MANIFEST} could not be read.") from None
    pkg = Package(folder, data)
    for rel in (pkg.image_tar, pkg.model_tar):
        if not os.path.isfile(pkg.path(rel)):
            raise SetupError(f"The Eko-DT AI package is incomplete: {rel} is missing. Copy the {PACKAGE_DIR} folder again.")
    return pkg


def ps_literal(value: str) -> str:
    """A PowerShell single-quoted string literal (nothing in it is expanded)."""
    return "'" + str(value).replace("'", "''") + "'"


def memory(field: str) -> Optional[int]:
    """ullTotalPhys / ullAvailPhys of this PC in bytes, None when it cannot be read (not Windows)."""
    if os.name != "nt":
        return None

    class MEMORYSTATUSEX(ctypes.Structure):
        _fields_ = [("dwLength", ctypes.c_ulong), ("dwMemoryLoad", ctypes.c_ulong), ("ullTotalPhys", ctypes.c_ulonglong),
                    ("ullAvailPhys", ctypes.c_ulonglong), ("ullTotalPageFile", ctypes.c_ulonglong), ("ullAvailPageFile", ctypes.c_ulonglong),
                    ("ullTotalVirtual", ctypes.c_ulonglong), ("ullAvailVirtual", ctypes.c_ulonglong), ("ullAvailExtendedVirtual", ctypes.c_ulonglong)]
    stat = MEMORYSTATUSEX()
    stat.dwLength = ctypes.sizeof(MEMORYSTATUSEX)
    try:
        return int(getattr(stat, field)) if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(stat)) else None
    except (AttributeError, OSError):
        return None


def total_ram() -> Optional[int]:
    return memory("ullTotalPhys")


def free_ram() -> Optional[int]:
    """Memory available right now, caches that Windows gives back included."""
    return memory("ullAvailPhys")


class DockerOllama:
    def __init__(self, ai: Any, pkg: Package):
        self.ai, self.pkg = ai, pkg
        self.docker: Optional[str] = None
        self.gpu = False
        self.first_port = urllib.parse.urlsplit(ai.base).port or PORT       # where a free port is looked for first (11434)
        self.port = self.first_port                                           # where the Ollama Eko-DT uses answers, once ensure() has decided

    # ── commands ──
    def cmd(self, args: list, timeout: float = 120, stdin: Any = None) -> subprocess.CompletedProcess:
        """Runs a command; its output goes to the log only. A program that is missing or hangs is a SetupError."""
        try:
            done = self.ai.run_cmd(args, stdin=stdin, capture_output=True, text=True, timeout=timeout, encoding="utf-8", errors="replace")
        except subprocess.TimeoutExpired:
            self.ai.debug(f"timeout after {timeout}s: {' '.join(map(str, args[:3]))}")
            program = os.path.basename(str(args[0]))
            if program.lower().startswith("docker"):
                raise SetupError(f"Docker did not respond (a Docker command took longer than {timeout:.0f} seconds). Docker Desktop may still be starting or may be stuck: open "
                                 "Docker Desktop and wait until it says it is running (restart it if it does not), then start Eko-DT again. Until then Eko-DT answers with rules only.") from None
            raise SetupError(f"{program} did not finish in time.") from None
        except (OSError, subprocess.SubprocessError) as exc:
            raise SetupError(f"{os.path.basename(str(args[0]))} could not be run ({type(exc).__name__}).") from None
        if done.returncode != 0:
            self.ai.debug(f"exit {done.returncode}: {' '.join(map(str, args[:4]))} :: {(done.stderr or done.stdout or '').strip()[-800:]}")
        return done

    def dk(self, *args: str, timeout: float = 120, stdin: Any = None) -> subprocess.CompletedProcess:
        return self.cmd([self.docker or "docker", *args], timeout=timeout, stdin=stdin)

    def ps(self, script: str, timeout: float = 60) -> str:
        done = self.cmd(["powershell", "-NoProfile", "-NonInteractive", "-Command", script], timeout=timeout)
        return (done.stdout or "").strip() if done.returncode == 0 else ""

    # ── where things are ──
    def install_dirs(self) -> list:
        """Docker Desktop's folder: the one of the docker CLI on PATH (<folder>/resources/bin/docker.exe), then the per-machine and per-user defaults."""
        env = {k.upper(): v for k, v in self.ai.env.items()}             # a copy of os.environ has upper-case keys on Windows
        dirs = [os.path.join(env[var], *parts) for var, parts in (("PROGRAMFILES", ("Docker", "Docker")), ("LOCALAPPDATA", ("Programs", "DockerDesktop")))
                if env.get(var)]
        cli = self.ai.which("docker")
        return ([os.path.dirname(os.path.dirname(os.path.dirname(cli)))] if cli else []) + dirs

    def find_docker(self) -> Optional[str]:
        return self.ai.which("docker") or next((p for d in self.install_dirs() if self.ai.exists(p := os.path.join(d, "resources", "bin", "docker.exe"))), None)

    def find_desktop(self) -> Optional[str]:
        return next((p for d in self.install_dirs() if self.ai.exists(p := os.path.join(d, "Docker Desktop.exe"))), None)

    def engine_up(self) -> bool:
        if not self.docker:
            return False
        try:
            done = self.dk("info", "--format", "{{.OSType}}|{{.ServerVersion}}", timeout=30)
        except SetupError:
            return False
        if done.returncode != 0:
            return False
        os_type, _, version = done.stdout.strip().partition("|")
        if not version.strip():
            return False                # Docker Desktop's API answers (exit 0) while its engine did not start ("unable to start"): there is no server yet
        if os_type == "windows":
            raise SetupError("Docker Desktop is set to Windows containers. Switch it to Linux containers (Docker icon in the taskbar), then start Eko-DT again.")
        return True

    def port_taken(self, port: int) -> bool:
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.settimeout(0.5)
            return s.connect_ex(("127.0.0.1", port)) == 0

    def free_ports(self) -> list:
        """The loopback ports nothing listens on, from the first (11434) up; whatever is on the others is never touched."""
        return [p for p in range(self.first_port, self.first_port + PORT_SPAN) if not self.port_taken(p)]

    def use_port(self, port: int) -> None:
        self.port = port
        self.ai.use_port(port)

    def container(self) -> Optional[dict]:
        """{"running", "image", "gpu", "port"} of eko-dt-ollama, None when there is none. port is 0 for a container without the label."""
        done = self.dk("container", "inspect", "--format",
                       "{{json .State.Running}}|{{.Image}}|{{index .Config.Labels \"eko.gpu\"}}|{{index .Config.Labels \"eko.port\"}}", CONTAINER, timeout=30)
        if done.returncode != 0:
            return None
        running, image, gpu, port = (done.stdout.strip().split("|") + ["", "", ""])[:4]
        return {"running": running == "true", "image": image, "gpu": gpu == "1", "port": int(port) if port.isdigit() else 0}

    def ours(self) -> Optional[dict]:
        """Our container, when Docker already answers (this never starts Docker); None otherwise."""
        self.docker = self.docker or self.find_docker()
        try:
            return self.container() if self.engine_up() else None
        except SetupError:
            return None

    # ── the whole Docker path ──
    def ensure(self, model: str, hint_port: Optional[int] = None) -> None:
        """hint_port: the port a previous run recorded for the container (config.local.json), where it is looked for while Docker is not running yet."""
        ours = self.ours()
        if ours and ours["port"]:
            self.use_port(ours["port"])                 # a container that exists says where it is
        elif hint_port:
            self.use_port(hint_port)
        # Nothing is asked of an Ollama that is not ours (no probe of 11434 either): Docker is the only Ollama, and a port another program holds is only skipped
        self.ensure_engine()
        self.ensure_image()
        self.ensure_container()
        self.ensure_model(model)
        self.check_inference(model)

    # ── Docker ──
    def ensure_engine(self) -> None:
        self.docker = self.find_docker()
        if self.engine_up():
            return
        if self.docker is None:
            self.install_docker()                     # ends in RestartNeeded or a SetupError
        desktop = self.find_desktop()
        if desktop is None:                           # some other Docker setup: never reinstalled over (that would loop through restarts)
            raise SetupError("Docker is installed but not running, and Docker Desktop was not found to start it. Start Docker, then start Eko-DT again.")
        self.ai.info("Starting Docker (this can take a minute or two) ...")
        flags = 0x8 | 0x200 | 0x08000000 if self.ai.os_name == "nt" else 0
        try:
            self.ai.popen([desktop], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=flags, close_fds=True)
        except OSError as exc:
            raise SetupError(f"Docker Desktop could not be started ({type(exc).__name__}).") from None
        deadline = time.monotonic() + ENGINE_WAIT_S
        while time.monotonic() < deadline:
            if self.engine_up():
                self.ai.info("Docker is running.")
                return
            self.ai.sleep(3.0)
        if not self.virtualization_on():
            raise SetupError(self.VIRT_TEXT)
        if not self.wsl_ok():
            raise SetupError("Docker could not start because WSL 2 is not ready. Restart Windows and start Eko-DT again; if it keeps failing, ask IT to install WSL 2.")
        free = free_ram()
        if free is not None and free < LOW_FREE_RAM:
            raise SetupError(f"Docker did not start within {ENGINE_WAIT_S // 60} minutes. Only {free / GIB:.1f} GB of memory is free on this PC, and Docker's virtual machine needs "
                             "several GB. Close other programs (browsers, editors) and start Eko-DT again; if it keeps failing, restart Windows.")
        raise SetupError(f"Docker did not start within {ENGINE_WAIT_S // 60} minutes. Restart Windows and start Eko-DT again.")

    VIRT_TEXT = ("Hardware virtualization is turned off on this PC, and Docker needs it. Ask IT to turn on Intel VT-x / AMD-V in the BIOS/UEFI settings, "
                 "then start Eko-DT again.")

    def virtualization_on(self) -> bool:
        got = self.ps("$c = Get-CimInstance Win32_ComputerSystem; $p = Get-CimInstance Win32_Processor | Select-Object -First 1; "
                      "\"$($c.HypervisorPresent)|$($p.VirtualizationFirmwareEnabled)\"")
        return not got or "True" in got.split("|")          # unknown is not reported as off

    def wsl_ok(self) -> bool:
        try:
            return self.cmd(["wsl", "--status"], timeout=60).returncode == 0
        except SetupError:
            return False

    def install_docker(self) -> None:
        ai, pkg = self.ai, self.pkg
        if ai.os_name != "nt":
            raise SetupError("Docker is not running, and it can only be installed automatically on Windows.")
        build = sys.getwindowsversion() if hasattr(sys, "getwindowsversion") else None
        if build is not None and build.build < MIN_WINDOWS_BUILD:
            raise SetupError("This Windows version is too old for Docker (Windows 10 22H2 or Windows 11 is needed). Ask IT to update Windows.")
        ram = total_ram()
        if ram is not None and ram < MIN_RAM:
            raise SetupError(f"This PC has {ram / GIB:.1f} GB of memory; the local AI assistant needs at least 8 GB.")
        if self.free_bytes() < MIN_FREE_INSTALL:
            raise SetupError(f"There is not enough free disk space for Docker and the model (about {MIN_FREE_INSTALL // GIB} GB are needed on the system drive).")
        if not self.virtualization_on():
            raise SetupError(self.VIRT_TEXT)
        if not pkg.docker_installer:
            raise SetupError("Docker Desktop is not installed and the Eko-DT AI package has no Docker Desktop installer. Install Docker Desktop (docker.com, or ask IT), "
                             "start it once, then start Eko-DT again; the assistant is set up from the package then. Until then Eko-DT answers with rules only.")
        pkg.verify([pkg.docker_installer] + ([pkg.wsl_installer] if pkg.wsl_installer else []))
        installer = pkg.path(pkg.docker_installer)
        status, subject = ai.signature(installer)
        if status != "Valid" or DOCKER_SIGNER not in subject:
            raise SetupError("The Docker Desktop installer in the package is not signed by Docker Inc., so it was not run.")
        need_wsl = not self.wsl_ok()
        ai.info("Installing Docker Desktop. Windows asks for administrator approval once; this takes several minutes ...")
        code = self.elevated(self.install_script(installer, need_wsl))
        if code == 1223:
            raise SetupError("Administrator approval was not given, so Docker Desktop was not installed.")
        if code not in (0, 3010):
            raise SetupError(f"The Docker Desktop installation stopped (code {code}). Details are in {os.path.dirname(ai._log)}.")
        self.request_restart("Docker Desktop was installed.")

    def install_script(self, installer: str, need_wsl: bool) -> str:
        user = f"{self.ai.env.get('USERDOMAIN', '')}\\{self.ai.env.get('USERNAME', '')}".lstrip("\\")
        wsl_msi = self.pkg.path(self.pkg.wsl_installer) if self.pkg.wsl_installer else ""
        return "\r\n".join([
            "$ErrorActionPreference = 'Stop'",
            f"$log = {ps_literal(self.ai._log)}",
            "function Log($t) { try { Add-Content -LiteralPath $log -Value ((Get-Date -Format s) + ' ELEVATED ' + $t) } catch {} }",
            "try {",
            f"  if (${'true' if need_wsl else 'false'}) {{",
            "    foreach ($f in 'Microsoft-Windows-Subsystem-Linux', 'VirtualMachinePlatform') {",
            "      Enable-WindowsOptionalFeature -Online -FeatureName $f -All -NoRestart | Out-Null; Log \"enabled $f\" }",
            f"    $msi = {ps_literal(wsl_msi)}",
            "    if ($msi) { $m = Start-Process msiexec.exe -ArgumentList @('/i', ('\"' + $msi + '\"'), '/qn', '/norestart') -Wait -PassThru",
            "      Log \"wsl.msi exit $($m.ExitCode)\"; if ($m.ExitCode -notin 0, 3010) { exit $m.ExitCode } }",
            "  }",
            f"  $p = Start-Process -FilePath {ps_literal(installer)} -ArgumentList @('install', '--quiet', '--accept-license', '--backend=wsl-2') -Wait -PassThru",
            "  Log \"Docker Desktop installer exit $($p.ExitCode)\"",
            "  if ($p.ExitCode -notin 0, 3010) { exit $p.ExitCode }",
            f"  & net.exe localgroup docker-users {ps_literal(user)} /add 2>&1 | Out-Null",
            "  exit 0",
            "} catch { Log $_; exit 2 }",
        ])

    def elevated(self, script: str) -> int:
        """Runs the script as administrator (one UAC prompt). 1223 when the prompt was declined."""
        fd, path = tempfile.mkstemp(suffix=".ps1", prefix="eko-dt-setup-")
        with os.fdopen(fd, "w", encoding="utf-8-sig") as f:
            f.write(script)
        try:
            outer = ("try { $p = Start-Process -FilePath powershell.exe -Verb RunAs -Wait -PassThru -WindowStyle Hidden "
                     "-ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', ('\"' + $env:EKO_ELEVATED_SCRIPT + '\"')); exit $p.ExitCode } "
                     "catch { exit 1223 }")
            done = self.ai.run_cmd(["powershell", "-NoProfile", "-NonInteractive", "-Command", outer], env=dict(self.ai.env, EKO_ELEVATED_SCRIPT=path),
                                   capture_output=True, text=True, timeout=3600)
            return done.returncode
        except (OSError, subprocess.SubprocessError):
            return 2
        finally:
            try:
                os.remove(path)
            except OSError:
                pass

    def request_restart(self, why: str) -> None:
        bat = os.path.join(self.ai.root, BAT)
        if os.path.isfile(bat):
            self.cmd(["reg", "add", RUNONCE, "/v", RUNONCE_NAME, "/t", "REG_SZ", "/d", f'"{bat}"', "/f"], timeout=30)
        raise RestartNeeded(why)

    def free_bytes(self) -> int:
        base = self.ai.env.get("LOCALAPPDATA") or os.path.expanduser("~")      # Docker Desktop keeps its disk image there by default
        try:
            return shutil.disk_usage(base).free
        except OSError:
            return 1 << 62

    # ── the image ──
    def image_id(self) -> str:
        done = self.dk("image", "inspect", "--format", "{{.Id}}", self.pkg.image, timeout=30)
        return done.stdout.strip() if done.returncode == 0 else ""

    def ensure_image(self) -> None:
        """By the pinned tag: the image id differs between Docker's classic and containerd image stores, the tag does not (a new release has a new tag)."""
        if self.image_id():
            return
        self.ai.info("Checking and loading the Ollama image from the package. This is done once and can take 10 minutes; please wait ...")
        self.pkg.verify([self.pkg.image_tar])
        done = self.dk("load", "-i", self.pkg.path(self.pkg.image_tar), timeout=1800)
        if done.returncode != 0 or not self.image_id():
            raise SetupError("The Ollama image from the package could not be loaded into Docker.")

    # ── the container ──
    def gpu_present(self) -> bool:
        try:
            done = self.cmd(["nvidia-smi", "-L"], timeout=30)
        except SetupError:
            return False
        return done.returncode == 0 and "GPU" in (done.stdout or "")

    def run_container(self, gpu: bool, port: int) -> subprocess.CompletedProcess:
        args = ["run", "-d", "--name", CONTAINER, "--restart", "unless-stopped", "-p", f"127.0.0.1:{port}:11434", "-v", f"{VOLUME}:/root/.ollama",
                "--label", f"eko.gpu={1 if gpu else 0}", "--label", f"eko.port={port}"]
        if gpu:
            args += ["--gpus", "all"]
        return self.dk(*args, self.pkg.image, timeout=300)

    def create(self, gpu: bool) -> Optional[int]:
        """Creates the container on the first free port; the next one is tried when Docker refuses the port (Windows keeps some ranges for itself). The port, or
        None when Docker refused for another reason (a GPU it cannot use, ...), which another port would not change."""
        ports = self.free_ports()
        if not ports:
            raise SetupError(f"Ports {self.first_port} to {self.first_port + PORT_SPAN - 1} are all used by other programs, so the local AI assistant has no port.")
        for port in ports:
            done = self.run_container(gpu, port)
            if done.returncode == 0:
                return port
            self.dk("rm", "-f", CONTAINER)
            if not any(word in (done.stderr or "").lower() for word in ("port", "bind", "address")):
                return None
        raise SetupError("Docker refused every port from {} to {}. Details are in the log.".format(ports[0], ports[-1]))

    def ensure_container(self) -> None:
        ai = self.ai
        state = self.container()
        want = self.image_id()
        if state and (state["image"] != want or not state["port"]):      # no recorded port (made by an early build): its port is not known, and 11434 may be another program's
            ai.info("The Ollama image was updated or the container has no recorded port; recreating the container (the model is kept) ...")
            self.dk("rm", "-f", CONTAINER)
            state = None
        if state and state["port"]:
            self.use_port(state["port"])
        if state and not state["running"]:
            ai.info("Starting the Eko-DT Ollama container ...")
            if self.dk("start", CONTAINER, timeout=120).returncode != 0:
                ai.info("The container did not start; recreating it (the model is kept) ...")
                self.dk("rm", "-f", CONTAINER)
                state = None
        if state is None:
            ram = total_ram()
            if ram is not None and ram < MIN_RAM:
                raise SetupError(f"This PC has {ram / GIB:.1f} GB of memory; the local AI assistant needs at least 8 GB.")
            gpu = self.gpu_present()
            ai.info(f"Creating the Eko-DT Ollama container ({'NVIDIA GPU' if gpu else 'CPU'}) ...")
            port = self.create(gpu)
            if port is None and gpu:
                ai.info("Docker cannot use the NVIDIA GPU on this PC; the model runs on the CPU.")
                gpu, port = False, self.create(False)
            if port is None:
                raise SetupError("The Ollama container could not be created. Details are in the log.")
            self.use_port(port)
            if port != self.first_port:
                ai.info(f"Port {self.first_port} is used by another program, which is left alone; Eko-DT's Ollama uses port {port}, and the backend is set to it automatically.")
            state = {"gpu": gpu}
        self.gpu = bool(state.get("gpu"))
        if not ai.wait_running():
            logs = self.dk("logs", "--tail", "40", CONTAINER, timeout=30)
            ai.debug("container log: " + (logs.stdout + logs.stderr)[-3000:])
            raise SetupError(f"The Ollama container is running but its API does not answer on {ai.base}.")

    # ── the model ──
    def ensure_model(self, model: str) -> None:
        ai = self.ai
        if ai.has_model(ai.model_names(), model):
            ai.info(f"The model {model} is ready in Docker.")
            return
        if model != self.pkg.model:
            raise SetupError(f"The model {model} is not in Ollama, and the Eko-DT AI package holds {self.pkg.model}.")
        if self.free_bytes() < self.pkg.model_bytes() + GIB:
            raise SetupError(f"There is not enough free disk space for the model {model} (about {self.pkg.model_bytes() // GIB + 1} GB are needed).")
        ai.info(f"Checking the {model} files in the package (SHA-256) ...")
        self.pkg.verify([self.pkg.model_tar])
        ai.info(f"Copying {model} into Docker. This is done once (the model is kept across restarts and updates) and can take 10 minutes; please wait ...")
        with open(self.pkg.path(self.pkg.model_tar), "rb") as tar:       # unpacked by Docker inside the container: models/ under /root/.ollama
            if self.dk("cp", "-", f"{CONTAINER}:/root/.ollama/", timeout=1800, stdin=tar).returncode != 0:
                raise SetupError("The model could not be copied into Docker. Details are in the log.")
        if not ai.has_model(ai.model_names(), model):
            raise SetupError(f"The model {model} was copied but Ollama does not list it.")

    def check_inference(self, model: str) -> None:
        ai = self.ai
        ai.info("Testing the model with a short question (the first load can take a minute on a CPU) ...")
        got = ai.call("POST", "/api/chat", {"model": model, "messages": [{"role": "user", "content": "Reply with OK."}], "stream": False, "think": False,
                                            "keep_alive": "10m", "options": {"num_predict": 8}}, timeout=600)
        if not (isinstance(got, dict) and got.get("done") and isinstance(got.get("message"), dict)):
            raise SetupError(f"The model {model} did not answer a test question.")
        vram = 0
        try:
            for m in ai.call("GET", "/api/ps", timeout=10).get("models") or []:
                if isinstance(m, dict) and ai.has_model([str(m.get("name") or m.get("model") or "")], model):
                    vram = int(m.get("size_vram") or 0)
        except (SetupError, TypeError, ValueError):
            pass
        if vram > 0:
            ai.info(f"The model runs on the NVIDIA GPU ({vram // 1024 ** 2} MB in GPU memory).")
        elif self.gpu:
            ai.info("An NVIDIA GPU is present, but the model runs on the CPU (the GPU is not usable from Docker or has too little memory).")
        else:
            ai.info("The model runs on the CPU.")
