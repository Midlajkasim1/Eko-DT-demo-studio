"""How commands are run: one small runner that every manager takes as a parameter, so tests replace it and never run a real installation command."""
import os
import socket
import subprocess
from dataclasses import dataclass
from typing import Callable, Optional


@dataclass
class Result:
    returncode: int
    stdout: str = ""
    stderr: str = ""


Runner = Callable[..., Result]

# Where the programs we start run from. Windows does not delete a folder that is some program's current folder, and wsl.exe (with the wslhost.exe it starts) outlives
# this app to keep the shared AI running: started from the install folder, it kept that folder from being removed after an uninstall.
NEUTRAL_DIR = os.path.join(os.environ.get("SystemRoot") or r"C:\Windows", "System32") if os.name == "nt" else None


def popen(*args, **kwargs) -> subprocess.Popen:
    kwargs.setdefault("cwd", NEUTRAL_DIR)
    return subprocess.Popen(*args, **kwargs)


def subprocess_runner(cmd: list, timeout: float = 120, env: Optional[dict] = None, stdin: Optional[str] = None) -> Result:
    # bytes in and out: text mode would turn "\n" into "\r\n" on Windows, and a shell script or wsl.conf sent to Linux must keep plain LF
    done = subprocess.run(cmd, capture_output=True, timeout=timeout, env=env, cwd=NEUTRAL_DIR, input=None if stdin is None else stdin.encode("utf-8"))
    text = lambda b: (b or b"").decode("utf-8", errors="replace").replace("\r\n", "\n")
    return Result(done.returncode, text(done.stdout), text(done.stderr))


def tcp_listening(host: str, port: int, timeout: float = 0.5) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(timeout)
        return s.connect_ex((host, port)) == 0
