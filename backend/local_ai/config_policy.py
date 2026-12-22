"""Who may change what in the configuration, and how the AI settings are recorded: config.json (the release's, replaced by every update) with the operator's
config.local.json laid over it (see config_overlay). The setup records its settings in config.local.json only, never in config.json, and never overrides an administrator.

The rules of who may change what, shared by every platform (they were moved here from the earlier Windows-only setup).
"""
import copy
import json
import os
import shutil
import tempfile
from typing import Any, Optional

import config_overlay as co

from . import constants as C

OFF = ("0", "false", "no", "off")
PROXY_VARS = ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy")
LOCAL_BACKUP = co.LOCAL_NAME + ".pre-local-ai.bak"
# what the shipped config.json says about AI, and the keys this setup (or an operator) may have changed in it
SHIPPED_CHAT = {"enabled": False, "provider": "rules", "base_url": C.BASE_URL + "/v1", "model": C.MODEL, "local_ai": "auto"}
OLD_SHIPPED_BASE_URL = "http://localhost:11434/v1"          # what releases before the managed endpoint shipped: still a default, never an operator's choice
AI_KEYS = ("local_ai", "local_ai_enabled_by_setup", "enabled", "provider", "base_url", "model")


def decide(cfg: Any, env: dict) -> dict:
    """{"skip": reason} when the setup must not act, else the plan: provider, enabled, model.

    It acts only for a configuration that opted in with chat.local_ai = "auto" (the exports write that). "off" is the administrator's way to keep the assistant out; chat
    turned off after the setup turned it on (the marker) stays off; another provider is somebody's choice. Eko-DT's own Docker Ollama is the only Ollama, so neither
    OLLAMA_BASE_URL nor a saved chat.base_url selects another one: they are not reasons to skip, and the setup records the managed endpoint over them."""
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
    saved = str(chat.get("model") or "").strip()
    saved = "" if saved in C.OLD_MODELS else saved                 # an earlier release's default (qwen3:4b), not an operator's choice: moved to C.MODEL
    model = str(env.get("OLLAMA_MODEL") or saved).strip()          # the same precedence the backend applies at run time
    managed = (provider == "rules" and not str(env.get("OLLAMA_MODEL") or "").strip()) or not model or model == C.MODEL
    return {"skip": None, "provider": provider, "enabled": enabled, "model": C.MODEL if managed else model, "model_managed": managed, "port": hint}


def legacy_ai_settings(chat: Any) -> dict:
    """The AI settings in a shipped-style config.json's chat block that an earlier build or an operator put there, to be kept in config.local.json: only when the
    block shows it (the setup marker, local_ai off, or a provider other than rules), and only the AI keys that differ from what the release ships."""
    if not isinstance(chat, dict):
        return {}
    shows = chat.get("local_ai_enabled_by_setup") is True or chat.get("local_ai") == "off" or str(chat.get("provider") or "rules").strip().lower() != "rules"
    if not shows:
        return {}
    return {k: chat[k] for k in AI_KEYS if k in chat and (k == "local_ai_enabled_by_setup" or (chat[k] != SHIPPED_CHAT.get(k) and not (k == "base_url" and chat[k] == OLD_SHIPPED_BASE_URL)
                                                                                                and not (k == "model" and chat[k] in C.OLD_MODELS)))}


def same_url(a: Any, b: Any) -> bool:
    norm = lambda u: str(u or "").strip().rstrip("/").removesuffix("/v1").lower().replace("localhost", C.HOST)
    return norm(a) == norm(b)


def merge(cfg: dict, plan: dict, base: str, port: Optional[int] = None) -> tuple[dict, list]:
    """(new config, the chat keys changed): enabled / provider / base_url / model where they are not already what the plan needs; a model the operator chose stays.
    `base` is where the Ollama the setup checked really answers and always replaces any other base_url; `port`, when given, is recorded as local_ai_port."""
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
        if not chat.get("model") or str(chat["model"]).strip() in C.OLD_MODELS:     # missing, or an earlier release's default: the model this setup verified
            put("model", plan["model"])
    if port is not None:
        put("local_ai_port", port)
    return new, changes


def stale_endpoint_patch(cfg: Any) -> Optional[dict]:
    """The patch that switches a saved Ollama endpoint that is not Eko-DT's managed one to rules-only (a native Ollama kept by an earlier build, a stale port), or None
    when there is nothing to switch off. Only chat.provider changes; every other key stays, and the next successful setup turns "ollama" on again."""
    chat = cfg.get("chat") if isinstance(cfg, dict) and isinstance(cfg.get("chat"), dict) else {}
    if str(chat.get("provider") or "").strip().lower() != "ollama" or same_url(chat.get("base_url"), C.BASE_URL):
        return None
    return {"chat": {"provider": "rules"}}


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


def write_local(backend_dir: str, local: dict, patch: dict) -> None:
    """config.local.json with `patch` laid over what it holds (every other key stays); a file that was there is copied aside once first; atomic."""
    path = os.path.join(backend_dir, co.LOCAL_NAME)
    new = co.deep_merge(local, patch)
    backup = os.path.join(backend_dir, LOCAL_BACKUP)
    if os.path.exists(path) and not os.path.exists(backup):
        shutil.copy2(path, backup)
    fd, tmp = tempfile.mkstemp(prefix=co.LOCAL_NAME + ".", suffix=".tmp", dir=backend_dir)
    try:
        with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
            json.dump(new, f, indent=2, ensure_ascii=False)
            f.write("\n")
        os.replace(tmp, path)
    except BaseException:
        try:
            os.remove(tmp)
        except OSError:
            pass
        raise


def read_config(backend_dir: str):
    """(config.json as a dict or None, config.local.json as a dict, whether it exists, a problem sentence or None). Nothing is written."""
    try:
        with open(os.path.join(backend_dir, "config.json"), encoding="utf-8-sig") as f:
            base = json.load(f)
    except (OSError, ValueError):
        base = None
    if not isinstance(base, dict):
        return None, {}, False, "config.json could not be read, so the AI setup was not done and the file was not touched. Eko-DT will start in rules-only mode."
    local, exists, problem = co.read_local(os.path.join(backend_dir, co.LOCAL_NAME))
    return base, local, exists, problem
