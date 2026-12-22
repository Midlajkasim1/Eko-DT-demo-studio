"""Built-in settings (site_defaults.py): the backend runs without config.json, Eko-Chat is open to every project, and a project's boards reach the chat.

Run from backend/:   python -m unittest tests.test_site_defaults
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.dirname(HERE)
sys.path.insert(0, BACKEND)
sys.path.insert(0, HERE)

import site_defaults as sd  # noqa: E402
from test_backend_export import LISTED, copy_listed  # noqa: E402


class DefaultsTests(unittest.TestCase):
    def test_no_site_is_built_in(self):
        d = sd.defaults()
        for key in ("live_point_ids", "power_endpoints", "equipment_classes", "meter_profile", "severity_bands"):
            self.assertEqual(d[key], {}, key)
        self.assertEqual((d["power_boards"], d["workorder_expr"], d["project_name"]), ([], "", ""))
        self.assertNotIn("marsa", json.dumps(d).lower())

    def test_eko_chat_is_open_to_every_project_and_the_ai_is_off_until_the_setup_turns_it_on(self):
        chat = sd.defaults()["chat"]
        self.assertNotIn("allowed_projects", chat)
        self.assertEqual((chat["enabled"], chat["provider"], chat["model"]), (False, "rules", "qwen3:4b"))

    def test_the_shared_fin_settings_are_built_in(self):
        d = sd.defaults()
        self.assertEqual(set(d["realtime_endpoints"]), {"points", "equipment", "alarms"})
        self.assertEqual(d["project_discovery"]["endpoint"], "/api/sys/eval")
        self.assertEqual(d["polling"], {"live_ms": 5000, "realtime_ms": 30000})
        self.assertTrue(d["point_control"]["enabled"])
        self.assertEqual(d["point_control"]["write_level"], 8)

    def test_a_file_lays_over_the_defaults_key_by_key_and_none_is_fine(self):
        self.assertEqual(sd.with_defaults(None), sd.defaults())
        got = sd.with_defaults({"fin_server_url": "https://fin.example", "polling": {"live_ms": 1000}})
        self.assertEqual((got["fin_server_url"], got["polling"], got["chat"]), ("https://fin.example", {"live_ms": 1000, "realtime_ms": 30000}, sd.defaults()["chat"]))
        part = sd.with_defaults({"chat": {"local_ai": "off"}, "live_point_ids": {"a": "p:x:r:1"}})
        self.assertEqual((part["chat"]["local_ai"], part["chat"]["model"], part["live_point_ids"]), ("off", "qwen3:4b", {"a": "p:x:r:1"}))

    def test_the_studio_export_base_equals_the_backend_defaults(self):
        """src/lib/siteDefaults.ts (what the Studio's FIN viewer export falls back to) holds the same shared values as site_defaults.py."""
        import re
        with open(os.path.join(os.path.dirname(BACKEND), "src", "lib", "siteDefaults.ts"), encoding="utf-8") as f:
            ts = f.read()
        d = sd.defaults()
        for key, value in d["realtime_endpoints"].items():
            self.assertIn("%s: '%s'" % (key, value), ts, key)
        self.assertRegex(ts, r"live_ms:\s*%d\b" % d["polling"]["live_ms"])
        self.assertRegex(ts, r"realtime_ms:\s*%d\b" % d["polling"]["realtime_ms"])


class BackendTests(unittest.TestCase):
    def test_the_exported_files_start_without_config_json(self):
        tmp = tempfile.mkdtemp(prefix="eko-noconfig-")
        try:
            for name in LISTED:
                copy_listed(name, tmp)                                  # every listed file, and no config.json
            self.assertFalse(os.path.exists(os.path.join(tmp, "config.json")))
            env = dict(os.environ, EKO_NOTIFICATION_DB=os.path.join(tmp, "n.sqlite3"), PYTHONDONTWRITEBYTECODE="1")
            code = ("import sys; sys.path.insert(0, %r); import main; "
                    "print(main.CONFIG['project_name'] == '', main.CONFIG['chat'].get('allowed_projects'), main.CONFIG['polling']['live_ms'])" % tmp)
            r = subprocess.run([sys.executable, "-I", "-c", code], cwd=tmp, env=env, capture_output=True, text=True, timeout=180)
            self.assertEqual((r.returncode, r.stdout.strip().splitlines()[-1:]), (0, ["True None 5000"]), (r.stderr or r.stdout)[-800:])
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


class ProjectBoardsTests(unittest.TestCase):
    def setUp(self):
        os.environ.setdefault("EKO_NOTIFICATION_DB", os.path.join(tempfile.gettempdir(), "eko-site-defaults-test.sqlite3"))
        import main
        self.main = main

    def test_a_project_board_becomes_a_chat_board(self):
        got = self.main.project_power_boards([{"name": " MCC 1 ", "liveKey": "mcc1", "historyKey": "Hourly_EC_MCC1_his", "meter": "PMU09"}])
        self.assertEqual(got, [{"name": "MCC 1", "live": "mcc1", "history": "Hourly_EC_MCC1_his"}])

    def test_a_board_without_a_name_or_an_hourly_series_or_with_a_odd_key_is_left_out(self):
        bad = [{"liveKey": "a", "historyKey": "a_his"}, {"name": "B", "liveKey": "b"}, {"name": "C", "liveKey": "c d", "historyKey": "c_his"},
               {"name": "D", "liveKey": "d", "historyKey": "../x"}, "text", None, {"name": "", "liveKey": "e", "historyKey": "e_his"}]
        self.assertEqual(self.main.project_power_boards(bad), [])
        self.assertEqual(self.main.project_power_boards("nope"), [])

    def test_the_project_value_reaches_the_merged_settings_and_a_project_without_boards_has_none(self):
        base = sd.defaults()
        with_boards = self.main.merge_project_settings(base, {"finProjectName": "p", "finPowerBoards": [{"name": "X", "liveKey": "x", "historyKey": "x_his"}]}, isolated=True)
        self.assertEqual(with_boards["power_boards"], [{"name": "X", "live": "x", "history": "x_his"}])
        self.assertEqual(self.main.merge_project_settings(base, {"finProjectName": "p"}, isolated=True)["power_boards"], [])


if __name__ == "__main__":
    unittest.main()
