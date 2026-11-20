"""The isolated Python: uv installs Python 3.12 and the locked dependencies into Eko-DT's own folder; reuse, repair, and never the system Python. A fake `uv` stands in for the
real one (no download, no install)."""
import json
import os
import re
import subprocess
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.dirname(HERE)
sys.path.insert(0, BACKEND)

from local_ai import constants as C  # noqa: E402
from local_ai import python_env as pe  # noqa: E402
from local_ai.errors import SetupError  # noqa: E402
from local_ai.logger import Reporter  # noqa: E402
from local_ai.runner import Result  # noqa: E402


class FakeUv:
    """uv and the environment's python, as far as PythonEnv uses them. `log` has every command; the venv is created on disk like uv would."""

    def __init__(self, platform="linux"):
        self.platform, self.log, self.fail_on, self.imports_ok, self.hang_on = platform, [], None, True, None
        self.heals = True
        self.envs = []

    def __call__(self, cmd, timeout=120, env=None, stdin=None):
        self.log.append(list(cmd))
        self.envs.append(env)
        tool = os.path.basename(cmd[0])
        if tool.startswith("uv"):
            sub = cmd[1:3] if cmd[1] in ("python", "pip") else cmd[1:2]
            if self.hang_on == sub[0]:
                raise subprocess.TimeoutExpired(cmd, timeout)
            if self.fail_on == sub[0]:
                return Result(1, "", "network unreachable")
            if cmd[1] == "venv":
                self.imports_ok = self.imports_ok or self.heals                # a rebuilt environment is a healthy one (unless the test says the packages are bad)
                target = cmd[-1]
                py = os.path.join(target, "Scripts", "python.exe") if self.platform == "win32" else os.path.join(target, "bin", "python")
                os.makedirs(os.path.dirname(py), exist_ok=True)
                open(py, "w").close()
            return Result(0, "ok")
        if "-c" in cmd:                                                    # the import check, run with the environment's own python
            return Result(0 if self.imports_ok else 1, "imports ok" if self.imports_ok else "", "" if self.imports_ok else "ModuleNotFoundError: fastapi")
        raise AssertionError(f"unexpected command {cmd}")

    def uv_calls(self):
        return [c[1:] for c in self.log if os.path.basename(c[0]).startswith("uv")]


class Base(unittest.TestCase):
    platform = "linux"

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.backend = os.path.join(self.tmp.name, "backend")
        self.data = os.path.join(self.tmp.name, "data")
        os.makedirs(self.backend)
        os.makedirs(self.data)
        with open(os.path.join(self.backend, "requirements.lock"), "w") as f:
            f.write("fastapi==1.0 \\\n    --hash=sha256:" + "a" * 64 + "\n")
        self.uv, self.said = FakeUv(self.platform), []
        self.rep = Reporter(os.path.join(self.tmp.name, "logs"), say=self.said.append)
        self.env = pe.PythonEnv(os.path.join(self.tmp.name, "tools", "uv"), self.backend, self.data, self.uv, self.rep, platform=self.platform, base_env={"PATH": "/bin", "HTTPS_PROXY": "http://p:1"})


class EnsureTests(Base):
    def test_a_first_launch_installs_python_the_environment_and_the_locked_packages(self):
        self.assertEqual(self.env.status(), "missing")
        self.assertTrue(self.env.ensure())
        calls = self.uv.uv_calls()
        self.assertEqual(calls[0], ["python", "install", "3.12"])
        self.assertEqual(calls[1], ["venv", "--python", "3.12", self.env.venv])
        self.assertNotIn("--managed-python", calls[1], "it conflicts with UV_PYTHON_PREFERENCE, which already limits uv to its own Pythons (found by running the real uv)")
        pip = calls[2]
        self.assertEqual(pip[:2], ["pip", "install"])
        self.assertIn("--require-hashes", pip)
        self.assertEqual(pip[pip.index("-r") + 1], os.path.join(self.backend, "requirements.lock"))
        self.assertEqual(pip[pip.index("--python") + 1], self.env.python)
        self.assertEqual(self.env.status(), "ok")
        self.assertIn(C.MSG_INSTALLING, self.said)

    def test_a_later_launch_reuses_the_environment_and_downloads_nothing(self):
        self.env.ensure()
        self.uv.log.clear()
        self.assertFalse(self.env.ensure())
        self.assertEqual(self.uv.uv_calls(), [], "no uv command at all")
        self.assertEqual(len(self.uv.log), 1, "only the import check ran")

    def test_the_machine_python_is_never_used_and_the_environment_is_isolated(self):
        self.env.ensure()
        env = self.uv.envs[0]
        self.assertEqual(env["UV_PYTHON_PREFERENCE"], "only-managed")
        self.assertTrue(env["UV_PYTHON_INSTALL_DIR"].startswith(self.data))
        self.assertTrue(env["UV_CACHE_DIR"].startswith(self.data))
        self.assertEqual(env["HTTPS_PROXY"], "http://p:1", "the machine's proxy settings are respected")
        self.assertEqual(env["PIP_REQUIRE_VIRTUALENV"], "1", "pip cannot install outside a virtual environment")
        for cmd in self.uv.log:
            self.assertTrue(os.path.basename(cmd[0]).startswith("uv") or cmd[0] == self.env.python, cmd)
        self.assertTrue(self.env.venv.startswith(self.data), "outside the extracted Eko-DT folder, so an update keeps it")

    def test_a_changed_lock_rebuilds_the_environment(self):
        self.env.ensure()
        with open(self.env.lock, "a") as f:
            f.write("# a newer lock\n")
        self.assertEqual(self.env.status(), "outdated")
        self.uv.log.clear()
        self.assertTrue(self.env.ensure())
        self.assertEqual(self.env.status(), "ok")
        self.assertEqual([c[0] for c in self.uv.uv_calls()], ["python", "venv", "pip"])

    def test_a_broken_environment_is_detected_and_repaired(self):
        self.env.ensure()
        self.uv.imports_ok = False
        self.assertEqual(self.env.status(), "broken")
        self.assertTrue(self.env.ensure())                                  # removed and rebuilt
        self.assertEqual(self.env.status(), "ok")
        self.assertEqual([c[0] for c in self.uv.uv_calls()][-3:], ["python", "venv", "pip"])
        os.remove(self.env.python)                                         # a half-deleted environment
        self.assertEqual(self.env.status(), "broken")
        self.assertTrue(self.env.ensure())
        self.assertEqual(self.env.status(), "ok")

    def test_an_incomplete_installation_is_repaired_at_the_next_launch(self):
        self.uv.fail_on = "pip"                                            # the launch was interrupted after the environment was created
        with self.assertRaises(SetupError):
            self.env.ensure()
        self.assertNotEqual(self.env.status(), "ok", "no marker was written, so it does not look complete")
        self.uv.fail_on = None
        self.assertTrue(self.env.ensure())
        self.assertEqual(self.env.status(), "ok")

    def test_a_download_failure_or_timeout_says_what_to_check(self):
        self.uv.fail_on = "python"
        with self.assertRaises(SetupError) as raised:
            self.env.ensure()
        self.assertIn("proxy", str(raised.exception))
        self.uv.fail_on, self.uv.hang_on = None, "pip"
        with self.assertRaises(SetupError) as raised:
            self.env.ensure()
        self.assertIn("too long", str(raised.exception))

    def test_packages_that_install_but_do_not_import_are_not_called_ready(self):
        self.uv.imports_ok, self.uv.heals = False, False
        with self.assertRaises(SetupError) as raised:
            self.env.ensure()
        self.assertIn("do not start", str(raised.exception))
        self.assertFalse(os.path.isdir(self.env.venv), "the half-working environment was removed")

    def test_a_missing_lock_file_is_reported(self):
        os.remove(self.env.lock)
        with self.assertRaises(SetupError) as raised:
            self.env.ensure()
        self.assertIn("requirements.lock", str(raised.exception))

    def test_only_eko_dts_own_environment_folder_is_ever_deleted(self):
        self.env.ensure()
        for bad in (self.tmp.name, os.path.join(self.data, "other"), os.path.join(self.tmp.name, "venv")):
            self.env.venv = bad
            with self.assertRaises(SetupError):
                self.env._remove_venv()
        self.assertTrue(os.path.isdir(self.tmp.name))


class WindowsPathTests(Base):
    platform = "win32"

    def test_the_windows_environment_uses_scripts_python_exe(self):
        self.assertTrue(self.env.python.endswith(os.path.join("venv", "Scripts", "python.exe")))
        self.env.ensure()
        self.assertEqual(self.env.status(), "ok")


class LockFileTests(unittest.TestCase):
    """The shipped lock: every package pinned with hashes (generated by `uv pip compile --universal`), and it matches the loose requirements."""

    def test_every_requirement_is_pinned_with_hashes(self):
        with open(os.path.join(BACKEND, "requirements.lock"), encoding="utf-8") as f:
            text = f.read()
        pinned = re.findall(r"^([A-Za-z0-9_.\-]+)==([\w.!+\-]+)", text, re.MULTILINE)
        self.assertGreaterEqual(len(pinned), 20)
        blocks = re.split(r"^(?=[A-Za-z0-9_.\-]+==)", text, flags=re.MULTILINE)[1:]
        for block in blocks:
            self.assertRegex(block, r"--hash=sha256:[0-9a-f]{64}", block.split()[0])
        with open(os.path.join(BACKEND, "requirements.txt"), encoding="utf-8") as f:
            wanted = [re.split(r"[\[<>=!~; ]", line.strip(), 1)[0].lower().replace("_", "-") for line in f if line.strip() and not line.startswith("#")]
        names = {n.lower().replace("_", "-") for n, _ in pinned}
        for name in wanted:
            self.assertIn(name, names, f"{name} is in requirements.txt but not in the lock")

    def test_the_lock_is_for_python_3_12_and_is_universal(self):
        with open(os.path.join(BACKEND, "requirements.lock"), encoding="utf-8") as f:
            head = f.read(600)
        self.assertIn("--universal", head)
        self.assertIn("--python-version 3.12", head)
        self.assertEqual(C.PYTHON_VERSION, "3.12")


class ImportCheckTests(unittest.TestCase):
    def test_the_import_check_covers_what_the_backend_needs(self):
        with open(os.path.join(BACKEND, "requirements.txt"), encoding="utf-8") as f:
            text = f.read().lower()
        for module in ("fastapi", "uvicorn", "httpx", "aiofiles", "pypdf"):
            self.assertIn(module, text)
            self.assertIn(module, pe.IMPORT_CHECK)


if __name__ == "__main__":
    unittest.main()
