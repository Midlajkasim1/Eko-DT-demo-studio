"""The automatic local AI setup, the backend and their tests do not depend on the legacy offline setup (backend/local_ai_setup.py, backend/local_ai_docker.py).

Run from backend/:   python -m unittest tests.test_legacy_isolation
The legacy modules (which could start or install Docker Desktop) are kept, unused, until their retirement is approved. This test is what makes that retirement safe: nothing current may
import them, so deleting them cannot break anything that is still used. It passes whether or not the legacy files exist.
"""
import os
import re
import subprocess
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.dirname(HERE)
LEGACY = ("local_ai_setup", "local_ai_docker")

# the test modules of what is in use today (the legacy tests, and ai_support.py that holds their Docker fixtures, are deliberately not in this list)
CURRENT_TESTS = sorted(f[:-3] for f in os.listdir(HERE) if re.match(r"test_(ai_.*|config_policy|config_overlay|backend_export|native_ollama_guard|ollama_model|start_viewer)\.py$", f))
# production modules that are imported without side effects
CURRENT_MODULES = ["eko_chat", "eko_chat_llm", "eko_chat_planner", "config_overlay", "start_viewer"] + sorted(
    "local_ai." + f[:-3] for f in os.listdir(os.path.join(BACKEND, "local_ai")) if f.endswith(".py") and f != "__init__.py")


class IsolationTests(unittest.TestCase):
    def test_the_list_of_current_tests_is_not_empty(self):
        self.assertGreaterEqual(len(CURRENT_TESTS), 15, CURRENT_TESTS)
        self.assertGreaterEqual(len(CURRENT_MODULES), 20)

    def test_importing_the_current_modules_and_tests_never_loads_a_legacy_module(self):
        names = CURRENT_MODULES + ["tests." + t for t in CURRENT_TESTS]
        code = ("import importlib, sys\nsys.path.insert(0, %r)\nfor name in %r:\n    importlib.import_module(name)\n"
                "print(sorted(m for m in %r if m in sys.modules))\n") % (BACKEND, names, LEGACY)
        got = subprocess.run([sys.executable, "-I", "-B", "-c", code], cwd=BACKEND, capture_output=True, text=True, timeout=120)
        self.assertEqual(got.returncode, 0, got.stderr[-1500:])
        self.assertEqual(got.stdout.strip(), "[]", "a current module or test imports the legacy offline setup")

    def test_no_current_source_file_names_a_legacy_module_in_an_import(self):
        pattern = re.compile(r"^\s*(?:import|from)\s+(?:%s)\b|\bimport\s+(?:%s)\b" % ("|".join(LEGACY), "|".join(LEGACY)), re.M)
        offenders = []
        folders = [BACKEND, os.path.join(BACKEND, "local_ai"), HERE]
        for folder in folders:
            for name in sorted(os.listdir(folder)):
                stem = name[:-3]
                if not name.endswith(".py") or stem in LEGACY:
                    continue
                if folder == HERE and stem not in CURRENT_TESTS and stem != "test_legacy_isolation":
                    continue
                with open(os.path.join(folder, name), encoding="utf-8") as f:
                    text = f.read()
                if pattern.search(text.replace("\r\n", "\n")):
                    offenders.append(os.path.relpath(os.path.join(folder, name), BACKEND))
        self.assertEqual(offenders, [])


if __name__ == "__main__":
    unittest.main()
