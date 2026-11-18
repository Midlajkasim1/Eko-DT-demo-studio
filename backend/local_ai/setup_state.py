"""Setup progress on disk, so an interrupted or restart-requiring setup resumes at the next launch.

The state is a hint and a record, never proof: every step checks the real system again before it acts (a step marked done whose result has vanished simply runs again).
A file that cannot be read is set aside and the setup starts from the beginning.
"""
import json
import os
import tempfile
import time
from typing import Callable, Optional

VERSION = 1
STEP_ORDER = ("platform", "runtime", "engine", "image", "container", "model", "verify", "config")


class SetupState:
    def __init__(self, path: str, clock: Callable[[], float] = time.time):
        self.path, self.clock = path, clock
        self.data = self._load()

    def _fresh(self) -> dict:
        return {"version": VERSION, "steps": {}, "restart_pending": None, "updated": None}

    def _load(self) -> dict:
        try:
            with open(self.path, encoding="utf-8") as f:
                data = json.load(f)
            if isinstance(data, dict) and data.get("version") == VERSION and isinstance(data.get("steps"), dict):
                return data
        except FileNotFoundError:
            return self._fresh()
        except (OSError, ValueError):
            pass
        try:
            os.replace(self.path, self.path + ".bad")             # kept for the diagnostics
        except OSError:
            pass
        return self._fresh()

    def _save(self) -> None:
        self.data["updated"] = time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(self.clock()))
        os.makedirs(os.path.dirname(self.path) or ".", exist_ok=True)
        fd, tmp = tempfile.mkstemp(prefix="setup-state.", suffix=".tmp", dir=os.path.dirname(self.path) or ".")
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
                json.dump(self.data, f, indent=2)
            os.replace(tmp, self.path)
        except BaseException:
            try:
                os.remove(tmp)
            except OSError:
                pass
            raise

    # ── steps ──
    def status(self, step: str) -> Optional[str]:
        got = self.data["steps"].get(step)
        return got.get("status") if isinstance(got, dict) else None

    def is_done(self, step: str) -> bool:
        return self.status(step) == "done"

    def mark(self, step: str, status: str, detail: str = "") -> None:
        self.data["steps"][step] = {"status": status, "at": time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(self.clock())), "detail": detail[:500]}
        self._save()

    def mark_done(self, step: str, detail: str = "") -> None:
        self.mark(step, "done", detail)

    def mark_failed(self, step: str, detail: str) -> None:
        self.mark(step, "failed", detail)

    def next_step(self) -> Optional[str]:
        """The first step that is not done: where a resumed setup would start (informational; every step re-checks the real system)."""
        return next((s for s in STEP_ORDER if not self.is_done(s)), None)

    # ── restart ──
    def request_restart(self, reason: str) -> None:
        """Windows must restart before the setup can continue. The next launch resumes (the launcher is simply started again)."""
        self.data["restart_pending"] = {"reason": reason[:300], "at": time.strftime("%Y-%m-%dT%H:%M:%S", time.localtime(self.clock()))}
        self._save()

    @property
    def restart_pending(self) -> Optional[dict]:
        return self.data.get("restart_pending")

    def clear_restart(self) -> None:
        if self.data.get("restart_pending") is not None:
            self.data["restart_pending"] = None
            self._save()

    def reset(self) -> None:
        self.data = self._fresh()
        self._save()
