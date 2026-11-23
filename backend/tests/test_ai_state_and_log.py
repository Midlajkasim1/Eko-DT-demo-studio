"""Setup progress on disk (resume), the diagnostic log (redaction, rotation) and the app-data locations."""
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

from local_ai import constants as C  # noqa: E402
from local_ai import logger  # noqa: E402
from local_ai.setup_state import STEP_ORDER, SetupState  # noqa: E402
from fake_credentials import API_KEY, PASSWORD, TOKEN, proxy_url  # noqa: E402


class StateTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.path = os.path.join(self.tmp.name, "deep", "setup-state.json")

    def test_a_new_state_starts_at_the_first_step(self):
        s = SetupState(self.path)
        self.assertEqual((s.next_step(), s.status("runtime"), s.restart_pending), ("platform", None, None))

    def test_progress_is_saved_and_resumed_by_the_next_launch(self):
        s = SetupState(self.path)
        for step in STEP_ORDER[:3]:
            s.mark_done(step, "ok")
        again = SetupState(self.path)                                    # the next launch
        self.assertTrue(again.is_done("engine"))
        self.assertEqual(again.next_step(), STEP_ORDER[3])

    def test_a_failure_is_recorded_and_the_step_is_not_done(self):
        s = SetupState(self.path)
        s.mark_failed("model", "download stopped")
        self.assertEqual((s.status("model"), s.is_done("model"), s.next_step()), ("failed", False, "platform"))
        self.assertEqual(SetupState(self.path).data["steps"]["model"]["detail"], "download stopped")

    def test_a_restart_request_survives_until_it_is_cleared(self):
        s = SetupState(self.path)
        s.request_restart("WSL was installed")
        self.assertEqual(SetupState(self.path).restart_pending["reason"], "WSL was installed")
        again = SetupState(self.path)
        again.clear_restart()
        self.assertIsNone(SetupState(self.path).restart_pending)

    def test_a_damaged_file_is_set_aside_and_the_setup_starts_over(self):
        os.makedirs(os.path.dirname(self.path))
        with open(self.path, "w") as f:
            f.write("{ not json")
        s = SetupState(self.path)
        self.assertEqual(s.next_step(), "platform")
        self.assertTrue(os.path.exists(self.path + ".bad"))

    def test_another_format_version_is_not_trusted(self):
        os.makedirs(os.path.dirname(self.path))
        with open(self.path, "w") as f:
            json.dump({"version": 99, "steps": {"platform": {"status": "done"}}}, f)
        self.assertFalse(SetupState(self.path).is_done("platform"))

    def test_writes_are_atomic_and_leave_no_temporary_file(self):
        s = SetupState(self.path)
        s.mark_done("platform")
        self.assertEqual(sorted(os.listdir(os.path.dirname(self.path))), ["setup-state.json"])


class LoggerTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.said = []
        self.rep = logger.Reporter(self.tmp.name, say=self.said.append)

    def text(self):
        with open(self.rep.path, encoding="utf-8") as f:
            return f.read()

    def test_user_messages_are_shown_and_logged_while_detail_is_only_logged(self):
        self.rep.user(C.MSG_PREPARING)
        self.rep.debug("technical detail")
        self.assertEqual(self.said, [C.MSG_PREPARING])
        self.assertIn("technical detail", self.text())
        self.assertIn("USER Preparing the AI environment...", self.text())

    def test_credentials_never_reach_the_log(self):
        bearer, kv, hf = TOKEN + "-bearer", PASSWORD + "-kv", TOKEN + "-hf"
        for secret in ("Authorization: Bearer " + bearer, "password=" + kv, "HF_TOKEN=" + hf, proxy_url() + "/", "api_key: " + API_KEY, "HTTPS_PROXY=" + proxy_url(1, "host.example.test")):
            self.rep.info("trying " + secret)
        text = self.text()
        for leaked in (bearer, kv, hf, PASSWORD, API_KEY):
            self.assertNotIn(leaked, text, leaked)
        self.assertIn("<hidden>", text)

    def test_commands_are_described_without_environment_values(self):
        shown = logger.describe(["docker", "run", "-e", "HTTPS_PROXY=" + proxy_url(3128), "-e", "NO_PROXY=localhost", "--env", "API_KEY=" + API_KEY, "-p", "127.0.0.1:11435:11434", "img"])
        self.assertNotIn(PASSWORD, shown)
        self.assertNotIn(API_KEY, shown)
        self.assertNotIn("localhost", shown)
        self.assertIn("-p 127.0.0.1:11435:11434 img", shown)

    def test_the_log_is_rotated_so_it_cannot_grow_without_limit(self):
        os.makedirs(self.tmp.name, exist_ok=True)
        with open(self.rep.path, "w") as f:
            f.write("x" * (logger.MAX_LOG_BYTES + 10))
        self.rep.info("fresh")
        self.assertTrue(os.path.exists(self.rep.path + ".1"))
        self.assertEqual(self.text().count("fresh"), 1)

    def test_a_log_that_cannot_be_written_never_stops_the_setup(self):
        blocked = os.path.join(self.tmp.name, "file")
        open(blocked, "w").close()
        rep = logger.Reporter(os.path.join(blocked, "inside"), say=self.said.append)       # a folder cannot be created under a file
        rep.info("still fine")
        rep.user("shown anyway")
        self.assertEqual(self.said[-1], "shown anyway")


class AppDataTests(unittest.TestCase):
    def test_each_platform_has_its_own_per_user_folder_outside_the_eko_dt_folder(self):
        self.assertEqual(C.app_data_dir({"LOCALAPPDATA": r"C:\Users\a\AppData\Local"}, "win32"), os.path.join(r"C:\Users\a\AppData\Local", "EKO-DT"))
        self.assertEqual(C.app_data_dir({"HOME": "/Users/a"}, "darwin"), os.path.join("/Users/a", "Library", "Application Support", "EKO-DT"))
        self.assertEqual(C.app_data_dir({"HOME": "/home/a"}, "linux"), os.path.join("/home/a", ".local", "share", "EKO-DT"))
        self.assertEqual(C.app_data_dir({"HOME": "/home/a", "XDG_DATA_HOME": "/data"}, "linux"), os.path.join("/data", "EKO-DT"))

    def test_an_explicit_data_folder_wins_everywhere(self):
        for platform in ("win32", "darwin", "linux"):
            self.assertEqual(C.app_data_dir({"EKO_DT_DATA": "D:\\EkoData", "LOCALAPPDATA": "C:\\x", "HOME": "/h"}, platform), "D:\\EkoData")
        self.assertNotEqual(C.app_data_dir({"EKO_DT_DATA": "", "HOME": "/h"}, "linux"), "")

    def test_the_managed_ai_is_one_fixed_specification(self):
        self.assertEqual((C.IMAGE, C.CONTAINER, C.VOLUME, C.MODEL), ("ollama/ollama:0.40.16", "eko-dt-ollama", "eko-dt-ollama-data", "qwen3:4b"))
        self.assertEqual((C.HOST, C.HOST_PORT, C.CONTAINER_PORT, C.BASE_URL), ("127.0.0.1", 11435, 11434, "http://127.0.0.1:11435"))
        self.assertFalse(C.IMAGE.endswith(":latest") or ":" not in C.IMAGE)


if __name__ == "__main__":
    unittest.main()
