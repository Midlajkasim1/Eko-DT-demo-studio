"""The development-only switch EKO_DEV_NATIVE_OLLAMA: a developer's own Ollama may serve the chat from the source checkout, and nothing else changes.

Run from backend/:   python -m unittest tests.test_dev_native_ollama
An exported package, and anything without the switch, still refuses the native Ollama (port 11434): see test_native_ollama_guard.py.
"""
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.dirname(HERE)
sys.path.insert(0, BACKEND)
sys.path.insert(0, HERE)

import eko_chat.llm as llm  # noqa: E402
from test_backend_export import LISTED, copy_listed  # noqa: E402

ON = {"EKO_DEV_NATIVE_OLLAMA": "1"}


class SwitchTests(unittest.TestCase):
    def test_off_by_default_and_for_any_other_value(self):
        for env in ({}, {"EKO_DEV_NATIVE_OLLAMA": ""}, {"EKO_DEV_NATIVE_OLLAMA": "0"}, {"EKO_DEV_NATIVE_OLLAMA": "no"}):
            self.assertFalse(llm.dev_native_ollama(env), env)

    def test_it_needs_the_source_checkout_beside_backend(self):
        with tempfile.TemporaryDirectory() as root:
            self.assertFalse(llm.dev_native_ollama(ON, root), "no package.json / vite.config.ts: an export looks like this")
            open(os.path.join(root, "package.json"), "w").close()
            self.assertFalse(llm.dev_native_ollama(ON, root), "one marker is not enough")
            open(os.path.join(root, "vite.config.ts"), "w").close()
            self.assertTrue(llm.dev_native_ollama(ON, root))
            self.assertFalse(llm.dev_native_ollama({}, root), "and the environment variable")

    def test_this_repository_is_a_checkout(self):
        self.assertTrue(llm.dev_native_ollama(ON))


class EffectiveTests(unittest.TestCase):
    def test_without_the_switch_the_native_ollama_is_still_refused(self):
        got = llm.effective({"provider": "rules"}, {"LLM_ENABLED": "true", "OLLAMA_BASE_URL": "http://127.0.0.1:11434"})
        self.assertEqual(got["provider"], "rules")

    def test_with_the_switch_the_chat_uses_the_native_ollama_on_this_computer(self):
        got = llm.effective({"provider": "rules"}, dict(ON, LLM_ENABLED="true", OLLAMA_MODEL="qwen3:8b"))
        self.assertEqual((got["provider"], got["base_url"], got["model"]), ("ollama", "http://127.0.0.1:11434", "qwen3:8b"))

    def test_the_developer_may_name_another_port_on_this_computer_but_never_another_host_or_the_managed_one(self):
        base = lambda url: llm.effective({"provider": "ollama"}, dict(ON, OLLAMA_BASE_URL=url))["base_url"]
        self.assertEqual(base("http://localhost:11500/v1"), "http://localhost:11500")
        self.assertEqual(base("http://10.0.0.5:11434"), "http://127.0.0.1:11434", "another host is ignored")
        self.assertEqual(base("http://127.0.0.1:11435"), "http://127.0.0.1:11434", "the managed container is not a developer's Ollama")

    def test_the_managed_setup_is_unchanged_without_the_switch(self):
        cfg = {"provider": "ollama", "base_url": "http://127.0.0.1:11435/v1", "local_ai_port": 11435}
        self.assertEqual(llm.effective(cfg, {})["provider"], "ollama")


class ClientTests(unittest.TestCase):
    def test_the_client_refuses_the_native_ollama_unless_the_switch_is_on_in_a_checkout(self):
        with mock.patch.dict(os.environ, {}, clear=False):
            os.environ.pop("EKO_DEV_NATIVE_OLLAMA", None)
            with self.assertRaises(ValueError):
                llm.OllamaClient({"base_url": "http://127.0.0.1:11434"})
        with mock.patch.dict(os.environ, ON):
            self.assertEqual(llm.OllamaClient({"base_url": "http://127.0.0.1:11434/v1"}).base_url, "http://127.0.0.1:11434")
            with self.assertRaises(ValueError):
                llm.OllamaClient({"base_url": "http://10.0.0.5:11434"})            # another host still needs chat.allow_remote_llm


class ExportTests(unittest.TestCase):
    def test_an_exported_backend_ignores_the_switch(self):
        self.assertNotIn("package.json", LISTED)
        self.assertNotIn("vite.config.ts", LISTED)
        tmp = tempfile.mkdtemp(prefix="eko-devswitch-")
        try:
            export = os.path.join(tmp, "export")
            for name in LISTED:
                copy_listed(name, os.path.join(export, "backend"))
            env = dict(os.environ, EKO_DEV_NATIVE_OLLAMA="1", LLM_ENABLED="true", EKO_NOTIFICATION_DB=os.path.join(tmp, "n.sqlite3"), PYTHONDONTWRITEBYTECODE="1")
            code = ("import sys; sys.path.insert(0, %r); import main, eko_chat.llm as l; "
                    "print(l.dev_native_ollama(), l.effective({'provider': 'rules'})['provider'], main.CONFIG['chat'].get('enabled'))" % os.path.join(export, "backend"))
            r = subprocess.run([sys.executable, "-I", "-c", code], cwd=export, env=env, capture_output=True, text=True, timeout=180)
            self.assertEqual((r.returncode, r.stdout.strip().splitlines()[-1:]), (0, ["False rules False"]), (r.stderr or r.stdout)[-800:])
        finally:
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
