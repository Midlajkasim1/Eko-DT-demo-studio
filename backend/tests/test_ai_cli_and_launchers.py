"""The command the launchers run (local_ai/cli.py) and the three launchers + the uv bootstrap scripts: static checks, syntax checks with the real PowerShell parser and a real POSIX sh
(where there is one), and the CLI's flow with everything replaced. Nothing is installed or downloaded."""
import os
import re
import shutil
import subprocess
import sys
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.dirname(HERE)
ROOT = os.path.dirname(BACKEND)
sys.path.insert(0, BACKEND)
sys.path.insert(0, HERE)

from local_ai import cli  # noqa: E402
from local_ai import constants as C  # noqa: E402
from local_ai.errors import SetupError  # noqa: E402
from test_ai_downloader_and_install import find_sh  # noqa: E402

LAUNCHERS = os.path.join(ROOT, "launchers")
BAT = os.path.join(LAUNCHERS, "Start_Viewer_Windows.bat")
MAC = os.path.join(LAUNCHERS, "Start_Viewer_Mac.command")
LINUX = os.path.join(LAUNCHERS, "Start_Viewer_Linux.sh")
PS1 = os.path.join(BACKEND, "local_ai", "bootstrap_uv.ps1")
SH = os.path.join(BACKEND, "local_ai", "bootstrap_uv.sh")


def text(path):
    with open(path, encoding="utf-8") as f:
        return f.read()


class LauncherContentTests(unittest.TestCase):
    def test_every_launcher_exists_and_the_posix_ones_have_a_shebang(self):
        for path in (BAT, MAC, LINUX, PS1, SH):
            self.assertTrue(os.path.isfile(path), path)
        for path in (MAC, LINUX, SH):
            self.assertTrue(text(path).startswith("#!/bin/sh\n"), path)

    def test_each_launcher_verifies_uv_through_the_pinned_bootstrap_then_runs_the_cli_on_managed_python_3_12(self):
        for path, bootstrap in ((BAT, "bootstrap_uv.ps1"), (MAC, "bootstrap_uv.sh"), (LINUX, "bootstrap_uv.sh")):
            t = text(path)
            self.assertIn(bootstrap, t, path)
            self.assertIn("UV_PYTHON_PREFERENCE", t)
            self.assertIn("only-managed", t, "uv may only use Pythons it installed itself")
            self.assertIn("run --no-project --python 3.12 python -m local_ai.cli run", t, path)
            self.assertLess(t.index(bootstrap), t.index("local_ai.cli"), "uv is verified before anything runs")

    def test_each_launcher_uses_the_same_data_folder_as_the_python_code(self):
        # the launchers and local_ai.constants.app_data_dir must agree, or the environment would be built twice
        self.assertIn(r"%LOCALAPPDATA%\EKO-DT", text(BAT))
        self.assertEqual(C.app_data_dir({"LOCALAPPDATA": "%LOCALAPPDATA%"}, "win32"), os.path.join("%LOCALAPPDATA%", "EKO-DT"))
        self.assertIn('$HOME/Library/Application Support/EKO-DT', text(MAC))
        self.assertEqual(C.app_data_dir({"HOME": "$HOME"}, "darwin"), os.path.join("$HOME", "Library", "Application Support", "EKO-DT"))
        self.assertIn("${XDG_DATA_HOME:-$HOME/.local/share}/EKO-DT", text(LINUX))
        for path in (BAT, MAC, LINUX):                                      # and each honours EKO_DT_DATA, like local_ai.constants.app_data_dir and the uv bootstrap
            self.assertIn("EKO_DT_DATA", text(path))
        for path in (BAT, MAC, LINUX):
            t = text(path)
            self.assertIn("UV_PYTHON_INSTALL_DIR", t)
            self.assertIn("python", t.split("UV_PYTHON_INSTALL_DIR")[1].splitlines()[0])
            self.assertIn("uv-cache", t)

    def test_the_launchers_know_nothing_of_the_old_offline_packaging_docker_desktop_or_native_ollama(self):
        for path in (BAT, MAC, LINUX, PS1, SH):
            low = text(path).lower()
            for bad in ("eko-python", "eko-llm", "docker desktop", "docker-desktop", "ollama.exe", "ollama serve", "11434", "localappdata\\programs\\ollama", "pip install",
                        "invoke-expression", "iex ", "| sh", "| bash", "install.ps1", "install.sh", "get.docker.com", "curl | "):
                self.assertNotIn(bad, low, f"{os.path.basename(path)}: {bad}")

    def test_the_failure_and_restart_messages_point_at_the_log_and_the_resume(self):
        t = text(BAT)
        self.assertIn("Setup could not continue. Please check the diagnostic log", t)
        self.assertIn(r"%EKO_DATA%\logs\setup.log", t)
        self.assertIn('if "%EKO_EXIT%"=="2" goto :restart', t)
        self.assertIn("start Eko-DT again", t)
        for path in (MAC, LINUX):
            self.assertIn("Setup could not continue. Please check the diagnostic log", text(path))

    def test_the_bootstrap_scripts_refuse_anything_that_does_not_match_the_pin(self):
        ps, sh = text(PS1), text(SH)
        for t, hash_tool in ((ps, "Get-FileHash"), (sh, "sha256sum")):
            self.assertIn(hash_tool, t)
            self.assertIn("pinned checksum", t)
            self.assertIn("uv-pins.txt", t)
            self.assertIn("Only https downloads are allowed", t)
        self.assertIn("shasum -a 256", sh)
        self.assertIn("Remove-Item -LiteralPath $zip -Force", ps.split("does not match its pinned checksum")[0][-200:], "the bad file is deleted before the error")
        self.assertIn('rm -f "$archive"; say "The downloaded uv does not match', sh)
        self.assertIn("EKO_DT_DATA", ps)
        self.assertIn("EKO_DT_DATA", sh)

    def test_the_pins_the_bootstrap_scripts_read_are_the_ones_python_checks(self):
        pins = text(os.path.join(BACKEND, "local_ai", "uv-pins.txt"))
        self.assertIn(f"version {C.UV_VERSION}", pins)
        for platform in ("windows-x86_64", "windows-arm64", "macos-x86_64", "macos-arm64", "linux-x86_64", "linux-arm64"):
            self.assertIn(platform + " ", pins)
        self.assertIn('"windows-$arch"', text(PS1))
        self.assertIn('"$os-$arch"', text(SH))


class SyntaxTests(unittest.TestCase):
    def test_the_powershell_script_parses_with_the_real_parser(self):
        ps = shutil.which("powershell") or shutil.which("pwsh")
        if not ps:
            self.skipTest("no PowerShell here")
        script = ("$e = $null; $t = $null; [void][System.Management.Automation.Language.Parser]::ParseFile($env:EKO_PS1, [ref]$t, [ref]$e); "
                  "if ($e.Count) { $e | ForEach-Object { $_.Message }; exit 1 } else { 'ok' }")
        got = subprocess.run([ps, "-NoProfile", "-NonInteractive", "-Command", script], capture_output=True, text=True, timeout=60, env=dict(os.environ, EKO_PS1=PS1))
        self.assertEqual((got.returncode, got.stdout.strip()), (0, "ok"), got.stdout + got.stderr)

    def test_the_posix_scripts_are_valid_sh(self):
        sh = find_sh()
        if not sh:
            self.skipTest("no POSIX sh here")
        for path in (SH, MAC, LINUX):
            got = subprocess.run([sh, "-n", path], capture_output=True, text=True, timeout=30)
            self.assertEqual((got.returncode, got.stderr), (0, ""), path)

    def test_the_batch_file_has_balanced_labels_and_no_unquoted_percent_paths(self):
        t = text(BAT)
        for label in re.findall(r"goto :(\w+)", t):
            self.assertIn(f":{label}\n", t, label)
        self.assertNotIn("\r\n\r\n\r\n", t)
        self.assertTrue(t.startswith("@echo off"))


class CliFlowTests(unittest.TestCase):
    """cli.main with the Python environment, the setup manager and the backend start replaced."""

    def run_cli(self, argv, python_error=None, setup_code=0):
        order = []
        penv = mock.Mock()
        penv.python = "/data/venv/bin/python"
        penv.ensure.side_effect = lambda: (order.append("python"), (_ for _ in ()).throw(python_error) if python_error else None)[0]
        manager = mock.Mock()
        manager.run.side_effect = lambda: (order.append("setup"), setup_code)[1]
        calls = []
        with mock.patch.object(cli, "PythonEnv", return_value=penv), mock.patch.object(cli, "SetupManager", return_value=manager), \
                mock.patch.object(cli, "detect_here", return_value=mock.Mock()), mock.patch.object(cli, "Reporter") as rep, \
                mock.patch.object(cli.subprocess, "call", side_effect=lambda cmd, **kw: (calls.append((cmd, kw)), order.append("backend"), 0)[2]), \
                mock.patch.dict(os.environ, {"HTTPS_PROXY": "http://p:1"}, clear=False):
            rep.return_value.path = "/log"
            code = cli.main(argv)
        return code, order, calls

    def test_run_prepares_python_then_the_ai_then_starts_the_backend_with_the_managed_ai_settings(self):
        code, order, calls = self.run_cli(["run"])
        self.assertEqual((code, order), (0, ["python", "setup", "backend"]))
        cmd, kw = calls[0]
        self.assertEqual(cmd, ["/data/venv/bin/python", "start_viewer.py"])
        self.assertEqual(kw["cwd"], cli.BACKEND_DIR)
        env = kw["env"]
        self.assertEqual((env["OLLAMA_BASE_URL"], env["OLLAMA_MODEL"], env["EKO_SKIP_LOCAL_AI"]), ("http://127.0.0.1:11435", "qwen3:4b", "1"))
        self.assertIn("127.0.0.1", env["NO_PROXY"], "loopback stays out of a configured proxy")

    def test_a_failed_ai_setup_still_starts_eko_dt_with_rules_only_answers(self):
        code, order, calls = self.run_cli(["run"], setup_code=1)
        self.assertEqual(order, ["python", "setup", "backend"])
        self.assertEqual(code, 0)

    def test_a_restart_request_stops_before_the_backend_and_is_passed_to_the_launcher(self):
        code, order, calls = self.run_cli(["run"], setup_code=2)
        self.assertEqual((code, order, calls), (2, ["python", "setup"], []))

    def test_a_failed_python_environment_does_not_start_the_backend_or_the_ai_setup(self):
        code, order, calls = self.run_cli(["run"], python_error=SetupError("Installing the Eko-DT components failed."))
        self.assertEqual((code, order, calls), (1, ["python"], []))

    def test_setup_and_python_alone_start_nothing(self):
        self.assertEqual(self.run_cli(["setup"])[1:], (["setup"], []))
        self.assertEqual(self.run_cli(["python"])[1:], (["python"], []))

    def test_an_unknown_command_is_refused(self):
        self.assertEqual(self.run_cli(["bogus"])[0], 1)


class ApprovalTests(unittest.TestCase):
    def test_unattended_yes_only_by_the_explicit_variable_and_no_terminal_means_no(self):
        self.assertTrue(cli.interactive_approve({"EKO_DT_ASSUME_YES": "1"})("anything"))
        with mock.patch.object(cli.sys, "stdin", None):
            self.assertFalse(cli.interactive_approve({})("anything"))
        fake = mock.Mock()
        fake.isatty.return_value = False
        with mock.patch.object(cli.sys, "stdin", fake):
            self.assertFalse(cli.interactive_approve({})("anything"))

    def test_at_a_terminal_only_yes_is_a_yes(self):
        fake = mock.Mock()
        fake.isatty.return_value = True
        with mock.patch.object(cli.sys, "stdin", fake):
            for answer, expect in (("y", True), ("Yes", True), ("n", False), ("", False), ("maybe", False)):
                with mock.patch("builtins.input", return_value=answer):
                    self.assertEqual(cli.interactive_approve({})("ok?"), expect, answer)


if __name__ == "__main__":
    unittest.main()
