"""One look at every part of the managed AI, for the end of the setup and for diagnostics. Each check is independent, so the report says exactly what is wrong."""
from dataclasses import dataclass, field
from typing import Optional

from . import constants as C
from .docker_manager import DockerManager
from .errors import SetupError
from .ollama_manager import OllamaManager


@dataclass
class Check:
    name: str
    ok: bool
    detail: str = ""


@dataclass
class HealthReport:
    checks: list = field(default_factory=list)

    @property
    def ok(self) -> bool:
        return bool(self.checks) and all(c.ok for c in self.checks)

    def failed(self) -> list:
        return [c for c in self.checks if not c.ok]

    def summary(self) -> str:
        return "; ".join(f"{c.name}: {'ok' if c.ok else 'FAILED'}{(' (' + c.detail + ')') if c.detail else ''}" for c in self.checks)


def backend_config_ok(chat: Optional[dict]) -> Check:
    """The backend will use Eko-DT's own Ollama and no other: provider ollama, the managed endpoint, the managed model."""
    chat = chat if isinstance(chat, dict) else {}
    base = str(chat.get("base_url") or "").strip().rstrip("/").removesuffix("/v1").lower().replace("localhost", C.HOST)
    model = str(chat.get("model") or C.MODEL).strip()
    ok = chat.get("provider") == "ollama" and base == C.BASE_URL and (model == C.MODEL or model in C.OLD_MODELS)   # an old default is replaced at run time (eko_chat.llm.effective)
    return Check("backend configuration", ok, "" if ok else f"provider={chat.get('provider')!r} base_url={chat.get('base_url')!r}")


def run_health_check(docker: DockerManager, ollama: OllamaManager, chat: Optional[dict] = None) -> HealthReport:
    report = HealthReport()
    try:
        engine = docker.engine()
        report.checks.append(Check("container engine", engine is not None, engine.version if engine else "not running"))
    except SetupError as exc:
        report.checks.append(Check("container engine", False, str(exc)))
        return report
    if engine is None:
        return report                                  # nothing else can be right while the engine is down
    info = docker.container()
    report.checks.append(Check("container", bool(info and info.running and info.matches), "missing" if info is None else ("stopped" if not info.running else ("not as specified" if not info.matches else ""))))
    report.checks.append(Check("AI service", ollama.api_ready(), ollama.base))
    try:
        has = ollama.has_model(C.MODEL)
    except SetupError:
        has = False
    report.checks.append(Check("model", has, C.MODEL))
    if chat is not None:
        report.checks.append(backend_config_ok(chat))
    return report
