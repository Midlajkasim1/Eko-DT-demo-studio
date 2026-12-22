"""Built-in settings: what the backend runs with when config.json is absent or does not set a key.

Nothing here belongs to one site. The FIN-wide settings (how FIN is queried, the polling pace, the point-control policy), the Eko-Chat/local AI defaults and the
document file are shared by every project. The site blocks (live points, endpoints, equipment classes, meter profile, severity bands, distribution boards, the
work-order query) start empty: a project brings its own in Data Mapping. config.json, when present, is laid over this (key by key for the shared blocks, whole for the rest); config.local.json over both.
Eko-Chat is open to every project: chat has no allowed_projects here (an operator can add one in config.local.json to narrow it).
"""
import copy

DEFAULTS = {'project_name': '',
 'fin_server_url': 'https://localhost',
 'display_name': '',
 'documents_file': 'om-warranty.json',
 'chat': {'enabled': False,
          'fast_router': True,
          'max_concurrent_llm': 2,
          'provider': 'rules',
          'base_url': 'http://127.0.0.1:11435/v1',
          'model': 'qwen3:4b',
          'local_ai': 'auto',
          'api_key_env': 'EKO_CHAT_API_KEY',
          'timeout_s': 60},
 'polling': {'live_ms': 5000, 'realtime_ms': 30000},
 'realtime_endpoints': {'points': '/api/{project}/eval?expr=readAll(point+or+cmd+or+sensor+or+rule+or+diag)',
                        'equipment': '/api/{project}/read?filter=equip',
                        'alarms': '/api/{project}/eval?expr=readAll(equip+or+point).alarms(today)'},
 'project_discovery': {'_comment': 'How the FIN project list is read: GET {endpoint}?expr={expr} with the signed-in backend session. The POST the '
                                   'FIN Host page makes needs a browser-issued Attest-Key; this GET does not (confirmed with fin_discovery_diag.py).',
                       'method': 'GET',
                       'endpoint': '/api/sys/eval',
                       'expr': 'secureEval(projs())'},
 'point_control': {'_comment': 'Points the dashboard may write, per equipment class. setpoint: writable Number tagged sp, or named *Sp, *Setpoint, '
                               '*Setpt, or *Stpt. status: writable Bool named below (Fan_Run_Sts feedback and alarms stay off the list). output: '
                               'writable Number commands named below (AHU family only, until a project turns it on). choice: writable Str points '
                               'named below, limited to their FIN enum. Dashboard Settings can turn a role off per equipment class and add names. A '
                               "number's range is setpoint_ranges for its unit, narrowed (never widened) by the point's own minVal/maxVal; a unit "
                               "with no entry needs both tags, or the number is not offered. Writes are FIN priority level write_level, like FIN's "
                               "Manual Set; 'Return to auto' clears that level.",
                   'enabled': True,
                   'write_level': 8,
                   'equipment': {'fcu': ['setpoint', 'status', 'choice'],
                                 'vav': ['setpoint', 'status', 'choice'],
                                 'ahu': ['setpoint', 'status', 'output', 'choice'],
                                 'mahu': ['setpoint', 'status', 'output', 'choice'],
                                 'fahu': ['setpoint', 'status', 'output', 'choice']},
                   'status_points': ['Start_Stop',
                                     'Start/Stop',
                                     'StartStop',
                                     'Run_Cmd',
                                     'On_Off',
                                     'FanCmd',
                                     'Fan_Cmd',
                                     'Fan Cmd',
                                     'Fan Command',
                                     'SA Fan Cmd',
                                     'RA Fan Cmd',
                                     'SupplyFanCmd',
                                     'ExhaustFanCmd',
                                     'SF_VFD_Cmd',
                                     'EF_VFD_Cmd',
                                     'HRW_Cmd',
                                     'Sensible_Cmd',
                                     'Enable_Cmd',
                                     'EnableCmd',
                                     'FanEnableCmd',
                                     'FanRunStatus',
                                     'Status',
                                     'Effective_Occupancy'],
                   'output_points': ['Cooling_Valve_Cmd',
                                     'CoolingCoil',
                                     'Cooling Coil',
                                     'OA Damper',
                                     'MA Damper',
                                     'EA Damper',
                                     'SF_VFD_Spd_Cmd',
                                     'EF_VFD_Spd_Cmd',
                                     'HRW_VFD_Spd_Cmd',
                                     'Sensible_VFD_Spd_Cmd',
                                     'SF VFD',
                                     'RF VFD',
                                     'SA Fan VFD',
                                     'RA Fan VFD',
                                     'SupplyFanSpeedCmd',
                                     'ExhaustFanSpeedCmd'],
                   'choice_points': ['Fan_Speed_Mode', 'FanSpeed'],
                   'setpoint_ranges': {'°C': {'min': 16, 'max': 30, 'step': 0.5},
                                       '%': {'min': 0, 'max': 100, 'step': 1},
                                       '%RH': {'min': 30, 'max': 70, 'step': 1},
                                       'ppm': {'min': 400, 'max': 1500, 'step': 50},
                                       'Pa': {'min': 0, 'max': 1000, 'step': 5},
                                       'kPa': {'min': 0, 'max': 1000, 'step': 1},
                                       'Hz': {'min': 0, 'max': 60, 'step': 0.5}}},
 'live_point_ids': {},
 'power_endpoints': {},
 'equipment_classes': {},
 'meter_profile': {},
 'severity_bands': {},
 'power_boards': [],
 'workorder_expr': ''}


def defaults() -> dict:
    return copy.deepcopy(DEFAULTS)


# Shared blocks a file may set only in part (chat.local_ai alone, polling.live_ms alone): its keys are laid over the default block's, so the rest of the defaults stay.
# Every other key a file gives replaces the default whole.
SHARED_BLOCKS = ("chat", "polling", "realtime_endpoints", "project_discovery", "point_control")


def with_defaults(file_config: dict | None) -> dict:
    """The defaults with what the file sets laid over them."""
    merged = defaults()
    if isinstance(file_config, dict):
        for key, value in file_config.items():
            if key in SHARED_BLOCKS and isinstance(value, dict) and isinstance(merged.get(key), dict):
                merged[key] = {**merged[key], **value}
            else:
                merged[key] = value
    return merged
