"""The local AI step of Start_Viewer_Windows.bat and of backend/start_viewer.py: backend/local_ai_setup.py. Docker is the only Ollama.

Run from backend/:   python -m unittest tests.test_local_ai_setup
The setup reads the configuration, decides whether it may act at all (an administrator's choice is never overridden), prepares Ollama in Docker from the package
eko-llm/, checks the API and the model with a real question, and only then turns the assistant on in config.local.json (a key-level merge). Every failure is a
warning and exit code 1: Eko-DT then starts in rules-only mode. The Docker scenarios (layouts, native Ollama beside it, environment variables, retries) are in
test_local_ai_docker.py; this file holds the configuration policy.

Nothing here touches a real Ollama, Docker, the network or the real config: ai_support has the fakes, and the config is a throwaway file.
"""
import json
import os
import sys
import tempfile
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)

import local_ai_setup as las  # noqa: E402
import start_viewer  # noqa: E402
from ai_support import CONFIG, MODEL, DockerBase, write_package  # noqa: E402


class RecordedPortTests(unittest.TestCase):
    """The Docker Ollama may have to use another port than 11434; chat.local_ai_port records it, and the backend requires it (eko_chat_llm.effective)."""

    def chat(self, **kw):
        return {"enabled": True, "provider": "ollama", "model": MODEL, "local_ai": "auto", **kw}

    def test_a_base_url_on_the_recorded_port_is_still_the_setups_own(self):
        plan = las.decide({"chat": self.chat(base_url="http://127.0.0.1:11435", local_ai_port=11435)}, {})
        self.assertIsNone(plan["skip"])
        self.assertEqual(plan["port"], 11435)

    def test_any_other_connection_is_replaced_by_the_docker_one_and_is_not_a_reason_to_skip(self):
        for url in ("http://127.0.0.1:11436", "http://127.0.0.1:11435", "http://10.0.0.5:11435", "http://ollama.internal:11434", "https://localhost:11434"):
            cfg = {"chat": self.chat(base_url=url, local_ai_port=11435)}
            plan = las.decide(cfg, {})
            self.assertIsNone(plan["skip"], url)
            new, changes = las.merge(cfg, plan, "http://127.0.0.1:11435", 11435)
            self.assertEqual(new["chat"]["base_url"], "http://127.0.0.1:11435", url)

    def test_merge_follows_the_port_and_records_it_and_a_second_run_writes_nothing(self):
        cfg = {"chat": {"enabled": False, "provider": "rules", "base_url": "http://localhost:11434/v1", "model": MODEL, "local_ai": "auto"}}
        new, changes = las.merge(cfg, las.decide(cfg, {}), "http://127.0.0.1:11435", 11435)
        self.assertEqual((new["chat"]["base_url"], new["chat"]["local_ai_port"]), ("http://127.0.0.1:11435", 11435))
        again, changes = las.merge(new, las.decide(new, {}), "http://127.0.0.1:11435", 11435)
        self.assertEqual((again, changes), (new, []))
        back, changes = las.merge(new, las.decide(new, {}), las.BASE_URL, 11434)       # the first port is free again
        self.assertEqual((back["chat"]["base_url"], back["chat"]["local_ai_port"]), (las.BASE_URL, 11434))

    def test_ollama_base_url_in_the_environment_is_never_a_reason_to_skip_or_to_use_another_ollama(self):
        cfg = {"chat": self.chat()}
        for url in ("http://10.0.0.5:11434", "http://localhost:11434", "http://127.0.0.1:11434/v1/", "  ", "http://127.0.0.1:11500"):
            self.assertIsNone(las.decide(cfg, {"OLLAMA_BASE_URL": url})["skip"], url)

    def test_the_default_url_with_v1_is_not_rewritten(self):
        cfg = {"chat": {"enabled": True, "provider": "ollama", "base_url": "http://localhost:11434/v1", "model": MODEL, "local_ai": "auto"}}
        self.assertEqual(las.merge(cfg, las.decide(cfg, {}))[1], [])


class PolicyTests(unittest.TestCase):
    """decide(): who may change what. An administrator's choice is never overridden."""

    def d(self, chat=None, env=None, **top):
        cfg = dict(top)
        if chat is not None:
            cfg["chat"] = chat
        return las.decide(cfg, env or {})

    def test_the_exports_default_is_to_set_up(self):
        got = self.d(CONFIG["chat"])
        self.assertIsNone(got["skip"])
        self.assertEqual((got["provider"], got["model"], got["model_managed"]), ("rules", MODEL, True))

    def test_the_default_model_is_qwen3_4b(self):
        self.assertEqual(las.MODEL, "qwen3:4b")
        self.assertEqual(self.d(CONFIG["chat"])["model"], "qwen3:4b")

    def test_ollama_model_in_the_environment_follows_the_backend_and_is_never_imported(self):
        got = self.d(CONFIG["chat"], {"OLLAMA_MODEL": "llama3.1:8b"})
        self.assertEqual((got["model"], got["model_managed"]), ("llama3.1:8b", False))
        got = self.d(CONFIG["chat"], {"OLLAMA_MODEL": "qwen3:4b"})
        self.assertEqual((got["model"], got["model_managed"]), ("qwen3:4b", True))
        self.assertEqual(self.d(CONFIG["chat"], {"OLLAMA_MODEL": "  "})["model"], "qwen3:4b")

    def test_off_and_not_opted_in_do_nothing(self):
        for chat in (dict(CONFIG["chat"], local_ai="off"), {k: v for k, v in CONFIG["chat"].items() if k != "local_ai"}, dict(CONFIG["chat"], local_ai="on"),
                     dict(CONFIG["chat"], local_ai=True)):
            self.assertIsNotNone(self.d(chat)["skip"], chat)
        self.assertIsNotNone(las.decide({}, {})["skip"])
        self.assertIsNotNone(las.decide(None, {})["skip"])

    def test_chat_the_administrator_switched_off_after_setup_stays_off(self):
        chat = dict(CONFIG["chat"], enabled=False, local_ai_enabled_by_setup=True)
        self.assertIn("turned off", self.d(chat)["skip"])
        self.assertIsNone(self.d(dict(chat, enabled=True))["skip"])

    def test_the_environment_kill_switch_and_another_provider_are_respected(self):
        for env in ({"LLM_ENABLED": "false"}, {"LLM_ENABLED": "0"}, {"LLM_PROVIDER": "rules"}, {"LLM_PROVIDER": "openai_compatible"}):
            self.assertIsNotNone(self.d(CONFIG["chat"], env)["skip"], env)
        self.assertIsNone(self.d(CONFIG["chat"], {"LLM_PROVIDER": "ollama", "LLM_ENABLED": "true"})["skip"])
        self.assertIsNotNone(self.d(dict(CONFIG["chat"], provider="openai_compatible"))["skip"])

    def test_a_model_the_administrator_chose_is_kept(self):
        got = self.d(dict(CONFIG["chat"], provider="ollama", model="llama3.1:8b"))
        self.assertEqual((got["model"], got["model_managed"]), ("llama3.1:8b", False))
        got = self.d(dict(CONFIG["chat"], provider="ollama", model=""))
        self.assertEqual((got["model"], got["model_managed"]), (MODEL, True))
        got = self.d(dict(CONFIG["chat"], provider="ollama", model=MODEL))
        self.assertEqual(got["model_managed"], True)


class MergeTests(unittest.TestCase):
    def test_the_assistant_is_turned_on_with_the_local_connection_and_nothing_else_changes(self):
        new, changes = las.merge(CONFIG, las.decide(CONFIG, {}))
        chat = new["chat"]
        self.assertEqual((chat["enabled"], chat["provider"], chat["base_url"], chat["model"]), (True, "ollama", "http://127.0.0.1:11434", MODEL))
        self.assertIs(chat["local_ai_enabled_by_setup"], True)
        for key in ("fast_router", "max_concurrent_llm", "api_key_env", "timeout_s", "allowed_projects", "local_ai"):
            self.assertEqual(chat[key], CONFIG["chat"][key], key)
        self.assertEqual({k: v for k, v in new.items() if k != "chat"}, {k: v for k, v in CONFIG.items() if k != "chat"})
        self.assertEqual(sorted(changes), ["base_url", "enabled", "local_ai_enabled_by_setup", "provider"])   # model: config.json already says qwen3:4b, so nothing is written
        self.assertEqual(CONFIG["chat"]["enabled"], False)                          # the input is not modified

    def test_a_configuration_already_in_place_is_not_changed(self):
        done = las.merge(CONFIG, las.decide(CONFIG, {}))[0]
        again, changes = las.merge(done, las.decide(done, {}))
        self.assertEqual((again, changes), (done, []))

    def test_custom_values_survive(self):
        cfg = {"chat": dict(CONFIG["chat"], enabled=True, provider="ollama", base_url="http://127.0.0.1:11434", model="llama3.1:8b", timeout_s=120, api_key_env="MY_KEY")}
        new, changes = las.merge(cfg, las.decide(cfg, {}))
        self.assertEqual((new, changes), (cfg, []))

    def test_an_enabled_rules_chat_gets_the_model_but_keeps_being_enabled_by_its_owner(self):
        cfg = {"chat": dict(CONFIG["chat"], enabled=True)}
        new, changes = las.merge(cfg, las.decide(cfg, {}))
        self.assertNotIn("local_ai_enabled_by_setup", new["chat"])                  # the administrator enabled it, not the setup
        self.assertEqual(new["chat"]["provider"], "ollama")

    def test_a_missing_chat_block_is_built_with_the_safe_defaults(self):
        cfg = {"project_name": "x", "chat": {"local_ai": "auto"}}
        new, _ = las.merge(cfg, las.decide(cfg, {}))
        self.assertEqual((new["chat"]["enabled"], new["chat"]["provider"], new["chat"]["model"]), (True, "ollama", MODEL))
        self.assertEqual(new["project_name"], "x")


class RunTests(DockerBase):
    """The whole step through the Docker path, for the configuration policy: what is written where, and what is left alone."""

    def docker_port(self):
        return self.docker.container["port"]

    def local_chat_after_a_setup(self):
        port = self.docker_port()
        return {"enabled": True, "local_ai_enabled_by_setup": True, "provider": "ollama", "base_url": f"http://127.0.0.1:{port}", "local_ai_port": port}

    def test_a_fresh_installation_gets_the_default_setup_and_config_json_is_never_written(self):
        write_package(self.root)
        shipped = self.config_bytes()[0]
        self.assertEqual(self.run_setup(), 0, self.text())
        self.assertEqual(self.config_bytes()[0], shipped)
        self.assertEqual(self.local(), {"chat": self.local_chat_after_a_setup()})
        got = self.config()["chat"]
        self.assertEqual((got["enabled"], got["provider"], got["model"], got["timeout_s"], got["local_ai"]), (True, "ollama", MODEL, 60, "auto"))

    def test_a_second_run_loads_creates_copies_and_writes_nothing(self):
        write_package(self.root)
        self.run_setup()
        first = self.config_bytes()
        self.fake.requests.clear()
        self.calls.clear()
        self.assertEqual(self.run_setup(), 0, self.text())
        self.assertEqual(self.calls, [])
        self.assertNotIn("/api/pull", [p for _, p in self.fake.paths()])
        self.assertEqual(self.config_bytes(), first)

    def test_other_settings_and_credentials_settings_survive_byte_for_byte_as_values(self):
        write_package(self.root)
        custom = dict(CONFIG, fin_server_url="https://10.207.200.85", custom_key={"nested": [1, 2, {"a": "ب"}]})
        custom["chat"] = dict(CONFIG["chat"], api_key_env="CORP_LLM_KEY", timeout_s=90, allowed_projects=["ekoHospital"])
        self.write_config(custom)
        self.run_setup()
        got = self.config()
        self.assertEqual(got["custom_key"], custom["custom_key"])
        self.assertEqual(got["fin_server_url"], "https://10.207.200.85")
        for key in ("api_key_env", "timeout_s", "allowed_projects"):
            self.assertEqual(got["chat"][key], custom["chat"][key], key)
        self.assertNotIn("api_key", got["chat"])
        with open(os.path.join(self.backend, "config.json"), encoding="utf-8") as f:
            self.assertEqual(json.load(f), custom)                                  # the shipped file is never rewritten

    def test_ai_the_administrator_disabled_is_left_alone_and_nothing_is_loaded(self):
        write_package(self.root)
        for chat in (dict(CONFIG["chat"], local_ai="off"), dict(CONFIG["chat"], enabled=False, local_ai_enabled_by_setup=True)):
            self.write_config({"chat": chat})
            before = self.config_bytes()
            self.assertEqual(self.run_setup(), 0)
            self.assertEqual((self.calls, self.docker.log, self.fake.requests, self.config_bytes()[0]), ([], [], [], before[0]))
            self.assertIsNotNone(self.config_bytes()[1])                            # the setting was moved to config.local.json, where an update cannot remove it
            os.remove(os.path.join(self.backend, "config.local.json"))
        self.write_config(CONFIG)
        self.assertEqual(self.run_setup({"LLM_ENABLED": "false"}), 0)
        self.assertEqual(self.calls, [])

    def test_an_older_folder_that_never_opted_in_is_not_changed(self):
        write_package(self.root)
        self.write_config({"chat": {k: v for k, v in CONFIG["chat"].items() if k != "local_ai"}})
        before = self.config_bytes()
        self.assertEqual(self.run_setup(), 0)
        self.assertEqual((self.calls, self.config_bytes()), ([], before))

    def test_a_remote_ollama_in_the_configuration_is_replaced_by_the_docker_one(self):
        write_package(self.root)
        self.write_config({"chat": dict(CONFIG["chat"], base_url="http://10.1.2.3:11434", provider="ollama", enabled=True, allow_remote_llm=True)})
        self.assertEqual(self.run_setup(), 0, self.text())
        port = self.docker_port()
        self.assertEqual((self.config()["chat"]["base_url"], self.config()["chat"]["local_ai_port"]), (f"http://127.0.0.1:{port}", port))

    def test_a_model_the_package_does_not_hold_is_a_warning_and_rules_only(self):
        write_package(self.root)
        mine = {"chat": {"enabled": True, "provider": "ollama", "base_url": "http://127.0.0.1:11434", "model": "llama3.1:8b", "timeout_s": 120, "api_key_env": "CORP_KEY"}}
        self.write_local(mine)
        self.assertEqual(self.run_setup(), 1)
        self.assertIn("llama3.1:8b", self.text())
        self.assertEqual(self.docker.ran("cp"), [])
        got = self.local()["chat"]
        self.assertEqual((got["provider"], got["model"], got["timeout_s"], got["api_key_env"]), ("rules", "llama3.1:8b", 120, "CORP_KEY"))


class UpdateTests(DockerBase):
    """Extracting a newer Eko-DT ZIP over an installation replaces config.json (the export writes it) and leaves config.local.json (the export never contains it).
    The setup records its settings in config.local.json only, so nothing it or the operator decided is lost by an update."""

    def setUp(self):
        super().setUp()
        write_package(self.root)

    def extract_update(self, shipped=None):
        """What extracting a newer ZIP does to the configuration files: config.json is replaced by the new release's, config.local.json is not in the ZIP."""
        newer = json.loads(json.dumps(shipped or CONFIG))
        newer["chat"]["timeout_s"] = 99                         # the release changed a default
        newer["new_release_setting"] = {"x": 1}                 # and added a setting
        self.write_config(newer)
        return newer

    def test_an_update_over_a_set_up_installation_keeps_the_assistant_working_without_a_new_setup(self):
        self.run_setup()
        local_before = self.config_bytes()[1]
        newer = self.extract_update()
        self.assertFalse(newer["chat"]["enabled"])                                   # the new config.json knows nothing of the setup
        self.fake.requests.clear()
        self.calls.clear()
        self.assertEqual(self.run_setup(), 0, self.text())
        self.assertEqual(self.calls, [])                                             # nothing loaded, created or copied
        self.assertNotIn("/api/pull", [p for _, p in self.fake.paths()])
        self.assertEqual(self.config_bytes()[1], local_before)                       # nothing rewritten
        got = self.config()
        self.assertEqual((got["chat"]["enabled"], got["chat"]["provider"], got["chat"]["model"]), (True, "ollama", MODEL))
        self.assertEqual((got["chat"]["timeout_s"], got["new_release_setting"]), (99, {"x": 1}))        # and the release's changes arrived

    def test_an_administrators_off_survives_an_update(self):
        self.write_local({"chat": {"local_ai": "off"}})
        before = self.config_bytes()
        self.extract_update()
        self.assertEqual(self.run_setup(), 0)
        self.assertEqual((self.calls, self.docker.log, self.fake.requests), ([], [], []))        # nothing loaded, started or even asked
        self.assertEqual(self.config_bytes()[1], before[1])
        self.assertEqual(self.config()["chat"]["local_ai"], "off")
        self.assertFalse(self.config()["chat"]["enabled"])

    def test_chat_the_administrator_turned_off_after_the_setup_stays_off_after_an_update(self):
        self.run_setup()
        port = self.docker_port()
        self.write_local({"chat": {"enabled": False, "local_ai_enabled_by_setup": True, "provider": "ollama", "base_url": f"http://127.0.0.1:{port}", "local_ai_port": port,
                                   "model": MODEL}})
        before = self.config_bytes()[1]
        self.extract_update()
        n = len(self.docker.log)
        self.fake.requests.clear()
        self.assertEqual(self.run_setup(), 0)
        self.assertEqual((self.docker.log[n:], self.fake.requests, self.config_bytes()[1]), ([], [], before))
        self.assertFalse(self.config()["chat"]["enabled"])

    def docker_port(self):
        return self.docker.container["port"]

    def test_another_provider_the_operator_chose_survives_an_update_and_is_not_set_up_over(self):
        self.write_local({"chat": {"enabled": True, "provider": "openai_compatible", "base_url": "https://llm.corp/v1", "model": "gpt-corp"}})
        before = self.config_bytes()[1]
        self.extract_update()
        self.assertEqual(self.run_setup(), 0)
        self.assertEqual((self.calls, self.fake.requests, self.config_bytes()[1]), ([], [], before))
        self.assertEqual(self.config()["chat"]["provider"], "openai_compatible")

    def test_credentials_and_unrelated_settings_in_the_local_file_are_never_touched(self):
        mine = {"fin_server_url": "https://10.207.200.85", "notification_db_path": "D:\\eko\\n.db", "custom": {"nested": [1, {"a": "ب"}]},
                "chat": {"api_key_env": "CORP_LLM_KEY", "allowed_projects": ["ekoHospital"]}}
        self.write_local(mine)
        self.assertEqual(self.run_setup(), 0, self.text())
        got = self.local()
        for key in ("fin_server_url", "notification_db_path", "custom"):
            self.assertEqual(got[key], mine[key], key)
        self.assertEqual((got["chat"]["api_key_env"], got["chat"]["allowed_projects"]), ("CORP_LLM_KEY", ["ekoHospital"]))
        self.assertEqual(got["chat"]["provider"], "ollama")                          # and the setup's own keys were added beside them
        self.assertNotIn('"api_key"', json.dumps(got))                               # (api_key_env, the NAME of a variable, is the only credential setting)
        with open(os.path.join(self.backend, "config.local.json"), encoding="utf-8") as f:
            self.assertIn("ب", f.read())                                            # not escaped away

    def test_a_local_file_that_was_there_before_is_backed_up_once_before_the_first_change(self):
        original = json.dumps({"chat": {"timeout_s": 5}}).encode()
        with open(os.path.join(self.backend, "config.local.json"), "wb") as f:
            f.write(original)
        self.run_setup()
        backup = os.path.join(self.backend, "config.local.json.pre-local-ai.bak")
        with open(backup, "rb") as f:
            self.assertEqual(f.read(), original)
        self.write_local({"chat": {"enabled": False, "local_ai_enabled_by_setup": False, "provider": "rules"}})      # a later state
        self.run_setup()
        with open(backup, "rb") as f:
            self.assertEqual(f.read(), original)                                    # never overwritten

    def test_a_local_file_that_cannot_be_read_is_not_touched_and_nothing_is_loaded(self):
        with open(os.path.join(self.backend, "config.local.json"), "w", encoding="utf-8") as f:
            f.write("{ oops")
        before = self.config_bytes()
        self.assertEqual(self.run_setup(), 1)
        self.assertEqual((self.calls, self.docker.log, self.fake.requests, self.config_bytes()), ([], [], [], before))
        self.assertTrue(any("config.local.json" in w for w in self.warnings()), self.warnings())

    def test_the_setup_after_a_failed_run_still_does_not_write_config_json(self):
        self.fake.chat_done = False                                                   # the model does not answer the test question
        before = self.config_bytes()
        self.assertEqual(self.run_setup(), 1)
        self.assertEqual(self.config_bytes(), before)                                # neither file exists or changed: rules-only, nothing half-configured

    def test_an_unreadable_configuration_is_left_alone(self):
        with open(os.path.join(self.backend, "config.json"), "w", encoding="utf-8") as f:
            f.write("{ not json")
        self.assertEqual(self.run_setup(), 1)
        self.assertEqual((self.docker.log, self.fake.requests), ([], []))            # nothing was loaded or asked for a config that cannot be read
        self.assertTrue(any("config.json" in w for w in self.warnings()))

    def test_an_unexpected_error_is_a_warning_not_a_traceback(self):
        ai = self.make()
        ai.model_names = mock.Mock(side_effect=RuntimeError("boom"))
        self.assertEqual(ai.run(), 1)
        self.assertTrue(any("RuntimeError" in w for w in self.warnings()), self.warnings())


class LegacyTests(DockerBase):
    """A folder set up by the build that wrote into config.json: its AI settings move to config.local.json the first time the new setup runs (if config.json still
    has them, e.g. the user kept the old file when asked), so the next update cannot take them away."""

    OLD = {"enabled": True, "provider": "ollama", "base_url": "http://127.0.0.1:11434", "model": MODEL, "local_ai": "auto", "local_ai_enabled_by_setup": True}

    def setUp(self):
        super().setUp()
        write_package(self.root)

    def test_the_ai_settings_of_the_old_build_are_kept_and_only_those_then_pointed_at_docker(self):
        self.write_config(dict(CONFIG, polling={"live_ms": 777}, chat=dict(CONFIG["chat"], **self.OLD, timeout_s=77)))
        self.assertEqual(self.run_setup(), 0, self.text())
        port = self.docker.container["port"]
        self.assertEqual(self.local(), {"chat": {"enabled": True, "provider": "ollama", "base_url": f"http://127.0.0.1:{port}", "local_ai_enabled_by_setup": True,
                                                 "local_ai_port": port}})
        self.assertIn("config.local.json", self.text())

    def test_the_old_installation_then_survives_the_update_that_replaces_its_config_json(self):
        self.write_config(dict(CONFIG, chat=dict(CONFIG["chat"], **self.OLD)))
        self.run_setup()
        self.write_config(CONFIG)                                                    # the update
        local_before = self.config_bytes()[1]
        self.fake.requests.clear()
        self.assertEqual(self.run_setup(), 0, self.text())
        self.assertEqual(self.config_bytes()[1], local_before)
        self.assertEqual((self.config()["chat"]["enabled"], self.config()["chat"]["model"]), (True, MODEL))
        self.assertNotIn("/api/pull", [p for _, p in self.fake.paths()])

    def test_an_off_in_the_old_config_json_becomes_durable_and_is_respected(self):
        self.write_config(dict(CONFIG, chat=dict(CONFIG["chat"], local_ai="off")))
        self.assertEqual(self.run_setup(), 0)
        self.assertEqual((self.calls, self.fake.requests), ([], []))
        self.assertEqual(self.local(), {"chat": {"local_ai": "off"}})
        self.write_config(CONFIG)                                                    # the update brings back "auto"
        self.assertEqual(self.run_setup(), 0)
        self.assertEqual((self.calls, self.fake.requests), ([], []))
        self.assertEqual(self.config()["chat"]["local_ai"], "off")

    def test_a_provider_chosen_by_hand_in_config_json_is_kept_too(self):
        self.write_config(dict(CONFIG, chat=dict(CONFIG["chat"], enabled=True, provider="openai_compatible", base_url="https://llm.corp/v1", model="gpt-corp")))
        self.assertEqual(self.run_setup(), 0)
        self.assertEqual(self.local(), {"chat": {"enabled": True, "provider": "openai_compatible", "base_url": "https://llm.corp/v1", "model": "gpt-corp"}})

    def test_a_shipped_config_has_nothing_to_keep_and_creates_no_file_before_a_successful_setup(self):
        self.assertEqual(las.legacy_ai_settings(CONFIG["chat"]), {})
        self.fake.chat_done = False                                                   # a setup that fails
        self.assertEqual(self.run_setup(), 1)
        self.assertEqual(sorted(os.listdir(self.backend)), ["config.json"])
        self.fake.chat_done = True
        self.assertEqual(self.run_setup(), 0)
        self.assertEqual(sorted(os.listdir(self.backend)), ["config.json", "config.local.json"])

    def test_an_existing_local_file_is_never_overridden_by_the_old_settings(self):
        self.write_config(dict(CONFIG, chat=dict(CONFIG["chat"], **self.OLD)))
        self.write_local({"chat": {"local_ai": "off"}})
        before = self.config_bytes()[1]
        self.assertEqual(self.run_setup(), 0)
        self.assertEqual(self.config_bytes()[1], before)

    def test_what_counts_as_an_old_setting(self):
        keep = las.legacy_ai_settings
        self.assertEqual(keep(dict(CONFIG["chat"], local_ai_enabled_by_setup=True, enabled=True, provider="ollama", model=MODEL, base_url="http://127.0.0.1:11434")),
                         {"enabled": True, "provider": "ollama", "base_url": "http://127.0.0.1:11434", "local_ai_enabled_by_setup": True})
        self.assertEqual(keep(dict(CONFIG["chat"], local_ai="off")), {"local_ai": "off"})
        self.assertEqual(keep({"local_ai": "auto", "enabled": False, "provider": "rules"}), {})
        self.assertEqual(keep(None), {})
        self.assertEqual(keep("text"), {})


class LocalhostOnlyTests(DockerBase):
    def test_only_loopback_is_ever_called(self):
        write_package(self.root)
        self.run_setup()
        self.assertTrue(self.fake.requests)
        for bad in ("http://10.0.0.5:11434", "http://example.com", "http://localhost:11434", "https://127.0.0.1:11434", "ftp://127.0.0.1"):
            with self.assertRaises(ValueError, msg=bad):
                las.LocalAI(self.backend, env={}, base_url=bad)

    def test_local_calls_do_not_go_through_a_proxy(self):
        # a proxy that does not exist is configured for the whole machine; a call to loopback must not be sent to it
        dead = {"HTTP_PROXY": "http://127.0.0.1:9", "HTTPS_PROXY": "http://127.0.0.1:9", "http_proxy": "http://127.0.0.1:9", "ALL_PROXY": "http://127.0.0.1:9"}
        with mock.patch.dict(os.environ, dead):
            ai = self.make(env=dict(dead))
            self.assertEqual(ai.call("GET", "/api/version")["version"], "0.40.14")
            self.assertNotIn("ProxyHandler", [type(h).__name__ for h in ai.local_opener.handlers])


class LogTests(DockerBase):
    def test_the_log_goes_where_it_is_told_else_next_to_the_notification_database(self):
        self.assertEqual(las.log_path({"EKO_LOCAL_AI_LOG_DIR": r"D:\logs"}), os.path.join(r"D:\logs", "local-ai-setup.log"))
        self.assertEqual(las.log_path({"LOCALAPPDATA": r"C:\Users\u\AppData\Local"}), os.path.join(r"C:\Users\u\AppData\Local", "EKO-DT", "logs", "local-ai-setup.log"))

    def test_what_happened_is_logged_and_nothing_secret_is(self):
        write_package(self.root)
        logs = os.path.join(self.root, "logs")
        ai = self.make(env={"EKO_LOCAL_AI_LOG_DIR": logs, "HTTPS_PROXY": "http://user:secret@proxy:8080"})
        ai.say_fn = None                                                              # the real output: the screen and the log file
        with mock.patch("builtins.print"):
            self.assertEqual(ai.run(), 0)
        with open(os.path.join(logs, "local-ai-setup.log"), encoding="utf-8") as f:
            text = f.read()
        self.assertIn("Local AI is ready", text)
        self.assertNotIn("secret", text)
        self.assertNotIn("proxy", text.lower())


class NoProxyTests(unittest.TestCase):
    def test_loopback_is_added_only_when_a_proxy_is_set(self):
        self.assertEqual(las.merged_no_proxy({}), "")
        self.assertEqual(las.merged_no_proxy({"NO_PROXY": "corp.local"}), "corp.local")
        self.assertEqual(las.merged_no_proxy({"HTTPS_PROXY": "http://p:1"}), "127.0.0.1,localhost")
        self.assertEqual(las.merged_no_proxy({"http_proxy": "http://p:1", "no_proxy": "corp.local,127.0.0.1"}), "corp.local,127.0.0.1,localhost")
        self.assertEqual(las.merged_no_proxy({"ALL_PROXY": "x", "NO_PROXY": " a , ,b "}), "a,b,127.0.0.1,localhost")


class NoNativeOllamaCodeTests(unittest.TestCase):
    """The setup has no way to install, start, download for or ask a native Ollama: those methods and constants are gone, not just unused."""

    def test_the_native_entry_points_do_not_exist(self):
        for name in ("find_ollama", "start", "install", "download_installer", "install_from", "run_installer", "pull", "warm_up", "check_exposure", "disk_free", "models_dir"):
            self.assertFalse(hasattr(las.LocalAI, name), name)
        for name in ("allowed_download_url", "CheckedRedirect", "INSTALLER_URL", "DEFAULT_URLS", "MIN_FREE_BYTES"):
            self.assertFalse(hasattr(las, name), name)


class StartViewerTests(unittest.TestCase):
    """backend/start_viewer.py runs the setup in a development checkout (no Start_Viewer_Windows.bat beside backend/); an export's batch file has already run it."""

    def run_prepare(self, bat, env=None, returncode=0, error=None):
        with tempfile.TemporaryDirectory() as root:
            backend = os.path.join(root, "backend")
            os.makedirs(backend)
            if bat:
                open(os.path.join(root, "Start_Viewer_Windows.bat"), "w").close()
            run = mock.Mock(return_value=mock.Mock(returncode=returncode), side_effect=error)
            with mock.patch.object(start_viewer, "HERE", backend), mock.patch.object(start_viewer.subprocess, "run", run), \
                    mock.patch.dict(os.environ, env or {}, clear=False), mock.patch("builtins.print") as printed:
                os.environ.pop("EKO_SKIP_LOCAL_AI", None) if not (env and "EKO_SKIP_LOCAL_AI" in env) else None
                start_viewer.prepare_local_ai()
            return run, printed, backend

    def test_a_development_checkout_runs_the_setup(self):
        run, printed, backend = self.run_prepare(bat=False)
        run.assert_called_once()
        self.assertEqual(run.call_args.args[0][1:], ["-m", "local_ai.cli", "setup"], "the new automatic setup, never the legacy Docker Desktop one")
        self.assertEqual(run.call_args.kwargs["cwd"], backend)
        printed.assert_not_called()

    def test_an_export_or_installation_does_not_run_it_twice(self):
        run, _, _ = self.run_prepare(bat=True)
        run.assert_not_called()

    def test_the_existing_skip_variable_is_respected(self):
        run, _, _ = self.run_prepare(bat=False, env={"EKO_SKIP_LOCAL_AI": "1"})
        run.assert_not_called()

    def test_a_failing_setup_is_a_warning_and_the_viewer_still_starts(self):
        _, printed, _ = self.run_prepare(bat=False, returncode=1)
        self.assertIn("rules only", printed.call_args.args[0])
        _, printed, _ = self.run_prepare(bat=False, error=OSError("no python"))
        self.assertIn("rules only", printed.call_args.args[0])


if __name__ == "__main__":
    unittest.main()
