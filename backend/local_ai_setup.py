"""Eko-DT local AI step of Start_Viewer_Windows.bat (and of backend/start_viewer.py in a development checkout): Ollama in Docker with the qwen3:4b model.

Docker is the ONLY Ollama Eko-DT uses. A native Ollama on this PC is never selected, started, stopped, probed or changed, whatever it holds and whatever the
environment says (OLLAMA_BASE_URL, LLM_PROVIDER, LLM_ENABLED); if Docker cannot be prepared the assistant stays off (rules-only answers) and the next start tries again.

The batch file calls this after it has checked Python and installed the dependencies, and before it starts the backend. It is a step of that script, not a
second installer, and it uses only the Python standard library. In order, it

  1. reads the configuration (config.json with the operator's config.local.json laid over it, see config_overlay) and decides whether it may act at all (see
     decide): an administrator's choice is never overridden
  2. finds the offline package eko-llm/ (next to the batch file, or next to backend/ in a development checkout; built by scripts/build_llm_package.py) and prepares
     Docker with it (local_ai_docker.py: Docker Desktop, the image, the eko-dt-ollama container on a free port, qwen3:4b in a persistent volume; nothing is downloaded)
  3. verifies the API, the model and its tool support (a real test question), and only then
  4. turns the assistant on by recording a few chat keys in config.local.json (a backup of an existing one is kept; nothing else is rewritten), including the
     Docker endpoint and port, which the backend (eko_chat_llm.effective) requires before it will use any Ollama

config.json itself is never written: every Eko-DT update replaces it, so anything kept there would be lost by the next update. config.local.json is not in the
export, so an update leaves it alone. A folder set up by the earlier build, which wrote into config.json, has its AI settings copied into config.local.json
the first time this runs (legacy_ai_settings), if config.json still has them.

Every failure is a warning and exit code 1; the batch file then starts Eko-DT anyway, in rules-only mode. A saved endpoint that is not the Docker one is switched
to rules-only until the setup works. A second run finds everything in place and loads, creates, copies and writes nothing. All traffic to Ollama is on 127.0.0.1 and
goes direct (a proxy is never used for loopback).

`--print-no-proxy` prints the NO_PROXY value that keeps loopback out of a configured proxy, for the batch file to set for the backend.
"""
from __future__ import annotations

import copy
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any, Callable, Optional

import config_overlay as co

HOST, PORT = "127.0.0.1", 11434
PORT_SPAN = 10                          # Eko-DT's own Ollama (Docker) takes the first free port of 11434..11443 when 11434 belongs to something else
BASE_URL = f"http://{HOST}:{PORT}"
MODEL = "qwen3:4b"
OFF = ("0", "false", "no", "off")
PROXY_VARS = ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy")
LOCAL_BACKUP = co.LOCAL_NAME + ".pre-local-ai.bak"
# what the shipped config.json says about AI, and the keys this setup (or an operator) may have changed in it
SHIPPED_CHAT = {"enabled": False, "provider": "rules", "base_url": "http://localhost:11434/v1", "model": "qwen3:4b", "local_ai": "auto"}
AI_KEYS = ("local_ai", "local_ai_enabled_by_setup", "enabled", "provider", "base_url", "model")


class SetupError(Exception):
    """A step failed in a way the user can be told about in one sentence."""


# ─── Who may change what ─────────────────────────────────────────────────────

def decide(cfg: Any, env: dict) -> dict:
    """{"skip": reason} when this step must not act, else the plan: provider, enabled, model.

    The step acts only for a configuration that opted in with chat.local_ai = "auto" (the exports write that). "off" is the administrator's way to keep the
    assistant out; chat turned off after this step turned it on (the marker) stays off; another provider is somebody's choice. Docker is the only Ollama, so
    neither OLLAMA_BASE_URL nor a saved chat.base_url selects another one (the backend ignores both, see eko_chat_llm.effective): they are not reasons to skip, and
    the setup records the Docker endpoint over them."""
    chat = cfg.get("chat") if isinstance(cfg, dict) and isinstance(cfg.get("chat"), dict) else {}
    flag = str(env.get("LLM_ENABLED") or "").strip().lower()
    if flag in OFF:
        return {"skip": "LLM_ENABLED is off in the environment"}
    forced = str(env.get("LLM_PROVIDER") or "").strip().lower()
    if forced and forced != "ollama":
        return {"skip": f"LLM_PROVIDER is {forced} in the environment"}
    mode = chat.get("local_ai")
    if mode == "off":
        return {"skip": "chat.local_ai is off"}
    if mode != "auto":
        return {"skip": "chat.local_ai is not auto (this folder was not set up for local AI)"}
    provider = str(chat.get("provider") or "rules").strip().lower()
    if provider not in ("rules", "ollama"):
        return {"skip": f"chat.provider is {provider}"}
    hint = chat.get("local_ai_port")                  # written by this setup: where its Docker Ollama answered last time
    hint = hint if isinstance(hint, int) and not isinstance(hint, bool) and 1024 <= hint <= 65535 else None   # loopback only, whatever the port
    enabled = chat.get("enabled") is True
    if not enabled and chat.get("local_ai_enabled_by_setup") is True:
        return {"skip": "chat was turned off after this setup turned it on"}
    model = str(env.get("OLLAMA_MODEL") or chat.get("model") or "").strip()   # the same precedence the backend applies at run time
    managed = (provider == "rules" and not str(env.get("OLLAMA_MODEL") or "").strip()) or not model or model == MODEL
    return {"skip": None, "provider": provider, "enabled": enabled, "model": MODEL if managed else model, "model_managed": managed, "port": hint}


def legacy_ai_settings(chat: Any) -> dict:
    """The AI settings in a shipped-style config.json's chat block that an earlier build or an operator put there, to be kept in config.local.json: only when the
    block shows it (the setup marker, local_ai off, or a provider other than rules), and only the AI keys that differ from what the release ships."""
    if not isinstance(chat, dict):
        return {}
    shows = chat.get("local_ai_enabled_by_setup") is True or chat.get("local_ai") == "off" or str(chat.get("provider") or "rules").strip().lower() != "rules"
    if not shows:
        return {}
    return {k: chat[k] for k in AI_KEYS if k in chat and (k == "local_ai_enabled_by_setup" or chat[k] != SHIPPED_CHAT.get(k))}


def same_url(a: str, b: str) -> bool:
    norm = lambda u: str(u or "").strip().rstrip("/").removesuffix("/v1").lower().replace("localhost", HOST)
    return norm(a) == norm(b)


def merge(cfg: dict, plan: dict, base: str = BASE_URL, port: Optional[int] = None) -> tuple[dict, list]:
    """(new config, the chat keys changed): enabled / provider / base_url / model where they are not already what the plan needs; a model the operator chose stays.
    `base` is where the Docker Ollama this setup checked really answers and always replaces any other base_url; `port` is recorded as local_ai_port, which the
    backend requires (eko_chat_llm.effective) before it uses an Ollama at all."""
    new = copy.deepcopy(cfg)
    chat = new.get("chat")
    if not isinstance(chat, dict):
        chat = new["chat"] = {}
    changes: list = []

    def put(key: str, value: Any) -> None:
        if chat.get(key) != value:
            chat[key] = value
            changes.append(key)
    if chat.get("enabled") is not True:
        put("enabled", True)
        put("local_ai_enabled_by_setup", True)
    if plan["provider"] == "rules":
        put("provider", "ollama")
        put("base_url", base)
        put("model", plan["model"])
    else:
        if not chat.get("base_url") or not same_url(chat["base_url"], base):
            put("base_url", base)
        if not chat.get("model"):
            put("model", plan["model"])
    if port is not None:
        put("local_ai_port", port)
    return new, changes


def merged_no_proxy(env: dict) -> str:
    """NO_PROXY with loopback added, but only when a proxy is configured (otherwise it is returned as it is)."""
    current = env.get("NO_PROXY") or env.get("no_proxy") or ""
    parts = [p.strip() for p in current.split(",") if p.strip()]
    if not any(env.get(k) for k in PROXY_VARS):
        return current
    for host in ("127.0.0.1", "localhost"):
        if host not in parts:
            parts.append(host)
    return ",".join(parts)


# ─── The step ────────────────────────────────────────────────────────────────

def log_path(env: dict) -> str:
    """EKO_LOCAL_AI_LOG_DIR, else %LOCALAPPDATA%\\EKO-DT\\logs (next to the notification database), else the temp folder."""
    base = env.get("LOCALAPPDATA")
    folder = env.get("EKO_LOCAL_AI_LOG_DIR") or (os.path.join(base, "EKO-DT", "logs") if base else os.path.join(tempfile.gettempdir(), "EKO-DT-logs"))
    return os.path.join(folder, "local-ai-setup.log")


class LocalAI:
    def __init__(self, backend_dir: str, *, env: Optional[dict] = None, base_url: str = BASE_URL, say: Optional[Callable[[str, str], None]] = None,
                 sleep: Callable[[float], None] = time.sleep, wait_s: float = 45.0, popen: Callable = subprocess.Popen, run: Callable = subprocess.run,
                 which: Callable = shutil.which, exists: Callable = os.path.exists, os_name: str = os.name):
        parts = urllib.parse.urlsplit(base_url)
        if parts.scheme != "http" or (parts.hostname or "") not in ("127.0.0.1",):
            raise ValueError("The local AI step only talks to Ollama on http://127.0.0.1")
        self.base = base_url.rstrip("/")
        self.backend_dir = os.path.abspath(backend_dir)
        self.root = os.path.dirname(self.backend_dir)
        self.config_path = os.path.join(self.backend_dir, "config.json")
        self.local_path = os.path.join(self.backend_dir, co.LOCAL_NAME)
        self.env = dict(os.environ if env is None else env)
        self.sleep, self.wait_s, self.popen, self.run_cmd, self.which, self.exists, self.os_name = sleep, wait_s, popen, run, which, exists, os_name
        self.say_fn = say
        self.local_opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))      # loopback goes direct, whatever proxy the machine uses
        self._log = log_path(self.env)

    # ── output ──
    def say(self, level: str, text: str) -> None:
        if self.say_fn is not None:
            self.say_fn(level, text)
            return
        if level != "DEBUG":                # technical detail goes to the log only
            print(f"[Local AI] {'WARNING: ' if level == 'WARNING' else ''}{text}", flush=True)
        try:
            os.makedirs(os.path.dirname(self._log), exist_ok=True)
            with open(self._log, "a", encoding="utf-8") as f:
                f.write(f"{time.strftime('%Y-%m-%d %H:%M:%S')} {level} {text}\n")
        except OSError:
            pass                    # a log that cannot be written never stops the step

    def info(self, text: str) -> None:
        self.say("INFO", text)

    def debug(self, text: str) -> None:
        self.say("DEBUG", text)

    def fail(self, text: str) -> int:
        self.say("WARNING", f"{text} Eko-DT will start in rules-only mode; run Start_Viewer_Windows.bat again to retry.")
        return 1

    def use_port(self, port: int) -> None:
        """The Ollama this step talks to answers on this loopback port from now on (the Docker path may have to move off 11434)."""
        self.base = f"http://{HOST}:{int(port)}"

    # ── the service on loopback ──
    def call(self, method: str, path: str, body: Optional[dict] = None, timeout: float = 10.0) -> Any:
        data = json.dumps(body).encode("utf-8") if body is not None else None
        req = urllib.request.Request(self.base + path, data=data, method=method, headers={"Content-Type": "application/json"})
        try:
            with self.local_opener.open(req, timeout=timeout) as resp:
                raw = resp.read()
        except urllib.error.HTTPError as exc:
            raise SetupError(f"Ollama answered HTTP {exc.code} for {path}") from None
        except (urllib.error.URLError, OSError, ValueError) as exc:
            raise SetupError(f"Ollama is not reachable on {self.base}") from None
        try:
            return json.loads(raw or b"{}")
        except ValueError:
            raise SetupError(f"{self.base} answered something that is not Ollama") from None

    def running(self) -> bool:
        try:
            return isinstance(self.call("GET", "/api/version", timeout=3), dict)
        except SetupError:
            return False

    def wait_running(self) -> bool:
        deadline = time.monotonic() + self.wait_s
        while time.monotonic() < deadline:
            if self.running():
                return True
            self.sleep(1.0)
        return self.running()

    def model_names(self) -> list:
        got = self.call("GET", "/api/tags")
        return [str(m.get("name") or m.get("model") or "") for m in (got.get("models") or []) if isinstance(m, dict)]

    @staticmethod
    def has_model(names: list, wanted: str) -> bool:
        return wanted in names or (":" not in wanted and f"{wanted}:latest" in names)

    @staticmethod
    def _discard(path: str) -> None:
        try:
            os.remove(path)
        except OSError:
            pass

    def signature(self, path: str) -> tuple[str, str]:
        script = '$s = Get-AuthenticodeSignature -LiteralPath $env:EKO_SIGNED_FILE; "$($s.Status)|$($s.SignerCertificate.Subject)"'
        try:
            done = self.run_cmd(["powershell", "-NoProfile", "-NonInteractive", "-Command", script], env=dict(self.env, EKO_SIGNED_FILE=path),
                                capture_output=True, text=True, timeout=90)
            status, _, subject = (done.stdout or "").strip().partition("|")
            return status, subject
        except (OSError, subprocess.SubprocessError):
            return "", ""

    def verify(self, model: str) -> None:
        """The API answers, the model is there and it can use tools (the planner needs them)."""
        self.call("GET", "/api/version", timeout=5)
        if not self.has_model(self.model_names(), model):
            raise SetupError(f"The model {model} is not available in Ollama.")
        got = self.call("POST", "/api/show", {"model": model}, timeout=30)
        caps = got.get("capabilities") if isinstance(got, dict) else None
        if isinstance(caps, list) and "tools" not in caps:
            raise SetupError(f"The model {model} does not support tools, which Eko-DT needs.")

    # ── the configuration ──
    def read_config(self) -> Optional[dict]:
        try:
            with open(self.config_path, encoding="utf-8-sig") as f:
                cfg = json.load(f)
        except (OSError, ValueError):
            cfg = None
        if not isinstance(cfg, dict):
            self.say("WARNING", "config.json could not be read, so the local AI setup was not done and the file was not touched. Eko-DT will start in rules-only mode.")
            return None
        return cfg

    def write_local(self, local: dict, patch: dict) -> None:
        """config.local.json with `patch` laid over what it holds (every other key stays); a file that was there is copied aside once first; atomic."""
        new = co.deep_merge(local, patch)
        backup = os.path.join(self.backend_dir, LOCAL_BACKUP)
        if os.path.exists(self.local_path) and not os.path.exists(backup):
            shutil.copy2(self.local_path, backup)
        fd, tmp = tempfile.mkstemp(prefix=co.LOCAL_NAME + ".", suffix=".tmp", dir=self.backend_dir)
        try:
            with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
                json.dump(new, f, indent=2, ensure_ascii=False)
                f.write("\n")
            os.replace(tmp, self.local_path)
        except BaseException:
            self._discard(tmp)
            raise

    # ── the whole step ──
    def run(self) -> int:
        base = self.read_config()
        if base is None:
            return 1
        local, exists, problem = co.read_local(self.local_path)
        if problem:
            self.say("WARNING", f"{problem}, so the local AI setup was not done and the file was not touched. Eko-DT will start in rules-only mode.")
            return 1
        if not exists:
            kept = legacy_ai_settings(base.get("chat"))
            if kept:                                      # set up by the build that wrote into config.json: keep it where an update cannot remove it
                self.write_local({}, {"chat": kept})
                local = {"chat": kept}
                self.info(f"The AI settings found in config.json were kept in {co.LOCAL_NAME}, which an update of Eko-DT does not replace.")
        cfg = co.deep_merge(base, local)
        plan = decide(cfg, self.env)
        if plan["skip"]:
            self.info(f"Local AI setup skipped: {plan['skip']}.")
            return 0
        model = plan["model"]
        import local_ai_docker as ld                          # here, not at the top: it imports SetupError from this module (and a skipped step needs none of it)
        try:
            pkg = ld.find_package(self.root)
            if pkg is None:
                folder = os.path.join(self.root, ld.PACKAGE_DIR)
                raise SetupError(f"The Docker AI package is required and is missing: {folder}. The assistant runs only in Docker ({model}); without the package there is no assistant "
                                 f"and the Ollama of this PC is not used instead. Prepare the package once on a PC with Docker: python scripts\\build_llm_package.py --out \"{folder}\" "
                                 "(it reuses the model of a running eko-dt-ollama container, else downloads it), or copy an existing eko-llm folder to that place. In an installed "
                                 "Eko-DT, copy the eko-llm folder next to Start_Viewer_Windows.bat again or reinstall.")
            self.info(f"Checking the local AI assistant (Ollama in Docker) and the {model} model ...")
            docker = ld.DockerOllama(self, pkg)
            docker.ensure(model, hint_port=plan["port"])
            self.verify(model)
            return self.finish(cfg, local, plan, model, base=self.base, port=docker.port)
        except ld.RestartNeeded as exc:
            self.keep_native_out(cfg, local)
            return self.restart_needed(str(exc))
        except SetupError as exc:
            self.keep_native_out(cfg, local)
            return self.fail(str(exc))
        except Exception as exc:                              # never a traceback in front of the user, and never a reason not to start
            self.keep_native_out(cfg, local)
            return self.fail(f"The local AI setup stopped unexpectedly ({type(exc).__name__}).")

    def keep_native_out(self, cfg: dict, local: dict) -> None:
        """Docker is the required mode and could not be prepared. A saved endpoint that is not Docker's own (a native Ollama, kept by an earlier setup) must not serve
        the chat meanwhile: only chat.provider goes back to "rules" in config.local.json, every other key stays. decide() still accepts "rules", so the next start
        retries, and merge() turns "ollama" on again with the Docker endpoint."""
        chat = cfg.get("chat") if isinstance(cfg.get("chat"), dict) else {}
        port = chat.get("local_ai_port")
        docker_url = f"http://{HOST}:{port}" if isinstance(port, int) and not isinstance(port, bool) else None
        if str(chat.get("provider") or "").strip().lower() != "ollama" or (docker_url and same_url(chat.get("base_url"), docker_url)):
            return
        try:
            self.write_local(local, {"chat": {"provider": "rules"}})
        except OSError as exc:
            self.say("WARNING", f"The saved Ollama endpoint ({chat.get('base_url') or 'default'}) could not be switched off ({type(exc).__name__}); the assistant may still use it.")
            return
        self.info("The Ollama endpoint saved earlier is not Eko-DT's Docker one, so the assistant is switched to rules-only until the Docker setup works.")


    def finish(self, cfg: dict, local: dict, plan: dict, model: str, base: str, port: int) -> int:
        """Only after every check passed: turn the assistant on in config.local.json. base is where the Docker Ollama really answered (the setup may have moved off
        11434), and with port it is what the backend requires before it uses any Ollama; OLLAMA_BASE_URL in the environment cannot replace it."""
        new, changes = merge(cfg, plan, base, port)
        if changes:
            self.write_local(local, {"chat": {k: new["chat"][k] for k in changes}})
            self.info(f"Eko-DT is set to use the local assistant ({', '.join(changes)} saved in {co.LOCAL_NAME}, which an update of Eko-DT does not replace).")
        self.info(f"Local AI is ready: Ollama in Docker at {base} with {model}.")
        return 0

    def restart_needed(self, why: str) -> int:
        self.say("WARNING", f"{why} Windows must restart to finish setting up the local AI assistant; the setup continues by itself at the next sign-in. "
                            "Until then Eko-DT answers with rules only.")
        if self.say_fn is None and sys.stdin is not None and sys.stdin.isatty():
            try:
                answer = input("[Local AI] Restart Windows now? Save your work first. [Y/N] ").strip().lower()
            except EOFError:
                answer = ""
            if answer in ("y", "yes"):
                self.run_cmd(["shutdown", "/r", "/t", "30", "/c", "Eko-DT: restarting to finish setting up the local AI assistant."])
                self.info("Windows restarts in 30 seconds.")
        return 1


def main(argv: list) -> int:
    if "--print-no-proxy" in argv:
        print(merged_no_proxy(dict(os.environ)))
        return 0
    try:
        return LocalAI(os.path.dirname(os.path.abspath(__file__))).run()
    except KeyboardInterrupt:
        print("[Local AI] WARNING: interrupted. Eko-DT will start in rules-only mode.", flush=True)
        return 1


if __name__ == "__main__":
    import local_ai_setup               # one module, one SetupError: local_ai_docker raises the imported module's, not __main__'s
    sys.exit(local_ai_setup.main(sys.argv[1:]))
