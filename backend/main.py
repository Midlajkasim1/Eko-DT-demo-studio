"""
FIN Connector Backend — FastAPI Server
Template-based: all project-specific values come from config.json.
Exposes REST API for the React frontend to consume.
Also serves the compiled viewer app from the 'static/' directory.
"""

import asyncio
import copy
import hashlib
import json
import math
import mimetypes
import os
import re
import secrets
import sqlite3
import time
from contextlib import asynccontextmanager, suppress
from datetime import datetime, timedelta, timezone
from typing import Any, Literal, Optional
from urllib.parse import quote, unquote

from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import FileResponse, JSONResponse, PlainTextResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import config_overlay
import site_defaults
import eko_chat
import eko_chat.docs as eko_chat_docs
import eko_chat.llm
from fin.client import (
    PROJECT_ID_RE,
    FinScramClient,
    aggregate_and_restructure,
    alarm_is_open,
    bool_state,
    bool_text,
    clip_decimals,
    display_cur_val,
    open_alarm_rows,
    parse_custom_response,
    parse_fin_projects,
    parse_zinc_csv,
    safe_get,
    zinc_grid_ok,
)
from recommendations import recommend as fdd_recommend
from point_control import control_for, encode_value, equipment_class, merge_point_control, number_of
from workorders import error_payload, live_payload, norm_id, orders_by_equipment
import notifications

# ─── Load Config ─────────────────────────────────────────────────────────────

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
# project_hub.py sets this before loading a copy of this module for one of its projects
PROJECT_DIR = globals().get("PROJECT_DIR") or BACKEND_DIR
CONFIG_PATH = os.path.join(PROJECT_DIR, "config.json")

# Built-in defaults (site_defaults.py) < config.json (optional: the file may be absent or hold only some keys) < config.local.json.
try:
    with open(CONFIG_PATH, "r", encoding="utf-8-sig") as f:
        _FILE_CONFIG = json.load(f)
except FileNotFoundError:
    _FILE_CONFIG = None
BASE_CONFIG = site_defaults.with_defaults(_FILE_CONFIG)

# config.json is replaced by every update (the export writes it); config.local.json is the operator's file, which an update cannot touch (the export never
# contains it), laid over it here. See config_overlay.py. A file that cannot be read keeps the AI assistant off.
LOCAL_CONFIG_PATH = os.path.join(BACKEND_DIR, config_overlay.LOCAL_NAME)
BASE_CONFIG, LOCAL_CONFIG_INFO = config_overlay.apply_local(BASE_CONFIG, LOCAL_CONFIG_PATH)
if LOCAL_CONFIG_INFO["error"]:
    print(f"[config] {LOCAL_CONFIG_INFO['error']}: it is ignored and the AI assistant is off until it is fixed")
elif LOCAL_CONFIG_INFO["overridden"]:
    print("[config] config.local.json overrides: " + ", ".join(LOCAL_CONFIG_INFO["overridden"]))

# DEVELOPMENT ONLY, in the source checkout (eko_chat/llm.py dev_checkout). An exported package never has the checkout files, so none of this applies there.
# With EKO_DEV_NATIVE_OLLAMA=1 the developer's own Ollama serves the chat, so the chat is switched on without the local AI setup (dev_native_ollama).
# Without it the chat is still on, with rule-based answers, unless config.json or config.local.json says chat.enabled itself or config.local.json cannot be read.
def _chat_enabled_written() -> bool:
    local, _exists, _problem = config_overlay.read_local(LOCAL_CONFIG_PATH)
    for source in (_FILE_CONFIG, local):
        chat = source.get("chat") if isinstance(source, dict) else None
        if isinstance(chat, dict) and "enabled" in chat:
            return True
    return False


if eko_chat.llm.dev_native_ollama():
    BASE_CONFIG["chat"] = {**(BASE_CONFIG.get("chat") or {}), "enabled": True, "provider": "ollama"}
    print("[chat] DEVELOPMENT: using the Ollama installed on this computer (EKO_DEV_NATIVE_OLLAMA=1); exports and the local AI setup are unaffected")
elif eko_chat.llm.dev_checkout() and not LOCAL_CONFIG_INFO["error"] and not _chat_enabled_written():
    BASE_CONFIG["chat"] = {**(BASE_CONFIG.get("chat") or {}), "enabled": True}
    print("[chat] DEVELOPMENT: Eko-Chat is on with rule-based answers (source checkout). EKO_DEV_NATIVE_OLLAMA=1 adds your own Ollama; "
          "\"chat\": {\"enabled\": false} in config.local.json turns it off. Exports are unaffected")

# CONFIG is what the polling loops and parsers read. It starts as the file defaults and is
# replaced by BASE_CONFIG overlaid with the open project's settings (see below). Whether
# config.json's FIN mappings are a fallback depends on who supplied the settings: see
# apply_project_settings.
CONFIG = copy.deepcopy(BASE_CONFIG)

PROJECT_NAME = CONFIG["project_name"]
FIN_SERVER_URL = CONFIG.get("fin_server_url", "https://localhost")

# project.json `apiSettings` key -> config.json key, for settings that replace the value whole
PROJECT_STR_SETTINGS = {
    "finProjectName": "project_name",
    "finBaseUrl": "fin_server_url",
    "finDisplayName": "display_name",
}
# (project.json's old apiSettings.notificationsCriticalAlarmsEnabled is no longer read: alarm notifications are automatic
# for a validated project, so a saved project that still carries it is simply unaffected.)
PROJECT_DICT_SETTINGS = {
    "finLivePoints": "live_point_ids",
    "finEndpoints": "power_endpoints",
    "finEquipmentClasses": "equipment_classes",
    "finMeterProfile": "meter_profile",
    "finSeverityBands": "severity_bands",
}


# The work-order query a project may bring: a read of FIN's own work-order table, or a read-only hisRead/readAll/readById.
# It runs with the polling session's FIN credentials, so anything that could write or chain statements is refused.
_WO_SQL_READ = re.compile(r'^\s*sqlQuery\s*\(\s*read\s*\(\s*sqlConn\s*\)\s*,\s*"\s*SELECT\s[^";]*"\s*\)\s*$', re.IGNORECASE)
_WO_READ = re.compile(r"^\s*(readById|readAll|hisRead)\s*\(")
_WO_BLOCKED = re.compile(r"pointWrite|pointOverride|pointEmergency|pointSetDef|pointAuto|ioWrite|invoke|commit|recNew|recEdit|recRemove|eval\s*\(", re.IGNORECASE)


def safe_workorder_expr(expr: str) -> bool:
    if not isinstance(expr, str) or not expr.strip() or len(expr) > 2000:
        return False
    return bool(_WO_SQL_READ.match(expr)) or (bool(_WO_READ.match(expr)) and not _WO_BLOCKED.search(expr))


_BOARD_REF = re.compile(r"^[A-Za-z0-9_]{1,80}$")


def project_power_boards(boards: Any) -> list:
    """The project's distribution boards as Eko-Chat reads them: [{"name", "live", "history"}] (the Studio's PowerBoard: name, liveKey, historyKey).
    A board needs a name and an hourly-energy series (historyKey): without one the chat has nothing to total, so it is left out."""
    out: list = []
    for board in boards if isinstance(boards, list) else []:
        if not isinstance(board, dict):
            continue
        name, live, history = board.get("name"), board.get("liveKey"), board.get("historyKey")
        if (isinstance(name, str) and name.strip() and isinstance(live, str) and _BOARD_REF.match(live)
                and isinstance(history, str) and _BOARD_REF.match(history)):
            out.append({"name": name.strip(), "live": live, "history": history})
    return out


def project_overrides(settings: Optional[dict]) -> dict:
    """The config.json keys a project's apiSettings replaces, with the values it supplies.

    Missing, blank or wrongly typed values are left out, so the default stays.
    Only known keys are read: nothing else in apiSettings (weather key, dashboard
    layout) reaches the backend config.
    """
    out: dict = {}
    if not isinstance(settings, dict):
        return out
    for src, dst in PROJECT_STR_SETTINGS.items():
        value = settings.get(src)
        if isinstance(value, str) and value.strip():
            out[dst] = value.strip()
    for src, dst in PROJECT_DICT_SETTINGS.items():
        value = settings.get(src)
        if isinstance(value, dict) and value:
            out[dst] = value
    wo = settings.get("finWorkorderExpr")
    if isinstance(wo, str) and safe_workorder_expr(wo):
        out["workorder_expr"] = wo.strip()
    interval = settings.get("finInterval")
    if isinstance(interval, (int, float)) and not isinstance(interval, bool) and interval > 0:
        out["polling.live_ms"] = interval
    # A saved list (an empty one too) is the project's manuals. Absent: the project has none; there is no shared catalogue file.
    if isinstance(settings.get("finDocuments"), list):
        out["document_families"] = clean_document_families(settings.get("finDocuments"))
    boards = project_power_boards(settings.get("finPowerBoards"))
    if boards:
        out["power_boards"] = boards
    # Roles and extra names only. The site's ranges and write level are not taken from the project.
    if isinstance(settings.get("pointControl"), dict):
        out["point_control"] = merge_point_control(BASE_CONFIG.get("point_control") or {}, settings.get("pointControl"))
    dashboard = settings.get("dashboard")
    if isinstance(dashboard, dict) and dashboard.get("version") == 1 and dashboard.get("template") == "medical":
        out["medical_dashboard"] = True
    return out


_BOARD_KEY = re.compile(r"^board_[a-z0-9_]{1,60}$")
_BOARD_POINT = re.compile(r"^p:\{project\}:r:[\w.-]+$")
_BOARD_HISTORY = re.compile(
    r"^/api/\{project\}/eval\?expr=hisRead\(@p:\{project\}:r:[\w.-]+,\d{4}-\d{2}-\d{2}\.\.today\(\)%2C%7B-limit%7D\)$")


def _meter_slug(name: str) -> str:
    """meter_<name>, letters and digits only. The same slug the dashboard uses."""
    return re.sub(r"[^a-z0-9]+", "_", name.strip().lower()).strip("_") or "unnamed"


def _meter_history_key(name: str) -> str:
    """Same key the dashboard looks up: meter_<name>_his."""
    return f"meter_{_meter_slug(name)}_his"


def _meter_baseline_key(name: str) -> str:
    """Same key the dashboard looks up: meter_<name>_base."""
    return f"meter_{_meter_slug(name)}_base"


def meter_points(settings: Optional[dict]) -> dict:
    """History queries for meters that name their own energy point. The dashboard reads them as meter_<name>_his."""
    history: dict = {}
    meters = settings.get("finMeters") if isinstance(settings, dict) else None
    for meter in meters if isinstance(meters, list) else []:
        if not isinstance(meter, dict):
            continue
        name = meter.get("name")
        expr = meter.get("history")
        point = meter.get("point")
        if not isinstance(name, str) or not name.strip():
            continue
        if not isinstance(expr, str) or not _BOARD_HISTORY.match(expr):
            if isinstance(point, str) and _BOARD_POINT.match(point):
                start = (datetime.now().replace(day=1) - timedelta(days=150)).replace(day=1)
                expr = f"/api/{{project}}/eval?expr=hisRead(@{point},{start:%Y-%m-%d}..today()%2C%7B-limit%7D)"
            else:
                continue
        elif isinstance(point, str) and "@" + point + "," not in expr:
            continue
        history[_meter_history_key(name)] = expr
    return history


def meter_baselines(settings: Optional[dict]) -> dict:
    """The expected kWh each meter names (BaselineHVAC and the others). The dashboard reads meter_<name>_base."""
    live: dict = {}
    meters = settings.get("finMeters") if isinstance(settings, dict) else None
    for meter in meters if isinstance(meters, list) else []:
        if not isinstance(meter, dict):
            continue
        name, point = meter.get("name"), meter.get("baseline")
        if isinstance(name, str) and name.strip() and isinstance(point, str) and _BOARD_POINT.match(point):
            live[_meter_baseline_key(name)] = point
    return live


def board_points(settings: Optional[dict]) -> tuple:
    """The live points and history queries of the boards that name their own FIN point."""
    live: dict = {}
    history: dict = {}
    boards = settings.get("finPowerBoards") if isinstance(settings, dict) else None
    for board in boards if isinstance(boards, list) else []:
        if not isinstance(board, dict):
            continue
        key, point = board.get("liveKey"), board.get("point")
        if not (isinstance(key, str) and _BOARD_KEY.match(key) and isinstance(point, str) and _BOARD_POINT.match(point)):
            continue
        live[key] = point
        hkey, expr = board.get("historyKey"), board.get("history")
        if hkey == key + "_his" and isinstance(expr, str) and _BOARD_HISTORY.match(expr) and "@" + point + "," in expr:
            history[hkey] = expr
    return live, history


def merge_project_settings(base: dict, settings: Optional[dict], isolated: bool = False) -> dict:
    """Overlay a project's apiSettings onto the config.json defaults.

    A project value replaces the default whole (never a key-by-key merge, so one
    site's point IDs cannot leak into another's). With `isolated`, the five FIN mapping
    blocks start empty instead of from config.json: a block the project did not set is
    not configured, and config.json's own site mappings are never used for it. The same
    goes for config.json's distribution boards (power_boards, which Eko-Chat reads): they
    are its own site's, and no project brings its own to the backend.
    """
    merged = copy.deepcopy(base)
    if isolated:
        for key in PROJECT_DICT_SETTINGS.values():
            merged[key] = {}
        merged["power_boards"] = []
        # config.json's work-order query reads its own site's table (workOrderMarsa)
        merged["workorder_expr"] = ""
    for key, value in project_overrides(settings).items():
        if key == "polling.live_ms":
            merged["polling"] = {**(merged.get("polling") or {}), "live_ms": value}
        else:
            merged[key] = copy.deepcopy(value)
    live, history = board_points(settings)
    history = {**history, **meter_points(settings)}
    live = {**live, **meter_baselines(settings)}
    if live:
        merged["live_point_ids"] = {**(merged.get("live_point_ids") or {}), **live}
    leak_ref = (merged.get("live_point_ids") or {}).get("water_leak_status")
    if isinstance(leak_ref, str) and not (merged.get("power_endpoints") or {}).get("Water_Leakage_his"):
        project = merged.get("project_name")
        if project and leak_ref.startswith(f"p:{project}:r:"):
            leak_ref = leak_ref.replace(f"p:{project}:r:", "p:{project}:r:", 1)
        if _BOARD_POINT.fullmatch(leak_ref):
            # An extra day provides the state before the 30-day window starts.
            start = (datetime.now(timezone.utc).date() - timedelta(days=31)).isoformat()
            history["Water_Leakage_his"] = f"/api/{{project}}/eval?expr=hisRead(@{leak_ref},{start}..today()%2C%7B-limit%7D)"
    if history:
        merged["power_endpoints"] = {**(merged.get("power_endpoints") or {}), **history}
    meters = settings.get("finMeters") if isinstance(settings, dict) else None
    merged["meter_links"] = copy.deepcopy(meters) if isinstance(meters, list) else []
    return merged


# Which project the active configuration belongs to (None = none identified), and which
# config.json keys that project replaces. Lets a client confirm what the backend is serving.
ACTIVE_PROJECT_ID: Optional[str] = None
ACTIVE_OVERRIDES: list = []
# True while a Studio project is served: its mappings are only its own (no config.json fallback)
ACTIVE_ISOLATED = False

# Per-project ("dynamic") FIN mappings from a Studio project's apiSettings. Off for now, by client
# decision: a project on config.json's own site is served config.json's standard mappings.
# True restores per-project mappings for it too. Other FIN projects are always per-project.
PROJECT_MAPPINGS_DYNAMIC = False

# The Studio project this session verified as config.json's own site (_serves_standard_site: its
# FIN project holds config.json's records on the server signed in to), or None. Only then does the
# backend serve it config.json's mappings, so only then are config.json's keys that project's keys.
STANDARD_VERIFIED: Optional[dict] = None


def apply_studio_settings(settings: dict, project_id: Optional[str], standard: bool) -> None:
    """A Studio project's settings. `standard` (see _serves_standard_site): its FIN name and interval
    apply but the mappings are config.json's, so a saved, partial or empty block cannot replace them.
    Otherwise the project's own mappings are the only ones."""
    global STANDARD_VERIFIED
    if standard:
        apply_project_settings({k: v for k, v in settings.items() if k not in PROJECT_DICT_SETTINGS}, project_id)
        STANDARD_VERIFIED = {"project_id": project_id, "project_name": BASE_CONFIG.get("project_name")}
    else:
        apply_project_settings(settings, project_id, isolated=True)
        STANDARD_VERIFIED = None


def apply_project_settings(settings: Optional[dict], project_id: Optional[str] = None,
                           isolated: bool = False) -> None:
    """Make `settings` the active configuration; None restores the config.json defaults.

    Two runtimes, kept apart on purpose:
    * Studio (isolated=True): the settings come from an Eko-DT project's project.json, sent by
      the Studio at sign-in or on a project switch. That project's mappings are the only ones;
      a block it did not save is not configured (see apply_studio_settings for config.json's site).
    * Standalone / exported backend and the plain default site (isolated=False): config.json is
      the site's own configuration, and it fills any block the bundled project.json leaves out.
    """
    global CONFIG, PROJECT_NAME, FIN_SERVER_URL, ACTIVE_PROJECT_ID, ACTIVE_OVERRIDES, ACTIVE_ISOLATED
    CONFIG = merge_project_settings(BASE_CONFIG, settings, isolated)
    ACTIVE_ISOLATED = isolated
    PROJECT_NAME = CONFIG["project_name"]
    FIN_SERVER_URL = CONFIG.get("fin_server_url", "https://localhost")
    ACTIVE_PROJECT_ID = project_id or None
    ACTIVE_OVERRIDES = sorted(project_overrides(settings))


def _block_source(key: str) -> str:
    """Where the active value of a mapping block comes from (config.json key)."""
    if key in ACTIVE_OVERRIDES:
        return "project"
    return "not_configured" if ACTIVE_ISOLATED else "default"


_DOC_REF_RE = re.compile(r"@p:[A-Za-z0-9_]+:r:[0-9a-fA-F-]+")


def _str_list(value) -> list:
    if isinstance(value, str):
        value = re.split(r"[,;\n]+", value)
    if not isinstance(value, list):
        return []
    out = []
    for item in value:
        text = str(item).strip()
        if text and text not in out:
            out.append(text)
    return out


def _manual(value) -> Optional[dict]:
    if not isinstance(value, dict):
        return None
    ref = str(value.get("ref") or "").strip()
    name = str(value.get("name") or "").strip()
    if not name or not _DOC_REF_RE.fullmatch(ref):
        return None
    doc = {"name": name, "ref": ref}
    name_ar = str(value.get("nameAr") or "").strip()
    if name_ar:
        doc["nameAr"] = name_ar
    return doc


def clean_document_families(raw) -> list:
    """Families the dashboard can match. A group with no usable manual is dropped."""
    if not isinstance(raw, list):
        return []
    families = []
    seen = set()
    for item in raw:
        if not isinstance(item, dict):
            continue
        fam_id = str(item.get("id") or "").strip()
        if not fam_id or fam_id in seen:
            continue
        om = _manual(item.get("om"))
        warranty = _manual(item.get("warranty"))
        if not om and not warranty:
            continue
        seen.add(fam_id)
        fam = {
            "id": fam_id,
            "tags": _str_list(item.get("tags")),
            "codes": _str_list(item.get("codes")),
            "types": _str_list(item.get("types")),
            "names": _str_list(item.get("names")),
        }
        label = str(item.get("label") or "").strip()
        if label:
            fam["label"] = label
        if om:
            fam["om"] = om
        if warranty:
            fam["warranty"] = warranty
        families.append(fam)
    return families


def _viewer_file_url(ref: str) -> str:
    """Same-origin link. The browser never opens the FIN host, so it does not sign in again."""
    return "/api/fin/file?ref=" + quote(ref, safe="")


def _fin_rec_file_url(base: str, project: str, ref: str) -> str:
    """FIN serves a record's bytes at /api/{proj}/rec/{id}/file. The id drops the leading @."""
    rec = ref[1:] if ref.startswith("@") else ref
    return base.rstrip("/") + "/api/" + quote(project, safe="") + "/rec/" + quote(rec, safe=":") + "/file"


def _ref_project(ref: str) -> Optional[str]:
    """The FIN project a record ref belongs to: "@p:marsaAlArab:r:..." -> "marsaAlArab"."""
    m = re.match(r"@p:([^:]+):r:", ref or "")
    return m.group(1) if m else None


def _stored_document_families() -> list:
    """The manuals list this project saved (Dashboard Settings > Documents). A project that saved none has no manuals: there is no shared catalogue file."""
    if "document_families" in ACTIVE_OVERRIDES:
        raw = CONFIG.get("document_families")
        return raw if isinstance(raw, list) else []
    return []


def _catalog_doc(ref: str) -> Optional[dict]:
    for fam in _stored_document_families():
        if not isinstance(fam, dict):
            continue
        for kind in ("om", "warranty"):
            doc = fam.get(kind)
            if isinstance(doc, dict) and str(doc.get("ref") or "") == ref:
                return doc
    return None


def _pdf_filename(name: str) -> str:
    cleaned = re.sub(r"[^A-Za-z0-9 ._-]+", "", name or "").strip() or "document"
    if not cleaned.lower().endswith(".pdf"):
        cleaned += ".pdf"
    return cleaned


def load_documents(project: Optional[str] = None) -> dict:
    """The manuals saved in the project's Documents tab.

    Only the list the project saved is read. A manual is a record of
    ONE FIN project, so only that project's are listed: another project's equipment is never
    matched to this site's manuals. `project` is the validated FIN project of the request (see
    _documents_project); without one, the backend's active project."""
    wanted = PROJECT_NAME if project is None else project
    families = []
    for fam in _stored_document_families():
        if not isinstance(fam, dict):
            continue
        item = {
            "id": str(fam.get("id") or ""),
            "tags": list(fam.get("tags") or []),
            "codes": list(fam.get("codes") or []),
            "types": list(fam.get("types") or []),
            "names": list(fam.get("names") or []),
        }
        had_doc = False
        for kind in ("om", "warranty"):
            doc = fam.get(kind)
            if not isinstance(doc, dict) or not doc.get("ref"):
                continue
            ref = str(doc["ref"])
            had_doc = True
            if _ref_project(ref) != wanted:
                continue
            item[kind] = {
                "name": str(doc.get("name") or ""),
                "nameAr": str(doc.get("nameAr") or ""),
                "ref": ref,
                "url": _viewer_file_url(ref),
            }
        if had_doc and "om" not in item and "warranty" not in item:
            continue   # every manual of this family belongs to another FIN project
        families.append(item)
    return {"families": families}

# ─── Global State ────────────────────────────────────────────────────────────

client: Optional[FinScramClient] = None
polling_tasks: list[asyncio.Task] = []

# Cached data (updated by background polling)
cached_equip_data: dict = {}
cached_unreported_control_equipment: list[dict] = []
cached_power_data: dict = {}
cached_building_data: dict = {}
cached_sensor_avg: dict = {"temp": None, "humidity": None, "co2": None}
cached_power_history: dict = {}
cached_point_units: dict = {}
cached_power_history_at: Optional[str] = None   # when cached_power_history was last read from FIN: the cache itself carries no time
cached_fdd_summary: list = []
cached_meter_data: dict = {}
cached_alarm_data: dict = {}
cached_facility: dict = {}
cached_workorders: dict = {}
cached_realtime_tree: dict = {}
# Set when the first equipment shell, or the first alarm list, is ready to serve
_equip_ready = asyncio.Event()
_alarm_ready = asyncio.Event()


# ─── Background Polling ─────────────────────────────────────────────────────

def _publish_equipment(realtime: dict, *, points_ready: bool) -> None:
    """Cache the floor tree and the flat list the dashboard reads. A new timestamp is what tells the page the list changed."""
    global cached_equip_data, cached_realtime_tree, cached_unreported_control_equipment
    if realtime is None:
        return
    cached_realtime_tree = realtime
    excluded: list = []
    unreported_control: list[dict] = []
    equipment = _flatten_equip(realtime, excluded, unreported_control=unreported_control)
    cached_equip_data = {
        "timestamp": datetime.now().isoformat(),
        # False until the points grid is joined, so the page can show names first and keep asking for readings
        "pointsReady": points_ready,
        "equipment": equipment,
        # what the name rule leaves out (energy meters, KPI calculations), kept apart so no existing reader sees it.
        # The Hospital Live Twin reads it to show its energy meters as unverified candidates.
        "excluded": excluded,
    }
    cached_unreported_control_equipment = unreported_control
    _equip_ready.set()


def _stamp_equipment_alarms() -> None:
    """The alarm loop owns the alarm rows. Fold them onto the equipment already cached, without another equipment read."""
    tree = cached_realtime_tree
    if not tree or not client:
        return
    ready = bool((cached_equip_data or {}).get("pointsReady"))
    _publish_equipment(client.apply_cached_alarms(tree), points_ready=ready)


async def realtime_loop():
    """Fetch equipment and points, then histories and the derived summaries.

    The equipment names go out as soon as that grid is back, on the first pass only. Points and
    history follow. Alarms are not read here: that grid is slow, and the alarm loop publishes it
    on its own, so the Brief and the markers are not held behind every point.
    """
    global cached_building_data, cached_power_history, cached_power_history_at
    global cached_fdd_summary, cached_meter_data, cached_facility

    rt_endpoints = CONFIG.get("realtime_endpoints", {})
    pw_endpoints = CONFIG.get("power_endpoints", {})
    interval = CONFIG.get("polling", {}).get("realtime_ms", 30000) / 1000

    while client and client.is_authenticated:
        if not _polling_wanted():
            return
        points_task = None
        try:
            first = not (cached_equip_data or {}).get("timestamp")
            if first:
                _equip_ready.clear()
            points_ep = rt_endpoints.get("points") or ""
            kinds: list = []   # how each read of this poll ended, for the connection tracking
            points_task = asyncio.create_task(client.fetch_text(points_ep, kinds))
            equip_text = await client.fetch_text(rt_endpoints.get("equipment") or "", kinds)
            realtime: dict = cached_realtime_tree or {}
            if zinc_grid_ok(equip_text):
                if first:
                    shell = await asyncio.to_thread(client._build_realtime, "", equip_text, None)
                    _publish_equipment(shell, points_ready=False)
                    realtime = shell
                points_text = await points_task
                if zinc_grid_ok(points_text):
                    realtime = await asyncio.to_thread(client._build_realtime, points_text, equip_text, None)
                    _publish_equipment(realtime, points_ready=True)
                elif not isinstance(points_ep, str) or not points_ep.startswith("/"):
                    _publish_equipment(realtime, points_ready=True)
            else:
                points_task.cancel()
                with suppress(asyncio.CancelledError):
                    await points_task
                if first:
                    _note_realtime_poll(kinds)
                    if not await _sleep_while_watched(10):
                        return
                    continue
            _note_realtime_poll(kinds)
            if realtime:
                cached_meter_data = _extract_meters(
                    realtime, CONFIG.get("meter_profile") or {}, CONFIG.get("meter_links") or [],
                    client.last_point_rows,
                )
                await refresh_workorders()
                _compute_sensor_averages(realtime)
                cached_fdd_summary = _build_fdd_summary(realtime)
                cached_facility = _compute_facility_services(realtime)
                cached_power_history, hist_units = await client.fetch_power_histories(pw_endpoints)
                cached_power_history_at = datetime.now().isoformat()
                for key, unit in hist_units.items():
                    if unit:
                        cached_point_units[key] = unit
                if cached_power_data is not None:
                    cached_power_data["units"] = dict(cached_point_units)
                cached_building_data = {
                    "status": "success",
                    "Building_Info": {
                        "timestamp": datetime.now().isoformat(),
                        "Equipments": realtime,
                        "buildingPowerUsageHistory": cached_power_history,
                        "facilityServices": cached_facility,
                    },
                }
            if not await _sleep_while_watched(interval):
                return
        except Exception as e:
            print(f"[FIN] realtime loop error: {e}")
            if points_task and not points_task.done():
                points_task.cancel()
                with suppress(asyncio.CancelledError):
                    await points_task
            if (cached_equip_data or {}).get("timestamp"):
                _equip_ready.set()
            if not await _sleep_while_watched(10):
                return


async def alarm_loop():
    """Alarms are a heavy FIN read, so they refresh on their own, slower than the live points."""
    global cached_alarm_data
    alarm_ep = (CONFIG.get("realtime_endpoints") or {}).get("alarms")
    if not isinstance(alarm_ep, str) or not alarm_ep.startswith("/"):
        return
    while client and client.is_authenticated:
        if not _polling_wanted():
            return
        try:
            if not (cached_alarm_data or {}).get("timestamp"):
                _alarm_ready.clear()
            rows = await client.refresh_alarms(alarm_ep)
            if getattr(client, "last_alarm_read_ok", False):
                # Flattening a day's alarm grid is CPU work, so the equipment response can go out while it runs.
                cached_alarm_data = await asyncio.to_thread(
                    _flatten_alarms, rows or [], CONFIG.get("severity_bands", {})
                )
                _alarm_ready.set()
                _stamp_equipment_alarms()
            _note_fin_read(client.project_name)   # also when the read failed: the connection is tracked either way
            if not await _sleep_while_watched(15):
                return
        except Exception as e:
            print(f"[FIN] alarm poll error: {e}")
            if (cached_alarm_data or {}).get("timestamp"):
                _alarm_ready.set()
            if not await _sleep_while_watched(15):
                return


async def live_loop():
    """Poll configured live points; failed reads stay null, never a fake 0."""
    global cached_power_data

    live_ids = {
        k: v
        for k, v in (CONFIG.get("live_point_ids") or {}).items()
        if not str(k).startswith("_") and isinstance(v, str) and ":r:" in v
    }
    interval = CONFIG.get("polling", {}).get("live_ms", 5000) / 1000

    while client and client.is_authenticated:
        if not _polling_wanted():
            return
        try:
            values = await asyncio.gather(
                *(client.fetch_live_point(pid) for pid in live_ids.values()),
                return_exceptions=True,
            )
            live_results = {}
            for key, pair in zip(live_ids, values):
                if isinstance(pair, Exception):
                    live_results[key] = None
                    continue
                val, unit = pair
                live_results[key] = val
                if unit:
                    cached_point_units[key] = unit
            cached_power_data = {
                "timestamp": datetime.now().isoformat(),
                **live_results,
                "carbon_emission": live_results.get("carbon"),
                "avg_temp": cached_sensor_avg.get("temp"),
                "avg_hum": cached_sensor_avg.get("humidity"),
                "avg_co2": cached_sensor_avg.get("co2"),
                "units": dict(cached_point_units),
                "fdd": cached_fdd_summary,
                "facilityServices": cached_facility,
            }
            if not await _sleep_while_watched(interval):
                return
        except Exception as e:
            print(f"[FIN] live loop error: {e}")
            if not await _sleep_while_watched(interval):
                return


def _build_fdd_summary(realtime: dict) -> list[dict]:
    summary = []
    for floor_name, floor_data in realtime.items():
        for eq in floor_data.get("hvac", []):
            rules = {
                str(pt.get("navName")): str(pt.get("currentValue", "N/A"))
                for pt in eq.get("points", [])
                if str(pt.get("navName") or "").upper().startswith("RULE_")
            }
            if rules:
                summary.append({
                    "equip": eq.get("name", "Unknown"),
                    "floor": floor_name,
                    "alarms": len(eq.get("alarms", [])),
                    "rules": rules,
                })
    return summary


def _meter_prefixes(profile: dict) -> list:
    return [p.strip().upper() for p in re.split(r"[,;]", str(profile.get("prefix") or "")) if p.strip()]


_PMU_ALIASES = {
    "active_power": ["total active power", "active power", "power", "kw"],
    "current": ["average current", "current", "amps", "amp", "i avg"],
    "frequency": ["frequency", "hz", "freq"],
    "power_factor": ["total power factor", "power factor", "powerfactor", "pf"],
    "total_energy": ["total energy", "active energy", "energy", "kwh"],
    "voltage": ["average voltage", "voltage", "volts", "volt", "v avg", "vll", "vln"],
}
_PMU_UNITS = {
    "active_power": {"kw": 1, "w": 0.001, "watts": 0.001, "mw": 1000, "milliwatt": 0.000001},
    "current": {"a": 1, "amp": 1, "amps": 1, "amperes": 1, "ma": 0.001, "ka": 1000},
    "frequency": {"hz": 1, "hertz": 1, "khz": 1000},
    "power_factor": {"%": 0.01, "percent": 0.01, "pct": 0.01, "1": 1, "ratio": 1, "unitless": 1},
    "total_energy": {"kwh": 1, "wh": 0.001, "mwh": 1000, "milliwatthour": 0.000001},
    "voltage": {"v": 1, "volt": 1, "volts": 1, "mv": 0.001, "kv": 1000},
}
_PMU_NUMBER = re.compile(r"([+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?)\s*([a-zA-Z]+|%)?")
_PMU_AVG = re.compile(r"\b(?:avg|average|mean)\b")


def _meter_words(text) -> str:
    spaced = re.sub(r"([a-z])([A-Z])", r"\1 \2", str(text or ""))
    return re.sub(r"[^a-z0-9]+", " ", spaced.lower()).strip()


def _meter_ref(pt: dict) -> str:
    ref = pt.get("id")
    ref = str(safe_get(ref, "val") or ref or "").lstrip("@")
    return re.sub(r"^p:[^:]+:r:", "p:{project}:r:", ref)


def _meter_reading(pt: dict):
    if (pt.get("pointKind") or pt.get("kind")) in ("Bool", "Str"):
        return None
    raw = pt.get("curVal", pt.get("currentValue"))
    match = _PMU_NUMBER.fullmatch(str(raw).strip())
    if not match:
        return None
    value = float(match[1])
    if not math.isfinite(value):
        return None
    nav = pt.get("navName") or safe_get(pt.get("id"), "dis") or pt.get("dis")
    unit = (match[2] or str(pt.get("unit") or "")).strip()
    unit = {"mW": "milliwatt", "mWh": "milliwatthour"}.get(unit, unit.lower())
    return _meter_words(nav), _meter_ref(pt), value, unit


def _meter_phase(name: str, metric: str):
    """Return a phase or line pair so averages never mix line-to-line and phase voltages."""
    if metric == "voltage":
        pair = re.search(r"\bl([123])\s*(?:to\s+)?l([123])\b", name)
        if pair:
            return "line", "".join(sorted(pair.groups()))
    phase = re.search(r"\b(?:l([123])n?|phase ([123abc])|(?:[iv]|current|voltage)\s*l?([123])n?)\b", name)
    if phase:
        return "phase", next(group for group in phase.groups() if group).translate(str.maketrans("abc", "123"))
    return None


def _meter_metric(readings: list, metric: str, aliases: list, source, require_source: bool = False) -> Optional[float]:
    units = _PMU_UNITS.get(metric)
    words = [_meter_words(alias) for alias in aliases]
    selecting = isinstance(source, str) and _BOARD_POINT.fullmatch(source)
    if require_source and not selecting:
        return None
    ranked = []
    for name, ref, value, unit in readings:
        if units and unit and unit not in units:
            continue
        value *= units.get(unit, 1) if units else 1
        if not math.isfinite(value) or (metric == "power_factor" and abs(value) > 1):
            continue
        if selecting:
            if ref == source:
                return value
            continue
        if metric == "active_power" and re.search(r"\b(?:reactive|apparent|power factor)\b", name):
            continue
        score = max((len(word) for word in words if word and f" {word} " in f" {name} "), default=0)
        if score or (metric != "power_factor" and units and unit in units):
            ranked.append((-score, name, ref, value))
    ranked.sort()
    if not ranked:
        return None
    if metric in ("current", "voltage"):
        phases: dict = {}
        for _, name, _, value in ranked:
            if _PMU_AVG.search(name):
                if source != "average":
                    return value
                continue
            phase = _meter_phase(name, metric)
            if phase:
                group, label = phase
                phases.setdefault(group, {}).setdefault(label, value)
        values = phases.get("phase") or phases.get("line")
        if values:
            return sum(values.values()) / len(values)
        if source == "average":
            return None
    return ranked[0][3]


def _extract_meters(realtime: dict, profile: dict, links=(), point_rows=None) -> dict:
    prefixes = tuple(filter(None, map(_meter_words, _meter_prefixes(profile or {"prefix": "PMU"}))))
    point_map = {**_PMU_ALIASES, **(profile.get("point_map") or {})}
    by_name: dict = {}
    mapped_sources = set()
    for link in links:
        if isinstance(link, dict) and all(isinstance(link.get(key), str) and link[key].strip() for key in ("name", "equip")):
            by_name.setdefault(_meter_words(link["equip"]), []).append(link)
            for source in (link.get("point"), safe_get(link.get("measurements"), "power_factor")):
                if isinstance(source, str) and _BOARD_POINT.fullmatch(source):
                    mapped_sources.add(source)

    by_equipment: dict = {}
    mapped_readings: dict = {}
    for pt in point_rows or []:
        equip_id = str(safe_get(pt.get("equipRef"), "val") or "").lstrip("@")
        if equip_id:
            by_equipment.setdefault(equip_id, []).append(pt)
        # Explicit energy and power-factor points can belong to other equipment.
        if mapped_sources and _meter_ref(pt) in mapped_sources:
            reading = _meter_reading(pt)
            if reading is not None:
                mapped_readings[reading[1]] = [reading]

    meters: dict = {}
    for floor_data in realtime.values():
        buckets = floor_data.values() if isinstance(floor_data, dict) else []
        for items in buckets:
            if not isinstance(items, list):
                continue
            for eq in items:
                name = str(eq.get("name", ""))
                points = by_equipment.get(eq.get("finId")) or eq.get("points") or []
                names = dict.fromkeys([_meter_words(name)])
                for pt in points:
                    display = _meter_words(safe_get(pt.get("equipRef"), "dis"))
                    names[display] = None
                    # The settings picker can omit the first word of the FIN site name.
                    site = _meter_words(safe_get(pt.get("siteRef"), "dis")).partition(" ")[0]
                    if site and display.startswith(site + " "):
                        names[display[len(site) + 1:]] = None
                selected = [link for alias in names if alias for link in by_name.get(alias, [])]
                tags = eq.get("tags") or []
                is_meter = "elecMeter" in tags or ("meter" in tags and "elec" in tags)
                if not (selected or is_meter or any(alias.startswith(prefixes) for alias in names)):
                    continue
                readings = [reading for pt in points if (reading := _meter_reading(pt)) is not None]
                shared_equipment = len({link["name"] for link in selected}) > 1
                for link in selected or [{"name": name}]:
                    sources = link.get("measurements")
                    metrics = {}
                    for key, aliases in point_map.items():
                        if not isinstance(aliases, list):
                            continue
                        source = safe_get(sources, key)
                        if key == "total_energy" and not source:
                            source = link.get("point")
                        candidates = readings
                        if key in ("power_factor", "total_energy") and isinstance(source, str):
                            candidates = mapped_readings.get(source, readings)
                        metrics[key] = _meter_metric(
                            candidates, key, aliases, source,
                            require_source=shared_equipment and key in ("active_power", "total_energy"),
                        )
                    meters[link["name"]] = metrics
    return meters


def severity_for(priority, bands: dict) -> str:
    """Map a FIN alarm priority onto critical/warning/info.

    Sites disagree on which direction priority runs. Haystack treats a low
    number as most urgent; Marsa is the opposite — 250 is control-engine FD&D
    output and 50-150 is connector chatter — so `severity_bands.order` declares
    the direction rather than the code assuming one.

    A threshold that is not configured never matches: with no bands at all every alarm is
    "info", rather than being graded against one site's numbers.
    """
    if not isinstance(priority, (int, float)):
        return "info"
    crit = bands.get("critical")
    warn = bands.get("warning")
    crit = crit if isinstance(crit, (int, float)) and not isinstance(crit, bool) else None
    warn = warn if isinstance(warn, (int, float)) and not isinstance(warn, bool) else None
    if str(bands.get("order", "desc")).lower() == "asc":
        # low number = most urgent; thresholds are inclusive upper bounds
        if crit is not None and priority <= crit:
            return "critical"
        return "warning" if warn is not None and priority <= warn else "info"
    # high number = most urgent; thresholds are inclusive lower bounds
    if crit is not None and priority >= crit:
        return "critical"
    return "warning" if warn is not None and priority >= warn else "info"


ALARM_HISTORY_LIMIT = 20


def _alarm_source(row: dict) -> str:
    return str(safe_get(row.get("sourceRef"), "val") or "").lstrip("@")


def _alarm_history(by_source: dict, source: str, own_id, own_message: str, bands: dict) -> list[dict]:
    """The other FIN alarm records on one source, newest first: what this FIN read returned, not an archive.

    Records are grouped by source, not message, because a cleared record's message is "Return to
    normal". An open record with a different message is another alarm, not this one's past, and is
    left out. Without the alarm's own id there is no telling which record is the current one, so
    the history is left empty rather than showing the alarm as its own history.
    """
    if not source or not own_id:
        return []
    own = " ".join(own_message.split()).lower()
    events = []
    for rec in by_source.get(source, ()):
        rec_id = safe_get(rec.get("id"), "val") or None
        if rec_id == own_id:
            continue
        if alarm_is_open(rec) and " ".join(str(rec.get("message") or "").split()).lower() != own:
            continue
        priority = rec.get("priority") if isinstance(rec.get("priority"), (int, float)) else None
        message = clip_decimals(str(rec.get("message") or ""))
        detail = clip_decimals(str(rec.get("detail") or "").strip())
        events.append({
            "id": rec_id,
            "message": message,
            "detail": "" if detail.lower() == message.strip().lower() else detail,
            "priority": priority,
            "severity": severity_for(priority, bands),
            "open": alarm_is_open(rec),
            "occurred": rec.get("occurred") or rec.get("created"),
            "state": rec.get("state"),
        })
    events.sort(key=lambda e: str(e.get("occurred") or ""), reverse=True)
    return events[:ALARM_HISTORY_LIMIT]


def _flatten_alarms(rows: list, bands: dict) -> dict:
    alarms = []
    counts = {"critical": 0, "warning": 0, "info": 0}
    by_source: dict = {}
    for rec in rows or []:
        if rec and rec.get("alarm") is True:
            by_source.setdefault(_alarm_source(rec), []).append(rec)

    for row in open_alarm_rows(rows):   # one per logical alarm: a re-issued FIN record is not a second alarm
        priority = row.get("priority") if isinstance(row.get("priority"), (int, float)) else None
        severity = severity_for(priority, bands)
        counts[severity] += 1
        source = row.get("sourceRef")
        # "CONTROL" = an FD&D rule tripped and diagnosed a fault; "CONNECTOR" =
        # a point-level limit or comms transition. Only the former is actionable.
        dispatcher = str(row.get("dispatcher") or "").strip().upper() or None
        message = clip_decimals(str(row.get("message") or ""))
        detail = clip_decimals(str(row.get("detail") or "").strip())
        if detail.lower() == message.strip().lower():
            detail = ""
        alarms.append({
            # FIN's own record id, as sent (None when FIN sends none: never made up)
            "id": safe_get(row.get("id"), "val") or None,
            "source": safe_get(source, "dis") or safe_get(source, "val") or "",
            # FIN's id of the record the alarm is on, the key the equipment list counts alarms by (never shown by Eko-Chat)
            "source_id": _alarm_source(row) or None,
            "message": message,
            "detail": detail,
            "priority": priority,
            "severity": severity,
            "dispatcher": dispatcher,
            "diagnosed": dispatcher == "CONTROL",
            "occurred": row.get("occurred") or row.get("created"),
            "state": row.get("state"),
            "history": _alarm_history(by_source, _alarm_source(row), safe_get(row.get("id"), "val") or None, str(row.get("message") or ""), bands),
        })
        # optional: present only when a validated FD&D mapping matches, so other consumers see no change
        alarms[-1].update(fdd_recommend(message, detail, alarms[-1]["diagnosed"]) or {})

    alarms.sort(key=lambda a: str(a.get("occurred") or ""), reverse=True)
    return {
        "timestamp": datetime.now().isoformat(),
        "alarms": alarms,
        "counts": {**counts, "total": sum(counts.values())},
    }


def _flatten_equip(realtime: dict, excluded: Optional[list] = None, *,
                   unreported_control: Optional[list[dict]] = None) -> list[dict]:
    """Flatten floor-wise equipment into a single list for the frontend. Equipment the name rule skips goes to `excluded`
    when given, in the same shape (the list itself is unchanged)."""
    classes = CONFIG.get("equipment_classes", {})
    system_tags = set(classes.get("system_tags") or [])
    equip_list = []
    for floor_name, floor_data in realtime.items():
        for category, items in floor_data.items():
            if not isinstance(items, list):
                continue
            for eq in items:
                eq_name = eq.get("name", "")
                skipped = any(x in eq_name.upper() for x in ["ENERGY", "USAGE", "CALC"])
                if skipped and excluded is None:
                    continue
                alarms = eq.get("alarms", [])
                tags = eq.get("tags") or []
                row = {
                    "name": eq_name,
                    "floor": floor_name,
                    "category": category,
                    "type": _equip_type(tags, classes.get("type_priority") or []),
                    "tags": tags,
                    "system": str(eq.get("system") or "").strip().lower(),
                    "isSystem": bool(system_tags & set(tags)) if system_tags else True,
                    "inAlarm": len(alarms) > 0,
                    "alarms": alarms,
                    "bimId": eq.get("bimId", ""),
                    "finId": eq.get("finId") or "",
                    "equipId": eq.get("equipId") or "",
                    "points": _with_control(eq_name, tags, eq.get("points", [])),
                }
                (excluded if skipped else equip_list).append(row)
                if not skipped and unreported_control is not None and eq.get("_unreported_writable_points"):
                    points = _with_control(eq_name, tags, eq["_unreported_writable_points"])
                    candidates = [p for p in points if p.get("control")]
                    if candidates:
                        unreported_control.append({**row, "points": candidates})
    return equip_list


def _with_control(eq_name: str, tags: list, points: list) -> list:
    """Stamp each point with what the dashboard may change on it (point_control in config.json)."""
    policy = CONFIG.get("point_control") or {}
    eq_class = equipment_class(eq_name, tags, policy)
    for point in points:
        point["control"] = control_for(point, eq_class, policy)
    return points


def _compute_sensor_averages(realtime: dict):
    """Compute building-wide sensor averages from equipment points."""
    global cached_sensor_avg
    temp_vals, hum_vals, co2_vals = [], [], []

    for floor_data in realtime.values():
        for eq in floor_data.get("hvac", []):
            for pt in eq.get("points", []):
                nav = str(pt.get("navName") or "").lower()
                val_str = pt.get("currentValue", "")
                try:
                    num = float(re.sub(r'[^0-9.\-]', '', str(val_str)))
                except (ValueError, TypeError):
                    continue
                if not math.isfinite(num):
                    continue

                if "temp" in nav and num < 50:
                    temp_vals.append(num)
                elif "humid" in nav and num < 100:
                    hum_vals.append(num)
                elif "co2" in nav and num < 5000:
                    co2_vals.append(num)

    if temp_vals:
        cached_sensor_avg["temp"] = round(sum(temp_vals) / len(temp_vals), 2)
    if hum_vals:
        cached_sensor_avg["humidity"] = round(sum(hum_vals) / len(hum_vals), 2)
    if co2_vals:
        cached_sensor_avg["co2"] = round(sum(co2_vals) / len(co2_vals), 2)


# A record's own type marker, for a project that configures no type priority
TYPE_MARKERS = ["ahu", "fahu", "mahu", "fcu", "vav", "chiller", "boiler", "coolingTower", "pump", "condenser", "fan", "exhaust",
                "compressor", "meter", "pmu", "btu", "elecPanel", "smdb", "ats", "ups", "generator", "lift", "cctv"]


def _equip_type(tags: list, priority: list) -> str:
    """First matching marker tag, in configured priority order."""
    for t in priority or TYPE_MARKERS:
        if t in (tags or []):
            return t
    return "other"


def _compute_facility_services(realtime: dict) -> dict:
    """Calculate facility services metrics from realtime equipment data.

    'Systems alive' counts plant equipment only (AHU/FCU/pumps per the KPI sheet),
    not meters, panels, lifts or KPI-calculation records.
    """
    classes = CONFIG.get("equipment_classes", {})
    system_tags = set(classes.get("system_tags") or [])
    priority = classes.get("type_priority") or []

    total_alarms = 0
    total_faults = 0
    total_maintenance = 0
    total_equipment = 0
    online_equipment = 0
    online_names: list[str] = []
    all_equipment = 0
    by_type: dict[str, int] = {}

    for floor_name, floor_data in realtime.items():
        if not isinstance(floor_data, dict):
            continue
        hvac_list = floor_data.get('hvac', [])
        for equipment in hvac_list:
            if not isinstance(equipment, dict):
                continue

            all_equipment += 1
            tags = equipment.get('tags') or []
            etype = _equip_type(tags, priority)
            by_type[etype] = by_type.get(etype, 0) + 1
            is_system = bool(system_tags & set(tags)) if system_tags else True
            if is_system:
                total_equipment += 1
            points = equipment.get('points', [])
            equipment_alarms = equipment.get('alarms', [])
            # Alive = at least one point actually reporting a value. Historized
            # points with no current value are kept for charts but are not liveness.
            has_connectivity = any(p.get('reporting') for p in points if isinstance(p, dict))
            is_faulty = False
            
            if isinstance(equipment_alarms, list) and len(equipment_alarms) > 0:
                total_alarms += len(equipment_alarms)
            
            for point in points:
                if not isinstance(point, dict):
                    continue
                p_name = str(point.get('navName', '')).lower()
                p_val = str(point.get('currentValue', '')).lower()
                # No status tag means no fault reported — do not treat it as faulty
                p_status = str(point.get('status') or 'ok').lower()
                
                is_ticket = any(k in p_val for k in ['alarm', 'failure', 'broken', 'stuck', 'slippage', 'seizure', 'fault', 'error'])
                if is_ticket:
                    total_alarms += 1
                    is_faulty = True
                
                is_issue = any(k in p_val for k in ['calibration', 'no response', 'working']) or p_status != 'ok'
                if is_ticket:
                    is_issue = False

                # A single point in fault is a point-quality issue, not a dead
                # system — liveness is "is anything reporting", per the KPI sheet.
                if is_issue:
                    total_faults += 1


                if ('maintenance' in p_val or 'maint' in p_name or 'manual' in p_val) and 'maintaining setpoint' not in p_val:
                    total_maintenance += 1
            
            if is_system and has_connectivity and not is_faulty:
                online_equipment += 1
                online_names.append(str(equipment.get('name') or ''))

    uptime = 99.8
    if total_equipment > 0:
        uptime = (online_equipment / total_equipment) * 100


    return {
        'openTickets': total_alarms,
        'openIssues': total_faults,
        'maintenance': total_maintenance,
        'avgUptime': round(uptime, 1),
        'totalEquipment': total_equipment,      # systems only (AHU/FCU/pumps)
        'onlineEquipment': online_equipment,
        'onlineNames': online_names,            # which systems that count is made of (Eko-Chat names them)
        'allEquipment': all_equipment,          # every equip record in the project
        'byType': by_type,
    }


# ─── FastAPI App ─────────────────────────────────────────────────────────────

def _notification_db_line() -> str:
    """Which notification database this backend will use and why: for the operator, and creates nothing."""
    configured = BASE_CONFIG.get("notification_db_path")
    why = "EKO_NOTIFICATION_DB" if os.environ.get("EKO_NOTIFICATION_DB") else "notification_db_path" if configured else "default for this account"
    try:
        return f"[notifications] database: {notifications.resolve_db_path(configured)} (from {why})"
    except ValueError as exc:
        return f"[notifications] database path refused: {exc}"


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Startup/shutdown lifecycle."""
    # An exported project ships its own project.json beside this file; its settings
    # become the active configuration, with config.json as the fallback
    apply_project_settings(*_bundled_project())
    # a deployment setting, never a project's: projects cannot point the history elsewhere
    notifications.configure(BASE_CONFIG.get("notification_db_path"))
    print(_notification_db_line())
    yield
    # Cleanup
    global polling_tasks, client
    _cancel_polling()
    if client:
        await client.close()


# Whatever replaces or reconfigures the shared FIN connection (a sign-in, a project switch, the last sign-out) runs one at a
# time: they all await FIN in the middle of changing the client, the project, the caches and the polling, and two of them
# interleaving would leave a mix of both. The lock belongs to the running event loop (the tests start a new loop per client).
_fin_lock_loop: Optional[asyncio.AbstractEventLoop] = None
_fin_lock_obj: Optional[asyncio.Lock] = None


def _fin_lock() -> asyncio.Lock:
    global _fin_lock_loop, _fin_lock_obj
    loop = asyncio.get_running_loop()
    if _fin_lock_obj is None or _fin_lock_loop is not loop:
        _fin_lock_loop, _fin_lock_obj = loop, asyncio.Lock()
    return _fin_lock_obj


def _cancel_polling():
    global polling_tasks
    for task in polling_tasks:
        if not task.done():
            task.cancel()
    polling_tasks = []


def _start_polling():
    """Start the polling loops for the shared FIN client. The set already running is stopped first, so there are never
    two sets (a replaced list would leave the old loops running with nothing holding them)."""
    global polling_tasks
    _cancel_polling()
    polling_tasks = [
        asyncio.create_task(realtime_loop()),
        asyncio.create_task(live_loop()),
        asyncio.create_task(alarm_loop()),
    ]


# A signed-in session used to poll FIN on its own. Work orders, equipment, alarms and live points
# now run only while a dashboard is open. Each open dashboard holds an id and refreshes it; the
# loops stop when the last one leaves, or when its refresh goes quiet (a closed tab).
watchers: dict[str, float] = {}
WATCH_STALE_S = 20
# Sign-in starts the loops for one pass, so the dashboard that opens next finds FIN data already read
SIGN_IN_READ_S = 2
sign_in_read_until = 0.0


def _prune_watchers() -> int:
    now = time.monotonic()
    for key, seen in list(watchers.items()):
        if now - seen > WATCH_STALE_S:
            del watchers[key]
    return len(watchers)


def _polling_wanted() -> bool:
    return _prune_watchers() > 0 or time.monotonic() < sign_in_read_until


def _read_after_sign_in():
    global sign_in_read_until
    sign_in_read_until = time.monotonic() + SIGN_IN_READ_S
    _ensure_polling()


def _polling_alive() -> bool:
    return any(not task.done() for task in polling_tasks)


def _ensure_polling():
    """Start the FIN loops when a dashboard is open, and stop them when none is."""
    if _polling_wanted() and client and client.is_authenticated and PROJECT_NAME and PROJECT_CHECK.get("problem") != "refused":
        if not _polling_alive():
            _start_polling()
    elif _polling_alive():
        _cancel_polling()


async def _sleep_while_watched(seconds: float) -> bool:
    """Sleep in short steps so a closed dashboard stops the loop without waiting out the interval."""
    left = seconds
    while left > 0:
        if not _polling_wanted():
            return False
        chunk = 1.0 if left > 1 else left
        await asyncio.sleep(chunk)
        left -= chunk
    return _polling_wanted()


def _reset_caches():
    """Drop data polled under the previous configuration so it is never served for the next."""
    global cached_equip_data, cached_power_data, cached_building_data, cached_sensor_avg, cached_unreported_control_equipment
    global cached_power_history, cached_power_history_at, cached_point_units, cached_fdd_summary, cached_meter_data, cached_alarm_data
    global cached_facility, cached_workorders, cached_realtime_tree
    global _equip_ready, _alarm_ready
    cached_equip_data = {}
    cached_unreported_control_equipment = []
    cached_power_data = {}
    cached_building_data = {}
    cached_sensor_avg = {"temp": None, "humidity": None, "co2": None}
    cached_power_history = {}
    cached_point_units = {}
    cached_power_history_at = None
    cached_fdd_summary = []
    cached_meter_data = {}
    cached_alarm_data = {}
    cached_facility = {}
    cached_workorders = {}
    _reset_link()
    cached_realtime_tree = {}
    # Wake anyone still waiting on the old fill, then make the next fill wait again
    old_equip, old_alarm = _equip_ready, _alarm_ready
    _equip_ready = asyncio.Event()
    _alarm_ready = asyncio.Event()
    old_equip.set()
    old_alarm.set()


async def _wait_for_fill(event: asyncio.Event, ready) -> None:
    """Hold the dashboard's first read until this cache has a timestamp, instead of handing back an empty list to retry."""
    if ready():
        return
    if not _polling_wanted() and not _polling_alive():
        return
    try:
        await asyncio.wait_for(event.wait(), timeout=20)
    except asyncio.TimeoutError:
        return


def _bundled_project() -> tuple[Optional[dict], Optional[str]]:
    """(apiSettings, projectId) from the project.json exported next to this file, if any."""
    try:
        with open(PROJECT_JSON, "r", encoding="utf-8") as handle:
            meta = json.load(handle)
    except (OSError, json.JSONDecodeError):
        return None, None
    if not isinstance(meta, dict):
        return None, None
    # backendSettings: what the Studio sends the backend for this project (the export writes it); an older export has only apiSettings
    settings = meta.get("backendSettings")
    if not isinstance(settings, dict):
        settings = meta.get("apiSettings")
    project_id = meta.get("projectId")
    return (settings if isinstance(settings, dict) else None,
            project_id if isinstance(project_id, str) else None)


app = FastAPI(
    title="FIN Connector API",
    description="Template-based FIN Framework connector for the IFC Digital Twin Viewer",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    # No cross-origin browser access by default: every page this backend serves is same-origin, and
    # the Studio reaches it through its dev proxy. "*" let any web page read FIN data through the
    # shared session; a deployment that needs another origin lists it in config.json.
    allow_origins=[o for o in (BASE_CONFIG.get("cors_allow_origins") or []) if isinstance(o, str) and o != "*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["X-Eko-Project"],
)

# Only the JSON API and the viewer's own text assets. Never /project.json or
# /models/*: those are already-compressed or huge, and deflating them costs
# seconds of the single uvicorn worker for a few percent.
COMPRESSIBLE_PREFIXES = ("/api/", "/assets/")
# Eko-Chat streams Server-Sent Events; gzip would hold them back until its buffer fills
UNCOMPRESSED_PATHS = ("/api/chat",)


class PathScopedGZipMiddleware(GZipMiddleware):
    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or not scope["path"].startswith(COMPRESSIBLE_PREFIXES) \
                or scope["path"] in UNCOMPRESSED_PATHS:
            await self.app(scope, receive, send)
            return
        await super().__call__(scope, receive, send)


app.add_middleware(PathScopedGZipMiddleware, minimum_size=1024)


# ─── Request/Response Models ────────────────────────────────────────────────

class LoginRequest(BaseModel):
    username: str
    password: str
    server_url: Optional[str] = None
    project_name: Optional[str] = None
    # The open project's apiSettings (point mappings, severity, ...). Never credentials.
    settings: Optional[dict] = None
    project_id: Optional[str] = None


class ProjectSettingsRequest(BaseModel):
    settings: dict
    project_id: Optional[str] = None


class WatchRequest(BaseModel):
    id: Optional[str] = None


class StatusResponse(BaseModel):
    connected: bool
    project_name: str
    server_url: str
    display_name: str
    # None = not checked (no session). The name never comes from FIN, so `project_source` says
    # where it came from: "request" (typed at sign-in), "project" (the open project) or "default" (config.json)
    project_validated: Optional[bool] = None
    # Why it was not validated: "no_answer", "refused", "not_found" or "unknown"
    project_problem: Optional[str] = None
    project_source: Optional[str] = None
    project_id: Optional[str] = None


class ValidateMappingRequest(BaseModel):
    project_id: Optional[str] = None
    # apiSettings block name -> the block as currently edited (null / empty = not configured)
    blocks: dict


# ─── Project validation ──────────────────────────────────────────────────────

# What the last sign-in / project switch found. FIN does not return a project name, so
# `source` records where the name in use came from.
PROJECT_CHECK: dict = {"validated": None, "problem": None, "source": None}
# The Studio project and settings the last sign-in or switch applied
APPLIED_SWITCH: Optional[str] = None


def _switch_key(settings: Optional[dict], project_id: Optional[str]) -> str:
    return json.dumps([project_id or None, settings or {}], sort_keys=True, default=str)


def _is_error_grid(text: str) -> bool:
    """A Zinc error grid carries the `err` marker in its first (meta) line."""
    first = (text or "").lstrip().split("\n", 1)[0]
    return bool(re.search(r"\berr\b", first))


async def _project_problem(c) -> Optional[str]:
    return (await _project_answer(c))[0]


async def _project_answer(c) -> tuple[Optional[str], Optional[int]]:
    """(problem, FIN's HTTP status). One project-scoped read of a single equip record. None proves the project name resolves
    on this FIN server and the session can read it. Cheap by design, no site scan."""
    status, text = await c.fetch_probe(f"/api/{quote(c.project_name, safe='')}/read?filter=equip&limit=1")
    if status is None or status >= 500:
        return "no_answer", status
    if status in (401, 403):
        return "refused", status
    if status == 404 or (status == 200 and _is_error_grid(text)):
        return "not_found", status
    return None if status == 200 else "unknown", status


async def _serves_standard_site(c) -> bool:
    """Whether this signed-in session reads config.json's own site, so its standard mappings apply.
    Not by server address (the FIN server's IP/URL changes): the session's FIN project must be
    config.json's project_name AND a record config.json maps must exist in it on this server.
    FIN record IDs are per database, so another server's project of the same name has none."""
    if PROJECT_MAPPINGS_DYNAMIC or not c.project_name or c.project_name != BASE_CONFIG.get("project_name"):
        return False
    ref = next((v for k, v in (BASE_CONFIG.get("live_point_ids") or {}).items()
                if not str(k).startswith("_") and isinstance(v, str) and ":r:" in v), None)
    if not ref:
        return False
    pid = ref.replace("{project}", c.project_name)
    found = (await _point_results(c, [pid]))[pid]["status"] == "valid"
    if not found:
        print(f"[FIN] {c.project_name} on this server does not hold config.json's points: project mappings used")
    return found


async def _fill_bundled_fin_mappings(c) -> None:
    """Fill missing readings from the shipped profile after FIN verifies the bundled project's site."""
    missing = {}
    for block in ("live_point_ids", "power_endpoints"):
        configured = CONFIG.get(block) or {}
        additions = {key: value for key, value in (BASE_CONFIG.get(block) or {}).items() if key not in configured}
        if additions:
            missing[block] = {**configured, **additions}
    if missing and await _serves_standard_site(c):
        CONFIG.update(missing)


# (project_id, name) typed at sign-in. Kept for that one project only: it is never saved, so a
# later settings sync of the same project must not drop it, and another project must not get it.
TYPED_NAME: Optional[tuple] = None


def _name_source(requested: bool) -> str:
    """Where the FIN project name in use came from. "unset": the open project has none, and the
    config.json default is deliberately not substituted for a project that is being managed."""
    if not PROJECT_NAME:
        return "unset"
    if requested:
        return "request"
    return "project" if "project_name" in ACTIVE_OVERRIDES else "default"


def _display_name() -> str:
    """A project that was applied but sets no display name shows its own FIN project name,
    never the config.json site label (that belongs to the backend's default site)."""
    if "display_name" in ACTIVE_OVERRIDES or ACTIVE_PROJECT_ID is None:
        return CONFIG.get("display_name", PROJECT_NAME)
    return PROJECT_NAME


# ─── User sessions ──────────────────────────────────────────────────────────
# Who is at this browser: the FIN username FIN just accepted at /api/fin/login (SCRAM: FIN checked
# the password), never a name a request states. The FIN *polling* session stays one, shared: the
# last sign-in drives it, as before. A user session only says who this browser is and which FIN
# project (site) that sign-in was for.
# ponytail: sessions live in this process's memory, so a backend restart signs everyone out. The FIN
# session they rely on does not survive a restart either; persist them only if that changes.
SESSION_COOKIE = "eko_session"
SESSIONS: dict[str, dict] = {}   # sha256(token) -> browser session; the token itself is never kept
POLL_OWNER: Optional[str] = None  # the user whose FIN credentials the shared polling session uses


def _session_seconds() -> int:
    hours = BASE_CONFIG.get("session_hours", 12)
    return int(hours * 3600) if isinstance(hours, (int, float)) and not isinstance(hours, bool) and 0 < hours <= 24 * 30 else 12 * 3600


def _token_key(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


_closing: set = set()


def _end_session(key: str) -> None:
    """Forget one browser session and let go of its own FIN sign-in."""
    ended = SESSIONS.pop(key, None)
    if ended and ended.get("fin"):
        task = asyncio.get_running_loop().create_task(ended["fin"].close())
        _closing.add(task)
        task.add_done_callback(_closing.discard)


def _drop_expired() -> None:
    now = time.time()
    for key in [k for k, v in SESSIONS.items() if v["expires_at"] <= now]:
        _end_session(key)


def _keep_session(key: str, fin: FinScramClient, expires_at: float) -> None:
    _end_session(key)
    site = fin.project_name or ""
    SESSIONS[key] = {"user_id": fin.username, "site": site, "fin_server": fin.base_url, "expires_at": expires_at,
                     "fin": fin.for_project(site), "kept_at": time.monotonic()}


def _open_session(request: Request, response: Response, fin: FinScramClient) -> None:
    """A new sign-in at this browser replaces its previous session; other browsers' are untouched."""
    _drop_expired()
    old = request.cookies.get(SESSION_COOKIE)
    if old:
        _end_session(_token_key(old))
    token = secrets.token_urlsafe(32)
    ttl = _session_seconds()
    _keep_session(_token_key(token), fin, time.time() + ttl)
    set_session_cookie(request, response, token, ttl)


def set_session_cookie(request: Request, response: Response, token: str, ttl: int) -> None:
    https = request.url.scheme == "https" or request.headers.get("x-forwarded-proto", "").lower() == "https"
    response.set_cookie(SESSION_COOKIE, token, max_age=ttl, httponly=True, samesite="strict", secure=https, path="/")


def _session_of(request: Request) -> tuple[Optional[dict], Optional[str]]:
    """(session, None), or (None, "session_required" | "session_expired"). Only the cookie counts."""
    token = request.cookies.get(SESSION_COOKIE)
    found = SESSIONS.get(_token_key(token)) if token else None
    if found is None:
        return None, "session_required"
    if found["expires_at"] <= time.time():
        _end_session(_token_key(token))
        return None, "session_expired"
    return found, None


def _own_fin(user: dict) -> Optional[FinScramClient]:
    """This person's own FIN sign-in, for what must carry their name and rights; None once FIN has ended it."""
    fin = user.get("fin")
    if not fin or not fin.is_authenticated or not client or fin.base_url != client.base_url:
        return None
    fin.project_name = client.project_name
    return fin


KEEP_SIGN_IN_S = 300


async def _keep_sign_in(user: dict) -> None:
    """FIN ends an idle sign-in, and a person's own is otherwise used only for control."""
    fin = _own_fin(user)
    if fin and fin.project_name and time.monotonic() - user["kept_at"] > KEEP_SIGN_IN_S:
        user["kept_at"] = time.monotonic()
        if await _project_problem(fin) == "refused":
            fin.is_authenticated = False


# ─── Endpoints ───────────────────────────────────────────────────────────────

def _login_target(req, managed: bool, typed: str) -> tuple[str, str]:
    """(FIN server, FIN project) a sign-in is for, worked out WITHOUT touching the active configuration: the
    project's own settings when the Studio sent them, else what is active now."""
    if managed:
        overrides = project_overrides(req.settings)
        base_url = overrides.get("fin_server_url") or BASE_CONFIG.get("fin_server_url", "https://localhost")
        base_name = overrides.get("project_name") or BASE_CONFIG["project_name"]
        has_name = "project_name" in overrides
    else:
        base_url, base_name, has_name = FIN_SERVER_URL, PROJECT_NAME, True
    server_url = req.server_url or base_url
    if managed and not typed and not has_name:
        return server_url, ""   # this project has no FIN Project Name: unconfigured, not the default site
    return server_url, typed or base_name


# Shown on an exported dashboard's sign-in screen. Never 404: the viewer reads that as a missing route.
SITE_REFUSALS = {
    "refused": (403, "This account does not have access to this site. Sign in with another account."),
    "not_found": (409, "This site was not found on the server. Check the server address."),
    "no_answer": (503, "The building server did not answer. Try again in a moment."),
}


@app.post("/api/fin/login")
async def login(req: LoginRequest, request: Request, response: Response):
    """Authenticate with FIN server using SCRAM-SHA-256. Success also opens this browser's user
    session (HttpOnly cookie) for the username FIN accepted."""
    # Settings sent with the login belong to the Studio project being opened, and only they
    # configure it. Without them the configuration already active (bundled project or
    # config.json) stays in force
    managed = req.settings is not None
    typed = (req.project_name or "").strip()
    server_url, project = _login_target(req, managed, typed)

    # FIN is asked first, with a client of its own: a wrong password (anyone's) must not disconnect the users who are
    # signed in, stop their polling, empty their data or change the project the backend serves
    candidate = FinScramClient(server_url, project)
    if not await candidate.authenticate(req.username, req.password):
        await candidate.close()
        raise HTTPException(status_code=401, detail="Authentication failed")

    try:
        problem = await _project_problem(candidate) if project else None
        if problem in SITE_REFUSALS and not managed:
            status, detail = SITE_REFUSALS[problem]
            raise HTTPException(status_code=status, detail=detail)
        await candidate.check_superuser()
        async with _fin_lock():
            return await _install_login(req, request, response, candidate, managed, typed, server_url, project, problem)
    except BaseException:
        if client is not candidate:   # it never became the shared client (the request ended while it waited)
            try:
                await candidate.close()
            except Exception:
                pass
        raise


async def _install_login(req, request: Request, response: Response, candidate, managed: bool, typed: str,
                         server_url: str, project: str, problem: Optional[str]):
    """FIN accepted the sign-in: only now does anything shared change. Runs under _fin_lock."""
    global APPLIED_SWITCH
    name_source = await _use_client(candidate, server_url, project, problem, managed=managed, typed=typed,
                                    settings=req.settings, project_id=req.project_id)
    if managed:
        APPLIED_SWITCH = _switch_key(req.settings, req.project_id)
    _open_session(request, response, candidate)

    return {
        "status": "success",
        "message": f"Authenticated to {server_url} as {req.username}",
        "project": project,
        "project_validated": PROJECT_CHECK["validated"],
        "project_source": name_source,
    }


async def _use_client(candidate, server_url: str, project: str, problem: Optional[str], *, managed: bool = False,
                      typed: str = "", settings: Optional[dict] = None, project_id: Optional[str] = None) -> str:
    """Read FIN through `candidate` from now on; returns where the project name came from. Runs under _fin_lock, so no other
    sign-in, project switch or sign-out changes the client, the project or the polling while this one is part way through."""
    global client, FIN_SERVER_URL, PROJECT_NAME, PROJECT_CHECK, TYPED_NAME, STANDARD_VERIFIED, POLL_OWNER, APPLIED_SWITCH
    STANDARD_VERIFIED = None   # a new session proves the standard site again (below), or not at all
    APPLIED_SWITCH = None
    bundled = False
    if managed:
        # its own mappings until the signed-in session proves it reads config.json's site (below)
        apply_studio_settings(settings, project_id, standard=False)
    elif ACTIVE_PROJECT_ID and not ACTIVE_ISOLATED:
        bundled_settings, bundled_id = _bundled_project()
        if bundled_settings is not None and bundled_id == ACTIVE_PROJECT_ID:
            # Re-evaluate any profile fallbacks for the server this sign-in reached.
            apply_project_settings(bundled_settings, bundled_id)
            bundled = True
    TYPED_NAME = (project_id, typed) if managed and typed else None
    FIN_SERVER_URL = server_url
    PROJECT_NAME = project
    name_source = _name_source(bool(typed))

    _cancel_polling()
    _reset_caches()
    previous, client = client, candidate
    if previous:
        await previous.close()
    POLL_OWNER = candidate.username

    # Signed in is not the same as usable: the project name must resolve on this server too.
    # With no project name there is nothing to check or poll.
    if project:
        PROJECT_CHECK = {"validated": problem is None, "problem": problem, "source": name_source}
        if managed and await _serves_standard_site(client):
            apply_studio_settings(settings, project_id, standard=True)
            FIN_SERVER_URL, PROJECT_NAME = server_url, project   # the session's, not config.json's
        elif bundled and PROJECT_CHECK["validated"] is True:
            await _fill_bundled_fin_mappings(client)
        if PROJECT_CHECK["validated"] is True:
            _read_after_sign_in()
        else:
            _ensure_polling()
    else:
        PROJECT_CHECK = {"validated": None, "problem": None, "source": name_source}
    return name_source


async def open_for(key: str, sign_in: FinScramClient, expires_at: float) -> Optional[str]:
    """project_hub.py: open this project for a browser it has signed in. Returns why FIN refuses it (SITE_REFUSALS,
    or "ended" when the sign-in itself is over), or None."""
    project = PROJECT_NAME
    fin = sign_in.for_project(project)
    try:
        problem, status = await _project_answer(fin) if project else (None, None)
        if problem in SITE_REFUSALS:
            return "ended" if status == 401 else problem
        async with _fin_lock():
            if not (client and client.is_authenticated):
                await _use_client(fin.for_project(project), fin.base_url, project, problem)
            _keep_session(key, fin, expires_at)
        return None
    finally:
        await fin.close()


@app.post("/api/fin/project-settings")
async def set_project_settings(req: ProjectSettingsRequest, request: Request):
    """Switch the live session to another project's FIN configuration, without a new sign-in.

    Needs an authenticated session, since it changes what the shared session polls.
    The FIN server cannot change here — that needs a fresh sign-in, so it is reported.
    """
    _require_user(request)
    async with _fin_lock():
        _require_client()   # a sign-out while this waited for its turn
        # A page reload sends the project it already has: its polling and the data read so far stay
        if APPLIED_SWITCH == _switch_key(req.settings, req.project_id) and PROJECT_CHECK["validated"] is True:
            return _same_project(req, request)
        # The old polling stops first: a poll still running while the project changes would read the new project's name
        # for the old project's answer, and record its alarms and notifications under the wrong project
        _cancel_polling()
        try:
            return await _switch_project(req, request)
        except BaseException:
            if client and client.is_authenticated and PROJECT_NAME:
                _ensure_polling()   # resume only while a dashboard is still open
            raise


def _same_project(req: ProjectSettingsRequest, request: Request) -> dict:
    _ensure_polling()
    mine, _ = _session_of(request)
    if mine and mine["user_id"] == POLL_OWNER and mine.get("fin_server") == client.base_url:
        mine["site"] = client.project_name or ""
    wanted_url = str(req.settings.get("finBaseUrl") or "").strip().rstrip("/")
    return {
        "status": "success",
        "project": PROJECT_NAME,
        "reconnect_required": bool(wanted_url) and wanted_url != client.base_url,
        "project_validated": PROJECT_CHECK["validated"],
        "project_source": PROJECT_CHECK["source"],
    }


async def _switch_project(req: ProjectSettingsRequest, request: Request):
    global FIN_SERVER_URL, PROJECT_CHECK, PROJECT_NAME, TYPED_NAME, APPLIED_SWITCH
    APPLIED_SWITCH = None

    # A project without its own FIN Project Name is unconfigured, except for the name typed at
    # sign-in for this same project. Never the config.json default, never another project's name.
    if TYPED_NAME and TYPED_NAME[0] != (req.project_id or None):
        TYPED_NAME = None
    kept = TYPED_NAME[1] if TYPED_NAME else ""
    apply_studio_settings(req.settings, req.project_id, standard=False)
    if "project_name" not in ACTIVE_OVERRIDES:
        PROJECT_NAME = kept
    wanted_url = str(req.settings.get("finBaseUrl") or "").strip().rstrip("/")
    reconnect_required = bool(wanted_url) and wanted_url != client.base_url
    # The session is bound to the server it signed in to; keep reporting that one
    FIN_SERVER_URL = client.base_url
    client.project_name = PROJECT_NAME
    # Rows read for the previous project feed /his-points and the alarm views until the next poll
    client.last_alarm_rows = []
    client.last_point_rows = []
    client.last_alarm_read_ok = None   # the previous project's "FIN answered" says nothing about this one
    name_source = _name_source(bool(kept) and "project_name" not in ACTIVE_OVERRIDES)
    problem = await _project_problem(client) if PROJECT_NAME else None
    PROJECT_CHECK = {"validated": problem is None if PROJECT_NAME else None, "problem": problem, "source": name_source}
    if problem == "refused":
        client.is_authenticated = False   # the FIN session ended, as in FinScramClient._fetch
    if PROJECT_NAME and await _serves_standard_site(client):
        apply_studio_settings(req.settings, req.project_id, standard=True)
        FIN_SERVER_URL, PROJECT_NAME = client.base_url, client.project_name

    _cancel_polling()
    _reset_caches()
    if PROJECT_NAME:
        _ensure_polling()
    APPLIED_SWITCH = _switch_key(req.settings, req.project_id)
    # The switch was validated with the polling session's FIN credentials: only their owner's own
    # user session moves to the new site. Anyone else's stays on the site they signed in for.
    mine, _ = _session_of(request)
    if mine and mine["user_id"] == POLL_OWNER and mine.get("fin_server") == client.base_url:
        mine["site"] = client.project_name or ""

    return {
        "status": "success",
        "project": PROJECT_NAME,
        "reconnect_required": reconnect_required,
        "project_validated": PROJECT_CHECK["validated"],
        "project_source": PROJECT_CHECK["source"],
    }


@app.get("/api/fin/project-settings")
async def get_project_settings(request: Request):
    """The configuration the backend is serving right now, and where each block comes from.

    Needs a session: it returns point IDs. `source` is "project" when the open project
    supplies the block, "default" when config.json does (standalone / default site only), and
    "not_configured" when a Studio project has not set it (its config is then empty).
    """
    user = _require_user(request)
    blocks = ["live_point_ids", "power_endpoints", "equipment_classes", "meter_profile", "severity_bands"]
    return {
        "project_id": ACTIVE_PROJECT_ID,
        "project_name": PROJECT_NAME,
        "server_url": FIN_SERVER_URL,
        "standard_site": bool(STANDARD_VERIFIED and client and client.is_authenticated
                              and STANDARD_VERIFIED["project_id"] == ACTIVE_PROJECT_ID
                              and STANDARD_VERIFIED["project_name"] == PROJECT_NAME
                              and user.get("site") == PROJECT_NAME
                              and user.get("fin_server") == client.base_url),
        "config": {key: CONFIG.get(key) for key in blocks},
        "source": {key: _block_source(key) for key in blocks},
    }


# ─── Mapping validation ──────────────────────────────────────────────────────
# Checks what the editor sends against the FIN project the session is signed in to. It reads
# FIN and nothing else: it never changes the configuration, never looks at config.json, and
# never invents a mapping, so a default can not be reported as the project's own.

MAX_VALIDATED_POINTS = 300
POINT_REF_RE = re.compile(r"(?:readById|hisRead)\(@([^,)\s]+)")


def _item(status: str, detail: Optional[str] = None) -> dict:
    return {"status": status, **({"detail": detail} if detail else {})}


def _block(items: dict, detail: Optional[str] = None, status: Optional[str] = None) -> dict:
    """Block status from its items: any missing -> not_found, else any unchecked -> cannot_validate."""
    if status is None:
        found = {i["status"] for i in items.values()}
        status = ("not_found" if "not_found" in found
                  else "cannot_validate" if "cannot_validate" in found or not found
                  else "valid")
    return {"status": status, "items": items, **({"detail": detail} if detail else {})}


def _not_configured(block: str) -> dict:
    # backend_default: this block is not set by the open project and the backend serves
    # config.json's for it (standalone / default site only, never a Studio project). Reported so
    # the UI can say so; the default itself is never returned.
    key = PROJECT_DICT_SETTINGS[block]
    return {"status": "not_configured", "items": {}, "backend_default": _block_source(key) == "default"}


async def _point_results(c, pids: list[str]) -> dict[str, dict]:
    """valid / not_found / cannot_validate per resolved point ID, using FIN only."""
    catalogue = {str(safe_get(r.get("id"), "val") or "").lstrip("@") for r in c.last_point_rows or []}
    sem = asyncio.Semaphore(8)

    async def one(pid: str) -> dict:
        if not c.project_name:
            return _item("cannot_validate", "This project has no FIN Project Name to check against.")
        if pid in catalogue:
            return _item("valid")
        async with sem:
            status, text = await c.fetch_probe(
                f"/api/{quote(c.project_name, safe='')}/eval?expr={quote(f'readById(@{pid})', safe='')}")
        if status is None:
            return _item("cannot_validate", "FIN could not be reached.")
        if status == 404:
            return _item("not_found", "FIN has no such record in this project.")
        if status != 200:
            return _item("cannot_validate", f"FIN answered {status}.")
        if _is_error_grid(text or ""):
            return _item("not_found", "FIN has no such record in this project.")
        lines = (text or "").strip().split("\n")
        return _item("valid") if len(lines) >= 3 and lines[2].strip() else _item(
            "not_found", "FIN has no such record in this project.")

    unique = sorted(set(pids))
    return dict(zip(unique, await asyncio.gather(*(one(p) for p in unique))))


def _meter_items(profile: dict) -> dict:
    realtime = (cached_building_data.get("Building_Info") or {}).get("Equipments") or {}
    prefix = str(profile.get("prefix") or "").strip()
    point_map = profile.get("point_map") if isinstance(profile.get("point_map"), dict) else {}
    if not realtime:
        wait = _item("cannot_validate", "Equipment has not been read from FIN yet. Try again in a moment.")
        return {**({"prefix": wait} if prefix else {}), **{k: wait for k in point_map}}
    meters = _extract_meters(realtime, {"prefix": prefix, "point_map": point_map}) if prefix and point_map else {}
    items: dict = {}
    if prefix:
        wanted = _meter_prefixes({"prefix": prefix})
        found = any(str(eq.get("name", "")).upper().startswith(tuple(wanted))
                    for fd in realtime.values() if isinstance(fd, dict)
                    for eq in fd.get("hvac", []) if isinstance(eq, dict))
        items["prefix"] = _item("valid") if found else _item("not_found", f"No equipment name starts with {', '.join(wanted)}.")
    for key in point_map:
        if not meters:
            items[key] = _item("cannot_validate", "No meter matched the prefix to read this metric from.")
        elif any(m.get(key) is not None for m in meters.values()):
            items[key] = _item("valid")
        else:
            items[key] = _item("not_found", "No meter point matches these aliases.")
    return items


@app.post("/api/fin/validate-mapping")
async def validate_mapping(request: Request, req: ValidateMappingRequest):
    """Check the given mapping blocks against the FIN project this session is signed in to."""
    _require_user(request)
    # The session serves one project at a time; refuse rather than check another project's mappings
    if req.project_id != ACTIVE_PROJECT_ID:
        raise HTTPException(status_code=409, detail="The backend is serving a different project.")

    def given(name: str) -> Optional[dict]:
        value = req.blocks.get(name)
        return value if isinstance(value, dict) and value else None

    live, endpoints = given("finLivePoints"), given("finEndpoints")
    # (block, key, resolved point id) for everything that names a FIN point
    refs: list[tuple[str, str, Optional[str]]] = []
    for key, value in (live or {}).items():
        refs.append(("finLivePoints", key, str(value).replace("{project}", client.project_name).lstrip("@")
                     if isinstance(value, str) else None))
    for key, value in (endpoints or {}).items():
        match = POINT_REF_RE.search(value) if isinstance(value, str) else None
        refs.append(("finEndpoints", key, match.group(1).replace("{project}", client.project_name)
                     if match else None))

    readable = [pid for _, _, pid in refs if pid and POINT_ID_RE.match(pid)]
    if len(set(readable)) > MAX_VALIDATED_POINTS:
        raise HTTPException(status_code=413, detail=f"More than {MAX_VALIDATED_POINTS} points to check.")
    results = await _point_results(client, readable)

    blocks: dict = {}
    for name in ("finLivePoints", "finEndpoints"):
        if not given(name):
            blocks[name] = _not_configured(name)
            continue
        items = {}
        for block, key, pid in refs:
            if block != name:
                continue
            if pid is None:
                items[key] = _item("cannot_validate", "No FIN point ID found in this value.")
            elif not POINT_ID_RE.match(pid):
                items[key] = _item("cannot_validate", "Not a point ID this check can read.")
            else:
                items[key] = results[pid]
        blocks[name] = _block(items)

    profile = given("finMeterProfile")
    blocks["finMeterProfile"] = _block(_meter_items(profile)) if profile else _not_configured("finMeterProfile")

    # No FIN record backs these: which tags count as plant, and what a priority number means, is site policy
    for name in ("finEquipmentClasses", "finSeverityBands"):
        blocks[name] = (_block({}, "Site policy: FIN holds nothing to check this against.", "cannot_validate")
                        if given(name) else _not_configured(name))

    return {
        "project_id": ACTIVE_PROJECT_ID,
        "project_name": PROJECT_NAME,
        "valid": not any(b["status"] == "not_found" for b in blocks.values()),
        "blocks": blocks,
    }


# ─── FIN project discovery ───────────────────────────────────────────────────
# Which FIN projects exist on the server, and which resources one of them has. Both go through
# the signed-in session, so the browser never holds FIN credentials, and neither changes the
# project the session is serving: the project asked about travels in the request, not the session.

MAX_RESOURCES = 5000


def _fin_failure(status: Optional[int], text: Optional[str], what: str) -> HTTPException:
    """The API error for a FIN answer that is not a usable grid."""
    if status is None:
        return HTTPException(status_code=502, detail="FIN could not be reached.")
    if status in (401, 403):
        # not 401: that would read as "the Eko-DT session ended"
        return HTTPException(status_code=403, detail=f"FIN did not allow this account to read {what}.")
    if status == 404:
        return HTTPException(status_code=404, detail=f"FIN has no such {what}.")
    return HTTPException(status_code=502, detail=f"FIN answered {status} for {what}.")


@app.get("/api/fin/projects")
async def get_fin_projects(request: Request):
    """The projects on the FIN server: [{"id": "marsaAlArab", "name": "..."}].

    `id` is the identifier FIN uses in `/api/{id}/...`; `name` is only for display. The request is
    GET /api/sys/eval?expr=secureEval(projs()) with the signed-in session. (The POST the FIN Host
    page makes needs a browser-issued Attest-Key, which a backend session does not have.) The
    endpoint and expression come from config.json `project_discovery`.
    """
    _require_user(request)
    cfg = CONFIG.get("project_discovery")
    if not isinstance(cfg, dict):
        cfg = {}
    endpoint = str(cfg.get("endpoint") or "").strip()
    expr = str(cfg.get("expr") or "").strip()
    if not endpoint or not expr or str(cfg.get("method") or "GET").upper() != "GET":
        raise HTTPException(
            status_code=503,
            detail="FIN project discovery is not configured (config.json project_discovery: GET endpoint and expr).")
    status, text = await client.get_probe(endpoint, {"expr": expr})
    if status != 200 or text is None:
        raise _fin_failure(status, text, "project list")
    if _is_error_grid(text):
        raise HTTPException(status_code=502, detail="FIN returned an error for the project list.")
    return {"projects": parse_fin_projects(text), "server_url": client.base_url}


@app.get("/api/fin/resources")
async def get_fin_resources(request: Request, project: str):
    """The points of ONE FIN project, for the Data Mapping pickers.

    Read-only, and keyed by the `project` asked about, never the session's: choosing a project
    in Dashboard Settings loads that project's own points before anything is saved.
    `ref` is the point ID with the project name written as {project}, ready to store in a mapping.
    """
    _require_user(request)
    if not PROJECT_ID_RE.match(project):
        raise HTTPException(status_code=400, detail="Not a FIN project identifier.")
    template = (CONFIG.get("realtime_endpoints") or {}).get("points")
    if not template:
        raise HTTPException(status_code=503, detail="No point query is configured (realtime_endpoints.points).")
    status, text = await client.fetch_probe(template.replace("{project}", quote(project, safe="")))
    if status != 200 or text is None:
        raise _fin_failure(status, text, "project")
    if _is_error_grid(text):
        raise HTTPException(status_code=404, detail="FIN has no such project.")
    rows = parse_zinc_csv(text)
    items = []
    for row in rows[:MAX_RESOURCES]:
        pid = str(safe_get(row.get("id"), "val") or "").lstrip("@")
        if not pid:
            continue
        equip = safe_get(row.get("equipRef"), "dis")
        nav = row.get("navName") if isinstance(row.get("navName"), str) else None
        name = safe_get(row.get("id"), "dis") or row.get("dis") or nav or pid
        # an unexpanded display macro ("$pointRef AlarmStatus") names nothing on its own
        if "$" in str(name):
            name = " ".join(x for x in (equip, nav) if x) or pid
        items.append({
            "id": pid,
            "ref": pid.replace(f":{project}:", ":{project}:", 1) if f":{project}:" in pid else pid,
            "name": name,
            "navName": nav,
            "equip": equip or None,
            "unit": row.get("unit") if isinstance(row.get("unit"), str) else None,
            "kind": row.get("kind") if row.get("kind") in ("Bool", "Number", "Str") else None,
            "his": row.get("his") is True,
        })
    return {"project": project, "resources": items, "truncated": len(rows) > MAX_RESOURCES}


_FILE_QUERIES = ("readAll(file)", "readAll(pdf)", "readAll(doc)")
MAX_FILES = 2000


@app.get("/api/fin/files")
async def get_fin_files(request: Request, project: str):
    """The files of ONE FIN project, so O&M and warranty can be picked by name.

    Read-only, and keyed by the project asked about. The three queries are fixed; nothing
    the browser sends is evaluated.
    """
    _require_user(request)
    if not PROJECT_ID_RE.match(project):
        raise HTTPException(status_code=400, detail="Not a FIN project identifier.")
    if client is None or not client.is_authenticated:
        raise HTTPException(status_code=401, detail="Connect to FIN first.")
    found: dict = {}
    truncated = False
    any_ok = False
    last_status: Optional[int] = None
    for expr in _FILE_QUERIES:
        if len(found) >= MAX_FILES:
            truncated = True
            break
        endpoint = f"/api/{quote(project, safe='')}/eval?expr={quote(expr, safe='')}"
        status, text = await client.fetch_probe(endpoint)
        last_status = status
        if status != 200 or text is None or _is_error_grid(text):
            continue
        any_ok = True
        rows = parse_zinc_csv(text)
        if len(found) + len(rows) > MAX_FILES:
            truncated = True
        for row in rows:
            if len(found) >= MAX_FILES:
                break
            pid = str(safe_get(row.get("id"), "val") or "")
            if not pid:
                continue
            ref = pid if pid.startswith("@") else "@" + pid
            if not _DOC_REF_RE.fullmatch(ref) or ref in found:
                continue
            dis = safe_get(row.get("id"), "dis")
            if not dis and isinstance(row.get("dis"), str):
                dis = row.get("dis")
            if not dis and isinstance(row.get("navName"), str):
                dis = row.get("navName")
            found[ref] = {"ref": ref, "name": str(dis or ref)}
    if not any_ok and not found:
        raise _fin_failure(last_status, None, "files")
    files = sorted(found.values(), key=lambda item: str(item["name"]).lower())
    return {"project": project, "files": files, "truncated": truncated}


@app.get("/api/fin/mapping-schema")
async def get_mapping_schema():
    """The keys each Data Mapping block can have, read from config.json: names only, never values.

    These are Eko-DT's own keys (what the dashboard and this backend read), the same for every
    project. The editor offers them as blank rows; no point ID, endpoint, tag or alias is sent.
    """
    def keys(obj) -> list:
        return [k for k in (obj if isinstance(obj, dict) else {}) if not k.startswith("_")]

    schema = {
        "finLivePoints": keys(BASE_CONFIG.get("live_point_ids")),
        "finEndpoints": keys(BASE_CONFIG.get("power_endpoints")),
        "finEquipmentClasses": keys(BASE_CONFIG.get("equipment_classes")),
        "finMeterProfile": keys((BASE_CONFIG.get("meter_profile") or {}).get("point_map")),
    }
    # config.json's site, by name only: never proof that a project IS that site
    if not PROJECT_MAPPINGS_DYNAMIC and BASE_CONFIG.get("project_name"):
        schema["standardProfile"] = BASE_CONFIG["project_name"]
    # Authoritative: the project this signed-in session verified on this server and serves
    # config.json's mappings (whose keys are then its keys). Absent when nothing was verified, e.g.
    # the same project name on another tenant, no session, or per-project mappings.
    if STANDARD_VERIFIED and client and client.is_authenticated and not PROJECT_MAPPINGS_DYNAMIC:
        schema["standardProject"] = STANDARD_VERIFIED["project_name"]
        schema["standardProjectId"] = STANDARD_VERIFIED["project_id"]
    return schema


@app.get("/api/fin/status", response_model=StatusResponse)
async def get_status():
    """Check connection status."""
    return StatusResponse(
        connected=client.is_authenticated if client else False,
        project_name=PROJECT_NAME,
        server_url=FIN_SERVER_URL,
        display_name=_display_name(),
        project_validated=PROJECT_CHECK["validated"] if client and client.is_authenticated else None,
        project_problem=PROJECT_CHECK.get("problem") if client and client.is_authenticated else None,
        project_source=PROJECT_CHECK["source"] if client and client.is_authenticated else None,
        project_id=ACTIVE_PROJECT_ID,
    )


# The Eko-DT project a data answer was polled for. The Studio swaps the dashboard as soon as a
# project opens, before the backend has switched to it: the stamp lets the dashboard drop an
# answer that still belongs to the previous project.
PROJECT_HEADER = "X-Eko-Project"


def _stamp(response: Response) -> None:
    response.headers[PROJECT_HEADER] = quote(ACTIVE_PROJECT_ID or "", safe="")


def _workorder_state() -> str:
    """off: no query configured; pending: not read yet; error; ok."""
    if not (CONFIG.get("workorder_expr") or "").strip():
        return "off"
    if not cached_workorders:
        return "pending"
    return "error" if cached_workorders.get("error") else "ok"


def _attach_workorders():
    """Copy the live jobs onto each equipment row. The only key is equipId."""
    if isinstance(cached_equip_data, dict):
        cached_equip_data["workOrderError"] = (cached_workorders or {}).get("error") or ""
        cached_equip_data["workOrderState"] = _workorder_state()
    equipment = (cached_equip_data or {}).get("equipment")
    if not isinstance(equipment, list):
        return
    grouped = orders_by_equipment(cached_workorders)
    for eq in equipment:
        equip_id = norm_id(eq.get("equipId"))
        eq["workOrders"] = list(grouped.get(equip_id, []))


def _severity_bands_configured() -> bool:
    """Whether the open project has bands that can grade an alarm critical or high (never Marsa's as a stand-in)."""
    bands = CONFIG.get("severity_bands")
    return isinstance(bands, dict) and any(isinstance(bands.get(k), (int, float)) and not isinstance(bands.get(k), bool)
                                           for k in ("critical", "warning"))


def _notification_setup(site: str) -> dict:
    """What the notification panel needs to tell "nothing yet" from "cannot be graded" from "FIN did not answer", and nothing
    that is a secret: whether alarms can be graded (the project's severity bands), whether work orders are read, and
    whether FIN's last alarm read worked (None before the first one), so a failed read is not shown as "no alarms"."""
    return {"severity_bands": _severity_bands_configured(),
            "workorders": bool((CONFIG.get("workorder_expr") or "").strip()),
            "alarms_read": getattr(client, "last_alarm_read_ok", None)}


# Alarm notifications are automatic for a project FIN validated: the severity the project's own bands give an alarm picks its
# type, nothing is enabled by hand. An alarm no band grades critical or warning is "info" and is not notified.
ALARM_TYPES = (("critical", "alarm.critical"), ("warning", "alarm.warning"))
ALARM_RETURN_WINDOW = timedelta(hours=24)   # the bell's own wording for a recurrence: "cleared and returned within 24h"
FIN_LINK_DOWN, FIN_LINK_UP = "int.connector_down", "int.connector_restored"


def _notifying(site: str) -> bool:
    """Events are made only for the FIN project this session reads and FIN validated: the one the notification API serves."""
    return bool(site) and PROJECT_CHECK.get("validated") is True


def _span(seconds: float) -> str:
    """"5m", "2h 10m", "3d 4h": how long something lasted, in the short Latin form the bell already uses for durations."""
    minutes = max(0, int(seconds // 60))
    days, rest = divmod(minutes, 1440)
    hours, mins = divmod(rest, 60)
    if days:
        return f"{days}d {hours}h" if hours else f"{days}d"
    return (f"{hours}h {mins}m" if mins else f"{hours}h") if hours else f"{mins}m"


def _one_shot(store, site: str, type_: str, *, severity: str, source_kind: str, source_ref: str,
              asset_id: Optional[str], state: str, params: dict) -> None:
    """A single occurrence (cleared, returned, restored) through Store.condition: written and resolved at once, so it is listed
    once and a later occurrence of the same thing is a new row."""
    fields = dict(severity=severity, source_kind=source_kind, source_ref=source_ref, asset_id=asset_id, state=state)
    store.condition(site, type_, True, params=params, **fields)
    store.condition(site, type_, False, **fields)


_FIN_TIME = re.compile(r"^\s*(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d+))?(Z|[+-]\d{2}:\d{2})(?:\s+\S+)?\s*$")


def _fin_time(text) -> Optional[datetime]:
    """When FIN says an alarm occurred, as an aware datetime: "2026-11-06T16:42:07.319+04:00 Dubai" (the zone name after the
    offset is only a label). None for anything that is not that shape, so the caller can fail open."""
    m = _FIN_TIME.match(text) if isinstance(text, str) else None
    if not m:
        return None
    base, fraction, zone = m.groups()
    try:
        return datetime.fromisoformat(f"{base}.{(fraction or '0')[:6].ljust(6, '0')}{'+00:00' if zone == 'Z' else zone}")
    except ValueError:
        return None


def _note_alarms(site: str, alarms: list, read_ok: bool) -> None:
    """Alarm notifications from one FIN alarm read. One row per open critical or warning FIN alarm, keyed by FIN's own id (an
    alarm with no id is not notified) and held while FIN still reports it. When FIN stops reporting it the row resolves and an
    "alarm cleared" event is made (not when it was only re-graded between critical and warning); an alarm that comes back
    within 24 hours of clearing also gets an "alarm returned" event. A failed or error read changes nothing, and neither does
    no read at all: an answer FIN did not give is not "all clear", and an old answer is never replayed as a new alarm.
    The first successful read of a BRAND-NEW site (no alarm notification history yet) is quiet: alarms already open then, whose FIN time
    is earlier than that moment, are recorded as read for everyone (listed, not unread). A time that is missing or cannot be read counts
    as new; so does everything later, and everything on a site that already has alarm history (Store.claim_baseline).
    Only the newest alarm snapshot reaches this (fin.client._take_alarms drops an older one that finished late), so a stale read can
    never clear, return or raise an alarm."""
    if not read_ok or not _notifying(site):
        return
    try:
        store = notifications.store()
        now = datetime.now(timezone.utc)
        baseline_at = now if store.claim_baseline(site, now) else None
        sev_of = {t: sev for sev, t in ALARM_TYPES}
        open_by = {t: {a["id"]: a for a in alarms if a.get("severity") == sev and a.get("id")} for sev, t in ALARM_TYPES}
        open_ids = set().union(*open_by.values())
        was = {t: store.active_states(site, t) for t in open_by}
        tracked = {r["state"] for rows in was.values() for r in rows}
        for t, rows in was.items():
            for r in rows:
                fin_id, asset = r["state"], r["asset_id"]
                if fin_id in open_by[t]:
                    continue
                store.condition(site, t, False, severity=sev_of[t], source_kind="alarm", source_ref=fin_id, asset_id=asset, state=fin_id)
                if fin_id not in open_ids:
                    lasted = (now - datetime.fromisoformat(r["created_at"].replace("Z", "+00:00"))).total_seconds()
                    _one_shot(store, site, "alarm.cleared", severity="info", source_kind="alarm", source_ref=fin_id,
                              asset_id=asset, state=fin_id,
                              params={"asset": asset or "", "alarm": r["params"].get("message") or "", "dur": _span(lasted)})
        for t, open_now in open_by.items():
            for fin_id, a in open_now.items():
                asset, message = a.get("source") or None, a.get("message") or ""
                if fin_id not in tracked and store.resolved_since(site, tuple(open_by), fin_id, now - ALARM_RETURN_WINDOW):
                    _one_shot(store, site, "alarm.reraised", severity=sev_of[t], source_kind="alarm", source_ref=fin_id,
                              asset_id=asset, state=fin_id, params={"asset": asset or "", "alarm": message})
                occurred = _fin_time(a.get("occurred"))
                quiet = baseline_at is not None and occurred is not None and occurred < baseline_at
                store.condition(site, t, True, severity=sev_of[t], source_kind="alarm", source_ref=fin_id, asset_id=asset, state=fin_id,
                                params={"asset": asset or "", "message": message, "occurred": a.get("occurred") or "",
                                        "priority": a.get("priority")}, read=quiet)
    except (notifications.StoreError, sqlite3.Error, ValueError) as exc:
        print(f"[notifications] alarms not recorded: {exc.__cause__ or exc}")


# FIN connection tracking, per session and project (cleared by _reset_link on every sign-in and project switch). The link is "lost"
# only when FIN really stops answering: a session FIN ended, at once; otherwise a run of three realtime polls in a row (the poll that
# reads equipment, points and alarms together) that got no answer from FIN to ANY read, or about 90 seconds without any successful
# read. Only that poll counts: an alarm-only read (the alarm loop) and a user's read never add to the run, one failing query is not a
# failed poll while another read works, and a read that succeeded since the previous poll, whoever made it, says FIN is answering.
# A FIN that answers with an error (a 4xx, an error grid) is reachable.
LINK_FAILED_POLLS = 3
LINK_SILENCE_S = 90.0
_link: dict = {}


def _reset_link() -> None:
    _link.clear()
    for name, empty in (("last_ok_at", None), ("last_realtime_failed", False), ("last_realtime_fail_kind", None),
                        ("last_alarm_started_at", None)):   # the client's own marks belong to the project just left
        if client is not None and hasattr(client, name):
            setattr(client, name, empty)


def _note_fin_link(site: str, realtime_failed: Optional[bool] = None, now: Optional[float] = None) -> None:
    """The FIN connection, once per outage: one "connection lost" row when the link is judged lost (see above), however long it
    lasts, then one "connection restored" event when a read succeeds again. realtime_failed: how the realtime poll just made went
    (True: it failed, False: it did not); None for any other caller (the alarm loop), which can only see a session end or a
    recovery, never count a failure."""
    if not _notifying(site) or client is None:
        return
    now = time.monotonic() if now is None else now
    ok_at = getattr(client, "last_ok_at", None)
    if _link.get("key") != (site, id(client)):
        _link.clear()
        _link.update(key=(site, id(client)), ok_r=None, fails=0, since=now, lost_ok=None)
    reason = None
    if not client.is_authenticated:
        reason = "session"                                           # FIN ended the session: nothing to wait for
    elif realtime_failed:
        if ok_at is not None and ok_at != _link["ok_r"]:
            _link["fails"] = 0                                       # some read succeeded since the previous poll: FIN is answering
        else:
            _link["fails"] += 1
            silent_for = now - (ok_at if ok_at is not None else _link["since"])
            if _link["fails"] >= LINK_FAILED_POLLS or silent_for >= LINK_SILENCE_S:
                reason = getattr(client, "last_realtime_fail_kind", None) or "network"
    elif realtime_failed is False:
        _link["fails"] = 0
    if realtime_failed is not None:
        _link["ok_r"] = ok_at
    if reason is None and (ok_at is None or ok_at == _link["lost_ok"]):
        return                                                       # nothing to report: no loss, or no read has succeeded since it
    try:
        store = notifications.store()
        down = store.active_states(site, FIN_LINK_DOWN)
        fields = dict(severity="warning", source_kind="integration", source_ref="fin", asset_id=None, state="down")
        if reason:
            if not down:   # an outage already reported is left as it is: its time and text stay those of its start
                store.condition(site, FIN_LINK_DOWN, True, params={"connector": "FIN", "reason": reason,
                                                                   "time": datetime.now(timezone.utc).strftime("%H:%M UTC")}, **fields)
            _link["lost_ok"] = ok_at                                 # restored only by a read that succeeds after this one
        elif down:
            store.condition(site, FIN_LINK_DOWN, False, **fields)
            lasted = (datetime.now(timezone.utc) - datetime.fromisoformat(down[0]["created_at"].replace("Z", "+00:00"))).total_seconds()
            _one_shot(store, site, FIN_LINK_UP, severity="info", source_kind="integration", source_ref="fin", asset_id=None,
                      state="up", params={"connector": "FIN", "dur": _span(lasted)})
            _link["lost_ok"] = None
    except (notifications.StoreError, sqlite3.Error, ValueError) as exc:
        print(f"[notifications] FIN connection not recorded: {exc.__cause__ or exc}")


def _note_fin_read(site: str, realtime: bool = False) -> None:
    """After a poll's FIN reads: the connection first (so an outage is on record), then the alarms they may have brought. realtime:
    this is the realtime loop's poll, the only one whose failure counts toward a lost connection."""
    failed = bool(getattr(client, "last_realtime_failed", False)) if realtime else None
    _note_fin_link(site, realtime_failed=failed)
    _note_alarms(site, (cached_alarm_data or {}).get("alarms") or [], bool(getattr(client, "last_alarm_read_ok", None)))


def _note_realtime_poll(kinds: list) -> None:
    """The realtime loop's reads are done (kinds: how each ended): record how the poll went, then note the connection."""
    client.note_poll(kinds)
    _note_fin_read(client.project_name, realtime=True)


def _note_workorder_sync(error: str) -> None:
    """Contract trigger "integration sync failed": one row while the FIN work-order read fails,
    resolved by the next good read. The site is the FIN project this session reads."""
    notifications.condition(client.project_name, "int.sync_failed", bool(error), severity="warning",
                            source_kind="integration", source_ref="fin-workorders",
                            params={"system": "FIN", "reason": error} if error else None)


async def refresh_workorders():
    """Eval workorder_expr from config, the same session as equipment and alarms."""
    global cached_workorders
    expr = (CONFIG.get("workorder_expr") or "").strip()
    if not client or not client.is_authenticated:
        return
    if not expr:
        _note_workorder_sync("")   # not configured is not a failure: a sync-failed row left by an earlier query resolves
        return
    try:
        text = await client.fetch_api(
            f"/api/{client.project_name}/eval?expr={quote(expr, safe='')}",
            is_text=True,
        )
    except Exception as exc:
        print(f"[FIN] work order fetch error: {exc}")
        cached_workorders = error_payload(str(exc))
        _attach_workorders()
        _note_workorder_sync(cached_workorders["error"])
        return
    cached_workorders = live_payload(text or "")
    _attach_workorders()
    err = cached_workorders.get("error") or ""
    _note_workorder_sync(err)
    count = len(cached_workorders.get("orders") or [])
    print(f"[FIN] work orders: {err or str(count) + ' rows'}")


# ─── Notifications API (project-scoped) ─────────────────────────────────────
# The site is the FIN project this backend's own session serves and FIN validated; a browser
# cannot pick it. X-Eko-Project names the Eko-DT project the browser shows: it must equal the one
# the backend serves, so a dashboard left on another project is refused rather than served this
# one, and being a custom header it forces a CORS preflight that foreign origins fail.
# Read, dismissed and preference state belongs to the signed-in USER on this site: the user id comes
# from the server-side session (the username FIN accepted), never from the request. Events are still
# created once per site from the one shared FIN polling session (see backend/README.md).

NOTIF_BASE = "/api/notifications/v1"


class NotificationApiError(Exception):
    def __init__(self, status: int, code: str, message: str):
        super().__init__(message)
        self.status, self.code, self.message = status, code, message


@app.exception_handler(NotificationApiError)
async def _notification_error(request: Request, exc: NotificationApiError):
    """The contract's error shape; never a stack trace or a database message."""
    return JSONResponse(status_code=exc.status,
                        content={"error": {"code": exc.code, "message": exc.message, "details": {}}},
                        headers={PROJECT_HEADER: quote(ACTIVE_PROJECT_ID or "", safe="")})


def _notification_scope(request: Request) -> tuple[str, str]:
    """(user id, site) for this request, taken only from the backend's own sessions: the FIN
    session it polls with, and this browser's user session (cookie), whose site must be the one
    served. Nothing a request states (a user id, a role, a site) is read."""
    if not client or not client.is_authenticated:
        raise NotificationApiError(401, "unauthenticated", "The backend is not signed in to FIN.")
    user, why = _session_of(request)
    if user is None:
        raise NotificationApiError(401, why, "Sign in to see notifications.")
    asked = request.headers.get(PROJECT_HEADER)
    if not asked:
        raise NotificationApiError(400, "project_required", f"The {PROJECT_HEADER} header is required.")
    if not ACTIVE_PROJECT_ID or unquote(asked) != ACTIVE_PROJECT_ID:
        raise NotificationApiError(409, "project_mismatch", "The backend is serving a different project.")
    site = client.project_name or ""
    if not notifications.SITE_RE.match(site) or PROJECT_CHECK.get("validated") is not True:
        raise NotificationApiError(409, "project_not_validated", "The open project is not validated on FIN.")
    if user["site"] != site:
        raise NotificationApiError(409, "session_project_mismatch",
                                   "You signed in for another project. Sign in again for this one.")
    return user["user_id"], site


def _notif_call(op):
    """Run op(store): bad input is a 400, a storage fault a 500 with the fixed message only."""
    try:
        return op(notifications.store())
    except ValueError as exc:
        raise NotificationApiError(400, "invalid_input", str(exc))
    except notifications.StoreError:
        raise NotificationApiError(500, "storage_failed", notifications.STORE_FAILED)


def _found(item):
    if item is None:
        raise NotificationApiError(404, "not_found", "No such notification for this project.")
    return item


@app.get(NOTIF_BASE + "/notifications")
async def notifications_list(request: Request, response: Response, view: str = "all",
                             type_: Optional[str] = Query(None, alias="type"), severity: Optional[str] = None,
                             asset_id: Optional[str] = None, q: Optional[str] = None,
                             limit: str = str(notifications.PAGE_DEFAULT), cursor: Optional[str] = None):
    who, site = _notification_scope(request)
    _stamp(response)
    page = _notif_call(lambda s: s.list_notifications(
        who, site, view=view, type_=type_, severity=severity, asset_id=asset_id, q=q,
        limit=int(limit) if limit.lstrip("-").isdigit() else limit, cursor=cursor))
    page["unread_count"] = _notif_call(lambda s: s.unread_count(who, site))
    page["scope"] = "user"   # read and dismissed state of the signed-in user on this project
    page["setup"] = _notification_setup(site)
    return page


@app.get(NOTIF_BASE + "/notifications/{notification_id}")
async def notifications_get(notification_id: str, request: Request, response: Response):
    who, site = _notification_scope(request)
    _stamp(response)
    return _found(_notif_call(lambda s: s.get_notification(who, site, notification_id)))


@app.post(NOTIF_BASE + "/notifications/{notification_id}/opened")
async def notifications_opened(notification_id: str, request: Request, response: Response):
    who, site = _notification_scope(request)
    _stamp(response)
    return _found(_notif_call(lambda s: s.mark_opened(who, site, notification_id)))


@app.post(NOTIF_BASE + "/notifications/{notification_id}/dismiss")
async def notifications_dismiss(notification_id: str, request: Request, response: Response):
    who, site = _notification_scope(request)
    _stamp(response)
    return _found(_notif_call(lambda s: s.dismiss(who, site, notification_id)))


@app.delete(NOTIF_BASE + "/notifications/{notification_id}/dismiss")
async def notifications_undismiss(notification_id: str, request: Request, response: Response):
    who, site = _notification_scope(request)
    _stamp(response)
    return _found(_notif_call(lambda s: s.undismiss(who, site, notification_id)))


@app.post(NOTIF_BASE + "/notifications/opened-all")
async def notifications_opened_all(request: Request, response: Response):
    who, site = _notification_scope(request)
    _stamp(response)
    return {"updated": _notif_call(lambda s: s.mark_all_opened(who, site))}


@app.post(NOTIF_BASE + "/notifications/dismiss-opened")
async def notifications_dismiss_opened(request: Request, response: Response):
    who, site = _notification_scope(request)
    _stamp(response)
    return {"updated": _notif_call(lambda s: s.dismiss_opened(who, site))}


def _preferences_answer(who: str, site: str) -> dict:
    """The signed-in user's own preferences on this project. They only narrow what this one user sees: every
    notification the project makes is made for everyone on it."""
    return _notif_call(lambda s: s.get_preferences(who, site))


@app.get(NOTIF_BASE + "/preferences")
async def notifications_preferences(request: Request, response: Response):
    who, site = _notification_scope(request)
    _stamp(response)
    return _preferences_answer(who, site)


@app.put(NOTIF_BASE + "/preferences")
async def notifications_preferences_update(request: Request, response: Response):
    who, site = _notification_scope(request)
    _stamp(response)
    try:
        body = await request.json()
    except ValueError:
        raise NotificationApiError(400, "invalid_input", "The body must be JSON.")
    if not isinstance(body, dict) or set(body) - {"master_enabled", "types"}:
        raise NotificationApiError(400, "invalid_input", "Only master_enabled and types can be set.")
    _notif_call(lambda s: s.update_preferences(who, site, master_enabled=body.get("master_enabled"), types=body.get("types")))
    return _preferences_answer(who, site)


@app.get("/api/fin/workorders")
async def get_workorders(request: Request, response: Response):
    """Live PPM rows. Empty until the FIN read succeeds."""
    _require_user(request)
    _stamp(response)
    return {**(cached_workorders or {"timestamp": None, "source": "fin", "orders": [], "error": ""}), "state": _workorder_state()}


@app.get("/api/fin/equip-live")
async def get_equip_live(request: Request, response: Response):
    """Get live equipment data (floor-wise with points and alarms)."""
    _require_user(request)
    await _wait_for_fill(_equip_ready, lambda: bool((cached_equip_data or {}).get("timestamp")))
    user = _require_user(request)
    _stamp(response)
    if cached_equip_data:
        _attach_workorders()
    result = cached_equip_data or {"timestamp": None, "equipment": []}
    if _medical_control() and user["site"] != client.project_name:
        raise HTTPException(status_code=409, detail="Sign in for the current FIN project before reading equipment.")
    rights = set()
    with suppress(NotificationApiError):   # keep the readings available if the approval store is down
        rights = _point_control_rights(user)
    return {**result, "equipment": [
        {**eq, "points": [
            {**point, "control": None}
            if point.get("control") and (point.get("id") not in rights or not _eligible_control_point(eq, point)) else point
            for point in eq.get("points") or []
        ]} for eq in result.get("equipment") or []
    ]}


@app.get("/api/fin/power-live")
async def get_power_live(request: Request, response: Response):
    """Get live power/energy/sensor data."""
    _require_user(request)
    _stamp(response)
    return cached_power_data or {}


@app.get("/api/fin/power-history")
async def get_power_history(request: Request, response: Response):
    """Get the historian series. Refreshed once per realtime cycle, not per live poll."""
    _require_user(request)
    _stamp(response)
    out = dict(cached_power_history or {})
    units = {k: cached_point_units[k] for k in out if cached_point_units.get(k)}
    if units:
        out["_units"] = units
    return out


@app.get("/api/fin/pmu-live")
async def get_meter_live(request: Request, response: Response):
    """Get power-meter equipment metrics keyed by meter name."""
    _require_user(request)
    _stamp(response)
    return cached_meter_data


@app.get("/api/fin/alarms")
async def get_alarms(request: Request, response: Response):
    """Get the flat active-alarm list with counts by severity."""
    _require_user(request)
    _stamp(response)
    await _wait_for_fill(_alarm_ready, lambda: bool((cached_alarm_data or {}).get("timestamp")))
    return cached_alarm_data or {
        "timestamp": None,
        "alarms": [],
        "counts": {"critical": 0, "warning": 0, "info": 0, "total": 0},
    }


READ_ONLY_EXPR = re.compile(r"^\s*(readById|readAll|hisRead)\s*\(")
BLOCKED_EXPR = re.compile(
    r"pointWrite|pointOverride|pointEmergency|pointSetDef|pointAuto"
    r"|ioWrite|invoke|commit|recNew|recEdit|recRemove|eval\s*\(",
    re.IGNORECASE,
)


@app.get("/api/fin/eval")
async def eval_read(request: Request, expr: str):
    """Read-only Axon passthrough for history charts and trends."""
    _require_user(request)
    if len(expr) > 2000 or not READ_ONLY_EXPR.match(expr) or BLOCKED_EXPR.search(expr):
        raise HTTPException(status_code=400, detail="Only readById, readAll, and hisRead expressions are allowed")
    text = await _user_read(f"/api/{client.project_name}/eval?expr={quote(expr, safe='')}")
    return PlainTextResponse(text, media_type="text/zinc")


POINT_ID_RE = re.compile(r"^[A-Za-z0-9_:.\-]+$")


def _require_client():
    if not client or not client.is_authenticated:
        raise HTTPException(status_code=401, detail="Not authenticated")


# ─── Point control ───────────────────────────────────────────────────────────
# The only write path to FIN. The live equipment data, point policy and server-side approval
# determine what a signed-in operator may change.

class PointWriteRequest(BaseModel):
    point_id: str
    action: str = "set"   # "set" writes the value at the manual level; "auto" clears that level
    value: Any = None


CONTROL_OPERATOR_ROLES = ("technician", "engineer", "facility_manager")
FIN_SUPERUSER_ROLE = "fin_superuser"
CONTROL_APPROVAL_ROLES = (*CONTROL_OPERATOR_ROLES, FIN_SUPERUSER_ROLE)
ControlApprovalRole = Literal["technician", "engineer", "facility_manager", "fin_superuser"]


class PointApprovalRequest(BaseModel):
    point_id: Optional[str] = None
    point_ids: Optional[list[str]] = None
    risk: Literal["low", "medium"]
    roles: list[ControlApprovalRole]


def _controlled_point(point_id: str) -> tuple[dict, dict]:
    for eq in (cached_equip_data or {}).get("equipment") or []:
        for point in eq.get("points") or []:
            if point.get("id") == point_id:
                return eq, point
    raise HTTPException(status_code=404, detail="This point is not in the live equipment data.")


def _medical_control() -> bool:
    return CONFIG.get("medical_dashboard") is True or str(PROJECT_NAME or "").casefold() == "ekohospital"


def _control_scope(user: dict) -> Optional[tuple[str, str, str]]:
    site = client.project_name or ""
    if (not notifications.SITE_RE.fullmatch(site) or PROJECT_CHECK.get("validated") is not True
            or user["site"] != site or not _own_fin(user)):
        return None
    return client.base_url, site, ACTIVE_PROJECT_ID or ""


def _legacy_point_approvals(site: str) -> dict:
    approvals = BASE_CONFIG.get("medical_control_approvals")
    points = approvals.get(site) if _medical_control() and isinstance(approvals, dict) else None
    if not isinstance(points, dict):
        return {}
    return {point_id: {"risk": risk, "roles": list(CONTROL_OPERATOR_ROLES)}
            for point_id, risk in points.items() if risk in ("low", "medium")}


APPROVAL_DETAILS = ("equipment_id", "equipment", "floor", "name", "unit")


def _shipped_point_approvals(scope: tuple[str, str, str]) -> Optional[dict]:
    """The approvals an export carries in config.json, for its FIN project and EKO project on any FIN address."""
    shipped = BASE_CONFIG.get("point_control_approvals")
    if not isinstance(shipped, dict) or [shipped.get("site"), shipped.get("project_id")] != list(scope[1:]):
        return None
    approvals = shipped.get("approvals")
    if not isinstance(approvals, dict):
        return None
    out = {}
    for point_id, approval in approvals.items():
        if (not isinstance(approval, dict) or not POINT_ID_RE.fullmatch(point_id)
                or _ref_project("@" + point_id) != scope[1] or approval.get("risk") not in ("low", "medium")):
            continue
        roles = approval.get("roles")
        roles = list(dict.fromkeys(role for role in roles if role in CONTROL_APPROVAL_ROLES)) if isinstance(roles, list) else []
        if roles:
            details = {key: approval[key] for key in APPROVAL_DETAILS if isinstance(approval.get(key), str)}
            out[point_id] = {"risk": approval["risk"], "roles": roles, **details}
    return out


def _default_point_approvals(scope: tuple[str, str, str]) -> dict:
    shipped = _shipped_point_approvals(scope)
    return _legacy_point_approvals(scope[1]) if shipped is None else shipped


def _point_approvals(store, scope: tuple[str, str, str]) -> dict:
    saved = store.point_control_approvals(scope)
    return _default_point_approvals(scope) if saved is None else saved


CONTROL_EXCLUDED = re.compile(
    r"medical[\s_-]*gas|medgas|fire|smoke|life[\s_-]*safety|"
    r"operating[\s_-]*room|theat(?:re|er)|isolation[\s_-]*(?:room|suite)|clinical[\s_-]*ventilation",
    re.IGNORECASE,
)


def _eligible_control_point(eq: dict, point: dict) -> bool:
    point_id = point.get("id") or ""
    if not point.get("control") or _ref_project("@" + point_id) != client.project_name:
        return False
    label = " ".join(str(value or "") for value in (eq.get("name"), *(eq.get("tags") or []), point.get("navName")))
    return not CONTROL_EXCLUDED.search(label)


def _control_equipment(eq: dict) -> dict:
    name, floor = eq.get("name") or "", eq.get("floor") or ""
    return {"id": eq.get("finId") or json.dumps([name, floor]), "name": name, "floor": floor}


def _control_point_details(eq: dict, point: dict) -> dict:
    equipment = _control_equipment(eq)
    return {"equipment_id": equipment["id"], "equipment": equipment["name"], "floor": equipment["floor"],
            "name": point.get("navName") or "", "unit": point.get("unit") or ""}


def _point_approval_equipment() -> list[dict]:
    # A point may be approved before it reports. The live equipment and write
    # endpoints still use only the dashboard's equipment data.
    return [*(cached_equip_data.get("equipment") or []), *cached_unreported_control_equipment]


def _point_control_rights(user: dict) -> set[str]:
    scope = _control_scope(user)
    if not scope:
        return set()
    def authorized(store):
        role = store.role_of(scope[1], user["user_id"])
        roles = {role} if role in CONTROL_OPERATOR_ROLES else set()
        if _own_fin(user).is_superuser:
            roles.add(FIN_SUPERUSER_ROLE)
        if not roles:
            return set()
        return {point_id for point_id, approval in _point_approvals(store, scope).items()
                if approval.get("risk") in ("low", "medium") and roles.intersection(approval.get("roles", []))}
    return _notif_call(authorized)


def _manages_approvals(user: dict, site: str) -> bool:
    return _own_fin(user).is_superuser or _notif_call(lambda store: store.role_of(site, user["user_id"])) == "site_admin"


def _point_approval_context(request: Request) -> tuple[dict, tuple[str, str, str], bool, str]:
    user = _require_user(request)
    scope = _control_scope(user)
    if not scope or not scope[2] or unquote(request.headers.get(PROJECT_HEADER, "")) != scope[2]:
        raise HTTPException(status_code=409, detail="Sign in to FIN for the open project to manage point approvals.")
    can_manage = _manages_approvals(user, scope[1])
    scope_token = hashlib.sha256(json.dumps(scope).encode()).hexdigest()
    return user, scope, can_manage, scope_token


@app.get("/api/fin/point-approvals")
async def list_point_approvals(request: Request, response: Response):
    _, _, can_manage, _ = _point_approval_context(request)
    if can_manage:
        await _wait_for_fill(_equip_ready, lambda: bool((cached_equip_data or {}).get("timestamp")))
    _, scope, can_manage, scope_token = _point_approval_context(request)
    _stamp(response)
    if not can_manage:
        return {"can_manage": False}
    live = cached_equip_data or {}
    approvals = _notif_call(lambda store: _point_approvals(store, scope))
    candidates = []
    eligible_equipment = {}
    approved_details = {}
    for eq in _point_approval_equipment():
        for point in eq.get("points") or []:
            point_id = point.get("id")
            eligible = _eligible_control_point(eq, point)
            if eligible or point_id in approvals:
                details = _control_point_details(eq, point)
                if eligible:
                    candidates.append({"id": point_id, **details, "reporting": point.get("reporting", True)})
                    eligible_equipment[details["equipment_id"]] = _control_equipment(eq)
                if point_id in approvals:
                    approved_details[point_id] = details
    return {
        "can_manage": True, "scope": scope_token, "site": scope[1], "project_id": scope[2],
        "points_ready": bool(live.get("pointsReady")),
        "equipment": list(eligible_equipment.values()),
        "candidates": candidates,
        "approvals": [{"id": point_id, **approval, **approved_details.get(point_id, {})}
                      for point_id, approval in approvals.items()],
    }


@app.get("/api/fin/point-approvals/saved")
async def saved_point_approvals(request: Request, project_id: str, site: str):
    """One project's approvals for an export, whichever project is open."""
    user = _require_user(request)
    fin = _own_fin(user)
    if not fin:
        raise HTTPException(status_code=409, detail="Sign in to FIN to include point approvals.")
    if not project_id or not notifications.SITE_RE.fullmatch(site):
        raise HTTPException(status_code=422, detail="The project has no FIN project name.")
    if not _manages_approvals(user, site):
        return {"can_manage": False}
    approvals = _notif_call(lambda store: _point_approvals(store, (fin.base_url, site, project_id)))
    return {"can_manage": True, "site": site, "project_id": project_id,
            "approvals": [{"id": point_id, **approval} for point_id, approval in approvals.items()]}


def _save_point_approvals(request: Request, point_ids: list[str], approval: Optional[dict]) -> None:
    user, scope, can_manage, scope_token = _point_approval_context(request)
    if not can_manage:
        raise HTTPException(status_code=403, detail="Point approvals require a FIN Superuser or EKO Site Administrator.")
    if request.headers.get("X-Eko-Control-Scope") != scope_token:
        raise HTTPException(status_code=409, detail="The FIN connection changed. Reload point approvals.")
    if any(not POINT_ID_RE.fullmatch(point_id) or _ref_project("@" + point_id) != scope[1] for point_id in point_ids):
        raise HTTPException(status_code=400, detail="Choose FIN points from the open project.")
    changes: dict[str, Optional[dict]] = dict.fromkeys(point_ids)
    if approval is not None:
        found = {}
        for eq in _point_approval_equipment():
            for point in eq.get("points") or []:
                point_id = point.get("id")
                if point_id in changes:
                    found.setdefault(point_id, (eq, point))
        for point_id in changes:
            if point_id not in found:
                raise HTTPException(status_code=404, detail="A selected point is no longer in the live equipment list.")
            eq, point = found[point_id]
            if not _eligible_control_point(eq, point):
                raise HTTPException(status_code=422, detail=f"{eq['name']} · {point['navName']} is unavailable under the saved control policy.")
            changes[point_id] = {**approval, **_control_point_details(eq, point)}
    _notif_call(lambda store: store.save_point_control_approvals(
        scope, user["user_id"], changes, _default_point_approvals(scope)))


@app.put("/api/fin/point-approvals", status_code=204)
async def approve_point(req: PointApprovalRequest, request: Request):
    if req.point_id is not None and req.point_ids is not None:
        raise HTTPException(status_code=422, detail="Send either one FIN point or a list of FIN points.")
    point_ids = req.point_ids if req.point_ids is not None else [req.point_id] if req.point_id else []
    if not point_ids:
        raise HTTPException(status_code=422, detail="Select at least one FIN point.")
    if not req.roles or len(req.roles) > len(CONTROL_APPROVAL_ROLES):
        raise HTTPException(status_code=422, detail="Select at least one role for control access.")
    roles = [role for role in CONTROL_APPROVAL_ROLES if role in req.roles]
    async with _fin_lock():
        _save_point_approvals(request, point_ids, {"risk": req.risk, "roles": roles})
    return Response(status_code=204)


@app.delete("/api/fin/point-approvals", status_code=204)
async def revoke_point_approval(point_id: str, request: Request):
    async with _fin_lock():
        _save_point_approvals(request, [point_id], None)
    return Response(status_code=204)


def _write_landed(record: dict, control: dict, literal: Optional[str], action: str) -> bool:
    """Whether FIN's record shows the request: the value reported back, or the manual level cleared."""
    held = number_of(record.get("writeLevel")) == control["level"]
    if action == "auto":
        return not held
    if control["role"] == "status":
        return held and bool_state(record.get("curVal")) == (literal == "T")
    if control["role"] == "choice":
        wanted = str(literal or "").strip()
        if len(wanted) >= 2 and wanted[0] == wanted[-1] == '"':
            wanted = wanted[1:-1]
        current = record.get("curVal")
        return held and isinstance(current, str) and current.strip().lower() == wanted.lower()
    current, wanted = number_of(record.get("curVal")), number_of(literal)
    return held and current is not None and wanted is not None and abs(current - wanted) < 1e-6


async def _read_back(point_id: str, control: dict, literal: Optional[str], action: str) -> tuple[dict, bool]:
    """FIN applies a write at once; the equipment reports it after its next poll, so re-read a few times."""
    record: dict = {}
    for attempt in range(6):
        record = await client.read_point(point_id) or record
        if record and _write_landed(record, control, literal, action):
            return record, True
        if attempt < 5:
            await asyncio.sleep(1)
    return record, False


@app.post("/api/fin/point-write")
async def write_point(req: PointWriteRequest, request: Request):
    """Change a setpoint or status the point_control policy allows, then read it back from FIN."""
    async with _fin_lock():
        user = _require_user(request)
        if PROJECT_CHECK.get("validated") is not True or user["site"] != client.project_name:
            raise HTTPException(status_code=409, detail="Sign in again for this project before changing a point.")
        if ACTIVE_PROJECT_ID and unquote(request.headers.get(PROJECT_HEADER, "")) != ACTIVE_PROJECT_ID:
            raise HTTPException(status_code=409, detail="The backend is serving a different project.")
        if not _own_fin(user):
            raise HTTPException(status_code=403, detail="Your FIN sign-in has ended. Sign in again to control equipment.")
        return await _write_scoped_point(req, user)


async def _write_scoped_point(req: PointWriteRequest, user: dict):
    point_id = req.point_id.lstrip("@")
    if not POINT_ID_RE.match(point_id):
        raise HTTPException(status_code=400, detail="Invalid point id")
    if req.action not in ("set", "auto"):
        raise HTTPException(status_code=400, detail="action is set or auto")
    if _ref_project("@" + point_id) != client.project_name:
        raise HTTPException(status_code=403, detail="The point does not belong to this project.")
    eq, point = _controlled_point(point_id)
    if not _eligible_control_point(eq, point) or point_id not in _point_control_rights(user):
        raise HTTPException(status_code=403, detail="This point is not approved for this operator.")
    policy = CONFIG.get("point_control") or {}
    control = control_for(point, equipment_class(str(eq.get("name") or ""), eq.get("tags") or [], policy), policy)
    if not control:
        raise HTTPException(status_code=403, detail=f"{point.get('navName')} on {eq.get('name')} cannot be changed from the dashboard.")
    try:
        literal = encode_value(control, req.value) if req.action == "set" else None
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))

    fin = _own_fin(user)
    ok, error = await fin.write_point(point_id, control["level"], literal, f"EKO Digital Twin ({fin.username})")
    print(f"[FIN] point write {eq.get('name')} {point.get('navName')} {req.action} {literal or ''}: {'sent' if ok else error}")
    if not ok:
        raise HTTPException(status_code=502, detail=error)

    record, confirmed = await _read_back(point_id, control, literal, req.action)
    cur = record.get("curVal")
    shown, _ = display_cur_val(cur, str(point.get("navName") or "").lower(), str(point.get("unit") or "")) if cur is not None else ("—", "Null")
    state = bool_state(cur)
    point.update({
        "currentValue": shown,
        "bool": state,
        "text": bool_text(point, state),
        "writeLevel": record.get("writeLevel"),
        "control": {**control, "manual": number_of(record.get("writeLevel")) == control["level"]},
    })
    return {
        "pointId": point_id,
        "confirmed": confirmed,
        "currentValue": point["currentValue"],
        "text": point["text"],
        "bool": state,
        "control": point["control"],
    }


async def _user_read(path: str) -> str:
    """A FIN read for one user's request (an expression or point they chose). FIN refusing it (401/403: not allowed for
    the shared account) answers that request with 403; unlike the polling reads it never marks the shared FIN session ended."""
    status, text = await client.fetch_probe(path)
    if status is None or text is None:
        raise HTTPException(status_code=502, detail="FIN request failed")
    if status in (401, 403):
        raise HTTPException(status_code=403, detail="FIN refused this request")
    if status != 200:
        raise HTTPException(status_code=502, detail="FIN request failed")
    return text


def _require_user(request: Request) -> dict:
    """The backend is signed in to FIN AND this browser has its own user session (cookie). The backend being
    connected for somebody else is not enough: live data, configuration and the FIN passthrough are for signed-in users."""
    _require_client()
    user, _why = _session_of(request)
    if user is None:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user


@app.get("/api/fin/his-points")
async def get_his_points(request: Request):
    """Catalogue of historized points for the History Charts picker."""
    _require_user(request)
    out = []
    for row in client.last_point_rows or []:
        if row.get("his") is not True:
            continue
        pid = safe_get(row.get("id"), "val")
        if not pid:
            continue
        out.append({
            "id": str(pid).lstrip("@"),
            "dis": safe_get(row.get("id"), "dis") or str(row.get("navName") or ""),
            "navName": str(row.get("navName") or ""),
            "equip": safe_get(row.get("equipRef"), "dis") or "",
            "unit": row.get("unit") or "",
        })
    out.sort(key=lambda p: (p["equip"], p["dis"]))
    return {"timestamp": datetime.now().isoformat(), "points": out}


@app.get("/api/fin/point-history")
async def get_point_history(request: Request, id: str, days: int = 7):
    """hisRead one point and return the same nested shape as power_history."""
    _require_user(request)
    pid = id.lstrip("@")
    if not POINT_ID_RE.match(pid):
        raise HTTPException(status_code=400, detail="Invalid point id")
    days = max(1, min(int(days), 365))
    start = (datetime.now() - timedelta(days=days)).strftime("%Y-%m-%d")
    expr = f"hisRead(@{pid},{start}..today(),{{-limit}})"
    text = await _user_read(f"/api/{client.project_name}/eval?expr={quote(expr, safe='')}")
    parsed = parse_custom_response(text)
    return {
        "id": pid,
        "days": days,
        "unit": parsed.get("unit", ""),
        "curVal": parsed.get("curVal"),
        "samples": len(parsed.get("rows") or []),
        "history": aggregate_and_restructure(parsed.get("rows") or []),
    }


@app.get("/api/fin/alarm-history")
async def get_alarm_history(request: Request, response: Response, days: int = 30):
    """Alarm counts by day and severity. Empty when FIN retains no history.

    Defaults to 30 days: at Marsa a 7-day window catches 4 of 343 retained
    alarms and hides the 6 July cooling-valve event (196 alarms) entirely.
    """
    _require_user(request)
    _stamp(response)
    days = max(1, min(int(days), 90))
    start = (datetime.now() - timedelta(days=days)).strftime("%Y-%m-%d")
    expr = f"readAll(equip or point).alarms({start}..today())"
    text = await client.fetch_api(
        f"/api/{client.project_name}/eval?expr={quote(expr, safe='')}", is_text=True
    )
    if text is None:
        raise HTTPException(status_code=502, detail="FIN request failed")

    bands = CONFIG.get("severity_bands", {})
    by_day: dict[str, dict] = {}
    last24 = [0] * 24
    try:
        from zoneinfo import ZoneInfo
        now = datetime.now(ZoneInfo("Asia/Dubai")).replace(tzinfo=None)
    except Exception:
        now = datetime.utcnow() + timedelta(hours=4)

    for row in parse_zinc_csv(text):
        if row.get("alarm") is not True:
            continue
        occurred = row.get("occurred") or row.get("created") or ""
        stamp = str(occurred)[:10]
        if stamp:
            priority = row.get("priority") if isinstance(row.get("priority"), (int, float)) else None
            day = by_day.setdefault(stamp, {"critical": 0, "warning": 0, "info": 0})
            day[severity_for(priority, bands)] += 1
        match = re.search(r"(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})", str(occurred))
        if match:
            try:
                when = datetime.strptime(
                    f"{match.group(1)} {match.group(2)}:{match.group(3)}:{match.group(4)}",
                    "%Y-%m-%d %H:%M:%S",
                )
                age_h = (now - when).total_seconds() / 3600.0
                if 0 <= age_h < 24:
                    last24[23 - int(age_h)] += 1
            except ValueError:
                pass

    return {
        "days": days,
        "retained": bool(by_day),
        "byDay": [{"date": d, **counts} for d, counts in sorted(by_day.items())],
        "last24": last24,
    }


@app.get("/api/fin/building-info")
async def get_building_info(request: Request):
    """Get full building data with history."""
    _require_user(request)
    return cached_building_data or {}


@app.post("/api/fin/watch")
async def fin_watch(req: WatchRequest, request: Request):
    """The dashboard is open. Refresh its hold so work orders and the other FIN reads keep running."""
    user = _require_user(request)
    wid = (req.id or "").strip() or secrets.token_hex(16)
    watchers[wid] = time.monotonic()
    _ensure_polling()
    await _keep_sign_in(user)
    return {"id": wid, "polling": _polling_alive()}


@app.post("/api/fin/unwatch")
async def fin_unwatch(req: WatchRequest, request: Request):
    """The dashboard closed. Stop the shared FIN reads once no dashboard is still open."""
    _require_user(request)
    wid = (req.id or "").strip()
    if wid:
        watchers.pop(wid, None)
    # Not cancelled: a reload's next watch keeps the read in progress, and without one the loops end after it
    return {"polling": _polling_alive()}


@app.post("/api/fin/logout")
async def logout(request: Request, response: Response):
    """End this browser's user session. The shared FIN session closes only when no other user is
    still signed in. The server process stays up so the operator can sign in again."""
    token = request.cookies.get(SESSION_COOKIE)
    response.delete_cookie(SESSION_COOKIE, path="/")
    return await sign_out(_token_key(token) if token else "")


async def sign_out(key: str) -> dict:
    global client, PROJECT_CHECK, STANDARD_VERIFIED, POLL_OWNER, APPLIED_SWITCH
    _end_session(key)
    async with _fin_lock():   # not while a sign-in or a project switch is part way through changing the shared connection
        _drop_expired()
        if SESSIONS:
            return {"status": "signed_out", "fin": "connected for other users"}
        POLL_OWNER = None
        STANDARD_VERIFIED = None
        APPLIED_SWITCH = None
        watchers.clear()
        _cancel_polling()
        # Drop the reference before the await so a second sign-out does not close the same client twice.
        current = client
        client = None
        PROJECT_CHECK = {"validated": None, "problem": None, "source": None}
        if current:
            try:
                await current.close()
            except Exception:
                pass
        return {"status": "disconnected"}


def _documents_project(request: Request) -> str:
    """The FIN project whose manuals this request may list: the one the backend serves, that FIN validated, and that THIS browser's session
    signed in for. Same session and project checks as the notification and chat routes; nothing the request states is read."""
    user = _require_user(request)
    site = client.project_name or ""
    if not site or PROJECT_CHECK.get("validated") is not True:
        raise HTTPException(status_code=409, detail="The open project is not validated on FIN.")
    if user.get("site") != site:
        raise HTTPException(status_code=409, detail="You signed in for another project. Sign in again for this one.")
    return site


@app.get("/api/fin/documents")
async def get_documents(request: Request, response: Response):
    """O&M and warranty manuals of the signed-in user's own project. Each link stays on this server."""
    project = _documents_project(request)
    _stamp(response)
    return load_documents(project)


@app.get("/api/fin/file")
async def get_fin_file(request: Request, ref: str, download: int = 0):
    """Stream a catalog PDF through the FIN session that is already signed in."""
    _require_user(request)
    if not re.fullmatch(r"@p:[A-Za-z0-9_]+:r:[0-9a-fA-F-]+", ref or ""):
        raise HTTPException(status_code=404, detail="Unknown document")
    doc = _catalog_doc(ref) if _ref_project(ref) == client.project_name else None
    if not doc:
        raise HTTPException(status_code=404, detail="Unknown document")
    url = _fin_rec_file_url(client.base_url, client.project_name, ref)
    headers = {"Accept": "application/pdf,*/*"}
    auth = (client.auth_headers or {}).get("Authorization")
    if auth:
        headers["Authorization"] = auth
    req = client.client.build_request("GET", url, headers=headers)
    resp = await client.client.send(req, stream=True)
    if resp.status_code in (401, 403):
        await resp.aclose()
        client.is_authenticated = False
        raise HTTPException(status_code=401, detail="Your session ended. Sign in again.")
    ctype = (resp.headers.get("content-type") or "").lower()
    if resp.status_code != 200 or "html" in ctype or ctype.startswith("text/") or "json" in ctype:
        await resp.aclose()
        raise HTTPException(status_code=502, detail="The document could not be opened.")

    async def body():
        try:
            async for chunk in resp.aiter_bytes(65536):
                yield chunk
        finally:
            await resp.aclose()

    filename = _pdf_filename(str(doc.get("name") or "document"))
    disposition = "attachment" if download else "inline"
    return StreamingResponse(
        body(),
        media_type="application/pdf",
        headers={"Content-Disposition": f'{disposition}; filename="{filename}"'},
    )


@app.get("/api/fin/config")
async def get_config():
    """Get the current config (without sensitive data)."""
    return {
        "project_id": ACTIVE_PROJECT_ID,
        "project_name": PROJECT_NAME,
        "server_url": FIN_SERVER_URL,
        "display_name": _display_name(),
    }


# ─── Session ─────────────────────────────────────────────────────────────────
# Vendor-neutral aliases used by the bundled sign-in page. The /api/fin/* routes
# above are kept for the studio app, which already calls them.


@app.get("/api/auth/status")
async def auth_status():
    """Session state for the sign-in page. Returns no credentials or point data."""
    return {
        "authenticated": client.is_authenticated if client else False,
        "project": PROJECT_NAME,
        "server_url": FIN_SERVER_URL,
        "display_name": _display_name(),
    }


@app.post("/api/auth/login")
async def auth_login(req: LoginRequest, request: Request, response: Response):
    return await login(req, request, response)


@app.post("/api/auth/logout")
async def auth_logout(request: Request, response: Response):
    return await logout(request, response)


@app.get("/api/auth/me")
@app.get("/api/fin/me")
async def me(request: Request):
    """Who this browser is signed in as: from the session cookie only. The role is the site's own
    mapping (eko_role_mapping), None when nobody has mapped one; never one the browser names."""
    found, why = _session_of(request)
    if found is None:
        raise NotificationApiError(401, why, "Sign in to see who you are signed in as.")
    role = _notif_call(lambda s: s.role_of(found["site"], found["user_id"])) if found["site"] else None
    return {"user_id": found["user_id"], "site": found["site"], "role": role,
            "expires_at": notifications.utc_iso(datetime.fromtimestamp(found["expires_at"], timezone.utc))}


# ─── Static Viewer App ────────────────────────────────────────────────────────

STATIC_DIR = os.path.join(BACKEND_DIR, "static")
MODELS_DIR = os.path.join(PROJECT_DIR, "models")
TEXTURES_DIR = os.path.join(PROJECT_DIR, "textures")
MAP_ASSETS_DIR = os.path.join(PROJECT_DIR, "mapassets")
PROJECT_JSON = os.path.join(PROJECT_DIR, "project.json")
LOGIN_HTML = os.path.join(BACKEND_DIR, "login.html")


@app.get("/login")
async def serve_login():
    """Serve the sign-in page. Never cached, so an updated page takes effect on reload."""
    if os.path.exists(LOGIN_HTML):
        return FileResponse(
            LOGIN_HTML,
            media_type="text/html",
            headers={"Cache-Control": "no-store, must-revalidate"},
        )
    raise HTTPException(status_code=404, detail="login.html not found")


@app.get("/project.json")
async def serve_project_json(request: Request):
    """Serve the project.json for the standalone viewer.

    Deliberately ungated: the viewer starts streaming models while the operator
    is still on the sign-in overlay. Live FIN data stays behind the session.
    """
    if not os.path.exists(PROJECT_JSON):
        raise HTTPException(status_code=404, detail="project.json not found")
    stat = os.stat(PROJECT_JSON)
    etag = f'"{stat.st_mtime_ns:x}-{stat.st_size:x}"'
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers={"ETag": etag})
    return FileResponse(
        PROJECT_JSON,
        media_type="application/json",
        headers={"ETag": etag, "Cache-Control": "private, no-cache"},
    )


@app.get("/thumbnail.webp")
async def serve_thumbnail():
    """Serve the project thumbnail."""
    thumb = os.path.join(PROJECT_DIR, "thumbnail.webp")
    if os.path.exists(thumb):
        return FileResponse(thumb, media_type="image/webp")
    raise HTTPException(status_code=404, detail="thumbnail not found")


def _resolve_within(base: str, filename: str) -> str:
    """Resolve filename under base, refusing anything that escapes it.

    Comparing the joined string against the base is not enough: on Windows
    join(base, "..\\x") still starts with base while resolving outside it.
    """
    root = os.path.realpath(base)
    target = os.path.realpath(os.path.join(root, filename))
    try:
        inside = os.path.commonpath([root, target]) == root
    except ValueError:  # different drive
        inside = False
    if not inside:
        raise HTTPException(status_code=403, detail="Forbidden")
    return target


@app.get("/textures/{filename:path}")
async def serve_texture(filename: str):
    """Serve a material texture. Names are content hashes, so these never change."""
    texture_path = _resolve_within(TEXTURES_DIR, filename)
    if not os.path.exists(texture_path):
        raise HTTPException(status_code=404, detail=f"Texture {filename} not found")
    media, _ = mimetypes.guess_type(texture_path)
    return FileResponse(
        texture_path,
        media_type=media or "application/octet-stream",
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )


@app.get("/mapassets/{filename:path}")
async def serve_map_asset(filename: str):
    """Serve a map render. Names are content hashes, so these never change."""
    asset_path = _resolve_within(MAP_ASSETS_DIR, filename)
    if not os.path.exists(asset_path):
        raise HTTPException(status_code=404, detail=f"Map asset {filename} not found")
    media, _ = mimetypes.guess_type(asset_path)
    return FileResponse(
        asset_path,
        media_type=media or "application/octet-stream",
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )


@app.get("/map/regions/{filename:path}")
async def serve_builtin_map_region(filename: str):
    """Serve bundled satellite renders that ship with the exported viewer."""
    regions_dir = os.path.join(STATIC_DIR, "map", "regions")
    asset_path = _resolve_within(regions_dir, filename)
    if not os.path.exists(asset_path):
        raise HTTPException(status_code=404, detail=f"Map region {filename} not found")
    media, _ = mimetypes.guess_type(asset_path)
    return FileResponse(
        asset_path,
        media_type=media or "image/webp",
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )


@app.get("/models/{filename:path}")
async def serve_model(filename: str, request: Request):
    """Serve model files (.frag / .glb); ungated so they load during sign-in."""
    model_path = _resolve_within(MODELS_DIR, filename)
    if not os.path.exists(model_path):
        raise HTTPException(status_code=404, detail=f"Model {filename} not found")
    stat = os.stat(model_path)
    etag = f'"{stat.st_mtime_ns:x}-{stat.st_size:x}"'
    # A matched ETag turns a 100+ MB transfer into a 304 on every revisit
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers={"ETag": etag})
    media = "model/gltf-binary" if model_path.endswith(".glb") else "application/octet-stream"
    return FileResponse(
        model_path,
        media_type=media,
        headers={"ETag": etag, "Cache-Control": "private, no-cache"},
    )


@app.get("/__eko/instance")
async def eko_instance():
    """Which install this server belongs to (a hash of its backend folder, nothing else): the installed launcher checks it before opening the browser on this port."""
    from local_ai.desktop import instance_id
    return {"app": "eko-dt", "instance": instance_id()}


@app.get("/")
@app.get("/viewer.html")
async def serve_viewer():
    """Serve the viewer SPA; it shows its own sign-in overlay until a session exists."""
    viewer_path = os.path.join(STATIC_DIR, "viewer.html")
    if os.path.exists(viewer_path):
        return FileResponse(
            viewer_path,
            media_type="text/html",
            headers={"Cache-Control": "no-store, must-revalidate"},
        )
    return {"error": "Viewer not found. Make sure static/ folder is present."}


# ─── Eko-Chat document index ─────────────────────────────────────────────────
# The project's O&M and warranty PDFs (the catalogue above) read once through the signed-in FIN session, their text split into page-bound passages
# (eko_chat_docs), and kept per FIN project in memory. The extracted pages are also cached on disk (backend/doc_cache/<project>/) so a restart does not
# download the manuals again. An index is built lazily by the first document question, in the background, and only from records of THAT project
# (_ref_project): another project's documents are never fetched, indexed or retrievable.
DOC_INDEX: dict = {}              # FIN project -> {"project", "built_at", "signature", "docs", "families", "chunks"}
DOC_BUILD: dict = {}              # FIN project -> the running build task
DOC_FAILED: dict = {}             # FIN project -> time.monotonic() of the last build that read nothing (retried after DOC_RETRY_S)
DOC_RETRY_S = 60
DOC_CACHE_DAYS = 7
MAX_PDF_BYTES = 40 * 1024 * 1024


def _doc_records(project: str) -> list:
    """[(family, kind, record)] of this project's catalogue: only records whose FIN ref belongs to `project`."""
    out = []
    for fam in _stored_document_families():
        if not isinstance(fam, dict):
            continue
        for kind in ("om", "warranty"):
            doc = fam.get(kind)
            if isinstance(doc, dict) and doc.get("ref") and _ref_project(str(doc["ref"])) == project:
                out.append((fam, kind, doc))
    return out


def _doc_signature(project: str) -> str:
    return hashlib.sha1("|".join(sorted(str(d["ref"]) for _, _, d in _doc_records(project))).encode()).hexdigest()[:12]


def _doc_cache_file(project: str, ref: str) -> str:
    safe = re.sub(r"[^A-Za-z0-9_-]+", "_", project)
    return os.path.join(os.path.dirname(os.path.abspath(__file__)), "doc_cache", safe, hashlib.sha1(ref.encode()).hexdigest()[:20] + ".json")


def _doc_cache_get(project: str, ref: str) -> Optional[list]:
    try:
        with open(_doc_cache_file(project, ref), "r", encoding="utf-8") as handle:
            saved = json.load(handle)
        fresh = time.time() - float(saved["saved"]) < DOC_CACHE_DAYS * 86400
        return saved["pages"] if fresh and saved.get("ref") == ref and isinstance(saved.get("pages"), list) else None
    except (OSError, ValueError, KeyError, TypeError):
        return None


def _doc_cache_put(project: str, ref: str, pages: list) -> None:
    path = _doc_cache_file(project, ref)
    with suppress(OSError):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as handle:
            json.dump({"ref": ref, "saved": time.time(), "pages": pages}, handle)


async def _fetch_fin_pdf(ref: str) -> bytes:
    """One catalogue PDF through the signed-in FIN session (the same request get_fin_file streams), whole, up to MAX_PDF_BYTES."""
    if not client or _ref_project(ref) != client.project_name:      # the open project changed under a build: never fetch another project's record
        raise eko_chat_docs.DocError("The open project changed while the document was being read.")
    url = _fin_rec_file_url(client.base_url, client.project_name, ref)
    headers = {"Accept": "application/pdf,*/*"}
    auth = (client.auth_headers or {}).get("Authorization")
    if auth:
        headers["Authorization"] = auth
    resp = await client.client.send(client.client.build_request("GET", url, headers=headers), stream=True)
    try:
        ctype = (resp.headers.get("content-type") or "").lower()
        if resp.status_code != 200 or "html" in ctype or ctype.startswith("text/") or "json" in ctype:
            raise eko_chat_docs.DocError("The document could not be opened.")
        data = bytearray()
        async for chunk in resp.aiter_bytes(65536):
            data += chunk
            if len(data) > MAX_PDF_BYTES:
                raise eko_chat_docs.DocError("The PDF is larger than the limit for reading documents.")
        return bytes(data)
    finally:
        await resp.aclose()


async def build_doc_index(project: str) -> Optional[dict]:
    """Read, split and index this project's catalogue. A document that cannot be read is listed with its reason and left out; the rest are indexed."""
    docs, chunks, families, seen = [], [], [], set()
    for fam, kind, rec in _doc_records(project):
        ref = str(rec["ref"])
        entry = {"ref": ref, "name": str(rec.get("name") or ref), "kind": kind, "family": str(fam.get("id") or ""), "url": _viewer_file_url(ref)}
        pages = _doc_cache_get(project, ref)
        if pages is None:
            try:
                pages = await asyncio.to_thread(eko_chat_docs.extract_pages, await _fetch_fin_pdf(ref))
                _doc_cache_put(project, ref, pages)
            except eko_chat_docs.DocError as exc:
                entry.update(status="failed", reason=str(exc))
            except Exception:                    # a link failure, a closed session: this document is left out for now, and says so
                entry.update(status="failed", reason="The building server could not be reached for this document.")
        if pages:
            entry.update(status="ok", pages=len(pages))
            chunks += eko_chat_docs.chunk_pages(pages, entry)
        docs.append(entry)
        if fam.get("id") not in seen:
            seen.add(fam.get("id"))
            families.append({k: fam.get(k) for k in ("id", "tags", "codes", "types", "names", "label")})
    if not any(d["status"] == "ok" for d in docs):
        return None
    index = {"project": project, "built_at": datetime.now().isoformat(timespec="seconds"), "signature": _doc_signature(project),
             "docs": docs, "families": families, "chunks": chunks}
    DOC_INDEX[project] = index
    return index


async def _doc_build_task(project: str) -> None:
    try:
        if await build_doc_index(project) is None:
            DOC_FAILED[project] = time.monotonic()
    except Exception:
        DOC_FAILED[project] = time.monotonic()
    finally:
        DOC_BUILD.pop(project, None)


def _chat_documents() -> dict:
    """What Eko-Chat's document search may read: {"state": "ready" | "building" | "empty" | "failed", "index"}, for the open project only. The first call
    for a project starts its index in the background; it never waits for it."""
    project = PROJECT_NAME
    if not _doc_records(project):
        return {"state": "empty"}
    index = DOC_INDEX.get(project)
    if index and index.get("signature") == _doc_signature(project):
        return {"state": "ready", "index": index}
    if project in DOC_BUILD:
        return {"state": "building"}
    if time.monotonic() - DOC_FAILED.get(project, -1e9) < DOC_RETRY_S:
        return {"state": "failed"}
    try:
        DOC_BUILD[project] = asyncio.get_running_loop().create_task(_doc_build_task(project))
    except RuntimeError:                         # no running loop (a tool run outside a request): nothing to start
        return {"state": "failed"}
    return {"state": "building"}


# ─── Eko-Chat ────────────────────────────────────────────────────────────────
# Read-only tools over the caches above; registered before the static mount so it is reachable.

def _chat_view() -> eko_chat.DataView:
    """What the chat tools may read, taken from the current globals (never the FIN client itself)."""
    return eko_chat.DataView(
        authenticated=bool(client and client.is_authenticated),
        project_id=ACTIVE_PROJECT_ID,
        project_name=PROJECT_NAME,
        power=cached_power_data,
        equipment=cached_equip_data,
        alarms=cached_alarm_data,
        facility=cached_facility,
        fdd=cached_fdd_summary,
        sensor_avg=cached_sensor_avg,
        notifications=_chat_notifications,
        alarm_records=_chat_alarm_records,
        power_history=cached_power_history,
        power_history_at=cached_power_history_at,
        power_boards=CONFIG.get("power_boards") or [],
        documents=_chat_documents,
        timezone=CONFIG.get("timezone") if isinstance(CONFIG.get("timezone"), str) else None,
        mapped=_chat_mapped(),
    )


def _chat_mapped() -> dict:
    """The Data Mapping NAMES the open project has, for Eko-Chat's capability report: key names and yes/no, never a point ID or an expression."""
    def keys(block: str) -> list:
        value = CONFIG.get(block)
        return sorted(k for k in value if isinstance(k, str) and not k.startswith("_")) if isinstance(value, dict) else []
    bands = CONFIG.get("severity_bands") if isinstance(CONFIG.get("severity_bands"), dict) else {}
    number = lambda v: isinstance(v, (int, float)) and not isinstance(v, bool)   # noqa: E731
    return {"finLivePoints": keys("live_point_ids"), "finEndpoints": keys("power_endpoints"),
            "finEquipmentClasses": bool(keys("equipment_classes")), "finMeterProfile": bool(keys("meter_profile")),
            "equipmentTypes": bool((CONFIG.get("equipment_classes") or {}).get("type_priority")),
            "finSeverityBands": number(bands.get("critical")) or number(bands.get("warning"))}


def _chat_alarm_records() -> list:
    """The newest alarm records, open or cleared, of the last FIN alarm read, graded by the configured bands. It is what that
    read returned (the same grid the open-alarm list is made from), not an archive."""
    bands = CONFIG.get("severity_bands", {})
    out = []
    for row in (client.last_alarm_rows if client else None) or []:
        if not row or row.get("alarm") is not True:
            continue
        source = row.get("sourceRef")
        priority = row.get("priority") if isinstance(row.get("priority"), (int, float)) else None
        out.append({"source": safe_get(source, "dis") or safe_get(source, "val") or "", "source_id": _alarm_source(row) or None,
                    "message": clip_decimals(str(row.get("message") or "")), "priority": priority,
                    "severity": severity_for(priority, bands), "occurred": row.get("occurred") or row.get("created"),
                    "state": row.get("state"), "open": alarm_is_open(row)})
    out.sort(key=lambda a: str(a.get("occurred") or ""), reverse=True)
    return out[:eko_chat.ALARM_RECORDS_CAP]


def _chat_notifications(user: str, site: str, **filters) -> dict:
    """The signed-in user's notifications on their project for the chat tool; read-only, same store as the bell."""
    s = notifications.store()
    page = s.list_notifications(user, site, **{k: v for k, v in filters.items() if v is not None})
    return {"items": page["items"], "more": page["next_cursor"] is not None, "unread": s.unread_count(user, site)}


def _chat_guard(request: Request) -> tuple[str, str]:
    """Who may use Eko-Chat: the signed-in user of the open project, nobody else. The same checks as every notification
    route (the FIN connection, this browser's own session cookie, the X-Eko-Project header against the project the backend
    serves, and the project the session signed in for), re-raised in the {"error", "message"} shape the chat client reads.
    Nothing a request says about who it is or which site it wants is trusted: the user and site come from the session.
    Any project that passes those checks may use chat; it reads that project's own caches and mappings (_chat_view). An
    operator can still narrow chat to some projects with chat.allowed_projects (FIN project names). Absent means no
    narrowing; present it must be a list that names the project, so a list that is empty or not a list admits no one."""
    try:
        user, site = _notification_scope(request)
    except NotificationApiError as exc:
        code = "fin_not_connected" if exc.code == "unauthenticated" else exc.code
        raise HTTPException(status_code=exc.status, detail={"error": code, "message": exc.message})
    allowed = (CONFIG.get("chat") or {}).get("allowed_projects")
    if allowed is not None and not (isinstance(allowed, list) and site in allowed):
        raise HTTPException(status_code=403, detail={"error": "project_not_supported",
                                                     "message": "Eko-Chat is not available for this project yet."})
    return user, site


app.include_router(eko_chat.build_router(_chat_view, lambda: CONFIG.get("chat") or {}, _chat_guard))


if os.path.exists(STATIC_DIR):
    app.mount("/", StaticFiles(directory=STATIC_DIR, html=True), name="static")
