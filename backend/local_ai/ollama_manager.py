"""Eko-DT's own Ollama (the container on 127.0.0.1:11435), over its HTTP API. It only ever talks to that one loopback address: a native Ollama (11434 or anything else) is not
a possible target, there is no fallback, and no proxy is used for loopback."""
import json
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Callable, Optional

from . import constants as C
from .errors import SetupError
from .logger import Reporter

STALL_S = 180                         # a model download that reports no progress for this long has failed


class OllamaManager:
    def __init__(self, base_url: str = C.BASE_URL, reporter: Optional[Reporter] = None, sleep: Callable[[float], None] = time.sleep):
        parts = urllib.parse.urlsplit(base_url)
        if parts.scheme != "http" or parts.hostname != C.HOST or parts.port is None or parts.username or parts.path.strip("/"):
            raise ValueError(f"Eko-DT only talks to its own Ollama on http://{C.HOST}:<port>")
        if parts.port == C.CONTAINER_PORT:
            raise ValueError(f"Port {C.CONTAINER_PORT} on this computer is where a native Ollama lives; Eko-DT never uses it (its own Ollama is on {C.HOST_PORT}).")
        self.base = f"http://{C.HOST}:{parts.port}"
        self.rep, self.sleep = reporter or Reporter(), sleep
        self.opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))      # loopback goes direct, whatever proxy the machine uses

    def call(self, method: str, path: str, body: Optional[dict] = None, timeout: float = 10.0):
        data = json.dumps(body).encode("utf-8") if body is not None else None
        req = urllib.request.Request(self.base + path, data=data, method=method, headers={"Content-Type": "application/json"})
        try:
            with self.opener.open(req, timeout=timeout) as resp:
                raw = resp.read()
        except urllib.error.HTTPError as exc:
            raise SetupError(f"The AI service answered HTTP {exc.code} for {path}.") from None
        except (urllib.error.URLError, OSError, ValueError):
            raise SetupError(f"The AI service is not reachable on {self.base}.") from None
        try:
            return json.loads(raw or b"{}")
        except ValueError:
            raise SetupError(f"{self.base} answered something that is not Ollama.") from None

    def api_ready(self) -> bool:
        try:
            return isinstance(self.call("GET", "/api/version", timeout=3), dict)
        except SetupError:
            return False

    def wait_ready(self, seconds: float = 45.0) -> bool:
        deadline = time.monotonic() + seconds
        while time.monotonic() < deadline:
            if self.api_ready():
                return True
            self.sleep(1.0)
        return self.api_ready()

    def model_names(self) -> list:
        got = self.call("GET", "/api/tags")
        return [str(m.get("name") or m.get("model") or "") for m in (got.get("models") or []) if isinstance(m, dict)]

    def has_model(self, model: str = C.MODEL) -> bool:
        names = self.model_names()
        return model in names or (":" not in model and f"{model}:latest" in names)

    def pull_model(self, model: str = C.MODEL, shown: Optional[Callable[[int], None]] = None) -> bool:
        """Downloads the model into the container's volume only when it is missing; True when a download happened. Progress is logged every 10 %."""
        if self.has_model(model):
            return False
        if model != C.MODEL:
            raise SetupError(f"Only {C.MODEL} is downloaded automatically, not {model}.")
        self.rep.user(C.MSG_DOWNLOADING)
        req = urllib.request.Request(self.base + "/api/pull", data=json.dumps({"model": model, "stream": True}).encode(), method="POST", headers={"Content-Type": "application/json"})
        last, ok = -1, False
        try:
            with self.opener.open(req, timeout=STALL_S) as resp:
                for line in resp:
                    try:
                        item = json.loads(line)
                    except ValueError:
                        continue
                    if item.get("error"):
                        raise SetupError(f"The model download failed: {item['error']}. Check the internet connection and the proxy settings, then start Eko-DT again.")
                    if item.get("total"):
                        pct = int(item.get("completed", 0) * 100 / item["total"])
                        if pct // 10 != last:
                            last = pct // 10
                            self.rep.info(f"{model}: {pct}%")
                            if shown:
                                shown(pct)
                    if item.get("status") == "success":
                        ok = True
        except SetupError:
            raise
        except (urllib.error.URLError, OSError, ValueError):
            raise SetupError("The model download stopped (no progress). Check the internet connection and the proxy settings, then start Eko-DT again; it continues where it stopped.") from None
        if not ok or not self.has_model(model):
            raise SetupError("The model download did not finish. Start Eko-DT again; it continues where it stopped.")
        return True

    def verify(self, model: str = C.MODEL) -> None:
        """The API answers, the model is there, it can use tools (the planner needs them), and it answers a real question."""
        self.rep.user(C.MSG_VERIFYING)
        self.call("GET", "/api/version", timeout=5)
        if not self.has_model(model):
            raise SetupError(f"The model {model} is not available in the AI service.")
        got = self.call("POST", "/api/show", {"model": model}, timeout=30)
        caps = got.get("capabilities") if isinstance(got, dict) else None
        if isinstance(caps, list) and "tools" not in caps:
            raise SetupError(f"The model {model} does not support tools, which Eko-DT needs.")
        answer = self.call("POST", "/api/chat", {"model": model, "messages": [{"role": "user", "content": "Reply with OK."}], "stream": False, "think": False,
                                                  "keep_alive": "10m", "options": {"num_predict": 8}}, timeout=600)
        if not (isinstance(answer, dict) and answer.get("done") is True):
            raise SetupError(f"The model {model} did not answer a test question. Start Eko-DT again; if it keeps failing, check the diagnostic log.")
