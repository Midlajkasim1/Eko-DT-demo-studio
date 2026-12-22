"""One model everywhere: qwen3:4b in config.json, eko_chat_llm and the local AI setup (local_ai/), and the environment overrides still work."""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import eko_chat.llm as eko_chat_llm  # noqa: E402
from local_ai import config_policy  # noqa: E402
from local_ai import constants  # noqa: E402

APPROVED = "qwen3:4b"


class ModelStandardisationTests(unittest.TestCase):
    def test_every_default_is_the_approved_model(self):
        with open(os.path.join(os.path.dirname(HERE), "config.json"), encoding="utf-8-sig") as f:
            shipped = json.load(f)["chat"]["model"]
        self.assertEqual((shipped, eko_chat_llm.DEFAULT_MODEL, constants.MODEL, config_policy.SHIPPED_CHAT["model"]), (APPROVED,) * 4)

    def test_the_client_uses_the_default_when_no_model_is_configured(self):
        self.assertEqual(eko_chat_llm.OllamaClient({"provider": "ollama"}).model, APPROVED)

    NATIVE = {"provider": "ollama", "base_url": "http://127.0.0.1:11434", "model": APPROVED}
    DOCKER = {"provider": "ollama", "base_url": "http://127.0.0.1:11435", "local_ai_port": 11435, "model": APPROVED}
    FORCE = {"LLM_PROVIDER": "ollama", "LLM_ENABLED": "true", "OLLAMA_BASE_URL": "http://localhost:11434", "OLLAMA_MODEL": "other:3b"}

    def test_the_environment_overrides_the_configured_model_for_ollama_only(self):
        got = eko_chat_llm.effective(self.DOCKER, {"OLLAMA_MODEL": " other:3b "})
        self.assertEqual(eko_chat_llm.OllamaClient(got).model, "other:3b")
        self.assertEqual(eko_chat_llm.effective({"provider": "rules", "model": APPROVED}, {"OLLAMA_MODEL": "other:3b"})["model"], APPROVED)
        self.assertEqual(eko_chat_llm.effective(self.DOCKER, {})["model"], APPROVED)

    def test_ollama_is_allowed_only_at_the_docker_endpoint_the_setup_recorded(self):
        for label, cfg in (("native endpoint", self.NATIVE), ("no endpoint", {"provider": "ollama"}),
                           ("port recorded, another endpoint", dict(self.DOCKER, base_url="http://127.0.0.1:11434")),
                           ("endpoint, no recorded port", {"provider": "ollama", "base_url": "http://127.0.0.1:11435"}),
                           ("remote host on the recorded port", dict(self.DOCKER, base_url="http://10.0.0.5:11435")),
                           ("a boolean is not a port", dict(self.DOCKER, local_ai_port=True))):
            with self.subTest(label):
                for env in ({}, self.FORCE):
                    self.assertEqual(eko_chat_llm.effective(cfg, env)["provider"], "rules")
        got = eko_chat_llm.effective({"provider": "rules", "base_url": "http://127.0.0.1:11434"}, self.FORCE)       # forced on by the environment: still rules
        self.assertEqual(got["provider"], "rules")

    def test_only_the_one_managed_endpoint_is_accepted_not_the_native_port_and_not_any_recorded_port(self):
        managed = {"provider": "ollama", "base_url": "http://127.0.0.1:11435", "local_ai_port": 11435}
        self.assertEqual(eko_chat_llm.effective(managed, {})["provider"], "ollama")
        for label, cfg in (("native port, recorded", {"provider": "ollama", "base_url": "http://127.0.0.1:11434", "local_ai_port": 11434}),
                           ("native port via localhost and /v1, recorded", {"provider": "ollama", "base_url": "http://localhost:11434/v1", "local_ai_port": 11434}),
                           ("another port, recorded", {"provider": "ollama", "base_url": "http://127.0.0.1:11500", "local_ai_port": 11500}),
                           ("the old auto ports", {"provider": "ollama", "base_url": "http://127.0.0.1:11436", "local_ai_port": 11436}),
                           ("managed url, another port recorded", dict(managed, local_ai_port=11434)),
                           ("managed port recorded, native url", dict(managed, base_url="http://127.0.0.1:11434")),
                           ("another host on the managed port", dict(managed, base_url="http://192.168.1.5:11435")),
                           ("0.0.0.0", dict(managed, base_url="http://0.0.0.0:11435"))):
            with self.subTest(label):
                for env in ({}, self.FORCE, {"OLLAMA_BASE_URL": "http://127.0.0.1:11435"}):
                    self.assertEqual(eko_chat_llm.effective(cfg, env)["provider"], "rules")

    def test_the_managed_endpoint_in_the_backend_is_the_one_in_local_ai_constants(self):
        self.assertEqual((constants.HOST, constants.HOST_PORT, constants.BASE_URL), ("127.0.0.1", 11435, "http://127.0.0.1:11435"))
        self.assertEqual(eko_chat_llm.effective({"provider": "ollama", "base_url": constants.BASE_URL, "local_ai_port": constants.HOST_PORT}, {})["provider"], "ollama")

    def test_with_the_recorded_docker_endpoint_the_environment_cannot_redirect_the_backend(self):
        for env in ({}, self.FORCE, {"OLLAMA_BASE_URL": "http://127.0.0.1:11435"}, {"OLLAMA_BASE_URL": "http://10.0.0.5:11434"}):
            got = eko_chat_llm.effective(self.DOCKER, env)
            self.assertEqual((got["provider"], got["base_url"]), ("ollama", "http://127.0.0.1:11435"))
        self.assertEqual(eko_chat_llm.effective(dict(self.DOCKER, base_url="http://localhost:11435/v1"), self.FORCE)["provider"], "ollama")
        self.assertEqual(eko_chat_llm.effective(self.DOCKER, {"LLM_ENABLED": "false"})["provider"], "rules", "the administrator's off switch still works")

    def test_ollama_base_url_is_never_applied_whatever_the_configuration(self):
        for cfg in (self.NATIVE, {"provider": "ollama"}, {"provider": "rules"}, dict(self.DOCKER, base_url="http://127.0.0.1:11436")):
            got = eko_chat_llm.effective(cfg, {"OLLAMA_BASE_URL": "http://10.0.0.5:11434", "LLM_PROVIDER": "ollama"})
            self.assertNotEqual(got.get("base_url"), "http://10.0.0.5:11434", cfg)
            self.assertEqual(got["provider"], "rules", cfg)

    def test_an_environment_endpoint_cannot_stand_in_for_the_recorded_one(self):
        stale = dict(self.NATIVE, local_ai_port=11435)
        self.assertEqual(eko_chat_llm.effective(stale, {"OLLAMA_BASE_URL": "http://127.0.0.1:11435"})["provider"], "rules")

    def test_the_old_defaults_are_not_used_anywhere(self):
        for name in (os.path.join("eko_chat", "llm.py"), os.path.join("local_ai", "constants.py"), os.path.join("local_ai", "config_policy.py"), "config.json"):
            with open(os.path.join(os.path.dirname(HERE), name), encoding="utf-8-sig") as f:
                text = f.read()
            for old in ("qwen3:8b", "qwen3.5:4b"):
                self.assertNotIn(old, text, f"{name} still mentions {old}")


if __name__ == "__main__":
    unittest.main()
