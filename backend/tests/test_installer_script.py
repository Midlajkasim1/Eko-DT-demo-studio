"""installer/EkoDT.iss and installer/precheck.ps1 stay in step with the backend they call, and can never harm Docker or the user's data.

Run from backend/:   python -m unittest tests.test_installer_script
Static checks only: the real proof is an actual install (scripts/vm_acceptance_runbook.txt).
"""
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
ROOT = os.path.dirname(os.path.dirname(HERE))

import local_ai_docker as ld  # noqa: E402


def read(*parts) -> str:
    with open(os.path.join(ROOT, *parts), encoding="utf-8") as f:
        return f.read()


ISS = read("installer", "EkoDT.iss")
BUILD = read("scripts", "build_installer.py")
PRECHECK = read("installer", "precheck.ps1")


class InstallerScriptTests(unittest.TestCase):
    def test_restart_resume_uses_the_value_the_setup_registers(self):
        self.assertIn(f"'{ld.RUNONCE_NAME}'", ISS)
        self.assertTrue(ld.RUNONCE.startswith("HKCU\\"))
        self.assertIn(ld.RUNONCE[len("HKCU\\"):], ISS)

    def test_the_ai_step_is_the_existing_helper_run_with_the_bundled_python(self):
        self.assertIn("{app}\\eko-python\\python.exe", ISS)
        self.assertIn("'local_ai_setup.py'", ISS)

    def test_payload_over_4gb_goes_into_slices_and_is_not_recompressed(self):
        self.assertRegex(ISS, r"(?m)^DiskSpanning=yes")
        self.assertRegex(ISS, r"(?m)^DiskSliceSize=max")
        self.assertRegex(ISS, r'eko-llm\\\*"; DestDir: "\{app\}\\eko-llm"; Flags: nocompression')

    def test_machine_state_is_not_shipped_or_removed(self):
        for name in ("config.local.json", "*.sqlite3", "__pycache__"):
            self.assertIn(name, ISS)
        self.assertNotIn("[UninstallRun]", ISS)            # nothing runs at uninstall: Docker, WSL, the container and the volume stay
        self.assertNotIn("[UninstallDelete]", ISS)         # config.local.json and the notification data stay
        self.assertRegex(ISS, r"(?m)^PrivilegesRequired=lowest")   # administrator approval is asked by the setup (UAC) only when Docker/WSL need it

    def test_no_destructive_docker_or_wsl_commands(self):
        for text in (ISS, PRECHECK):
            for bad in ("docker rm", "docker rmi", "docker volume", "docker system", "prune", "--unregister", "wsl --shutdown", "Stop-Process", "taskkill", "Restart-Computer"):
                self.assertNotIn(bad, text)

    def test_precheck_is_read_only_and_covers_the_required_checks(self):
        for needed in ("Win32_OperatingSystem", "Architecture", "TotalVisibleMemorySize", "FreePhysicalMemory", "Free", "HypervisorPresent",
                       "wsl.exe", "docker.exe", "11434", "IsInRole"):
            self.assertIn(needed, PRECHECK)
        self.assertNotRegex(PRECHECK, r"(?i)\b(Remove-Item|Set-ItemProperty|New-Item|Enable-WindowsOptionalFeature|Start-Process|Stop-Service)\b")

    def test_precheck_limits_match_the_setup(self):
        self.assertIn(str(ld.MIN_WINDOWS_BUILD), PRECHECK)
        self.assertIn(str(ld.MIN_RAM / ld.GIB), PRECHECK)                  # 7.5
        self.assertIn(str(ld.MIN_FREE_INSTALL // ld.GIB), PRECHECK)        # 15
        self.assertIn(str(ld.MIN_WINDOWS_BUILD), ISS)                      # MinVersion=10.0.<build>

    def test_docker_desktop_is_a_prerequisite_unless_the_package_bundles_it(self):
        self.assertIn("[switch]$DockerBundled", PRECHECK)
        self.assertRegex(PRECHECK, r"Add FAIL Docker 'Docker Desktop is not installed\. It is a prerequisite")
        self.assertIn('#define PrecheckArgs ""', ISS)                                  # default: not bundled
        self.assertIn("{#PrecheckArgs}", ISS)
        self.assertIn("/DDockerBundled=1", BUILD)

    def test_bundling_docker_desktop_needs_an_explicit_licence_confirmation(self):
        self.assertIn("--docker-redistribution-approved", BUILD)
        self.assertRegex(BUILD, r"if bundled and not a\.docker_redistribution_approved:")


if __name__ == "__main__":
    unittest.main()
