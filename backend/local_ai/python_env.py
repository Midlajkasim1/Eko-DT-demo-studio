"""The isolated Python the backend runs on: Python 3.12 installed by `uv` and a virtual environment filled from backend/requirements.lock (versions and hashes pinned).

Nothing here touches a system Python or its packages: uv only uses Python builds it installed itself (UV_PYTHON_PREFERENCE=only-managed) into Eko-DT's own data folder, and the
environment lives there too, so it survives an update of the extracted Eko-DT folder and is reused at every launch. An environment that is missing, built for another lock or
broken (a package does not import) is detected and rebuilt; only that environment folder is ever deleted.
"""
import hashlib
import json
import os
import shutil
import subprocess
import sys
from typing import Optional

from . import constants as C
from .errors import SetupError
from .logger import Reporter
from .runner import Runner, subprocess_runner

IMPORT_CHECK = ("import fastapi, uvicorn, httpx, aiofiles, pypdf, h11, click, starlette, pydantic, anyio, websockets, httptools, yaml, watchfiles, dotenv; print('imports ok')")
MARKER = ".eko-env.json"


class PythonEnv:
    def __init__(self, uv: str, backend_dir: str, data_dir: str, run: Runner = subprocess_runner, reporter: Optional[Reporter] = None, platform: Optional[str] = None,
                 base_env: Optional[dict] = None):
        self.uv, self.backend_dir, self.data_dir = uv, os.path.abspath(backend_dir), os.path.abspath(data_dir)
        self.run, self.rep = run, reporter or Reporter()
        self.platform = platform or sys.platform
        self.venv = os.path.join(self.data_dir, "venv")
        self.lock = os.path.join(self.backend_dir, "requirements.lock")
        self.base_env = dict(os.environ if base_env is None else base_env)

    @property
    def python(self) -> str:
        return os.path.join(self.venv, "Scripts", "python.exe") if self.platform.startswith("win") else os.path.join(self.venv, "bin", "python")

    def env(self) -> dict:
        """uv in Eko-DT's folders, managed Pythons only; the machine's proxy variables pass through untouched."""
        out = dict(self.base_env)
        out.update(UV_PYTHON_INSTALL_DIR=os.path.join(self.data_dir, "python"), UV_CACHE_DIR=os.path.join(self.data_dir, "uv-cache"), UV_PYTHON_PREFERENCE="only-managed",
                   UV_NO_PROGRESS="1", PIP_REQUIRE_VIRTUALENV="1")
        return out

    def lock_digest(self) -> str:
        try:
            with open(self.lock, "rb") as f:
                return hashlib.sha256(f.read()).hexdigest()
        except OSError:
            raise SetupError("backend/requirements.lock is missing from this Eko-DT folder. Extract the Eko-DT ZIP again.") from None

    def _marker(self) -> dict:
        try:
            with open(os.path.join(self.venv, MARKER), encoding="utf-8") as f:
                data = json.load(f)
            return data if isinstance(data, dict) else {}
        except (OSError, ValueError):
            return {}

    def status(self) -> str:
        """"ok", "missing" (no environment yet), "outdated" (another lock, Python or uv than the one wanted) or "broken" (it does not run or a package does not import)."""
        if not os.path.isdir(self.venv):
            return "missing"
        if not os.path.isfile(self.python):
            return "broken"
        mark = self._marker()
        if mark.get("lock") != self.lock_digest() or mark.get("python") != C.PYTHON_VERSION or mark.get("uv") != C.UV_VERSION:
            return "outdated"
        try:
            got = self.run([self.python, "-c", IMPORT_CHECK], timeout=60, env=None, stdin=None)
        except (OSError, subprocess.SubprocessError):
            return "broken"
        return "ok" if got.returncode == 0 and "imports ok" in got.stdout else "broken"

    def _uv(self, args: list, timeout: float, what: str) -> None:
        self.rep.debug("run: " + " ".join([os.path.basename(self.uv)] + [str(a) for a in args]))
        try:
            got = self.run([self.uv] + [str(a) for a in args], timeout=timeout, env=self.env(), stdin=None)
        except subprocess.TimeoutExpired:
            raise SetupError(f"{what} took too long. Check the internet connection and the proxy settings, then start Eko-DT again; it continues where it stopped.") from None
        except OSError as exc:
            raise SetupError(f"{what} could not be started ({type(exc).__name__}). Start Eko-DT again.") from None
        if got.returncode != 0:
            self.rep.error(f"uv {args[0]} failed ({got.returncode}): {(got.stderr or got.stdout).strip()[-800:]}")
            raise SetupError(f"{what} failed. Check the internet connection and the proxy settings, then start Eko-DT again; if it keeps failing, see the diagnostic log.")

    def _remove_venv(self) -> None:
        # only Eko-DT's own environment folder, never anything else
        if os.path.basename(self.venv) != "venv" or os.path.dirname(os.path.abspath(self.venv)) != self.data_dir:
            raise SetupError("Refusing to delete a folder that is not Eko-DT's own Python environment.")
        shutil.rmtree(self.venv, ignore_errors=True)

    def ensure(self) -> bool:
        """Makes the environment usable and returns True when something was installed or rebuilt (False: it was already fine, nothing was downloaded)."""
        state = self.status()
        if state == "ok":
            return False
        self.rep.user(C.MSG_INSTALLING)
        self.rep.info(f"python environment: {state}")
        digest = self.lock_digest()
        self._uv(["python", "install", C.PYTHON_VERSION], 1800, f"Installing Python {C.PYTHON_VERSION}")
        if state in ("broken", "outdated"):
            self._remove_venv()
        if not os.path.isdir(self.venv):
            # only Pythons uv installed itself (UV_PYTHON_PREFERENCE=only-managed in env()); the --managed-python flag would conflict with that setting
            self._uv(["venv", "--python", C.PYTHON_VERSION, self.venv], 600, "Creating the Python environment")
        self._uv(["pip", "install", "--python", self.python, "--require-hashes", "--no-deps", "-r", self.lock], 1800, "Installing the Eko-DT components")
        got = self.run([self.python, "-c", IMPORT_CHECK], timeout=120, env=None, stdin=None)
        if got.returncode != 0 or "imports ok" not in got.stdout:
            self.rep.error("import check failed: " + (got.stderr or got.stdout).strip()[-600:])
            self._remove_venv()                                  # never leave a half-working environment that looks complete
            raise SetupError("The Eko-DT components were installed but do not start. Start Eko-DT again to retry; if it keeps failing, see the diagnostic log.")
        with open(os.path.join(self.venv, MARKER), "w", encoding="utf-8") as f:
            json.dump({"python": C.PYTHON_VERSION, "uv": C.UV_VERSION, "lock": digest}, f)
        return True
