"""The automatic local AI setup, the backend and their tests do not depend on the legacy offline setup (backend/local_ai_setup.py, backend/local_ai_docker.py).

Run from backend/:   python -m unittest tests.test_legacy_isolation
The legacy modules (which could start or install Docker Desktop) were removed in the legacy cleanup (Phase 4; the git tag pre-legacy-cleanup has them). These tests keep them gone: nothing
may import them or bring their fixtures back. The offline packaging scripts that used them (build_llm_package.py, build_python_runtime.py, build_distribution.py) were removed in Phase 5, and
the lightweight distribution (the export, the launchers, backend/local_ai) must not depend on any of that.
"""
import os
import re
import subprocess
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.dirname(HERE)
ROOT = os.path.dirname(BACKEND)
LEGACY = ("local_ai_setup", "local_ai_docker")

# the test modules of what is in use today (the legacy tests, and ai_support.py that holds their Docker fixtures, are deliberately not in this list)
CURRENT_TESTS = sorted(f[:-3] for f in os.listdir(HERE) if re.match(r"test_(ai_.*|config_policy|config_overlay|backend_export|native_ollama_guard|ollama_model|start_viewer)\.py$", f))
# production modules that are imported without side effects
CURRENT_MODULES = ["eko_chat", "eko_chat_llm", "eko_chat_planner", "config_overlay", "start_viewer"] + sorted(
    "local_ai." + f[:-3] for f in os.listdir(os.path.join(BACKEND, "local_ai")) if f.endswith(".py") and f != "__init__.py")


class IsolationTests(unittest.TestCase):
    def test_the_legacy_modules_their_tests_and_their_fixtures_are_gone(self):
        gone = [os.path.join(BACKEND, "local_ai_docker.py"), os.path.join(BACKEND, "local_ai_setup.py"), os.path.join(HERE, "ai_support.py"), os.path.join(HERE, "test_local_ai_docker.py"),
                os.path.join(HERE, "test_local_ai_setup.py"), os.path.join(HERE, "test_build_llm_package.py")]
        self.assertEqual([os.path.relpath(p, ROOT) for p in gone if os.path.exists(p)], [])
        for fixture in ("FakeDocker", "DockerBase", "write_package"):
            for name in os.listdir(HERE):
                if name.endswith(".py") and name != "test_legacy_isolation.py":
                    with open(os.path.join(HERE, name), encoding="utf-8") as f:
                        self.assertNotIn(fixture, f.read(), f"{name} still uses the legacy fixture {fixture}")

    def test_the_offline_packaging_scripts_are_gone_and_nothing_current_names_them(self):
        """The three scripts that built the old 5.5 GB distribution are removed (git tag pre-legacy-cleanup has them). The lightweight distribution does not depend on them: no backend
        module, no setup module, no launcher, no source of the Studio and no export asset names one."""
        names = ("build_llm_package", "build_python_runtime", "build_distribution")
        for name in names:
            self.assertFalse(os.path.exists(os.path.join(ROOT, "scripts", name + ".py")), name)
        folders = [BACKEND, os.path.join(BACKEND, "local_ai"), os.path.join(ROOT, "launchers"), os.path.join(ROOT, "src")]
        offenders = []
        for single in (os.path.join(ROOT, "scripts", "exportAssets.ts"), os.path.join(ROOT, "vite.config.ts")):       # (the frozen installer's files, which legitimately name them, are not current code)
            with open(single, encoding="utf-8") as fh:
                if any(n in fh.read() for n in names):
                    offenders.append(os.path.relpath(single, ROOT))
        for folder in folders:
            for dirpath, dirnames, filenames in os.walk(folder):
                dirnames[:] = [d for d in dirnames if d not in ("__pycache__", "tests", "node_modules", "static", "models")]
                if dirpath != folder and folder == BACKEND and os.path.basename(dirpath) != "local_ai":
                    continue
                for f in filenames:
                    if not f.endswith((".py", ".ts", ".tsx", ".sh", ".bat", ".command", ".ps1", ".txt")):
                        continue
                    with open(os.path.join(dirpath, f), encoding="utf-8", errors="replace") as fh:
                        text = fh.read()
                    if any(n in text for n in names):
                        offenders.append(os.path.relpath(os.path.join(dirpath, f), ROOT))
        self.assertEqual(sorted(set(offenders)), [])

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
