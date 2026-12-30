"""
FIN Framework SCRAM-SHA-256 Client & Zinc Parser
Reusable, project-agnostic connector client.
All project-specific values are loaded from config.json.
"""

import asyncio
import base64
import copy
import hashlib
import hmac
import json
import math
import re
import secrets
import threading
import time
from datetime import datetime
from typing import Any, Optional
from urllib.parse import urlsplit

import httpx


# ─── Zinc Parsing Utilities ─────────────────────────────────────────────────

def decode_zinc_unicode(text: str) -> str:
    """Decode FIN Zinc uXXXX unicode escapes, and read \\$ as $ so a GlobalId stays intact."""
    if not text:
        return text
    text = text.replace("\\$", "$")
    return re.sub(r'u([0-9a-fA-F]{4})', lambda m: chr(int(m.group(1), 16)), text)


def safe_get(obj: Any, key: str, default: Any = None) -> Any:
    """Safely call .get() on something that might be a boolean or None."""
    if isinstance(obj, dict):
        return obj.get(key, default)
    return default


def collapse_metadata_blocks(text: str) -> str:
    """Replace each << ... >> metadata block with a single quoted placeholder.

    A nested << emits its own placeholder, and an unterminated one drops the rest
    of the text.
    """
    if "<<" not in text:
        return text

    out: list[str] = []
    depth = 0
    i = 0
    n = len(text)
    while i < n:
        open_at = text.find("<<", i)
        if depth == 0:
            if open_at == -1:
                out.append(text[i:])
                break
            out.append(text[i:open_at])
            out.append('"[METADATA_BLOCK]"')
            depth += 1
            i = open_at + 2
            continue
        close_at = text.find(">>", i)
        if open_at == -1 and close_at == -1:
            break
        if close_at == -1 or (open_at != -1 and open_at < close_at):
            out.append('"[METADATA_BLOCK]"')
            depth += 1
            i = open_at + 2
        else:
            depth -= 1
            i = close_at + 2
    return "".join(out)


def zinc_grid_ok(text: str) -> bool:
    """A non-error Zinc grid. An empty or failed read parses to no rows and must not count as a real answer."""
    first = (text or "").lstrip("\ufeff").lstrip().split("\n", 1)[0]
    return first.startswith("ver:") and not re.search(r"\berr\b", first)


def parse_zinc_csv(text: str, required_columns: tuple[str, ...] = ()) -> list[dict]:
    """Parse Zinc/CSV formatted response from FIN server into list of dicts."""
    if not text:
        return []

    lines = collapse_metadata_blocks(text).strip().split('\n')

    # Find header line
    header_idx = -1
    for i, line in enumerate(lines):
        if required_columns:
            is_header = set(required_columns).issubset(column.strip() for column in line.split(','))
        else:
            is_header = line.startswith('id,') or (',' in line and ('navName' in line or 'message' in line))
        if is_header:
            header_idx = i
            break
    if header_idx == -1:
        return []

    headers = [h.strip() for h in lines[header_idx].split(',')]
    rows = []

    for i in range(header_idx + 1, len(lines)):
        line = lines[i].strip()
        if not line:
            continue

        # Robust CSV split respecting quotes
        parts: list[str] = []
        in_quote = False
        current_part: list[str] = []
        last_char = ''
        for char in line:
            if char == '"' and last_char != '\\':
                in_quote = not in_quote
            elif char == ',' and not in_quote:
                parts.append("".join(current_part).strip())
                current_part = []
                last_char = char
                continue
            current_part.append(char)
            last_char = char
        parts.append("".join(current_part).strip())

        row: dict[str, Any] = {}
        for h_idx, header in enumerate(headers):
            if h_idx < len(parts):
                val = parts[h_idx]
                if val.startswith('@'):
                    val_parts = val.split(' ', 1)
                    ref_id = val_parts[0]
                    dis = decode_zinc_unicode(val_parts[1].strip('"')) if len(val_parts) > 1 else ""
                    row[header] = {"val": ref_id, "dis": dis}
                elif val.startswith('"') and val.endswith('"'):
                    row[header] = decode_zinc_unicode(val.strip('"'))
                elif re.match(r'\d{4}-\d{2}-\d{2}T', val):
                    row[header] = val
                elif val == 'M':
                    row[header] = True
                elif val in ('', 'N', 'NA'):
                    # Zinc null (N) and not-available (NA) are no value, not the text "N"/"NA"
                    row[header] = None
                else:
                    try:
                        row[header] = float(val)
                    except ValueError:
                        row[header] = decode_zinc_unicode(val)
        rows.append(row)

    return rows


def _cmms_id(value):
    """FIN equipId is the CMMS equipment number. Zinc stores it as a number."""
    if value is None or value == "":
        return ""
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    if isinstance(value, int):
        return str(value)
    text = str(value).strip().strip('"')
    if text.endswith(".0") and text[:-2].isdigit():
        return text[:-2]
    return text


def clip_decimals(text: str) -> str:
    """Cut a displayed number after two decimal places. 23.3128 stays 23.31."""
    return re.sub(r"(-?)(\d+)\.(\d{3,})", lambda m: f"{m.group(1)}{m.group(2)}.{m.group(3)[:2]}", text)


def trunc2(val: float) -> str:
    """Same cut for a real number, without rounding the third digit up."""
    return clip_decimals(f"{val:.12f}").rstrip("0").rstrip(".")


def display_cur_val(val: Any, nav_lower: str, unit: str) -> tuple[str, str]:
    """Turn a FIN curVal into a panel string. Bools use the quoted display, else On/Off."""
    if isinstance(val, dict):
        val = val.get("dis") or val.get("val")
    if val is None or val == "" or val == "N/A":
        return "—", "Null"
    if isinstance(val, bool):
        return ("On" if val else "Off"), "Bool"
    if isinstance(val, str):
        s = val.strip()
        m = re.match(r'^(T|F|true|false)\s*(?:"([^"]*)")?$', s, re.I)
        if m:
            shown = decode_zinc_unicode((m.group(2) or "").strip())
            if shown:
                return shown, "Bool"
            return ("On" if m.group(1)[0].upper() == "T" else "Off"), "Bool"
        cleaned = s.rstrip("°CcFf%")
        try:
            val = float(cleaned)
        except (ValueError, TypeError):
            return clip_decimals(s), "Str"
    if isinstance(val, (int, float)):
        is_fdd = nav_lower.startswith("fd") or "fdd" in nav_lower or nav_lower.startswith("rule")
        if not is_fdd and unit == "%":
            return f"{int(val)}%", "Number"
        shown = trunc2(float(val))
        if unit:
            shown = f"{shown}{unit}"
        return shown, "Number"
    return clip_decimals(str(val)), "Str"


def bool_state(val: Any) -> bool | None:
    """True/False for a FIN Bool curVal (T, F, or T "display"), else None."""
    if isinstance(val, bool):
        return val
    if isinstance(val, str):
        m = re.match(r'^(T|F|true|false)\b', val.strip(), re.I)
        if m:
            return m.group(1)[0].upper() == "T"
    return None


def bool_text(point: dict, state: bool | None) -> str | None:
    """FIN keeps a Bool's false/true text in enum ("NORMAL,FAULT")."""
    if state is None:
        return None
    enum = point.get("enum")
    if isinstance(enum, str):
        words = [w.strip() for w in enum.split(",")]
        if len(words) == 2 and words[int(state)]:
            return words[int(state)]
    return "true" if state else "false"


def alarm_is_open(row: dict) -> bool:
    """A FIN alarm stays on the list only while its active marker is set.

    A cleared record keeps the alarm marker and the message "Return to normal",
    with the active cell empty. A stale active marker with that message is the
    same case.
    """
    if not row or row.get("alarm") is not True or row.get("active") is not True:
        return False
    msg = str(row.get("message") or "").lower()
    return "return to normal" not in msg


def open_alarm_rows(rows: list) -> list[dict]:
    """One row per logical open alarm, for every view (alarm list, equipment counts, notifications).

    FIN can hold several open records for one condition (it issues a new record while the earlier
    one still carries its active marker), and the same record can come back in one grid. A
    condition cannot be active twice at once, so open records with the same source, message and
    dispatcher are one alarm. The earliest record is the occurrence: its id and time are kept, so
    acknowledgements and notifications keyed by that id survive later polls; the newest record's
    priority, detail and state win. A record with no source is merged only with its own id (else
    kept apart): without a source, equal messages may be different equipment.
    A cleared record is not open, so a reactivation is a new occurrence with its own id and time.
    """
    merged: dict = {}
    for n, row in enumerate(rows or []):
        if not alarm_is_open(row):
            continue
        src = str(safe_get(row.get("sourceRef"), "val") or "").lstrip("@")
        rec_id = safe_get(row.get("id"), "val")
        if src:
            msg = " ".join(str(row.get("message") or "").split()).lower()
            key = ("cond", src, msg, str(row.get("dispatcher") or "").strip().upper())
        else:
            key = ("id", rec_id) if rec_id else ("row", n)
        first = merged.get(key)
        if first is None:
            merged[key] = row
            continue
        when = lambda r: str(r.get("occurred") or r.get("created") or "")   # noqa: E731
        early, late = (first, row) if when(first) <= when(row) else (row, first)
        keep = dict(late)
        keep["id"] = early.get("id") or late.get("id")
        if early.get("occurred") is not None:
            keep["occurred"] = early.get("occurred")
        merged[key] = keep
    return list(merged.values())


def _split_zinc_csv(line: str) -> list[str]:
    parts: list[str] = []
    in_q = False
    cur: list[str] = []
    for ch in line:
        if ch == '"':
            in_q = not in_q
        elif ch == ',' and not in_q:
            parts.append(''.join(cur).strip())
            cur = []
            continue
        cur.append(ch)
    parts.append(''.join(cur).strip())
    return parts


# 16°C, 800ppm, 250Pa: a number FIN wrote with its unit. Not a fault sentence.
_MEAS = re.compile(
    r"-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?(?:[°%][A-Za-z0-9/%°³².]*|[A-Za-z][A-Za-z0-9/%°³².]*)?"
)


def _fold_label(text: str) -> str:
    return re.sub(r"[^a-z0-9]", "", str(text or "").lower())


def _alarm_detail_from_table(body: str, message: str = "") -> str:
    """The fault sentence for this alarm. A setpoint such as 16°C is a measurement."""
    sentences: list[tuple[str, str]] = []
    numbers: list[tuple[str, str]] = []
    for line in body.splitlines():
        line = line.strip()
        if not line or line.startswith("ver:") or line.startswith("name,"):
            continue
        parts = _split_zinc_csv(line)
        if len(parts) < 3:
            continue
        name = decode_zinc_unicode(parts[0].strip().strip('"')).replace("_", " ").strip()
        raw = parts[2].strip()
        if raw.startswith('"') and raw.endswith('"'):
            raw = raw[1:-1]
        raw = decode_zinc_unicode(raw).strip()
        if raw in ("", "T", "F", "true", "false", "M"):
            continue
        if _MEAS.fullmatch(raw):
            shown = raw
            try:
                shown = trunc2(float(raw))
            except ValueError:
                pass
            numbers.append((name, shown))
            continue
        if raw.lower().rstrip(".").endswith("normal"):
            continue
        if " " not in raw and "fault" not in raw.lower():
            continue
        sentences.append((name, raw))
    if sentences:
        want = _fold_label(message)
        if want:
            hit = [pair for pair in sentences if _fold_label(pair[0]) and _fold_label(pair[0]) in want]
            if hit:
                hit.sort(key=lambda pair: len(_fold_label(pair[0])))
                return clip_decimals(hit[-1][1])
        return clip_decimals(sentences[-1][1])
    if numbers:
        name, shown = numbers[0]
        return clip_decimals(f"{name} {shown}")
    return ""


def attach_alarm_details(text: str, rows: list[dict]) -> None:
    """Stamp each alarm row with the diagnostic sentence from its metadata block."""
    if not text or not rows:
        return
    bodies: dict[str, str] = {}
    for chunk in re.split(r"(?m)^(?=@)", text):
        if not chunk.startswith("@"):
            continue
        id_tok = chunk.split(" ", 1)[0].strip()
        found = re.search(r"name,sourceRef,value\s*\n(.*?)\n\s*>>", chunk, re.S)
        if not found or not id_tok:
            continue
        bodies[id_tok] = found.group(1)
    for row in rows:
        ref = row.get("id")
        val = ref.get("val") if isinstance(ref, dict) else None
        body = bodies.get(val) if val else None
        if not body:
            continue
        detail = _alarm_detail_from_table(body, str(row.get("message") or ""))
        if detail:
            row["detail"] = detail


def zinc_unit(text: Optional[str]) -> str:
    if not text:
        return ""
    match = re.search(r'unit:"([^"]+)"', text)
    return match.group(1).replace(" Dubai", "").strip() if match else ""


_HISTORY_NUMBER = re.compile(r"^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?")


def parse_custom_response(text: str) -> dict:
    """Parse a FIN hisRead Zinc response into rows + curVal + unit."""
    if not text:
        return {"rows": [], "curVal": None, "unit": ""}
    lines = text.split('\n')

    cur_val = None
    unit = ""
    for line in lines[:20]:
        if "curVal:" in line:
            match = re.search(r'curVal:([\d\.-]+)', line)
            if match:
                try:
                    cur_val = float(match.group(1))
                except ValueError:
                    pass
    if not unit:
        unit = zinc_unit(text)

    data_start = -1
    for i, line in enumerate(lines):
        if re.match(r'^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}', line):
            data_start = i
            break

    rows = []
    if data_start != -1:
        for i in range(data_start, len(lines)):
            line = lines[i].strip()
            if not line or ',' not in line:
                continue
            parts = line.split(',', 1)
            ts_part = parts[0].replace(' Dubai', '').strip()
            val_str = parts[1].strip().strip('"').replace('\u2212', '-')
            value = _HISTORY_NUMBER.match(val_str)
            if not value:
                continue
            try:
                val = float(value[0])
                if not math.isfinite(val):
                    continue
                dt = datetime.fromisoformat(ts_part.split('.')[0])
                rows.append({"date": dt, "value": val})
            except (ValueError, TypeError):
                continue

    return {"rows": rows, "curVal": cur_val, "unit": unit}


def parse_leak_history(text: Optional[str]) -> dict:
    """Summarize FIN leak states before hourly aggregation can hide a transition."""
    samples: dict[int, bool] = {}
    labels = {
        "1": True, "true": True, "leak": True, "leakage": True, "leak detected": True,
        "0": False, "false": False, "normal": False, "no leak": False, "no leakage": False,
    }
    now_ms = int(time.time() * 1000)
    for line in (text or "").splitlines():
        stamp, comma, raw = line.strip().partition(",")
        if not comma or not re.match(r"^\d{4}-\d{2}-\d{2}T", stamp):
            continue
        value = raw.strip().strip('"').lower()
        state = bool_state(raw)
        if state is None:
            state = labels.get(value)
        if state is None:
            continue
        try:
            parsed_at = datetime.fromisoformat(stamp.split()[0].replace("Z", "+00:00"))
        except ValueError:
            continue
        if parsed_at.tzinfo is None:
            continue
        at = int(parsed_at.timestamp() * 1000)
        if at <= now_ms:
            samples[at] = state

    previous = None
    starts = []
    for at, state in sorted(samples.items()):
        if previous is False and state:
            starts.append(at)
        previous = state
    return {"lastSampleAt": max(samples, default=None), "eventStarts": starts}


# ─── FIN project list ────────────────────────────────────────────────────────

PROJECT_ID_RE = re.compile(r"^[A-Za-z0-9_.\-]+$")
# The project grid FIN returns for secureEval(projs()) has the columns
#   id,type,dis,route,routeStatus,readRoutes,readRouteStatus,created,doc,version,routeErr,backup,
#   name hidden,projMeta hidden,mod hidden
# and `dis` is the display name (`name` is a hidden internal column, never shown). A row whose `dis`
# is empty is listed under its identifier, never a made-up name.
PROJECT_NAME_COLUMNS = ("dis",)


def parse_fin_projects(text: str) -> list[dict]:
    """Project records from a FIN grid: every row whose id is `@p:<projectId>`.

    Returns [{"id": "marsaAlArab", "name": "..."}] sorted by name. `id` is what `/api/{id}/...`
    takes. Rows with any other kind of id are ignored, and an id seen twice is kept once.
    """
    if not text:
        return []
    # a cell can hold a nested grid (projMeta); collapse it so it cannot add or split rows
    text = collapse_metadata_blocks(text)
    lines = [ln for ln in text.replace("\r", "").split("\n") if ln.strip()]
    header: list[str] = []
    first_data = 0
    if lines and lines[0].startswith("ver:"):
        first_data = 1
    # the column names follow the version line; a record row starts with its ref instead
    if first_data < len(lines) and not lines[first_data].lstrip().startswith("@"):
        # a column name may carry Zinc metadata after it (`name dis:"Project"`); only the name counts
        header = [(h.strip().strip('"').split() or [''])[0].lower() for h in _split_zinc_csv(lines[first_data])]
        first_data += 1
    name_cols = [header.index(c) for c in PROJECT_NAME_COLUMNS if c in header]

    found: dict[str, str] = {}
    for ln in lines[first_data:]:
        cells = _split_zinc_csv(ln)
        if not cells:
            continue
        ref, _, ref_dis = cells[0].partition(" ")
        if not ref.startswith("@p:"):
            continue
        pid = ref[3:]
        if not PROJECT_ID_RE.match(pid) or pid in found:
            continue
        name = ""
        for col in name_cols:
            if col < len(cells):
                value = decode_zinc_unicode(cells[col].strip().strip('"')).strip()
                if value and value != "M":
                    name = value
                    break
        if not name:
            name = decode_zinc_unicode(ref_dis.strip().strip('"')).strip()
        found[pid] = name or pid
    return sorted(({"id": pid, "name": name} for pid, name in found.items()),
                  key=lambda p: (p["name"].lower(), p["id"]))


# ─── Time Aggregation ────────────────────────────────────────────────────────

AM_PM_LOOKUP = {
    0: '12 am', 1: '1 am', 2: '2 am', 3: '3 am', 4: '4 am', 5: '5 am',
    6: '6 am', 7: '7 am', 8: '8 am', 9: '9 am', 10: '10 am', 11: '11 am',
    12: '12 pm', 13: '1 pm', 14: '2 pm', 15: '3 pm', 16: '4 pm', 17: '5 pm',
    18: '6 pm', 19: '7 pm', 20: '8 pm', 21: '9 pm', 22: '10 pm', 23: '11 pm'
}

MONTHS_ORDER = [
    'january', 'february', 'march', 'april', 'may', 'june',
    'july', 'august', 'september', 'october', 'november', 'december'
]

HOURS_ORDER = [AM_PM_LOOKUP[h] for h in range(24)]


def aggregate_and_restructure(data: list[dict], sum_samples: bool = False, last_sample: bool = False) -> dict:
    """Aggregate time-series rows into nested year→month→day→hour structure: each hour's mean, its sum
    (sum_samples) or its last reading (last_sample)."""
    if not data:
        return {}
    data.sort(key=lambda x: x['date'])
    agg_map: dict[tuple, dict] = {}

    for item in data:
        dt = item['date']
        val = item['value']
        key = (dt.year, dt.month, dt.day, dt.hour)
        if key not in agg_map:
            agg_map[key] = {"sum": 0, "count": 0, "last": val}
        agg_map[key]["sum"] += val
        agg_map[key]["count"] += 1
        agg_map[key]["last"] = val   # rows are sorted by time

    nested: dict = {}
    for key, agg in agg_map.items():
        y, m, d, h = key
        year_str = str(y)
        month_name = MONTHS_ORDER[m - 1]
        day_key = f"{month_name} {d}"
        hour_ampm = AM_PM_LOOKUP[h]
        value = agg["last"] if last_sample else agg["sum"] if sum_samples else agg["sum"] / agg["count"]

        if year_str not in nested:
            nested[year_str] = {}
        if month_name not in nested[year_str]:
            nested[year_str][month_name] = {}
        if day_key not in nested[year_str][month_name]:
            nested[year_str][month_name][day_key] = {hr: None for hr in HOURS_ORDER}
        nested[year_str][month_name][day_key][hour_ampm] = str(round(value, 2))

    return nested


# What _fetch calls a read FIN never answered (timeout, no connection, a 5xx): the only failures that can make a poll a failed poll.
LINK_FAILURES = ("timeout", "network", "server")


# ─── SCRAM-SHA-256 Client ────────────────────────────────────────────────────


class FinScramClient:
    """Async FIN Framework client with SCRAM-SHA-256 authentication."""

    def __init__(self, base_url: str, project_name: str):
        self.base_url = base_url.rstrip('/')
        self.project_name = project_name
        # readAll(point...) on a full site returns a large grid; 15s was not enough
        self.client = httpx.AsyncClient(verify=False, timeout=60.0)
        self.auth_headers: dict[str, str] = {}
        # Haystack authToken from sign-in: writes carry it as a bearer token (see write_point)
        self.auth_token: Optional[str] = None
        self.username = ""
        self.is_authenticated = False
        self.is_superuser = False
        self.last_alarm_rows: list[dict] = []
        self.last_point_rows: list[dict] = []
        self.last_alarm_read_ok: Optional[bool] = None   # None until the first alarm read of this project
        # How the FIN link is doing, for the notification layer. last_ok_at (time.monotonic(), None until it happens): FIN last
        # answered ANY read with HTTP 200, whoever asked (a poll, a user's action), so one failing query does not say the link is down.
        # last_realtime_failed: the latest realtime poll (its several reads at once) got no answer from FIN to ANY of them: every
        # read timed out, could not connect or got a 5xx (last_realtime_fail_kind says which); only that poll is a failed poll, never
        # one query, an alarm-only read or a user's read. A 401/403 ends the session instead (is_authenticated False), and any other
        # HTTP answer (a 4xx, or an error grid in a 200) is FIN replying, not a link failure.
        self.last_ok_at: Optional[float] = None
        self.last_realtime_failed = False
        self.last_realtime_fail_kind: Optional[str] = None
        # The alarm list is one snapshot, stamped with when its request was SENT. The realtime poll and the alarm poll both read it, and
        # an older request can finish after a newer one: an older snapshot never replaces a newer one (_take_alarms).
        self.last_alarm_started_at: Optional[float] = None
        self._alarm_lock = threading.Lock()   # _build_realtime runs on a worker thread
        self._holders = [1]   # clients sharing this FIN connection (for_project)
        self._closed = False

    def for_project(self, project_name: str) -> "FinScramClient":
        """The same FIN sign-in reading another project; the connection closes with the last holder."""
        other = copy.copy(self)
        other.project_name = project_name
        other.last_alarm_rows, other.last_point_rows = [], []
        other.last_alarm_read_ok = other.last_ok_at = other.last_alarm_started_at = None
        other.last_realtime_failed, other.last_realtime_fail_kind = False, None
        other._alarm_lock = threading.Lock()
        other._closed = False
        self._holders[0] += 1
        return other

    async def authenticate(self, username: str, password: str) -> bool:
        """Perform SCRAM-SHA-256 authentication."""

        def rstr2b64uri(data: bytes) -> str:
            return base64.b64encode(data).decode().replace('=', '').replace('+', '-').replace('/', '_')

        def hmac_sha256(key: bytes, msg_bytes: bytes) -> bytes:
            return hmac.new(key, msg_bytes, hashlib.sha256).digest()

        def xor_bytes(a: bytes, b: bytes) -> bytes:
            return bytes(x ^ y for x, y in zip(a, b))

        def generate_nonce(length: int = 24) -> str:
            chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
            return ''.join(secrets.choice(chars) for _ in range(length))

        auth_url = f"{self.base_url}/user/auth"
        self.username = username
        self.auth_token = None

        try:
            # Initialize session
            await self.client.get(f"{self.base_url}/user/login")

            # Step 1: HELLO
            u64 = rstr2b64uri(username.encode())
            hello_header = f"HELLO username={u64}"
            resp = await self.client.get(auth_url, headers={"Authorization": hello_header})

            if resp.status_code == 200:
                self.is_authenticated = True
                return True
            if resp.status_code != 401:
                return False

            www_auth = resp.headers.get("WWW-Authenticate", "")
            params: dict[str, str] = {}
            clean_header = re.sub(r'(?i)^scram\s+', '', www_auth)
            for pair in clean_header.split(','):
                if '=' in pair:
                    k, v = pair.split('=', 1)
                    params[k.strip().lower()] = v.strip().strip('"')

            h_token = params.get("handshaketoken")

            # Step 2: Client First Message
            c_nonce = generate_nonce(24)
            c1_bare = f"n={username},r={c_nonce}"
            c1_msg = f"n,,{c1_bare}"
            c1_data = rstr2b64uri(c1_msg.encode())

            scram_header = f"scram data={c1_data}"
            if h_token:
                scram_header += f", handshakeToken={h_token}"

            resp = await self.client.get(auth_url, headers={"Authorization": scram_header})
            if resp.status_code != 401:
                return False

            s_www_auth = resp.headers.get("WWW-Authenticate", "")
            s_match = re.search(r'data=([^,]+)', s_www_auth)
            h_match = re.search(r'handshakeToken=([^, ]+)', s_www_auth)
            if not s_match:
                return False

            # Step 3: Parse Server First Message & compute proof
            raw_data = s_match.group(1).replace('-', '+').replace('_', '/')
            pad = 4 - len(raw_data) % 4
            if pad != 4:
                raw_data += '=' * pad
            s1_msg = base64.b64decode(raw_data).decode()
            s1_data = dict(p.split('=', 1) for p in s1_msg.split(',') if '=' in p)
            salt = base64.b64decode(s1_data["s"])
            iterations = int(s1_data["i"])
            s_nonce = s1_data["r"]

            c2_no_proof = f"c=biws,r={s_nonce}"
            auth_msg = f"{c1_bare},{s1_msg},{c2_no_proof}"

            salted_pwd = hashlib.pbkdf2_hmac('sha256', password.encode(), salt, iterations, 32)
            client_key = hmac_sha256(salted_pwd, b"Client Key")
            stored_key = hashlib.sha256(client_key).digest()
            client_sig = hmac_sha256(stored_key, auth_msg.encode())

            proof = base64.b64encode(xor_bytes(client_key, client_sig)).decode()
            c2_msg = f"{c2_no_proof},p={proof}"
            c2_data = rstr2b64uri(c2_msg.encode())

            final_header = f"scram data={c2_data}"
            final_h_token = h_match.group(1) if h_match else h_token
            if final_h_token:
                final_header += f", handshakeToken={final_h_token}"

            # Step 4: Send Final Proof
            resp = await self.client.get(auth_url, headers={"Authorization": final_header})

            if resp.status_code == 200:
                self.auth_headers = {
                    "Authorization": final_header,
                    "Accept": "text/zinc"
                }
                token = re.search(r'authToken=([^,\s]+)', resp.headers.get("Authentication-Info", ""))
                self.auth_token = token.group(1) if token else None
                self.is_authenticated = True
                print(f"[FIN] ✓ Authenticated as '{username}'")
                return True
            return False

        except Exception as e:
            print(f"[FIN] ✗ Auth error: {e}")
            return False

    def _url(self, endpoint: str) -> Optional[str]:
        """The URL for an endpoint on THIS FIN server, or None for one anywhere else: the session's credentials are
        sent with every request, so a request that would reach another host is refused. That is an absolute URL to another
        server (scheme, host or port), one that cannot be read as a URL, and a path that does not start with "/" (after
        the server's own address, "@host/..." would make the server's name a user name and "host" the real host)."""
        if not isinstance(endpoint, str):
            return None
        absolute = endpoint.startswith(("http://", "https://"))
        if not absolute and not endpoint.startswith("/"):
            return None
        url = endpoint if absolute else f"{self.base_url}{endpoint}"
        try:
            a, b = urlsplit(url), urlsplit(self.base_url)
        except ValueError:
            return None
        return url if (a.scheme, a.netloc.lower()) == (b.scheme, b.netloc.lower()) else None

    async def fetch_api(self, endpoint: str, is_text: bool = False) -> Optional[Any]:
        """Fetch a FIN API endpoint. Returns parsed JSON or raw text."""
        return (await self._fetch(endpoint, is_text))[0]

    async def _fetch(self, endpoint: str, is_text: bool = False) -> tuple[Optional[Any], Optional[str]]:
        """(result, failure): the result as fetch_api gives it, and why there is none: "auth" (401/403: the session ended),
        "timeout", "network", "server" (5xx) - FIN did not answer - or "http" (FIN answered with another status), "error" (an
        answer that could not be read) and "refused" (a request to another host that was never sent). None when it worked."""
        url = self._url(endpoint)
        if url is None:
            print("[FIN] refused a request to another host: FIN credentials stay with the FIN server")
            return None, "refused"
        try:
            resp = await self.client.get(url, headers=self.auth_headers)
            if resp.status_code == 200:
                self.last_ok_at = time.monotonic()
                return (resp.text if is_text else resp.json()), None
            if resp.status_code in (401, 403):
                self.is_authenticated = False
                print(f"[FIN] Session expired ({resp.status_code})")
                return None, "auth"
            return None, "server" if resp.status_code >= 500 else "http"
        except httpx.TimeoutException as e:
            print(f"[FIN] Fetch error {url}: {e}")
            return None, "timeout"
        except httpx.TransportError as e:
            print(f"[FIN] Fetch error {url}: {e}")
            return None, "network"
        except Exception as e:
            print(f"[FIN] Fetch error {url}: {e}")
            return None, "error"

    async def fetch_probe(self, endpoint: str) -> tuple[Optional[int], Optional[str]]:
        """GET that reports what FIN answered: (status, text), or (None, None) if FIN is unreachable.

        Unlike fetch_api it never ends the session, so a caller can tell "FIN says this
        record does not exist" from "the request failed".
        """
        url = self._url(endpoint)
        if url is None:
            print("[FIN] refused a request to another host: FIN credentials stay with the FIN server")
            return None, None
        try:
            resp = await self.client.get(url, headers=self.auth_headers)
            return resp.status_code, resp.text
        except Exception as e:
            print(f"[FIN] Probe error {url}: {e}")
            return None, None

    async def get_probe(self, endpoint: str, params: dict[str, str]) -> tuple[Optional[int], Optional[str]]:
        """fetch_probe with query parameters, which httpx URL-encodes: (status, text), or
        (None, None) if FIN is unreachable. The session's auth headers are reused, so, like every request that carries
        them, it only ever goes to this FIN server (_url)."""
        url = self._url(endpoint)
        if url is None:
            print("[FIN] refused a request to another host: FIN credentials stay with the FIN server")
            return None, None
        try:
            resp = await self.client.get(url, params=params, headers=self.auth_headers)
            return resp.status_code, resp.text
        except Exception as e:
            print(f"[FIN] Probe error {url}: {e}")
            return None, None

    async def check_superuser(self) -> None:
        """Read the current account's role from FIN's host context."""
        self.is_superuser = False
        expr = 'secureEval(userCur().findAll((v, n) => n == "username" or n == "userRole"))'
        try:
            status, text = await asyncio.wait_for(self.get_probe("/api/sys/eval", {"expr": expr}), timeout=3)
        except asyncio.TimeoutError:
            return
        if status == 200 and text and zinc_grid_ok(text):
            rows = parse_zinc_csv(text, ("username", "userRole"))
            if len(rows) == 1:
                self.is_superuser = rows[0].get("username") == self.username and rows[0].get("userRole") == "su"

    def _resolve_endpoint(self, template: str) -> str:
        """Replace {project} placeholder in endpoint template."""
        return template.replace("{project}", self.project_name)

    def _parse_zinc_value(self, text: Optional[str], tag: str = "Zinc"):
        """Parse a live curVal: number when numeric, else a status string."""
        if not text:
            return None
        try:
            lines = text.strip().split('\n')
            if len(lines) < 3 or not lines[0].startswith('ver:'):
                return None
            headers = [h.strip() for h in lines[1].split(',')]
            curval_idx = -1
            for col in ['val', 'curVal']:
                if col in headers:
                    curval_idx = headers.index(col)
                    break
            if curval_idx == -1:
                return None
            data_line = lines[2] if len(lines) > 2 else ''
            parts = self._parse_csv_line(data_line)
            if curval_idx >= len(parts):
                return None
            raw = parts[curval_idx].strip()
            if not raw or raw in ('N', 'NA', 'null', '—'):
                return None
            if raw.startswith('s:'):
                raw = raw[2:]
            if (raw.startswith('"') and raw.endswith('"')) or (raw.startswith('\\"') and raw.endswith('\\"')):
                raw = raw.strip('\\').strip('"').replace('\\"', '"')
            num = re.fullmatch(r'-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?', raw)
            if num:
                return float(raw)
            match = re.search(r'-?\d+(?:\.\d+)?', raw)
            if match and re.fullmatch(r'-?\d+(?:\.\d+)?(?:\s*[a-zA-Z%°²³/]+)?', raw):
                return float(match.group())
            return raw or None
        except Exception as e:
            print(f"[{tag}] Parse Error: {e}")
            return None

    def _parse_csv_line(self, line: str) -> list[str]:
        """Parse a single CSV line handling escaped quotes."""
        parts: list[str] = []
        current: list[str] = []
        in_quote = False
        i = 0
        while i < len(line):
            c = line[i]
            if c == '\\' and i + 1 < len(line) and line[i + 1] == '"':
                current.append('\\"')
                i += 2
                continue
            elif c == '"':
                in_quote = not in_quote
            elif c == ',' and not in_quote:
                parts.append(''.join(current).strip())
                current = []
                i += 1
                continue
            current.append(c)
            i += 1
        parts.append(''.join(current).strip())
        return parts

    async def refresh_alarms(self, endpoint: str) -> list[dict]:
        """Read only the alarm list, so it is not waiting on equipment or history."""
        started = time.monotonic()
        text = await self.fetch_api(self._resolve_endpoint(endpoint), is_text=True)
        alarms = await asyncio.to_thread(parse_zinc_csv, text or "")
        await asyncio.to_thread(attach_alarm_details, text or "", alarms)
        self._take_alarms(started, alarms, zinc_grid_ok(text or ""))
        return self.last_alarm_rows   # the newest snapshot: this read, unless a read sent later has already landed

    def _take_alarms(self, started: float, rows: list, read_ok: bool) -> bool:
        """Make this alarm read the current snapshot, unless a read SENT later already is: an older request can finish after a newer
        one (two loops, one slow), and its rows would bring back alarms that cleared and drop ones that were raised. The rows and
        their read_ok go in together, under the lock. False: it was older and was dropped."""
        with self._alarm_lock:
            if self.last_alarm_started_at is not None and started < self.last_alarm_started_at:
                return False
            self.last_alarm_started_at = started
            self.last_alarm_rows = rows
            self.last_alarm_read_ok = read_ok
            return True

    async def fetch_text(self, endpoint: str, kinds: Optional[list] = None) -> str:
        """One configured FIN path as text. A missing path or a failed read is an empty string. kinds: if given, why the read has no
        answer (see _fetch; None when it worked) is appended, for note_poll."""
        if not isinstance(endpoint, str) or not endpoint.startswith("/"):
            return ""
        text, kind = await self._fetch(self._resolve_endpoint(endpoint), is_text=True)
        if kinds is not None:
            kinds.append(kind)
        return text or ""

    def note_poll(self, kinds: list) -> None:
        """Record how one realtime poll went, for the notification layer: failed when FIN answered none of its reads and at least
        one of them was a link failure (not one query, ALL of them). shortcut: a read the caller dropped unfinished is not in kinds,
        so a poll cut short by a failed equipment read counts as failed on that read alone; the alarm loop's successful reads
        (last_ok_at) still say FIN is answering."""
        failures = [kind for kind in kinds if kind in LINK_FAILURES]
        self.last_realtime_failed = bool(failures) and len(failures) == len(kinds)
        self.last_realtime_fail_kind = failures[0] if self.last_realtime_failed else None

    async def fetch_realtime_data(self, endpoints: dict[str, str]) -> dict:
        """Equipment and points only. The alarm grid is a separate read so this one is not held behind it."""
        kinds: list = []
        points_text, equip_text = await asyncio.gather(
            self.fetch_text((endpoints or {}).get("points") or "", kinds),
            self.fetch_text((endpoints or {}).get("equipment") or "", kinds),
        )
        self.note_poll(kinds)
        # CPU-bound zinc parsing — off the event loop so file serving stays responsive
        return await asyncio.to_thread(self._build_realtime, points_text, equip_text, None)

    def _alarm_rows(self, alarms_text: Optional[str]) -> list:
        """Rows to attach to equipment. None keeps the alarm loop's last read and does not clear it."""
        if alarms_text is None:
            return list(self.last_alarm_rows or [])
        alarms = parse_zinc_csv(alarms_text)
        attach_alarm_details(alarms_text or "", alarms)
        # A failed read also parses to no rows, and must never be taken for "all alarms cleared"
        self._take_alarms(time.monotonic(), alarms, zinc_grid_ok(alarms_text))
        return alarms

    def _build_realtime(self, points_text: str, equip_text: str, alarms_text: Optional[str]) -> dict:
        points = parse_zinc_csv(points_text)
        equipment = parse_zinc_csv(equip_text)
        open_alarms = open_alarm_rows(self._alarm_rows(alarms_text))   # one per logical alarm, as the alarm list counts them
        if points_text:
            self.last_point_rows = points

        # Build floor-wise equipment data
        floor_wise: dict[str, dict] = {}

        for equip in equipment:
            nav_name = equip.get("navName")
            if not nav_name:
                continue

            equip_id = safe_get(equip.get("id"), "val")

            equip_points = [p for p in points if equip_id and safe_get(p.get("equipRef"), "val") == equip_id]

            # Filter active alarms
            equip_alarms = []
            for a in open_alarms:
                if safe_get(a.get("sourceRef"), "val") == equip_id:
                    equip_alarms.append({
                        "alarm": a.get("message", "N/A"),
                        "priority": a.get("priority", 0),
                    })

            # Format points
            formatted_points = []
            unreported_writable_points = []
            seen_navs: set[str] = set()

            for p in equip_points:
                p_nav = str(p.get("navName") or "")
                if not p_nav or p_nav == "N/A":
                    id_dis = safe_get(p.get("id"), "dis", "") or str(p.get("dis") or "")
                    if id_dis and nav_name:
                        idx = id_dis.upper().find(nav_name.upper())
                        if idx >= 0:
                            after = id_dis[idx + len(nav_name):].strip()
                            if after:
                                p_nav = after
                    if not p_nav or p_nav == "N/A":
                        p_nav = str(p.get("dis") or "N/A")

                p_nav = decode_zinc_unicode(p_nav)
                nav_lower = p_nav.lower().strip()
                if not nav_lower or nav_lower == "n/a":
                    continue

                is_rule = nav_lower.startswith("rule")
                if not is_rule:
                    skip_patterns = ["metadata", "[metadata_block]"]
                    if any(pat in nav_lower for pat in skip_patterns):
                        continue
                    if nav_lower in ["start/stop", "start_stop", "startstop"] and p.get("writable") is not True:
                        continue

                val = p.get("curVal")

                # Keep history visible without a reading. Writable points without
                # history are kept separately so they can still be approved.
                is_his = p.get("his") is True
                empty = val is None or val == "" or val == "N/A"
                if isinstance(val, dict):
                    empty = not (val.get("dis") or val.get("val"))
                reporting = not empty
                approval_only = not reporting and not is_his
                if not reporting:
                    if approval_only and p.get("writable") is not True:
                        continue
                    val = None

                unit = p.get("unit", "") or ""
                if val is None:
                    display_val = "—"
                    kind = "Null"
                else:
                    display_val, kind = display_cur_val(val, nav_lower, unit)
                state = bool_state(val)

                nav_key = nav_lower.replace(" ", "_")
                if not approval_only:
                    if nav_key in seen_navs:
                        continue
                    seen_navs.add(nav_key)

                point = {
                    "navName": p_nav,
                    "currentValue": display_val,
                    "status": p.get("curStatus"),
                    "id": str(safe_get(p.get("id"), "val") or "").lstrip("@"),
                    "his": is_his,
                    "reporting": reporting,
                    "unit": unit,
                    "kind": kind,
                    # currentValue stays On/Off for the 3D schematics
                    "bool": state,
                    "text": bool_text(p, state),
                    "alarmPoint": p.get("alarmPoint") is True,
                    # What point control needs to decide whether the dashboard may write it
                    "writable": p.get("writable") is True,
                    "pointKind": p.get("kind") if isinstance(p.get("kind"), str) else None,
                    "sp": p.get("sp") is True,
                    "enum": p.get("enum") if isinstance(p.get("enum"), str) else None,
                    "minVal": p.get("minVal"),
                    "maxVal": p.get("maxVal"),
                    "writeLevel": p.get("writeLevel"),
                }
                if approval_only:
                    unreported_writable_points.append(point)
                else:
                    formatted_points.append(point)

            floor = safe_get(equip.get("floorRef"), "dis", "Unknown Floor")
            type_tag = "cctv" if "cctv" in nav_name.lower() else "hvac"

            # FIN marker tags (ahu, fcu, pump, meter, lift, facp…) classify the
            # equipment; everything was previously lumped into one "hvac" bucket
            tags = [k for k, v in equip.items() if v is True and k not in ("equip", "inAlarm")]
            sys_raw = equip.get("system")
            if isinstance(sys_raw, dict):
                sys_raw = sys_raw.get("dis") or sys_raw.get("val")
            system = str(sys_raw or "").strip().lower()

            equip_data = {
                "name": nav_name,
                "bimId": equip.get("bimId") or equip_id or nav_name,
                "finId": str(equip_id or "").lstrip("@"),
                "_matchId": equip_id,
                "equipId": _cmms_id(equip.get("equipId")),
                "alarms": equip_alarms,
                "points": formatted_points,
                "tags": tags,
                "system": system,
            }
            if unreported_writable_points:
                equip_data["_unreported_writable_points"] = unreported_writable_points

            if floor not in floor_wise:
                floor_wise[floor] = {"cctv": [], "hvac": []}
            floor_wise[floor][type_tag].append(equip_data)

        return floor_wise

    def apply_cached_alarms(self, floor_wise: dict) -> dict:
        """A new floor tree whose equipment alarms follow the alarm loop's latest rows. Points are left as they are."""
        by_id: dict = {}
        for alarm in open_alarm_rows(self.last_alarm_rows or []):
            equip_id = safe_get(alarm.get("sourceRef"), "val")
            if not equip_id:
                continue
            by_id.setdefault(equip_id, []).append({
                "alarm": alarm.get("message", "N/A"),
                "priority": alarm.get("priority", 0),
            })
        out: dict = {}
        for floor, cats in (floor_wise or {}).items():
            if not isinstance(cats, dict):
                continue
            out[floor] = {}
            for cat, items in cats.items():
                if not isinstance(items, list):
                    continue
                nxt = []
                for eq in items:
                    if not isinstance(eq, dict):
                        continue
                    eq2 = dict(eq)
                    eq2["alarms"] = by_id.get(eq.get("_matchId"), [])
                    nxt.append(eq2)
                out[floor][cat] = nxt
        return out

    async def fetch_live_point(self, point_id_template: str):
        """Fetch a single live point: its value, and the unit FIN names."""
        point_id = point_id_template.replace("{project}", self.project_name)
        endpoint = f"/api/{self.project_name}/eval?expr=readById(@{point_id})"
        text = await self.fetch_api(endpoint, is_text=True)
        return self._parse_zinc_value(text), zinc_unit(text)

    async def fetch_power_histories(self, endpoints: dict[str, str]) -> tuple[dict, dict[str, str]]:
        """Fetch all power history endpoints and aggregate."""
        in_flight = asyncio.Semaphore(8)

        async def fetch_one(key: str, endpoint_template: str) -> tuple[dict, str]:
            async with in_flight:
                text = await self.fetch_api(
                    self._resolve_endpoint(endpoint_template), is_text=True
                )
            if key == "Water_Leakage_his":
                return await asyncio.to_thread(parse_leak_history, text), ""
            parsed = await asyncio.to_thread(parse_custom_response, text)
            hourly_water = key == "Hourly_Water_Consumption_his"
            rows = parsed["rows"]
            if hourly_water:
                rows = [row for row in rows if row["value"] >= 0]
            # a "_last_his" key is a meter totalizer: each hour keeps its last reading, so hour-to-hour differences are exact hours
            nested = await asyncio.to_thread(aggregate_and_restructure, rows, sum_samples=hourly_water,
                                             last_sample=str(key).endswith("_last_his"))
            return nested, parsed.get("unit") or ""

        usable = {
            k: v
            for k, v in endpoints.items()
            if not str(k).startswith("_") and isinstance(v, str) and v.startswith("/")
        }
        pairs = await asyncio.gather(*(fetch_one(key, endpoint) for key, endpoint in usable.items()))
        histories: dict = {}
        units: dict[str, str] = {}
        for key, (nested, unit) in zip(usable, pairs):
            histories[key] = nested
            if unit:
                units[key] = unit
        return histories, units

    async def write_point(self, point_id: str, level: int, value: Optional[str], who: str) -> tuple[bool, str]:
        """Haystack pointWrite at one priority level; value is a Zinc literal, None releases the level.

        FIN asks a cookie-session POST for a browser Attest-Key. With the sign-in authToken as a bearer
        token and no session cookie the request is an API call and needs none; without a token the
        session is used with the attest cookie FIN set, if any. Returns (ok, error message).
        """
        body = f'ver:"3.0"\nid,level,val,who\n@{point_id},{level},{value or "N"},{_zinc_str(who)}\n'
        headers = {"Accept": "text/zinc", "Content-Type": "text/zinc; charset=utf-8"}
        if self.auth_token:
            headers["Authorization"] = f"BEARER authToken={self.auth_token}"
        else:
            headers["Authorization"] = self.auth_headers.get("Authorization", "")
            attest = next((c.value for c in self.client.cookies.jar if "attest" in c.name.lower()), None)
            if attest:
                headers["Attest-Key"] = attest
        try:
            req = self.client.build_request("POST", f"{self.base_url}/api/{self.project_name}/pointWrite",
                                            headers=headers, content=body.encode("utf-8"))
            if self.auth_token:
                req.headers.pop("Cookie", None)
            resp = await self.client.send(req)
        except Exception as e:
            print(f"[FIN] Write error: {e}")
            return False, "The building server could not be reached."
        text = resp.text or ""
        if resp.status_code != 200:
            plain = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", re.sub(r"(?is)<head.*?</head>", " ", text))).strip()
            print(f"[FIN] Write answered {resp.status_code}: {plain[:200]}")
            if resp.status_code == 401:
                self.is_authenticated = False
                return False, "Your FIN sign-in has ended. Sign in again to control equipment."
            return False, f"The building server answered with an error ({resp.status_code})."
        first = text.lstrip().split("\n", 1)[0]
        if re.search(r"\berr\b", first):
            dis = re.search(r'dis:"((?:[^"\\]|\\.)*)"', first)
            return False, f"The building server refused the change: {dis.group(1) if dis else 'unknown error'}"
        return True, ""

    async def read_point(self, point_id: str) -> Optional[dict]:
        """One point record by id, parsed like the realtime rows; None when FIN does not answer."""
        text = await self.fetch_api(f"/api/{self.project_name}/eval?expr=readById(@{point_id})", is_text=True)
        rows = parse_zinc_csv(text or "")
        return rows[0] if rows else None

    async def close(self):
        if self._closed:
            return
        self._closed = True
        self._holders[0] -= 1
        if not self._holders[0]:
            await self.client.aclose()


def _zinc_str(text: str) -> str:
    return '"' + text.replace("\\", "\\\\").replace('"', '\\"').replace("$", "\\$").replace("\n", "\\n") + '"'
