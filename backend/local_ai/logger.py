"""The diagnostic log (in the application data folder) and the short messages the user sees. Credentials and sensitive values never reach the log."""
import os
import re
import sys
import time
from typing import Callable, Optional

from . import constants as C

_SECRET_NAME = re.compile(r"(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIAL|AUTH)", re.IGNORECASE)
_PATTERNS = (
    (re.compile(r"(?i)(authorization\s*[:=]\s*)(bearer\s+|basic\s+)?\S+"), r"\1<hidden>"),
    (re.compile(r"(?i)\b([A-Za-z0-9_.-]*(?:token|secret|password|passwd|api[_-]?key|access[_-]?key)[A-Za-z0-9_.-]*\s*[=:]\s*)[^\s&\"']+"), r"\1<hidden>"),
    (re.compile(r"(?i)\b([a-z][a-z0-9+.-]*://)[^/\s:@]+:[^/\s@]+@"), r"\1<hidden>@"),                 # user:password@ in a URL (also a proxy URL)
    (re.compile(r"(?i)\b((?:https?|all)_proxy=)\S+"), r"\1<hidden>"),
)
MAX_LOG_BYTES = 1024 * 1024


def redact(text: str) -> str:
    for pattern, repl in _PATTERNS:
        text = pattern.sub(repl, text)
    return text


def describe(cmd: list) -> str:
    """A command as it may be logged: values given with -e / --env / --env-file, and arguments that look like NAME=secret, are hidden."""
    out, hide_next = [], False
    for part in map(str, cmd):
        if hide_next:
            name = part.split("=", 1)[0]
            out.append(f"{name}=<hidden>" if "=" in part else part)
            hide_next = False
            continue
        if part in ("-e", "--env"):
            hide_next = True
            out.append(part)
            continue
        if "=" in part and _SECRET_NAME.search(part.split("=", 1)[0]):
            out.append(part.split("=", 1)[0] + "=<hidden>")
            continue
        out.append(part)
    return redact(" ".join(out))


def log_dir(env=None, platform=None) -> str:
    return os.path.join(C.app_data_dir(env, platform), "logs")


class Reporter:
    """Writes detail to setup.log and the simple messages to the screen. `say` (tests) replaces the screen; a log that cannot be written never stops the setup."""

    def __init__(self, directory: Optional[str] = None, say: Optional[Callable[[str], None]] = None, clock: Callable[[], float] = time.time):
        self.path = os.path.join(directory or log_dir(), "setup.log")
        self.say = say if say is not None else (lambda text: print(f"[Eko-DT] {text}", flush=True))
        self.clock = clock

    def _write(self, level: str, text: str) -> None:
        line = f"{time.strftime('%Y-%m-%d %H:%M:%S', time.localtime(self.clock()))} {level} {redact(text)}\n"
        try:
            os.makedirs(os.path.dirname(self.path), exist_ok=True)
            if os.path.exists(self.path) and os.path.getsize(self.path) > MAX_LOG_BYTES:
                os.replace(self.path, self.path + ".1")            # one older file is kept
            with open(self.path, "a", encoding="utf-8") as f:
                f.write(line)
        except OSError:
            pass

    def info(self, text: str) -> None:
        self._write("INFO", text)

    def debug(self, text: str) -> None:
        self._write("DEBUG", text)

    def warn(self, text: str) -> None:
        self._write("WARNING", text)

    def error(self, text: str) -> None:
        self._write("ERROR", text)

    def user(self, text: str) -> None:
        """A message for the person starting Eko-DT: shown and logged."""
        self._write("USER", text)
        self.say(text)

    def system(self, info: str) -> None:
        self.info(f"system: {info} | python {sys.version.split()[0]}")
