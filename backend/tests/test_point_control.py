"""Point control: which units and points the dashboard may change (backend/point_control.py, config.json point_control)."""
import json
from pathlib import Path

import point_control as pc

POLICY = json.loads((Path(__file__).resolve().parents[1] / "config.json").read_text(encoding="utf-8"))["point_control"]


def test_the_unit_type_is_a_whole_word_anywhere_in_the_name():
    # the Eko Hospital's FIN names carry a site prefix and no fcu tag: every point used to come back without control
    got = {n: pc.equipment_class(n, [], POLICY) for n in
           ["FCU_01", "HOSPITAL_FCU_01", "HOSPITAL AHU_01", "HOSPITAL_FAHU_01", "MAHU-ANC09-BF-01", "VAV_06",
            "EXHAUST_FAN_04", "CCTV_05", "AHUB_1", "SCHOOL_FCUX"]}
    assert got == {"FCU_01": "fcu", "HOSPITAL_FCU_01": "fcu", "HOSPITAL AHU_01": "ahu", "HOSPITAL_FAHU_01": "fahu",
                   "MAHU-ANC09-BF-01": "mahu", "VAV_06": "vav", "EXHAUST_FAN_04": None, "CCTV_05": None, "AHUB_1": None,
                   "SCHOOL_FCUX": None}


def test_hospital_fcu_points_get_control():
    cls = pc.equipment_class("HOSPITAL_FCU_01", [], POLICY)
    fan = pc.control_for({"navName": "FanRunStatus", "writable": True, "pointKind": "Bool", "currentValue": "On"}, cls, POLICY)
    sp = pc.control_for({"navName": "ZoneTempSp", "writable": True, "pointKind": "Number", "currentValue": "21°C"}, cls, POLICY)
    assert fan["role"] == "status" and [o["label"] for o in fan["options"]] == ["Off", "On"]
    assert sp["role"] == "setpoint" and (sp["min"], sp["max"], sp["step"]) == (16.0, 30.0, 0.5)
    # a point FIN does not let us write stays read only
    assert pc.control_for({"navName": "FanRunStatus", "writable": False, "pointKind": "Bool"}, cls, POLICY) is None
