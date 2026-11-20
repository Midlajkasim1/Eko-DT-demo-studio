"""How commands are run: one small runner that every manager takes as a parameter, so tests replace it and never run a real installation command."""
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


def subprocess_runner(cmd: list, timeout: float = 120, env: Optional[dict] = None, stdin: Optional[str] = None) -> Result:
    # bytes in and out: text mode would turn "\n" into "\r\n" on Windows, and a shell script or wsl.conf sent to Linux must keep plain LF
    done = subprocess.run(cmd, capture_output=True, timeout=timeout, env=env, input=None if stdin is None else stdin.encode("utf-8"))
    text = lambda b: (b or b"").decode("utf-8", errors="replace").replace("\r\n", "\n")
    return Result(done.returncode, text(done.stdout), text(done.stderr))


def tcp_listening(host: str, port: int, timeout: float = 0.5) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(timeout)
        return s.connect_ex((host, port)) == 0
