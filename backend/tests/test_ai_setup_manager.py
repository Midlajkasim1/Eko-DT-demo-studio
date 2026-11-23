"""The whole setup flow (backend/local_ai/setup_manager.py) with fakes: a fake platform strategy, a fake Docker Engine (FakeEngine) and a fake Ollama server (a real loopback HTTP
server). Nothing real is installed, started or downloaded."""
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)

from ai_fakes import FakeEngine, FakeStrategy  # noqa: E402
from ai_ollama_fake import CONFIG, FakeOllama  # noqa: E402
from local_ai import constants as C  # noqa: E402
from local_ai import platform_detector as pd  # noqa: E402
from local_ai.docker_manager import DockerManager  # noqa: E402
from local_ai.errors import ApprovalDeclined, RestartRequired, SetupError  # noqa: E402
from local_ai.logger import Reporter  # noqa: E402
from local_ai.ollama_manager import OllamaManager  # noqa: E402
from local_ai.setup_manager import EXIT_FAILED, EXIT_READY, EXIT_RESTART, SetupManager, load_strategy  # noqa: E402
from local_ai.setup_state import SetupState  # noqa: E402
from fake_credentials import PASSWORD, proxy_url  # noqa: E402

WIN = pd.PlatformInfo("windows", "x86_64", "11 (build 22631)", True)
OLD_NATIVE = {"chat": {"enabled": True, "local_ai_enabled_by_setup": True, "provider": "ollama", "base_url": "http://127.0.0.1:11434", "model": C.MODEL, "timeout_s": 90},
              "polling": {"live_ms": 7000}}


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.backend = os.path.join(self.tmp.name, "backend")
        self.data = os.path.join(self.tmp.name, "data")
        os.makedirs(self.backend)
        self.write(os.path.join(self.backend, "config.json"), CONFIG)
        self.fake = FakeOllama()
        self.fake.start()
        self.addCleanup(self.fake.stop)
        self.engine = FakeEngine()
        self.strategy = FakeStrategy(self.engine)
        self.said = []

    def write(self, path, data):
        with open(path, "w", encoding="utf-8") as f:
            json.dump(data, f)

    def local(self):
        path = os.path.join(self.backend, "config.local.json")
        if not os.path.exists(path):
            return None
        with open(path, encoding="utf-8") as f:
            return json.load(f)

    def manager(self, info=WIN, strategy="default", env=None):
        rep = Reporter(os.path.join(self.data, "logs"), say=self.said.append)
        state = SetupState(os.path.join(self.data, "setup-state.json"))
        return SetupManager(self.backend, info, self.strategy if strategy == "default" else strategy, env=env if env is not None else {"HOME": self.tmp.name}, run=self.engine, rep=rep,
                            state=state, data_dir=self.data, docker_factory=lambda prefix: DockerManager(prefix, self.engine, rep, probe=self.engine.probe),
                            ollama=OllamaManager(self.fake.base, rep, sleep=lambda s: None))

    def run_setup(self, **kw):
        return self.manager(**kw).run()

    def log_text(self):
        with open(os.path.join(self.data, "logs", "setup.log"), encoding="utf-8") as f:
            return f.read()


class FirstLaunchTests(Base):
    def test_a_first_launch_prepares_everything_in_order_and_records_the_managed_endpoint(self):
        self.assertEqual(self.run_setup(), EXIT_READY, self.said)
        self.assertEqual(self.engine.ran("pull"), [["pull", "ollama/ollama:0.40.16"]])
        self.assertEqual(self.engine.ran("volume", "create"), [["volume", "create", "eko-dt-ollama-data"]])
        self.assertEqual(len(self.engine.ran("run")), 1)
        self.assertEqual(self.fake.models, [C.MODEL])
        chat = self.local()["chat"]
        self.assertEqual((chat["enabled"], chat["provider"], chat["base_url"], chat["local_ai_port"], chat["local_ai_enabled_by_setup"]), (True, "ollama", C.BASE_URL, 11435, True))
        self.assertEqual(self.said[0], C.MSG_PREPARING)
        order = [self.said.index(m) for m in (C.MSG_INSTALLING, C.MSG_DOWNLOADING, C.MSG_VERIFYING, C.MSG_READY)]
        self.assertEqual(order, sorted(order), "the messages come in the order of the work")
        self.assertEqual(SetupState(os.path.join(self.data, "setup-state.json")).next_step(), None, "every step is recorded as done")

    def test_the_backend_configuration_that_results_is_the_managed_endpoint_only(self):
        self.run_setup()
        from local_ai.health_check import backend_config_ok
        import config_overlay as co
        with open(os.path.join(self.backend, "config.json"), encoding="utf-8") as f:
            merged = co.apply_local(json.load(f), os.path.join(self.backend, "config.local.json"))[0]
        self.assertTrue(backend_config_ok(merged["chat"]).ok)

    def test_the_log_records_the_system_and_the_steps_and_nothing_secret(self):
        self.run_setup(env={"HOME": self.tmp.name, "HTTPS_PROXY": proxy_url()})
        text = self.log_text()
        self.assertIn("windows 11 (build 22631) (x86_64)", text)
        self.assertIn("health: container engine: ok", text)
        self.assertNotIn(PASSWORD, text)
        self.assertIn("-e HTTPS_PROXY=<hidden>", text)


class LaterLaunchTests(Base):
    def test_a_second_launch_downloads_creates_and_writes_nothing(self):
        self.run_setup()
        config_before = open(os.path.join(self.backend, "config.local.json"), "rb").read()
        n, requests = len(self.engine.log), len(self.fake.requests)
        self.assertEqual(self.run_setup(), EXIT_READY)
        self.assertEqual([a[0] for a in self.engine.log[n:] if a[0] in ("pull", "run", "rm", "start", "volume")] , ["volume"], "only the volume check")
        self.assertEqual(self.engine.ran("volume", "create"), [["volume", "create", "eko-dt-ollama-data"]], "created once, on the first launch")
        self.assertNotIn("/api/pull", [p for _, p in self.fake.paths()[requests:]])
        self.assertEqual(open(os.path.join(self.backend, "config.local.json"), "rb").read(), config_before)

    def test_a_stopped_container_is_started_and_the_model_is_not_downloaded_again(self):
        self.run_setup()
        self.engine.container["running"] = False
        self.assertEqual(self.run_setup(), EXIT_READY)
        self.assertEqual(len(self.engine.ran("run")), 1)
        self.assertEqual(len(self.engine.ran("start")), 1)
        self.assertEqual([p for _, p in self.fake.paths("POST")].count("/api/pull"), 1)


class ResumeTests(Base):
    def test_a_restart_is_requested_saved_and_the_next_launch_resumes_without_repeating_work(self):
        self.strategy.raises = RestartRequired("WSL 2 was installed and Windows must restart.")
        self.assertEqual(self.run_setup(), EXIT_RESTART)
        self.assertIn("Restart the computer, then start Eko-DT again", " ".join(self.said))
        state = SetupState(os.path.join(self.data, "setup-state.json"))
        self.assertEqual(state.restart_pending["reason"], "WSL 2 was installed and Windows must restart.")
        self.assertEqual(self.engine.log, [], "nothing else was attempted before the restart")
        self.assertIsNone(self.local())
        self.said.clear()
        self.assertEqual(self.run_setup(), EXIT_READY)                       # the launcher is started again after the restart
        self.assertIn("Resuming after the restart", self.log_text())
        self.assertIsNone(SetupState(os.path.join(self.data, "setup-state.json")).restart_pending)
        self.assertIsNotNone(self.local())

    def test_an_interrupted_model_download_continues_at_the_next_launch(self):
        self.fake.pull_error = "connection lost"
        self.assertEqual(self.run_setup(), EXIT_FAILED)
        state = SetupState(os.path.join(self.data, "setup-state.json"))
        self.assertEqual((state.status("model"), state.is_done("container")), ("failed", True))
        self.assertIsNone(self.local(), "nothing is turned on before the model is verified")
        self.fake.pull_error = None
        pulled = len(self.engine.ran("pull"))
        self.assertEqual(self.run_setup(), EXIT_READY)
        self.assertEqual(len(self.engine.ran("pull")), pulled, "the image is not downloaded again")
        self.assertEqual(len(self.engine.ran("run")), 1, "the container is not created again")
        self.assertEqual(self.fake.models, [C.MODEL])

    def test_a_declined_approval_changes_nothing_and_is_retried_next_time(self):
        self.strategy.raises = ApprovalDeclined("Administrator approval was not given, so nothing was installed.")
        self.assertEqual(self.run_setup(), EXIT_FAILED)
        self.assertIn("nothing was installed", " ".join(self.said))
        self.assertEqual(self.run_setup(), EXIT_READY)


class FailureTests(Base):
    def test_an_unsupported_platform_stops_before_anything_is_run(self):
        info = pd.detect(pd.Facts("Linux", "x86_64", os_release='NAME="Fedora Linux"\nVERSION_ID="40"\nID=fedora\n'))
        self.assertEqual(self.run_setup(info=info), EXIT_FAILED)
        self.assertEqual((self.strategy.calls, self.engine.log), (0, []))
        self.assertIn("not supported yet", " ".join(self.said))
        self.assertIn(C.MSG_FAILED, " ".join(self.said))

    def test_a_platform_without_a_strategy_is_a_clear_error(self):
        with self.assertRaises(SetupError) as raised:
            load_strategy(pd.PlatformInfo("beos", "x86_64", "1", True))
        self.assertIn("not available", str(raised.exception))

    def test_an_engine_that_is_not_running_after_the_runtime_was_prepared_is_a_failure(self):
        self.engine.up = False
        self.assertEqual(self.run_setup(), EXIT_FAILED)
        self.assertIn("not running", " ".join(self.said))
        self.assertIsNone(self.local())

    def test_docker_desktop_as_the_engine_is_refused_and_nothing_is_created(self):
        self.engine.os_name = "Docker Desktop"
        self.assertEqual(self.run_setup(), EXIT_FAILED)
        self.assertIn("does not use Docker Desktop", " ".join(self.said))
        self.assertEqual((self.engine.ran("run"), self.engine.ran("pull"), self.engine.ran("volume", "create")), ([], [], []))

    def test_a_port_held_by_something_else_is_reported_and_never_worked_around(self):
        self.engine.port_held = True
        self.assertEqual(self.run_setup(), EXIT_FAILED)
        self.assertIn("11435", " ".join(self.said))
        self.assertEqual(self.engine.ran("run"), [])
        self.assertEqual(self.engine.ran("rm"), [])
        self.assertEqual(self.fake.requests, [], "no Ollama anywhere was contacted")
        self.assertIsNone(self.local())

    def test_an_unexpected_error_is_a_failure_with_the_log_pointed_to_never_a_traceback(self):
        manager = self.manager()
        manager.ollama.wait_ready = lambda *a, **k: (_ for _ in ()).throw(RuntimeError("boom"))
        self.assertEqual(manager.run(), EXIT_FAILED)
        self.assertNotIn("Traceback", " ".join(self.said))
        self.assertIn(C.MSG_FAILED, " ".join(self.said))
        self.assertIn("RuntimeError", self.log_text())

    def test_a_container_that_runs_but_does_not_answer_is_reported_with_its_log_in_the_diagnostics(self):
        self.fake.stop()
        manager = self.manager()
        manager.ollama = OllamaManager(self.fake.base, manager.rep, sleep=lambda s: None)
        manager.ollama.wait_ready = lambda *a, **k: False
        self.assertEqual(manager.run(), EXIT_FAILED)
        self.assertIn("does not answer", " ".join(self.said))
        self.assertIn("container log: log line", self.log_text())

    def test_a_model_that_does_not_answer_the_test_question_turns_nothing_on(self):
        self.fake.chat_done = False
        self.assertEqual(self.run_setup(), EXIT_FAILED)
        self.assertIn("did not answer a test question", " ".join(self.said))
        self.assertIsNone(self.local(), "the assistant is only turned on after the model was verified")
        self.fake.tools, self.fake.chat_done = False, True
        self.assertEqual(self.run_setup(), EXIT_FAILED)
        self.assertIn("tools", " ".join(self.said))
        self.assertIsNone(self.local())

    def test_a_custom_model_is_refused_with_the_reason(self):
        self.write(os.path.join(self.backend, "config.json"), dict(CONFIG, chat=dict(CONFIG["chat"], provider="ollama", model="llama3.1:8b")))
        self.assertEqual(self.run_setup(), EXIT_FAILED)
        self.assertIn("only qwen3:4b is downloaded", " ".join(self.said))
        self.assertEqual(self.engine.log, [])


class StaleConfigTests(Base):
    def test_a_failure_switches_a_native_endpoint_off_and_keeps_every_other_setting(self):
        self.write(os.path.join(self.backend, "config.local.json"), OLD_NATIVE)
        self.engine.up = False
        self.assertEqual(self.run_setup(), EXIT_FAILED)
        local = self.local()
        self.assertEqual(local["chat"], dict(OLD_NATIVE["chat"], provider="rules"))
        self.assertEqual(local["polling"], OLD_NATIVE["polling"])
        self.assertTrue(os.path.exists(os.path.join(self.backend, "config.local.json.pre-local-ai.bak")), "the original was backed up once")

    def test_the_retry_that_works_replaces_the_stale_endpoint_with_the_managed_one(self):
        self.write(os.path.join(self.backend, "config.local.json"), OLD_NATIVE)
        self.engine.up = False
        self.run_setup()
        self.engine.up = True
        self.assertEqual(self.run_setup(), EXIT_READY)
        chat = self.local()["chat"]
        self.assertEqual((chat["provider"], chat["base_url"], chat["timeout_s"]), ("ollama", C.BASE_URL, 90))

    def test_a_failed_setup_never_writes_config_json_and_creates_no_local_file(self):
        with open(os.path.join(self.backend, "config.json"), "rb") as f:
            shipped = f.read()
        self.engine.up = False
        self.assertEqual(self.run_setup(), EXIT_FAILED)
        with open(os.path.join(self.backend, "config.json"), "rb") as f:
            self.assertEqual(f.read(), shipped)
        self.assertEqual(sorted(os.listdir(self.backend)), ["config.json"])

    def test_the_managed_endpoint_itself_is_left_alone_when_the_setup_fails(self):
        self.run_setup()
        before = open(os.path.join(self.backend, "config.local.json"), "rb").read()
        self.engine.up = False
        self.assertEqual(self.run_setup(), EXIT_FAILED)
        self.assertEqual(open(os.path.join(self.backend, "config.local.json"), "rb").read(), before)

    def test_environment_variables_do_not_redirect_the_setup_or_the_endpoint(self):
        env = {"HOME": self.tmp.name, "OLLAMA_BASE_URL": "http://127.0.0.1:11434", "LLM_PROVIDER": "ollama", "LLM_ENABLED": "true"}
        self.assertEqual(self.run_setup(env=env), EXIT_READY)
        self.assertEqual(self.local()["chat"]["base_url"], C.BASE_URL)


class ConfigurationGateTests(Base):
    def test_an_administrators_off_installs_and_starts_nothing(self):
        for chat in (dict(CONFIG["chat"], local_ai="off"), dict(CONFIG["chat"], enabled=False, local_ai_enabled_by_setup=True)):
            self.write(os.path.join(self.backend, "config.json"), dict(CONFIG, chat=chat))
            self.assertEqual(self.run_setup(), EXIT_READY)
            self.assertEqual((self.strategy.calls, self.engine.log, self.fake.requests), (0, [], []))
            self.assertNotIn(C.MSG_READY, self.said, "it is not announced as ready when nothing was prepared")
            if os.path.exists(os.path.join(self.backend, "config.local.json")):
                os.remove(os.path.join(self.backend, "config.local.json"))

    def test_an_older_folder_that_never_opted_in_is_left_exactly_as_it_is(self):
        chat = {k: v for k, v in CONFIG["chat"].items() if k != "local_ai"}
        self.write(os.path.join(self.backend, "config.json"), dict(CONFIG, chat=chat))
        before = sorted(os.listdir(self.backend))
        self.assertEqual(self.run_setup(), EXIT_READY)
        self.assertEqual((self.strategy.calls, self.engine.log, self.fake.requests), (0, [], []))
        self.assertEqual(sorted(os.listdir(self.backend)), before, "nothing was created next to config.json")

    def test_the_environment_kill_switch_is_respected(self):
        self.assertEqual(self.run_setup(env={"HOME": self.tmp.name, "LLM_ENABLED": "false"}), EXIT_READY)
        self.assertEqual((self.strategy.calls, self.engine.log), (0, []))

    def test_unrelated_settings_and_credentials_references_in_the_local_file_are_never_touched(self):
        mine = {"fin_server_url": "https://10.207.200.85", "notification_db_path": "D:\\eko\\n.db", "chat": {"api_key_env": "CORP_LLM_KEY", "allowed_projects": ["ekoHospital"]}}
        self.write(os.path.join(self.backend, "config.local.json"), mine)
        self.assertEqual(self.run_setup(), EXIT_READY)
        got = self.local()
        self.assertEqual((got["fin_server_url"], got["notification_db_path"]), (mine["fin_server_url"], mine["notification_db_path"]))
        self.assertEqual((got["chat"]["api_key_env"], got["chat"]["allowed_projects"]), ("CORP_LLM_KEY", ["ekoHospital"]))
        with open(os.path.join(self.backend, "config.json"), encoding="utf-8") as f:
            self.assertEqual(json.load(f), CONFIG, "config.json is never written")

    def test_an_unreadable_configuration_is_a_failure_that_touches_nothing(self):
        with open(os.path.join(self.backend, "config.json"), "w") as f:
            f.write("{ not json")
        self.assertEqual(self.run_setup(), EXIT_FAILED)
        self.assertEqual((self.strategy.calls, self.engine.log), (0, []))
        with open(os.path.join(self.backend, "config.local.json"), "w") as f:
            f.write("{ oops")
        self.write(os.path.join(self.backend, "config.json"), CONFIG)
        self.assertEqual(self.run_setup(), EXIT_FAILED)
        with open(os.path.join(self.backend, "config.local.json")) as f:
            self.assertEqual(f.read(), "{ oops")


class OlderBuildConfigTests(Base):
    """A folder set up by an earlier build that wrote its AI settings into config.json: they move to config.local.json the first time this setup runs (if config.json still has them, for
    example when the user kept the old file at extraction), so the next update cannot take them away. (Ported from the earlier setup's tests.)"""
    OLD = {"enabled": True, "provider": "ollama", "base_url": "http://127.0.0.1:11434", "model": C.MODEL, "local_ai": "auto", "local_ai_enabled_by_setup": True}

    def config_json(self, **chat):
        self.write(os.path.join(self.backend, "config.json"), dict(CONFIG, polling={"live_ms": 777}, chat=dict(CONFIG["chat"], **chat)))

    def merged_chat(self):
        import config_overlay as co
        with open(os.path.join(self.backend, "config.json"), encoding="utf-8") as f:
            return co.apply_local(json.load(f), os.path.join(self.backend, "config.local.json"))[0]["chat"]

    def local_bytes(self):
        with open(os.path.join(self.backend, "config.local.json"), "rb") as f:
            return f.read()

    def test_the_ai_settings_of_the_old_build_are_kept_and_only_those_then_pointed_at_the_managed_endpoint(self):
        self.config_json(**self.OLD, timeout_s=77)
        with open(os.path.join(self.backend, "config.json"), "rb") as f:
            shipped = f.read()
        self.assertEqual(self.run_setup(), EXIT_READY, self.said)
        self.assertEqual(self.local(), {"chat": {"enabled": True, "provider": "ollama", "base_url": C.BASE_URL, "local_ai_enabled_by_setup": True, "local_ai_port": C.HOST_PORT}})
        with open(os.path.join(self.backend, "config.json"), "rb") as f:
            self.assertEqual(f.read(), shipped, "config.json is never written")
        self.assertIn("were kept in config.local.json", self.log_text())

    def test_the_old_installation_then_survives_the_update_that_replaces_its_config_json(self):
        self.config_json(**self.OLD)
        self.run_setup()
        self.write(os.path.join(self.backend, "config.json"), CONFIG)                    # the update
        before = self.local_bytes()
        self.fake.requests.clear()
        self.assertEqual(self.run_setup(), EXIT_READY, self.said)
        self.assertEqual(self.local_bytes(), before)
        chat = self.merged_chat()
        self.assertEqual((chat["enabled"], chat["model"], chat["provider"]), (True, C.MODEL, "ollama"))
        self.assertNotIn("/api/pull", [p for _, p in self.fake.paths()], "the model is not downloaded again")

    def test_an_off_in_the_old_config_json_becomes_durable_and_is_respected(self):
        self.config_json(local_ai="off")
        self.assertEqual(self.run_setup(), EXIT_READY)
        self.assertEqual((self.strategy.calls, self.engine.log, self.fake.requests), (0, [], []))
        self.assertEqual(self.local(), {"chat": {"local_ai": "off"}})
        self.write(os.path.join(self.backend, "config.json"), CONFIG)                    # the update brings back "auto"
        self.assertEqual(self.run_setup(), EXIT_READY)
        self.assertEqual((self.strategy.calls, self.engine.log, self.fake.requests), (0, [], []))
        self.assertEqual(self.merged_chat()["local_ai"], "off")

    def test_a_provider_chosen_by_hand_in_config_json_is_kept_too_and_nothing_is_prepared(self):
        self.config_json(enabled=True, provider="openai_compatible", base_url="https://llm.corp/v1", model="gpt-corp")
        self.assertEqual(self.run_setup(), EXIT_READY)
        self.assertEqual(self.local(), {"chat": {"enabled": True, "provider": "openai_compatible", "base_url": "https://llm.corp/v1", "model": "gpt-corp"}})
        self.assertEqual((self.strategy.calls, self.engine.log), (0, []))

    def test_a_shipped_config_has_nothing_to_keep_and_creates_no_file_before_a_successful_setup(self):
        self.engine.up = False
        self.assertEqual(self.run_setup(), EXIT_FAILED)
        self.assertEqual(sorted(os.listdir(self.backend)), ["config.json"])
        self.engine.up = True
        self.assertEqual(self.run_setup(), EXIT_READY, self.said)
        self.assertEqual(sorted(os.listdir(self.backend)), ["config.json", "config.local.json"])

    def test_an_existing_local_file_is_never_overridden_by_the_old_settings(self):
        self.config_json(**self.OLD)
        self.write(os.path.join(self.backend, "config.local.json"), {"chat": {"local_ai": "off"}})
        before = self.local_bytes()
        self.assertEqual(self.run_setup(), EXIT_READY)
        self.assertEqual(self.local_bytes(), before)
        self.assertEqual((self.strategy.calls, self.engine.log), (0, []))


class NeverNativeTests(Base):
    def test_the_only_ollama_contacted_is_the_one_it_was_given_and_never_a_native_port(self):
        self.assertEqual(self.run_setup(), EXIT_READY)
        self.assertNotEqual(self.fake.port, 11434)
        self.assertTrue(self.fake.requests, "the managed Ollama was the one contacted")
        with self.assertRaises(ValueError):
            OllamaManager("http://127.0.0.1:11434")

    def test_no_docker_command_ever_names_a_native_ollama_or_docker_desktop(self):
        self.run_setup()
        joined = " ".join(" ".join(a) for a in self.engine.log).lower()
        for bad in ("docker desktop", "docker-desktop", "ollama serve", "11434:11434", ":11434/tcp"):
            self.assertNotIn(bad, joined)


if __name__ == "__main__":
    unittest.main()
