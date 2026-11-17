"""One model everywhere: qwen3:4b in config.json, eko_chat_llm and local_ai_setup, and the environment overrides still work."""
import json
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import eko_chat_llm  # noqa: E402
import local_ai_setup  # noqa: E402

APPROVED = "qwen3:4b"


class ModelStandardisationTests(unittest.TestCase):
    def test_every_default_is_the_approved_model(self):
        with open(os.path.join(os.path.dirname(HERE), "config.json"), encoding="utf-8-sig") as f:
            shipped = json.load(f)["chat"]["model"]
        self.assertEqual((shipped, eko_chat_llm.DEFAULT_MODEL, local_ai_setup.MODEL, local_ai_setup.SHIPPED_CHAT["model"]), (APPROVED,) * 4)

    def test_the_client_uses_the_default_when_no_model_is_configured(self):
        self.assertEqual(eko_chat_llm.OllamaClient({"provider": "ollama"}).model, APPROVED)

    def test_the_environment_overrides_the_configured_model_for_ollama_only(self):
        got = eko_chat_llm.effective({"provider": "ollama", "model": APPROVED}, {"OLLAMA_MODEL": " other:3b "})
        self.assertEqual(eko_chat_llm.OllamaClient(got).model, "other:3b")
        self.assertEqual(eko_chat_llm.effective({"provider": "rules", "model": APPROVED}, {"OLLAMA_MODEL": "other:3b"})["model"], APPROVED)
        self.assertEqual(eko_chat_llm.effective({"provider": "ollama", "model": APPROVED}, {})["model"], APPROVED)

    def test_ollama_base_url_cannot_replace_the_docker_endpoint_the_setup_recorded(self):
        docker = {"provider": "ollama", "base_url": "http://127.0.0.1:11435", "local_ai_port": 11435}
        for url in ("http://localhost:11434", "http://127.0.0.1:11500/v1"):
            self.assertEqual(eko_chat_llm.effective(docker, {"OLLAMA_BASE_URL": url})["base_url"], "http://127.0.0.1:11435")
        self.assertEqual(eko_chat_llm.effective(dict(docker, base_url="http://localhost:11435/v1"), {"OLLAMA_BASE_URL": "http://localhost:11434"})["base_url"],
                         "http://localhost:11435/v1", "the same endpoint in another spelling is still Docker's")

    def test_ollama_base_url_still_applies_when_the_endpoint_is_not_the_recorded_docker_one(self):
        env = {"OLLAMA_BASE_URL": " http://10.0.0.5:11434 "}
        for cfg in ({"provider": "ollama", "base_url": "http://127.0.0.1:11434"},                                             # native: no recorded port
                    {"provider": "ollama", "base_url": "http://127.0.0.1:11434", "local_ai_port": 11435},                     # the port is recorded but is not the endpoint
                    {"provider": "ollama", "base_url": "http://127.0.0.1:11435", "local_ai_port": True}):
            self.assertEqual(eko_chat_llm.effective(cfg, env)["base_url"], "http://10.0.0.5:11434")

    NATIVE = {"provider": "ollama", "base_url": "http://127.0.0.1:11434", "model": APPROVED}
    DOCKER = {"provider": "ollama", "base_url": "http://127.0.0.1:11435", "local_ai_port": 11435, "model": APPROVED}
    FORCE = {"LLM_PROVIDER": "ollama", "LLM_ENABLED": "true", "OLLAMA_BASE_URL": "http://localhost:11434", "OLLAMA_MODEL": "other:3b"}

    def test_a_bundled_installation_only_allows_ollama_at_the_recorded_docker_endpoint(self):
        for label, cfg in (("native endpoint", self.NATIVE), ("no endpoint", {"provider": "ollama"}),
                           ("port recorded, another endpoint", dict(self.DOCKER, base_url="http://127.0.0.1:11434")),
                           ("endpoint, no recorded port", {"provider": "ollama", "base_url": "http://127.0.0.1:11435"}),
                           ("remote host on the recorded port", dict(self.DOCKER, base_url="http://10.0.0.5:11435"))):
            with self.subTest(label):
                for env in ({}, self.FORCE):
                    self.assertEqual(eko_chat_llm.effective(cfg, env, bundled=True)["provider"], "rules")
        got = eko_chat_llm.effective({"provider": "rules", "base_url": "http://127.0.0.1:11434"}, self.FORCE, bundled=True)       # forced on by the environment: still rules
        self.assertEqual(got["provider"], "rules")

    def test_a_bundled_installation_with_the_recorded_docker_endpoint_ignores_the_environment_endpoint(self):
        for env in ({}, self.FORCE, {"OLLAMA_BASE_URL": "http://127.0.0.1:11435"}):
            got = eko_chat_llm.effective(self.DOCKER, env, bundled=True)
            self.assertEqual((got["provider"], got["base_url"]), ("ollama", "http://127.0.0.1:11435"))
        self.assertEqual(eko_chat_llm.effective(dict(self.DOCKER, base_url="http://localhost:11435/v1"), self.FORCE, bundled=True)["provider"], "ollama")
        self.assertEqual(eko_chat_llm.effective(self.DOCKER, {"LLM_ENABLED": "false"}, bundled=True)["provider"], "rules", "the administrator's off switch still works")

    def test_an_environment_endpoint_cannot_stand_in_for_the_recorded_one(self):
        stale = dict(self.NATIVE, local_ai_port=11435)
        got = eko_chat_llm.effective(stale, {"OLLAMA_BASE_URL": "http://127.0.0.1:11435"}, bundled=True)
        self.assertEqual(got["provider"], "rules")

    def test_a_plain_studio_export_keeps_the_native_behaviour(self):
        got = eko_chat_llm.effective(self.NATIVE, self.FORCE, bundled=False)
        self.assertEqual((got["provider"], got["base_url"], got["model"]), ("ollama", "http://localhost:11434", "other:3b"))
        self.assertEqual(eko_chat_llm.effective({"provider": "rules"}, {"LLM_ENABLED": "true"}, bundled=False)["provider"], "ollama")

    def test_bundled_is_decided_by_the_folders_next_to_the_backend_unless_told(self):
        import tempfile
        from unittest import mock
        import config_overlay
        with tempfile.TemporaryDirectory() as root:
            backend = os.path.join(root, "backend")
            os.makedirs(backend)
            self.assertFalse(config_overlay.is_bundled(backend), "neither folder: a plain Studio export")
            for name in config_overlay.BUNDLE_DIRS:
                os.makedirs(os.path.join(root, name))
                self.assertTrue(config_overlay.is_bundled(backend), name)
                os.rmdir(os.path.join(root, name))
        with mock.patch.object(config_overlay, "is_bundled", return_value=True):
            self.assertEqual(eko_chat_llm.effective(self.NATIVE, {})["provider"], "rules")
        with mock.patch.object(config_overlay, "is_bundled", return_value=False):
            self.assertEqual(eko_chat_llm.effective(self.NATIVE, {})["provider"], "ollama")

    def test_the_old_defaults_are_not_used_anywhere(self):
        for name in ("eko_chat_llm.py", "local_ai_setup.py", "config.json"):
            with open(os.path.join(os.path.dirname(HERE), name), encoding="utf-8-sig") as f:
                text = f.read()
            for old in ("qwen3:8b", "qwen3.5:4b"):
                self.assertNotIn(old, text, f"{name} still mentions {old}")


if __name__ == "__main__":
    unittest.main()
