"""The project export's backend file list (src/lib/backendExport.ts) holds every Python module the exported backend needs.

Run from backend/:   python -m unittest tests.test_backend_export
The export copies exactly the files in BACKEND_EXPORT_FILES. A module that eko_chat/__init__.py imports but the list lacks makes the exported backend fail with
ModuleNotFoundError (it happened with eko_chat/capabilities.py and eko_chat/trace.py). These tests read the list, follow the imports of every listed file, and import
the backend from a folder holding ONLY the listed files (plus the config.json the exporter writes itself).
"""
import ast
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.dirname(HERE)
ROOT = os.path.dirname(BACKEND)

with open(os.path.join(ROOT, "src", "lib", "backendExport.ts"), encoding="utf-8") as _f:
    LISTED = re.findall(r"'([^']+)'", _f.read().split("[", 1)[1].split("]", 1)[0])


def backend_file(dotted):
    """The backend file a dotted module name is (a module, or a package's __init__.py), or None when it is not the backend's own."""
    base = os.path.join(BACKEND, *dotted.split("."))
    here = os.path.dirname(base)
    if not os.path.isdir(here) or os.path.basename(base) not in {os.path.splitext(f)[0] for f in os.listdir(here)}:      # exact case: Windows would match PERIODS to periods.py
        return None
    if os.path.isfile(base + ".py"):
        return "/".join(dotted.split(".")) + ".py"
    if os.path.isfile(os.path.join(base, "__init__.py")):
        return "/".join(dotted.split(".") + ["__init__.py"])
    return None


def copy_listed(name, dest):
    """One listed file into `dest` at the same relative path (the export writes backend/<name>, nested names included)."""
    target = os.path.join(dest, *name.split("/"))
    os.makedirs(os.path.dirname(target), exist_ok=True)
    shutil.copy(os.path.join(BACKEND, *name.split("/")), target)


def imported_local_modules(files):
    """Every backend file that the given files import (anywhere in them, inside functions too), followed transitively. A package's __init__.py comes with its submodules."""
    needed, queue, seen = {}, [f for f in files if f.endswith(".py")], set()
    while queue:
        name = queue.pop()
        if name in seen:
            continue
        seen.add(name)
        with open(os.path.join(BACKEND, *name.split("/")), encoding="utf-8") as f:
            tree = ast.parse(f.read())
        for node in ast.walk(tree):
            mods = []
            if isinstance(node, ast.Import):
                mods = [a.name for a in node.names]
            elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
                mods = [node.module] + [node.module + "." + a.name for a in node.names]
            for m in mods:
                parts = m.split(".")
                for i in range(1, len(parts) + 1):                          # a.b.c needs a, a.b and a.b.c
                    file = backend_file(".".join(parts[:i]))
                    if file and file != name:
                        needed.setdefault(file, set()).add(name)
                        queue.append(file)
    return needed


class ExportListTests(unittest.TestCase):
    def test_the_list_was_read(self):
        self.assertGreater(len(LISTED), 10)
        self.assertEqual(len(LISTED), len(set(LISTED)), "no file is listed twice")

    def test_every_listed_file_exists(self):
        self.assertEqual([n for n in LISTED if not os.path.isfile(os.path.join(BACKEND, n))], [])

    def test_every_chat_module_is_listed(self):
        chat = sorted("eko_chat/" + f for f in os.listdir(os.path.join(BACKEND, "eko_chat")) if f.endswith(".py"))
        self.assertGreaterEqual(len(chat), 6)
        for name in ("eko_chat/__init__.py", "eko_chat/router.py", "eko_chat/llm.py", "eko_chat/capabilities.py", "eko_chat/trace.py", "eko_chat/context.py"):
            self.assertIn(name, chat)
        self.assertEqual([n for n in chat if n not in LISTED], [], "a chat module the export would leave out")

    def test_every_backend_module_an_exported_file_imports_is_listed(self):
        needed = imported_local_modules(LISTED)
        self.assertIn("eko_chat/context.py", needed)
        self.assertEqual({m: sorted(by) for m, by in needed.items() if m not in LISTED}, {})

    def test_every_file_of_the_local_ai_package_is_listed(self):
        package = sorted("local_ai/" + f for f in os.listdir(os.path.join(BACKEND, "local_ai")) if f.endswith((".py", ".txt", ".ps1", ".sh")))
        self.assertEqual([n for n in package if n not in LISTED], [], "a file of the shared local AI package the export would leave out")
        self.assertIn("requirements.lock", LISTED)

    def test_the_exported_backend_imports_from_the_listed_files_alone(self):
        tmp = tempfile.mkdtemp(prefix="eko-export-test-")
        try:
            for name in LISTED:
                copy_listed(name, tmp)                                               # keeps local_ai/ as a folder, as the export does
            shutil.copy(os.path.join(BACKEND, "config.json"), tmp)               # the exporter writes backend/config.json itself
            env = dict(os.environ, EKO_NOTIFICATION_DB=os.path.join(tmp, "n.sqlite3"), PYTHONDONTWRITEBYTECODE="1")
            code = ("import sys; sys.path.insert(0, %r); import main, eko_chat, eko_chat.llm, eko_chat.router, eko_chat.capabilities, "
                    "eko_chat.trace, eko_chat.context; print('import ok')" % tmp)
            r = subprocess.run([sys.executable, "-I", "-c", code], cwd=tmp, env=env, capture_output=True, text=True, timeout=180)
            self.assertEqual((r.returncode, r.stdout.strip().splitlines()[-1:]), (0, ["import ok"]), (r.stderr or r.stdout)[-800:])
        finally:
            shutil.rmtree(tmp, ignore_errors=True)

    def test_a_missing_chat_module_would_be_caught(self):
        for leave_out in ("eko_chat/context.py", "eko_chat/trace.py", "eko_chat/capabilities.py"):
            tmp = tempfile.mkdtemp(prefix="eko-export-test-")
            try:
                for name in LISTED:
                    if name != leave_out:
                        copy_listed(name, tmp)
                shutil.copy(os.path.join(BACKEND, "config.json"), tmp)
                env = dict(os.environ, EKO_NOTIFICATION_DB=os.path.join(tmp, "n.sqlite3"), PYTHONDONTWRITEBYTECODE="1")
                r = subprocess.run([sys.executable, "-I", "-c", "import sys; sys.path.insert(0, %r); import main" % tmp], cwd=tmp, env=env,
                                   capture_output=True, text=True, timeout=180)
                self.assertNotEqual(r.returncode, 0, leave_out)
                self.assertIn("ModuleNotFoundError", r.stderr, leave_out)
            finally:
                shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    unittest.main()
