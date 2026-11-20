"""backend/start_viewer.py in a development checkout: it runs the automatic local AI setup (python -m local_ai.cli setup) before it starts the backend.

Run from backend/:   python -m unittest tests.test_start_viewer
An export or an installed Eko-DT has a launcher that has already run the setup (Start_Viewer_Windows.bat beside backend/, or EKO_SKIP_LOCAL_AI=1 set by the launcher's own
`local_ai.cli run`), so it is not repeated there. A failing setup is only a warning. (Ported from the earlier setup's tests; nothing real is run: subprocess.run is replaced.)
"""
import os
import sys
import tempfile
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import start_viewer  # noqa: E402


class StartViewerTests(unittest.TestCase):
    def run_prepare(self, bat, env=None, returncode=0, error=None):
        with tempfile.TemporaryDirectory() as root:
            backend = os.path.join(root, "backend")
            os.makedirs(backend)
            if bat:
                open(os.path.join(root, "Start_Viewer_Windows.bat"), "w").close()
            run = mock.Mock(return_value=mock.Mock(returncode=returncode), side_effect=error)
            with mock.patch.object(start_viewer, "HERE", backend), mock.patch.object(start_viewer.subprocess, "run", run), \
                    mock.patch.dict(os.environ, env or {}, clear=False), mock.patch("builtins.print") as printed:
                os.environ.pop("EKO_SKIP_LOCAL_AI", None) if not (env and "EKO_SKIP_LOCAL_AI" in env) else None
                start_viewer.prepare_local_ai()
            return run, printed, backend

    def test_a_development_checkout_runs_the_setup(self):
        run, printed, backend = self.run_prepare(bat=False)
        run.assert_called_once()
        self.assertEqual(run.call_args.args[0][1:], ["-m", "local_ai.cli", "setup"], "the automatic setup, never an older Docker Desktop based one")
        self.assertEqual(run.call_args.kwargs["cwd"], backend)
        printed.assert_not_called()

    def test_an_export_or_installation_does_not_run_it_twice(self):
        run, _, _ = self.run_prepare(bat=True)
        run.assert_not_called()

    def test_the_skip_variable_the_launchers_set_is_respected(self):
        run, _, _ = self.run_prepare(bat=False, env={"EKO_SKIP_LOCAL_AI": "1"})
        run.assert_not_called()

    def test_a_failing_setup_is_a_warning_and_the_viewer_still_starts(self):
        _, printed, _ = self.run_prepare(bat=False, returncode=1)
        self.assertIn("rules only", printed.call_args.args[0])
        _, printed, _ = self.run_prepare(bat=False, error=OSError("no python"))
        self.assertIn("rules only", printed.call_args.args[0])

    def test_the_launchers_child_environment_makes_the_hook_skip(self):
        """local_ai.cli run starts the backend with EKO_SKIP_LOCAL_AI=1, so a macOS or Ubuntu export (no .bat beside backend/) does not run the setup a second time."""
        with open(os.path.join(os.path.dirname(HERE), "local_ai", "cli.py"), encoding="utf-8") as f:
            self.assertIn('EKO_SKIP_LOCAL_AI="1"', f.read())


if __name__ == "__main__":
    unittest.main()
