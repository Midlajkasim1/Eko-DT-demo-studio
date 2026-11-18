"""Which operating system, version and CPU this is, and whether Eko-DT's AI setup supports it. Pure decisions over facts: the facts are read by `read_facts`, and tests
hand `detect` made-up ones.

Supported: Windows 10 (build 19041, 2004) and 11 with WSL 2; macOS 13 or newer, Intel and Apple Silicon (Apple's Virtualization framework); Ubuntu 22.04 and 24.04.
Anything else is reported as unsupported with the reason; no installation command is chosen for it.
"""
import os
import platform as _platform
import sys
from dataclasses import dataclass
from typing import Optional

MIN_WINDOWS_BUILD = 19041
MIN_MACOS = (13, 0)
UBUNTU_LTS = ("22.04", "24.04")


@dataclass
class Facts:
    system: str                      # platform.system(): "Windows", "Darwin", "Linux"
    machine: str                     # platform.machine(): "AMD64", "x86_64", "arm64", "aarch64", ...
    windows_build: int = 0
    windows_edition: str = ""
    mac_version: str = ""            # "14.5"
    os_release: str = ""             # the text of /etc/os-release
    proc_version: str = ""           # the text of /proc/version (to tell WSL from a real Linux)
    rosetta: bool = False            # macOS: this Python runs translated on an Apple Silicon Mac


@dataclass
class PlatformInfo:
    os: str                          # "windows" | "macos" | "linux" | "unsupported"
    arch: str                        # "x86_64" | "arm64" | "unknown"
    version: str
    supported: bool
    reason: str = ""                 # why it is not supported, in a sentence the user can act on
    distro: str = ""                 # Linux: "ubuntu"
    notes: tuple = ()

    @property
    def label(self) -> str:
        return f"{self.os} {self.version} ({self.arch})"


def _arch(machine: str, rosetta: bool = False) -> str:
    m = (machine or "").lower()
    if rosetta:
        return "arm64"                       # the Mac is Apple Silicon even when this Python is the Intel build
    if m in ("amd64", "x86_64", "x64", "i686-64"):
        return "x86_64"
    if m in ("arm64", "aarch64"):
        return "arm64"
    return "unknown"


def parse_os_release(text: str) -> dict:
    out = {}
    for line in (text or "").splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            key, _, value = line.partition("=")
            out[key.strip()] = value.strip().strip('"').strip("'")
    return out


def _version_tuple(text: str) -> tuple:
    parts = []
    for piece in (text or "").split(".")[:2]:
        digits = "".join(ch for ch in piece if ch.isdigit())
        parts.append(int(digits) if digits else 0)
    return tuple(parts + [0] * (2 - len(parts)))


def detect(facts: Facts) -> PlatformInfo:
    system = (facts.system or "").lower()
    arch = _arch(facts.machine, facts.rosetta)
    if system == "windows":
        build = facts.windows_build
        version = f"build {build}"
        if arch == "unknown":
            return PlatformInfo("windows", arch, version, False, f"This CPU type ({facts.machine}) is not supported.")
        if build < MIN_WINDOWS_BUILD:
            return PlatformInfo("windows", arch, version, False, f"Windows build {build} is too old: WSL 2 needs Windows 10 version 2004 (build {MIN_WINDOWS_BUILD}) or Windows 11. Update Windows and start Eko-DT again.")
        name = "11" if build >= 22000 else "10"
        return PlatformInfo("windows", arch, f"{name} (build {build})", True)
    if system == "darwin":
        version = facts.mac_version or "unknown"
        if arch == "unknown":
            return PlatformInfo("macos", arch, version, False, f"This CPU type ({facts.machine}) is not supported.")
        if _version_tuple(facts.mac_version) < MIN_MACOS:
            return PlatformInfo("macos", arch, version, False, f"macOS {version} is too old: the AI environment needs macOS 13 or newer. Update macOS and start Eko-DT again.")
        notes = ("Python runs under Rosetta; the Mac is Apple Silicon",) if facts.rosetta else ()
        return PlatformInfo("macos", arch, version, True, notes=notes)
    if system == "linux":
        if "microsoft" in (facts.proc_version or "").lower():
            return PlatformInfo("unsupported", arch, "WSL", False, "This is Linux inside WSL. Start Eko-DT with Start_Viewer_Windows.bat from Windows instead.")
        release = parse_os_release(facts.os_release)
        distro, version = release.get("ID", "").lower(), release.get("VERSION_ID", "")
        label = f"{release.get('NAME') or distro or 'Linux'} {version}".strip()
        if distro != "ubuntu":
            return PlatformInfo("linux", arch, label, False, f"{label} is not supported yet: only Ubuntu 22.04 and 24.04 are. Nothing was installed.", distro=distro)
        if version not in UBUNTU_LTS:
            return PlatformInfo("linux", arch, label, False, f"Ubuntu {version} is not supported: only Ubuntu {' and '.join(UBUNTU_LTS)} are. Nothing was installed.", distro=distro)
        if arch == "unknown":
            return PlatformInfo("linux", arch, label, False, f"This CPU type ({facts.machine}) is not supported.", distro=distro)
        return PlatformInfo("linux", arch, f"Ubuntu {version}", True, distro=distro)
    return PlatformInfo("unsupported", "unknown", facts.system or "unknown", False, f"The operating system {facts.system or 'unknown'} is not supported (Windows 10/11, macOS 13+ and Ubuntu 22.04/24.04 are).")


def _read(path: str) -> str:
    try:
        with open(path, encoding="utf-8", errors="replace") as f:
            return f.read()
    except OSError:
        return ""


def read_facts(system: Optional[str] = None, machine: Optional[str] = None) -> Facts:
    """The facts of the machine this runs on."""
    system = system or _platform.system()
    machine = machine or _platform.machine()
    facts = Facts(system=system, machine=machine)
    if system == "Windows":
        try:
            facts.windows_build = sys.getwindowsversion().build           # type: ignore[attr-defined]
        except AttributeError:
            facts.windows_build = 0
        facts.windows_edition = _platform.win32_edition() if hasattr(_platform, "win32_edition") else ""
    elif system == "Darwin":
        facts.mac_version = _platform.mac_ver()[0]
        try:
            import subprocess
            done = subprocess.run(["sysctl", "-n", "sysctl.proc_translated"], capture_output=True, text=True, timeout=5)
            facts.rosetta = done.returncode == 0 and done.stdout.strip() == "1"
        except (OSError, ValueError):
            pass
    elif system == "Linux":
        facts.os_release = _read("/etc/os-release")
        facts.proc_version = _read("/proc/version")
    return facts


def detect_here() -> PlatformInfo:
    return detect(read_facts())
