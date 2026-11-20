"""The configuration policy of the local AI setup: backend/local_ai/config_policy.py, shared by every platform. Who may change what, and how config.local.json is read and written.

Run from backend/:   python -m unittest tests.test_config_policy
These tests were first written against the earlier Windows-only setup (removed in the legacy cleanup); they were ported here to the module the automatic setup really uses, with the managed
endpoint (127.0.0.1:11435) as the one endpoint. The policy: an administrator's choice is never overridden; the setup writes only config.local.json, key by key; an unreadable file
is never overwritten. Nothing here touches Docker, Ollama, the network or a real configuration.
"""
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)

import config_overlay as co  # noqa: E402
from ai_ollama_fake import CONFIG, MODEL  # noqa: E402
from local_ai import config_policy as cp  # noqa: E402
from local_ai import constants as C  # noqa: E402

PORT = C.HOST_PORT


class ManagedEndpointTests(unittest.TestCase):
    """chat.local_ai_port records where the managed Ollama answers; the backend requires it (eko_chat_llm.effective)."""

    def chat(self, **kw):
        return {"enabled": True, "provider": "ollama", "model": MODEL, "local_ai": "auto", **kw}

    def test_a_base_url_on_the_recorded_port_is_still_the_setups_own(self):
        plan = cp.decide({"chat": self.chat(base_url=C.BASE_URL, local_ai_port=PORT)}, {})
        self.assertIsNone(plan["skip"])
        self.assertEqual(plan["port"], PORT)

    def test_any_other_connection_is_replaced_by_the_managed_one_and_is_not_a_reason_to_skip(self):
        for url in ("http://127.0.0.1:11436", "http://127.0.0.1:11434", "http://10.0.0.5:11435", "http://ollama.internal:11434", "https://localhost:11434"):
            cfg = {"chat": self.chat(base_url=url, local_ai_port=PORT)}
            plan = cp.decide(cfg, {})
            self.assertIsNone(plan["skip"], url)
            new, changes = cp.merge(cfg, plan, C.BASE_URL, PORT)
            self.assertEqual(new["chat"]["base_url"], C.BASE_URL, url)
            self.assertIn("base_url", changes, url)

    def test_merge_records_the_endpoint_and_a_second_run_writes_nothing(self):
        cfg = {"chat": {"enabled": False, "provider": "rules", "base_url": "http://localhost:11434/v1", "model": MODEL, "local_ai": "auto"}}
        new, changes = cp.merge(cfg, cp.decide(cfg, {}), C.BASE_URL, PORT)
        self.assertEqual((new["chat"]["base_url"], new["chat"]["local_ai_port"]), (C.BASE_URL, PORT))
        self.assertIn("local_ai_port", changes)
        again, changes = cp.merge(new, cp.decide(new, {}), C.BASE_URL, PORT)
        self.assertEqual((again, changes), (new, []))

    def test_ollama_base_url_in_the_environment_is_never_a_reason_to_skip_or_to_use_another_ollama(self):
        cfg = {"chat": self.chat()}
        for url in ("http://10.0.0.5:11434", "http://localhost:11434", "http://127.0.0.1:11434/v1/", "  ", "http://127.0.0.1:11500", C.BASE_URL):
            self.assertIsNone(cp.decide(cfg, {"OLLAMA_BASE_URL": url})["skip"], url)

    def test_the_managed_url_with_v1_is_not_rewritten(self):
        cfg = {"chat": {"enabled": True, "provider": "ollama", "base_url": C.BASE_URL + "/v1", "model": MODEL, "local_ai": "auto", "local_ai_port": PORT}}
        self.assertEqual(cp.merge(cfg, cp.decide(cfg, {}), C.BASE_URL, PORT)[1], [])

    def test_same_url_ignores_case_a_trailing_slash_v1_and_localhost(self):
        for a, b in ((C.BASE_URL, C.BASE_URL + "/"), (C.BASE_URL, C.BASE_URL + "/v1"), ("http://localhost:11435", C.BASE_URL), ("HTTP://127.0.0.1:11435/", C.BASE_URL), (C.BASE_URL + "/v1/", C.BASE_URL)):
            self.assertTrue(cp.same_url(a, b), (a, b))
        for a, b in (("http://127.0.0.1:11434", C.BASE_URL), ("http://10.0.0.5:11435", C.BASE_URL), ("", C.BASE_URL), (None, C.BASE_URL)):
            self.assertFalse(cp.same_url(a, b), (a, b))


class PolicyTests(unittest.TestCase):
    """decide(): who may change what. An administrator's choice is never overridden."""

    def d(self, chat=None, env=None, **top):
        cfg = dict(top)
        if chat is not None:
            cfg["chat"] = chat
        return cp.decide(cfg, env or {})

    def test_the_exports_default_is_to_set_up(self):
        got = self.d(CONFIG["chat"])
        self.assertIsNone(got["skip"])
        self.assertEqual((got["provider"], got["model"], got["model_managed"]), ("rules", MODEL, True))

    def test_the_default_model_is_qwen3_4b(self):
        self.assertEqual(C.MODEL, "qwen3:4b")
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
        self.assertIsNotNone(cp.decide({}, {})["skip"])
        self.assertIsNotNone(cp.decide(None, {})["skip"])

    def test_chat_the_administrator_switched_off_after_setup_stays_off(self):
        chat = dict(CONFIG["chat"], enabled=False, local_ai_enabled_by_setup=True)
        self.assertIn("turned off", self.d(chat)["skip"])
        self.assertIsNone(self.d(dict(chat, enabled=True))["skip"])

    def test_the_environment_kill_switch_and_another_provider_are_respected(self):
        for env in ({"LLM_ENABLED": "false"}, {"LLM_ENABLED": "0"}, {"LLM_ENABLED": "off"}, {"LLM_PROVIDER": "rules"}, {"LLM_PROVIDER": "openai_compatible"}):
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

    def test_the_recorded_port_hint_is_only_a_plain_port_number(self):
        for bad in (True, "11435", 80, 70000, None, 11435.0):
            self.assertIsNone(self.d(dict(CONFIG["chat"], local_ai_port=bad))["port"], repr(bad))
        self.assertEqual(self.d(dict(CONFIG["chat"], local_ai_port=PORT))["port"], PORT)


class MergeTests(unittest.TestCase):
    def merged(self, cfg):
        return cp.merge(cfg, cp.decide(cfg, {}), C.BASE_URL, PORT)

    def test_the_assistant_is_turned_on_with_the_managed_connection_and_nothing_else_changes(self):
        new, changes = self.merged(CONFIG)
        chat = new["chat"]
        self.assertEqual((chat["enabled"], chat["provider"], chat["base_url"], chat["model"], chat["local_ai_port"]), (True, "ollama", C.BASE_URL, MODEL, PORT))
        self.assertIs(chat["local_ai_enabled_by_setup"], True)
        for key in ("fast_router", "max_concurrent_llm", "api_key_env", "timeout_s", "allowed_projects", "local_ai"):
            self.assertEqual(chat[key], CONFIG["chat"][key], key)
        self.assertEqual({k: v for k, v in new.items() if k != "chat"}, {k: v for k, v in CONFIG.items() if k != "chat"})
        self.assertEqual(sorted(changes), ["base_url", "enabled", "local_ai_enabled_by_setup", "local_ai_port", "provider"])   # model: config.json already says qwen3:4b
        self.assertEqual(CONFIG["chat"]["enabled"], False)                          # the input is not modified

    def test_a_configuration_already_in_place_is_not_changed(self):
        done = self.merged(CONFIG)[0]
        again, changes = self.merged(done)
        self.assertEqual((again, changes), (done, []))

    def test_custom_values_survive(self):
        cfg = {"chat": dict(CONFIG["chat"], enabled=True, provider="ollama", base_url=C.BASE_URL, local_ai_port=PORT, model="llama3.1:8b", timeout_s=120, api_key_env="MY_KEY")}
        new, changes = self.merged(cfg)
        self.assertEqual((new, changes), (cfg, []))

    def test_an_enabled_rules_chat_gets_the_model_but_keeps_being_enabled_by_its_owner(self):
        cfg = {"chat": dict(CONFIG["chat"], enabled=True)}
        new, changes = self.merged(cfg)
        self.assertNotIn("local_ai_enabled_by_setup", new["chat"])                  # the administrator enabled it, not the setup
        self.assertEqual(new["chat"]["provider"], "ollama")

    def test_a_missing_chat_block_is_built_with_the_safe_defaults(self):
        cfg = {"project_name": "x", "chat": {"local_ai": "auto"}}
        new, _ = self.merged(cfg)
        self.assertEqual((new["chat"]["enabled"], new["chat"]["provider"], new["chat"]["model"]), (True, "ollama", MODEL))
        self.assertEqual(new["project_name"], "x")


class LegacySettingsTests(unittest.TestCase):
    """legacy_ai_settings(): a folder set up by an earlier build that wrote into config.json keeps its AI settings, in config.local.json, and only those."""

    def test_what_counts_as_an_old_setting(self):
        keep = cp.legacy_ai_settings
        self.assertEqual(keep(dict(CONFIG["chat"], local_ai_enabled_by_setup=True, enabled=True, provider="ollama", model=MODEL, base_url="http://127.0.0.1:11434")),
                         {"enabled": True, "provider": "ollama", "base_url": "http://127.0.0.1:11434", "local_ai_enabled_by_setup": True})
        self.assertEqual(keep(dict(CONFIG["chat"], local_ai="off")), {"local_ai": "off"})
        self.assertEqual(keep({"local_ai": "auto", "enabled": False, "provider": "rules"}), {})
        self.assertEqual(keep(None), {})
        self.assertEqual(keep("text"), {})

    def test_a_shipped_config_has_nothing_to_keep(self):
        self.assertEqual(cp.legacy_ai_settings(CONFIG["chat"]), {})
        self.assertEqual(cp.legacy_ai_settings(dict(CONFIG["chat"], base_url=cp.OLD_SHIPPED_BASE_URL)), {})


class NoProxyTests(unittest.TestCase):
    def test_loopback_is_added_only_when_a_proxy_is_set(self):
        self.assertEqual(cp.merged_no_proxy({}), "")
        self.assertEqual(cp.merged_no_proxy({"NO_PROXY": "corp.local"}), "corp.local")
        self.assertEqual(cp.merged_no_proxy({"HTTPS_PROXY": "http://p:1"}), "127.0.0.1,localhost")
        self.assertEqual(cp.merged_no_proxy({"http_proxy": "http://p:1", "no_proxy": "corp.local,127.0.0.1"}), "corp.local,127.0.0.1,localhost")
        self.assertEqual(cp.merged_no_proxy({"ALL_PROXY": "x", "NO_PROXY": " a , ,b "}), "a,b,127.0.0.1,localhost")


class FolderTests(unittest.TestCase):
    """read_config() and write_local() on a real (throwaway) backend folder."""

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.dir = self.tmp.name

    def put(self, name, text, encoding="utf-8"):
        with open(os.path.join(self.dir, name), "w", encoding=encoding, newline="") as f:
            f.write(text)

    def get(self, name):
        with open(os.path.join(self.dir, name), encoding="utf-8") as f:
            return f.read()

    # ── read_config ──
    def test_a_good_folder_reads_both_files_and_writes_nothing(self):
        self.put("config.json", json.dumps(CONFIG))
        self.put("config.local.json", json.dumps({"chat": {"local_ai": "off"}}))
        before = sorted(os.listdir(self.dir))
        base, local, exists, problem = cp.read_config(self.dir)
        self.assertEqual((base, local, exists, problem), (CONFIG, {"chat": {"local_ai": "off"}}, True, None))
        self.assertEqual(sorted(os.listdir(self.dir)), before)

    def test_no_local_file_is_not_a_problem(self):
        self.put("config.json", json.dumps(CONFIG))
        self.assertEqual(cp.read_config(self.dir), (CONFIG, {}, False, None))

    def test_a_byte_order_mark_is_accepted(self):
        self.put("config.json", "﻿" + json.dumps(CONFIG))
        self.assertEqual(cp.read_config(self.dir)[0], CONFIG)

    def test_an_unusable_config_json_is_reported_and_nothing_is_read_further(self):
        self.assertIn("config.json could not be read", cp.read_config(self.dir)[3])      # missing
        for text in ("{ not json", "[1, 2]", '"text"', ""):
            self.put("config.json", text)
            base, local, exists, problem = cp.read_config(self.dir)
            self.assertEqual((base, local, exists), (None, {}, False), text)
            self.assertIn("rules-only", problem, text)

    def test_an_unusable_local_file_is_a_problem_and_is_left_exactly_as_it_is(self):
        self.put("config.json", json.dumps(CONFIG))
        for text, why in (("{ oops", "not valid JSON"), ("[1]", "not a JSON object")):
            self.put("config.local.json", text)
            base, local, exists, problem = cp.read_config(self.dir)
            self.assertEqual((base, local, exists), (CONFIG, None, True), text)
            self.assertIn(why, problem)
            self.assertEqual(self.get("config.local.json"), text)

    # ── write_local ──
    def test_a_patch_is_laid_over_the_file_key_by_key_and_every_other_key_stays(self):
        mine = {"fin_server_url": "https://10.0.0.1", "chat": {"api_key_env": "CORP_KEY", "allowed_projects": ["a"], "timeout_s": 90}, "polling": {"live_ms": 7000}}
        self.put("config.local.json", json.dumps(mine))
        cp.write_local(self.dir, mine, {"chat": {"enabled": True, "provider": "ollama"}})
        got = json.loads(self.get("config.local.json"))
        self.assertEqual(got["chat"], {"api_key_env": "CORP_KEY", "allowed_projects": ["a"], "timeout_s": 90, "enabled": True, "provider": "ollama"})
        self.assertEqual((got["fin_server_url"], got["polling"]), (mine["fin_server_url"], mine["polling"]))

    def test_a_file_that_was_there_is_copied_aside_once_and_only_once(self):
        original = json.dumps({"chat": {"local_ai": "off"}})
        self.put("config.local.json", original)
        cp.write_local(self.dir, {"chat": {"local_ai": "off"}}, {"chat": {"enabled": True}})
        self.assertEqual(self.get(cp.LOCAL_BACKUP), original)
        cp.write_local(self.dir, {"chat": {"local_ai": "off", "enabled": True}}, {"chat": {"provider": "ollama"}})
        self.assertEqual(self.get(cp.LOCAL_BACKUP), original, "the first copy is kept, not replaced by a later one")

    def test_a_new_file_needs_no_backup_and_leaves_no_temporary_file_behind(self):
        cp.write_local(self.dir, {}, {"chat": {"enabled": True}})
        self.assertEqual(sorted(os.listdir(self.dir)), ["config.local.json"])
        text = self.get("config.local.json")
        self.assertTrue(text.endswith("}\n"))
        self.assertNotIn("\r", text, "plain line feeds on every platform")
        self.assertEqual(json.loads(text), {"chat": {"enabled": True}})

    def test_a_failed_write_leaves_the_old_file_untouched_and_no_temporary_file(self):
        self.put("config.local.json", json.dumps({"chat": {"local_ai": "off"}}))
        with self.assertRaises(TypeError):
            cp.write_local(self.dir, {"chat": {"local_ai": "off"}}, {"chat": {"bad": object()}})      # not JSON-serialisable
        self.assertEqual(json.loads(self.get("config.local.json")), {"chat": {"local_ai": "off"}})
        self.assertEqual([n for n in os.listdir(self.dir) if n.endswith(".tmp")], [])

    def test_non_ascii_text_is_kept_as_it_is(self):
        cp.write_local(self.dir, {}, {"display_name": "مستشفى إيكو"})
        self.assertIn("مستشفى إيكو", self.get("config.local.json"))
        self.assertEqual(co.read_local(os.path.join(self.dir, "config.local.json"))[0], {"display_name": "مستشفى إيكو"})


if __name__ == "__main__":
    unittest.main()
