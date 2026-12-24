"""The setup, in order, for every platform: the platform strategy prepares a container runtime (Stage 3: WSL + Docker Engine, Colima, or Docker Engine on Ubuntu) and hands back how to
reach its docker CLI; everything after that is shared. Each step checks the real system before it acts, so a second run, an interrupted run and a run after a restart simply
continue, and nothing large is downloaded twice (the image and the model live in the runtime and in the volume eko-dt-ollama-data).

Exit codes: 0 ready (or nothing to do), 1 failed (Eko-DT starts with rules-only answers; the next launch retries), 2 the computer must restart (progress is saved; start Eko-DT again).

Docker Desktop and a native Ollama are never used: the strategy only returns the prefix of its own engine, the engine is refused if it is Docker Desktop (docker_manager), and the only
Ollama contacted is Eko-DT's container on 127.0.0.1:11435 (ollama_manager).
"""
import importlib
import os
import subprocess
import traceback
from dataclasses import dataclass, field
from typing import Callable, Optional, Protocol

import config_overlay as co

from . import config_policy as cp
from . import constants as C
from .docker_manager import DockerManager
from .downloader import download_verified
from .errors import ApprovalDeclined, RestartRequired, SetupError, UnsupportedPlatform
from .health_check import run_health_check
from .logger import Reporter
from .ollama_manager import OllamaManager
from .platform_detector import PlatformInfo
from .runner import Runner, subprocess_runner
from .setup_state import SetupState

# EXIT_RESTART is 3010, Windows' standard "restart required" code, and NOT 2: uv (which runs this module) exits with 2 when it fails itself, and the Windows launcher
# would then wrongly tell the user to restart Windows.
EXIT_READY, EXIT_FAILED, EXIT_RESTART = 0, 1, 3010


@dataclass
class Context:
    """What a platform strategy gets: the platform, the progress record, the log, the command runner, the data folder and a way to ask the user's consent."""
    platform: PlatformInfo
    state: SetupState
    rep: Reporter
    run: Runner
    data_dir: str
    env: dict
    approve: Callable[[str], bool] = field(default=lambda prompt: False)
    popen: Callable = field(default=subprocess.Popen)            # starts a background process (Windows: the WSL keep-alive); replaced by tests
    downloader: Callable = field(default=download_verified)      # a verified download (tests replace it: nothing real is fetched)


class PlatformStrategy(Protocol):
    name: str

    def prepare(self, ctx: Context) -> list:
        """Installs or starts the container runtime when necessary and returns the docker CLI prefix of its own engine. Raises RestartRequired, ApprovalDeclined or SetupError."""


def load_strategy(info: PlatformInfo) -> PlatformStrategy:
    """The strategy of this platform (local_ai/windows_setup.py, macos_setup.py or linux_setup.py)."""
    try:
        module = importlib.import_module(f"local_ai.{info.os}_setup")
    except ImportError:
        raise SetupError(f"The automatic AI setup for {info.os} is not available in this version of Eko-DT.") from None
    return module.Strategy()


def proxy_env_of(env: dict) -> dict:
    return {k: v for k, v in env.items() if k in C.PROXY_VARS and v}


class SetupManager:
    def __init__(self, backend_dir: str, info: PlatformInfo, strategy: Optional[PlatformStrategy] = None, *, env: Optional[dict] = None, run: Runner = subprocess_runner,
                 rep: Optional[Reporter] = None, state: Optional[SetupState] = None, data_dir: Optional[str] = None, approve: Optional[Callable[[str], bool]] = None,
                 docker_factory: Optional[Callable[[list], DockerManager]] = None, ollama: Optional[OllamaManager] = None, gpu: bool = False,
                 popen: Callable = subprocess.Popen, downloader: Callable = download_verified, on_model_progress: Optional[Callable[[int], None]] = None):
        self.backend_dir = os.path.abspath(backend_dir)
        self.info, self.strategy = info, strategy
        self.env = dict(os.environ if env is None else env)
        self.run_cmd = run
        self.data_dir = data_dir or C.app_data_dir(self.env)
        self.rep = rep or Reporter(os.path.join(self.data_dir, "logs"))
        self.state = state or SetupState(os.path.join(self.data_dir, "setup-state.json"))
        self.approve = approve or (lambda prompt: False)
        self.docker_factory = docker_factory or (lambda prefix: DockerManager(prefix, self.run_cmd, self.rep))
        self.ollama = ollama or OllamaManager(C.BASE_URL, self.rep)
        self.gpu = gpu
        self.popen, self.downloader = popen, downloader
        self.on_model_progress = on_model_progress   # the model download's percentage (every 10 %), for a progress display (the installer's AI page)
        self._cfg: Optional[dict] = None
        self._local: dict = {}
        self.ready = False                    # True only when this run prepared and verified the AI (not when it was skipped by the configuration)
        self.step = "platform"

    # ── the configuration gate and the record ──
    def gate(self) -> Optional[dict]:
        """Reads the configuration and says whether the setup may act at all. Returns the plan, or None when it must not (the administrator's choice, an opt-out, an older folder)."""
        base, local, exists, problem = cp.read_config(self.backend_dir)
        if base is None:
            raise SetupError(problem or "config.json could not be read.")
        if problem:
            raise SetupError(f"{problem}, so the AI setup was not done and the file was not touched. Eko-DT will start in rules-only mode.")
        if not exists:
            kept = cp.legacy_ai_settings(base.get("chat"))
            if kept:                                  # set up by an earlier build that wrote into config.json: keep it where an update cannot remove it
                cp.write_local(self.backend_dir, {}, {"chat": kept})
                local = {"chat": kept}
                self.rep.info(f"The AI settings found in config.json were kept in {co.LOCAL_NAME}.")
        self._cfg, self._local = co.deep_merge(base, local), local
        plan = cp.decide(self._cfg, self.env)
        if plan["skip"]:
            self.rep.info(f"Local AI setup skipped: {plan['skip']}.")
            return None
        if plan["model"] != C.MODEL:
            raise SetupError(f"The model {plan['model']} is not available: only {C.MODEL} is downloaded automatically. Remove the custom model setting to use {C.MODEL}.")
        return plan

    def record(self, plan: dict) -> None:
        """Only after every check passed: turn the assistant on in config.local.json with the managed endpoint."""
        new, changes = cp.merge(self._cfg, plan, C.BASE_URL, C.HOST_PORT)
        if changes:
            cp.write_local(self.backend_dir, self._local, {"chat": {k: new["chat"][k] for k in changes}})
            self.rep.info(f"Eko-DT is set to use the local assistant ({', '.join(changes)} saved in {co.LOCAL_NAME}, which an update of Eko-DT does not replace).")
        self._cfg = new

    def switch_off_stale(self) -> None:
        """The setup failed: a saved endpoint that is not the managed one must not serve the chat meanwhile (only chat.provider changes; the next launch retries)."""
        if self._cfg is None:
            return
        patch = cp.stale_endpoint_patch(self._cfg)
        if patch is None:
            return
        try:
            cp.write_local(self.backend_dir, self._local, patch)
            self.rep.info("A saved AI endpoint that is not Eko-DT's own was switched to rules-only until the setup works.")
        except OSError as exc:
            self.rep.warn(f"The saved AI endpoint could not be switched off ({type(exc).__name__}); the assistant may still use it.")

    # ── the steps ──
    def _step(self, name: str) -> None:
        self.step = name

    def execute(self) -> None:
        self.rep.system(self.info.label)
        if not self.info.supported:
            raise UnsupportedPlatform(self.info.reason or "This operating system is not supported.")
        self.state.mark_done("platform", self.info.label)
        plan = self.gate()
        if plan is None:
            return
        self._step("runtime")
        strategy = self.strategy or load_strategy(self.info)
        if self.state.restart_pending:
            self.rep.info(f"Resuming after the restart ({self.state.restart_pending.get('reason')}).")
        ctx = Context(self.info, self.state, self.rep, self.run_cmd, self.data_dir, self.env, self.approve, self.popen, self.downloader)
        prefix = strategy.prepare(ctx)
        self.state.clear_restart()
        self.state.mark_done("runtime", strategy.name)
        docker = self.docker_factory(prefix)
        self._step("engine")
        engine = docker.engine()
        if engine is None:
            raise SetupError("The container runtime is not running. Start Eko-DT again; if it keeps failing, restart the computer and see the diagnostic log.")
        self.state.mark_done("engine", engine.version)
        self._step("image")
        pulled = docker.ensure_image()
        self.state.mark_done("image", "downloaded" if pulled else "present")
        self._step("container")
        did = docker.ensure_container(self.gpu, proxy_env_of(self.env))
        self.state.mark_done("container", did)
        if not self.ollama.wait_ready():
            self.rep.error("container log: " + docker.logs_tail())
            hint = getattr(strategy, "hint_unreachable", None)             # a platform may know why Windows/macOS cannot reach the container
            extra = (" " + hint(ctx)) if hint else ""
            raise SetupError(f"The AI service is running but does not answer on {self.ollama.base}.{extra} Start Eko-DT again; if it keeps failing, see the diagnostic log.")
        verify_endpoint = getattr(strategy, "verify_endpoint", None)       # a platform may be able to tell WHO answers on the port (never use a program that is not our container)
        if verify_endpoint:
            verify_endpoint(ctx)
        self._step("model")
        downloaded = self.ollama.pull_model(C.MODEL, shown=self.on_model_progress)
        self.state.mark_done("model", "downloaded" if downloaded else "present")
        self._step("verify")
        self.ollama.verify(C.MODEL)
        self.state.mark_done("verify")
        self._step("config")
        self.record(plan)
        health = run_health_check(docker, self.ollama, (self._cfg or {}).get("chat"))
        self.rep.info("health: " + health.summary())
        if not health.ok:
            raise SetupError("The AI service did not pass the final check: " + "; ".join(f"{c.name} ({c.detail or 'failed'})" for c in health.failed()) + ". See the diagnostic log.")
        self.state.mark_done("config")
        self.ready = True

    def run(self) -> int:
        self.rep.user(C.MSG_PREPARING)
        try:
            self.execute()
        except RestartRequired as exc:
            self.state.request_restart(str(exc))
            self.rep.info(f"restart required: {exc}")
            self.rep.user(f"{exc} Restart the computer, then start Eko-DT again: the setup continues where it stopped.")
            return EXIT_RESTART
        except (UnsupportedPlatform, ApprovalDeclined, SetupError) as exc:
            self.state.mark_failed(self.step, str(exc))
            self.rep.error(f"{self.step}: {exc}")
            self.switch_off_stale()
            self.rep.user(f"{exc}")
            self.rep.user(f"{C.MSG_FAILED} ({self.rep.path})")
            return EXIT_FAILED
        except Exception as exc:                            # never a traceback in front of the user, and never a reason not to start
            self.state.mark_failed(self.step, type(exc).__name__)
            self.rep.error(f"{self.step}: unexpected {type(exc).__name__}: {exc}\n{traceback.format_exc()[-1500:]}")
            self.switch_off_stale()
            self.rep.user(f"{C.MSG_FAILED} ({self.rep.path})")
            return EXIT_FAILED
        if self.ready:
            self.rep.user(C.MSG_READY)
        return EXIT_READY
