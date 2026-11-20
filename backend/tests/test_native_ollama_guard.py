"""No code path of the backend reaches the native Ollama (loopback, port 11434), and the shipped configuration names Eko-DT's own endpoint (127.0.0.1:11435).

The only supported ways to an AI are: the `ollama` provider on exactly the managed endpoint the setup recorded (eko_chat_llm.effective), and an OpenAI-compatible server somewhere
else (`openai_compatible`, which is somebody's own configuration). Whatever the environment, a saved base_url or the shipped default says, 127.0.0.1:11434 is never contacted.
"""
import json
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.dirname(HERE)
sys.path.insert(0, BACKEND)

import eko_chat  # noqa: E402
import eko_chat_llm as llm  # noqa: E402
from local_ai import config_policy as cp  # noqa: E402
from local_ai import constants as C  # noqa: E402

NATIVE = ("http://localhost:11434", "http://localhost:11434/v1", "http://127.0.0.1:11434", "http://127.0.0.1:11434/v1/", "http://127.1.2.3:11434", "http://[::1]:11434",
          "http://0.0.0.0:11434", "HTTP://LOCALHOST:11434/V1")
NOT_NATIVE = ("http://127.0.0.1:11435", "http://127.0.0.1:11435/v1", "http://localhost:11435", "http://ollama.internal:11434", "http://10.0.0.5:11434/v1", "https://llm.corp/v1",
              "http://127.0.0.1:11500", "http://localhost", "", "not a url")


def shipped_chat():
    with open(os.path.join(BACKEND, "config.json"), encoding="utf-8-sig") as f:
        return json.load(f)["chat"]


class IsNativeOllamaTests(unittest.TestCase):
    def test_only_the_loopback_port_11434_is_the_native_ollama(self):
        for url in NATIVE:
            self.assertTrue(C.is_native_ollama(url), url)
        for url in NOT_NATIVE:
            self.assertFalse(C.is_native_ollama(url), url)

    def test_the_managed_endpoint_is_not_the_native_one(self):
        self.assertEqual(C.BASE_URL, "http://127.0.0.1:11435")
        self.assertNotEqual(C.HOST_PORT, C.NATIVE_OLLAMA_PORT)
        self.assertFalse(C.is_native_ollama(C.BASE_URL))


class ShippedConfigTests(unittest.TestCase):
    def test_config_json_ships_the_managed_endpoint_and_no_native_default(self):
        chat = shipped_chat()
        self.assertEqual(chat["base_url"], "http://127.0.0.1:11435/v1")
        self.assertTrue(cp.same_url(chat["base_url"], C.BASE_URL))
        self.assertFalse(C.is_native_ollama(chat["base_url"]))
        with open(os.path.join(BACKEND, "config.json"), encoding="utf-8-sig") as f:
            self.assertNotIn("11434", f.read(), "no trace of the native port anywhere in the shipped configuration")
        self.assertEqual(cp.SHIPPED_CHAT["base_url"], chat["base_url"], "the setup's idea of the shipped default is the file's")

    def test_the_shipped_configuration_alone_never_selects_a_model_server(self):
        """Before the setup has recorded the endpoint (local_ai_port) the chat is rules only, with or without the environment forcing ollama."""
        chat = shipped_chat()
        for env in ({}, {"LLM_PROVIDER": "ollama"}, {"LLM_ENABLED": "true"}, {"OLLAMA_BASE_URL": "http://localhost:11434"}, {"LLM_PROVIDER": "ollama", "OLLAMA_BASE_URL": "http://127.0.0.1:11434"}):
            self.assertEqual(llm.effective(chat, env)["provider"], "rules", env)

    def test_after_the_setup_recorded_the_endpoint_the_ollama_provider_is_the_managed_one_whatever_the_environment_says(self):
        chat = dict(shipped_chat(), provider="ollama", enabled=True, local_ai_port=C.HOST_PORT)
        for env in ({}, {"OLLAMA_BASE_URL": "http://localhost:11434"}, {"LLM_PROVIDER": "ollama", "OLLAMA_BASE_URL": "http://127.0.0.1:11434/v1"}):
            got = llm.effective(chat, env)
            self.assertEqual(got["provider"], "ollama", env)
            self.assertEqual(llm.OllamaClient(got).base_url, C.BASE_URL, env)


class ClientTests(unittest.TestCase):
    def test_the_ollama_client_refuses_the_native_ollama_and_defaults_to_the_managed_one(self):
        for url in NATIVE:
            with self.assertRaises(ValueError, msg=url):
                llm.OllamaClient({"base_url": url, "model": "qwen3:4b"})
            with self.assertRaises(ValueError, msg=url + " with allow_remote_llm"):
                llm.OllamaClient({"base_url": url, "model": "qwen3:4b", "allow_remote_llm": True})
        for empty in ({}, {"base_url": ""}, {"base_url": None}):
            self.assertEqual(llm.OllamaClient(dict(empty, model="qwen3:4b")).base_url, C.BASE_URL, empty)
        self.assertEqual(llm.DEFAULT_BASE_URL, C.BASE_URL)

    def test_the_openai_compatible_provider_keeps_working_for_other_servers_but_not_the_native_ollama(self):
        for url in NATIVE:
            with self.assertRaises(ValueError, msg=url):
                eko_chat.OpenAICompatibleAdapter({"base_url": url, "model": "m"})
        for url in ("https://llm.corp/v1", "http://ollama.internal:11434/v1", "http://10.0.0.5:11434/v1", "http://127.0.0.1:11435/v1", "http://localhost:8000/v1"):
            self.assertEqual(eko_chat.OpenAICompatibleAdapter({"base_url": url, "model": "m"}).base_url, url.rstrip("/"), url)

    def test_the_shipped_default_cannot_reach_the_native_ollama_through_the_other_provider_either(self):
        """The old default (localhost:11434/v1) was reachable by LLM_PROVIDER=openai_compatible; the shipped one is Eko-DT's own endpoint."""
        chat = llm.effective(shipped_chat(), {"LLM_PROVIDER": "openai_compatible"})
        self.assertEqual(chat["provider"], "openai_compatible")
        adapter = eko_chat.OpenAICompatibleAdapter(chat)
        self.assertFalse(C.is_native_ollama(adapter.base_url))
        self.assertEqual(adapter.base_url, "http://127.0.0.1:11435/v1")


class UpgradeTests(unittest.TestCase):
    """A config.json of an earlier release (shipped default localhost:11434/v1) read by this one."""
    OLD = {"enabled": False, "provider": "rules", "base_url": "http://localhost:11434/v1", "model": "qwen3:4b", "local_ai": "auto"}

    def test_the_old_shipped_default_is_not_taken_for_an_operators_choice(self):
        self.assertEqual(cp.legacy_ai_settings(dict(self.OLD, local_ai_enabled_by_setup=True)), {"local_ai_enabled_by_setup": True})
        self.assertEqual(cp.legacy_ai_settings(self.OLD), {}, "an unchanged old file keeps nothing")

    def test_an_operators_own_endpoint_is_still_kept(self):
        kept = cp.legacy_ai_settings(dict(self.OLD, provider="openai_compatible", base_url="https://llm.corp/v1"))
        self.assertEqual(kept, {"provider": "openai_compatible", "base_url": "https://llm.corp/v1"})

    def test_an_old_config_that_still_names_the_native_ollama_is_switched_off_and_replaced_by_the_setup(self):
        old = {"chat": dict(self.OLD, provider="ollama", enabled=True)}
        self.assertEqual(cp.stale_endpoint_patch(old), {"chat": {"provider": "rules"}})
        plan = {"provider": "ollama", "enabled": True, "model": C.MODEL, "model_managed": True, "port": None}
        new, changes = cp.merge(old, plan, C.BASE_URL, C.HOST_PORT)
        self.assertEqual(new["chat"]["base_url"], C.BASE_URL)
        self.assertIn("base_url", changes)
        self.assertEqual(llm.effective(new["chat"], {})["provider"], "ollama")


class NoNativePortInTheShippedFilesTests(unittest.TestCase):
    def test_the_launchers_and_the_setup_package_never_aim_the_backend_at_the_native_port(self):
        """The only 11434 in the setup package is the container's INTERNAL port (published as 11435) and the refusal of the native one."""
        offenders = []
        for folder in (os.path.join(BACKEND, "local_ai"), os.path.join(os.path.dirname(BACKEND), "launchers")):
            for name in os.listdir(folder):
                path = os.path.join(folder, name)
                if not os.path.isfile(path) or not name.endswith((".py", ".bat", ".sh", ".command", ".ps1", ".txt")):
                    continue
                with open(path, encoding="utf-8", errors="replace") as f:
                    for no, line in enumerate(f, 1):
                        if "11434" in line and not any(ok in line for ok in ("CONTAINER_PORT", "NATIVE_OLLAMA_PORT", "11435", "never", "native", "Native", "internal", "->")):
                            offenders.append(f"{name}:{no}: {line.strip()[:100]}")
        self.assertEqual(offenders, [])


if __name__ == "__main__":
    unittest.main()
