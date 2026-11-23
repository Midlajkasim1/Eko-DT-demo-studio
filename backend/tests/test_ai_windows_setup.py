"""The Windows strategy (WSL 2 + the dedicated distro EkoDT-Ubuntu + Docker Engine inside it) with a FAKE wsl.exe. MOCKED TESTS ONLY: they prove the logic, not that WSL, Docker or
the Ubuntu image work on a real PC (docs/archive/windows-real-test-plan.md is for that). The fake starts with what the owner's PC has: a user distro `Ubuntu` and `docker-desktop`."""
import json
import os
import re
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)

from ai_fakes import FakeEngine  # noqa: E402
from ai_ollama_fake import CONFIG, FakeOllama  # noqa: E402
from local_ai import constants as C  # noqa: E402
from local_ai import platform_detector as pd  # noqa: E402
from local_ai import windows_setup as ws  # noqa: E402
from local_ai.docker_install import ubuntu_install_script  # noqa: E402
from local_ai.docker_manager import DockerManager  # noqa: E402
from local_ai.errors import ApprovalDeclined, RestartRequired, SetupError  # noqa: E402
from local_ai.logger import Reporter  # noqa: E402
from local_ai.ollama_manager import OllamaManager  # noqa: E402
from local_ai.runner import Result  # noqa: E402
from local_ai.setup_manager import EXIT_FAILED, EXIT_READY, EXIT_RESTART, Context, SetupManager  # noqa: E402
from local_ai.setup_state import SetupState  # noqa: E402
from fake_credentials import PASSWORD, PROXY_HOST, proxy_url  # noqa: E402

WIN11 = pd.PlatformInfo("windows", "x86_64", "11 (build 22631)", True)
GIB = 1024 ** 3
USER_DISTROS = ["Ubuntu", "docker-desktop"]


class FakeWindows:
    """powershell.exe + wsl.exe, from a state. Everything run is in `log`; the docker engine inside the distro is a FakeEngine."""

    def __init__(self):
        self.cim = f"True|True|{16 * GIB}"
        self.wsl_installed, self.update_installs = True, False
        self.distros = list(USER_DISTROS)
        self.elevated_code, self.elevated_runs, self.elevated_script = 0, 0, ""
        self.restart_makes_wsl_work = False
        self.systemd, self.conf_makes_systemd = False, True
        self.docker_installed, self.docker_active, self.install_rc = False, False, 0
        self.keepalive = False
        self.owners = "wslrelay\n"                              # who listens on 11435 on Windows (None: not readable)
        self.memory = f"{12 * 1024 * 1024}|{16 * 1024 * 1024}"   # Windows' FreePhysicalMemory|TotalVisibleMemorySize in KB: 12 GB free of 16 (None: not readable)
        self.running = []                                       # distros WSL reports as running
        self.vm_error = None                                    # WSL's own failure text: every in-distro command (and an import) fails with it, like a VM that cannot start
        self.pid1_override = None                               # (returncode, stdout, stderr) for the PID 1 query, e.g. a silent failure
        self.import_rc = 0
        self.utf16 = False
        self.log, self.stdins, self.imports, self.conf = [], [], [], None
        self.engine = FakeEngine(prefix=["inner"])

    def out(self, text):
        return "\x00".join(text) + "\x00" if self.utf16 else text

    def __call__(self, cmd, timeout=120, env=None, stdin=None):
        cmd = [str(c) for c in cmd]
        self.log.append(cmd)
        exe = os.path.basename(cmd[0]).lower()
        if exe == "powershell.exe":
            script = cmd[-1]
            if "Win32_OperatingSystem" in script:
                assert not re.search(r"Set-|Stop-|Remove-|Start-|Restart-|Clear-|Invoke-|wsl|shutdown", script), "the memory query only reads"
                return Result(0, self.memory) if self.memory is not None else Result(1, "", "cim failed")
            if "Get-CimInstance" in script:
                return Result(0, self.cim) if self.cim else Result(1, "", "cim failed")
            if "RunAs" in script:
                self.elevated_runs += 1
                path = env["EKO_ELEVATED_SCRIPT"]
                self.elevated_script = open(path, encoding="utf-8-sig").read()
                if self.elevated_code in (0, 3010):
                    self.wsl_installed = self.restart_makes_wsl_work
                return Result(self.elevated_code)
            if "Get-NetTCPConnection" in script:
                return Result(0, self.owners) if self.owners is not None else Result(1, "", "denied")
            raise AssertionError(f"unexpected powershell {cmd}")
        assert exe == "wsl.exe", f"only wsl.exe and powershell.exe are run: {cmd}"
        a = cmd[1:]
        if a[0] == "--status":
            return Result(0 if self.wsl_installed else 1, self.out("Default Version: 2") if self.wsl_installed else "", "")
        if a[0] == "--version":
            return Result(0, self.out("WSL version: 2.4.12.0\nKernel version: 5.15") , "") if self.wsl_installed else Result(1, "", "")
        if a[:3] == ["--list", "--running", "--quiet"]:
            return Result(0, self.out("\r\n".join(self.running) + "\r\n")) if self.wsl_installed else Result(1)
        if a[:2] == ["--list", "--quiet"]:
            return Result(0, self.out("\r\n".join(self.distros) + "\r\n")) if self.wsl_installed else Result(1)
        if a[0] == "--update":
            if self.update_installs:
                self.wsl_installed = True
            return Result(0)
        if a[0] == "--import" and self.vm_error:
            return Result(-1, self.out(self.vm_error), "")
        if a[0] == "--import":
            self.imports.append(a[1:])
            if self.import_rc:
                return Result(self.import_rc, "", "WSL2 is not supported")
            self.distros.append(a[1])
            return Result(0)
        if a[0] == "--terminate":
            if self.conf is not None and self.conf_makes_systemd:
                self.systemd = True
            return Result(0)
        assert a[0] == "-d", f"an unknown wsl command: {a}"
        assert a[1] == C.WSL_DISTRO, f"a command aimed at a distro that is not Eko-DT's: {a}"
        if self.vm_error:                                        # WSL could not start its virtual machine: it answers on stdout, with a failing exit code, whatever was asked
            return Result(-1, self.out(self.vm_error), "")
        rest = a[2:]
        if rest[:2] == ["-u", "root"]:
            rest = rest[2:]
        assert rest[0] == "--exec", f"every in-distro command must use --exec (no shell): {a}"
        rest = rest[1:]
        if rest[:2] == ["cat", "/proc/1/comm"] and self.pid1_override is not None:
            return Result(*self.pid1_override)
        if rest[:2] == ["cat", "/proc/1/comm"]:
            return Result(0, "systemd\n" if self.systemd else "init\n")
        if rest[0] == "sh" and rest[1] == "-c":
            self.conf = stdin
            return Result(0)
        if rest[:2] == ["docker", "--version"]:
            return Result(0 if self.docker_installed else 127)
        if rest == ["docker", "info"]:                           # the plain form: does the daemon answer (with or without systemd)
            return Result(0 if self.docker_active else 1, "", "" if self.docker_active else "Cannot connect to the Docker daemon")
        if rest[:3] == ["systemctl", "start", "docker"]:
            assert self.systemd, "systemctl is only used when systemd runs"
            self.docker_active = True
            return Result(0)
        if rest[-2:] == ["sh", "-s"]:
            self.stdins.append((rest, stdin))
            if self.install_rc == 0:
                self.docker_installed = self.docker_active = True
            return Result(self.install_rc, "", "mismatch" if self.install_rc == 22 else "")
        if rest[0] == "pgrep":
            return Result(0 if self.keepalive else 1)
        if rest[0] == "docker":
            return self.engine(["inner"] + rest[1:], timeout=timeout)
        raise AssertionError(f"an unknown in-distro command: {rest}")

    def popen(self, cmd, **kw):
        self.log.append(["POPEN"] + list(cmd))
        if "dockerd" in " ".join(cmd):
            self.docker_active = True
        else:
            self.keepalive = True

    def user_distro_touched(self):
        """Commands that name a distro other than Eko-DT's (the list is the only allowed mention of them)."""
        bad = []
        for c in self.log:
            if c[0] == "POPEN" or os.path.basename(c[0]).lower() != "wsl.exe":
                continue
            if c[1:3] == ["--list", "--quiet"]:
                continue
            for name in USER_DISTROS:
                if name in c:
                    bad.append(c)
        return bad


class Base(unittest.TestCase):
    approve_all = True

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.data = os.path.join(self.tmp.name, "data")
        os.makedirs(self.data)
        self.fake = FakeWindows()
        self.said, self.asked, self.downloads = [], [], []
        self.rep = Reporter(os.path.join(self.data, "logs"), say=self.said.append)
        self.strategy = ws.Strategy()
        self.strategy.free_bytes = lambda path: 100 * GIB
        self.env = {"USERPROFILE": self.tmp.name, "HOME": self.tmp.name}

    def downloader(self, pin, dest, rep, label=""):
        self.downloads.append((pin, dest, label))
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        open(dest, "wb").write(b"rootfs")
        return dest

    def approve(self, prompt):
        self.asked.append(prompt)
        return self.approve_all

    def ctx(self, state=None, platform=WIN11):
        return Context(platform, state or SetupState(os.path.join(self.data, "setup-state.json")), self.rep, self.fake, self.data, self.env, self.approve, self.fake.popen, self.downloader)

    def prepare(self, **kw):
        return self.strategy.prepare(self.ctx(**kw))

    def wsl_commands(self):
        return [c[1:] for c in self.fake.log if c[0] != "POPEN" and os.path.basename(c[0]).lower() == "wsl.exe"]


class FreshDistroTests(Base):
    def test_a_pc_with_wsl_gets_its_own_distro_docker_engine_and_a_keepalive(self):
        prefix = self.prepare()
        self.assertEqual(prefix, ["wsl.exe", "-d", "EkoDT-Ubuntu", "-u", "root", "--exec", "docker"])
        self.assertEqual(len(self.asked), 1)
        self.assertIn("EkoDT-Ubuntu", self.asked[0])
        self.assertIn("Your own WSL distributions, Docker Desktop and any Ollama", self.asked[0])
        pin, dest, _ = self.downloads[0]
        self.assertTrue(pin.url.startswith("https://releases.ubuntu.com/noble/ubuntu-24.04."), "Canonical's current 24.04 LTS image")
        self.assertEqual(self.fake.imports[0][0], "EkoDT-Ubuntu")
        self.assertEqual(self.fake.imports[0][1], os.path.join(self.data, "wsl", "EkoDT-Ubuntu"))
        self.assertEqual(self.fake.imports[0][3:], ["--version", "2"])
        self.assertFalse(os.path.exists(dest), "the downloaded image is deleted after the import")
        self.assertEqual(self.fake.stdins[0][0], ["sh", "-s"])
        self.assertEqual(self.fake.stdins[0][1], ubuntu_install_script(upgrade=True), "our own script, not a downloaded one")
        self.assertEqual(len([c for c in self.fake.log if c[0] == "POPEN"]), 1)
        self.assertIn("EkoDT-Ubuntu", self.fake.distros)

    def test_the_distro_is_isolated_from_windows_and_runs_systemd(self):
        self.prepare()
        for line in ("systemd=true", "enabled=false", "appendWindowsPath=false"):
            self.assertIn(line, self.fake.conf)
        self.assertIn("[automount]\nenabled=false", self.fake.conf, "the Windows drives are not mounted in it")
        self.assertTrue(self.fake.systemd)

    def test_the_users_own_distros_and_docker_desktop_are_never_touched(self):
        self.prepare()
        self.assertEqual(self.fake.user_distro_touched(), [])
        self.assertEqual(self.fake.distros[:2], USER_DISTROS)
        joined = " ".join(" ".join(c) for c in self.wsl_commands())
        for forbidden in ("--unregister", "--shutdown", "--set-default", "--export", "docker-desktop", "-d Ubuntu "):
            self.assertNotIn(forbidden, joined + " ")
        self.assertTrue(all(c[0] in ("--status", "--version", "--list", "--import", "--terminate", "--update", "-d") for c in self.wsl_commands()))

    def test_every_command_in_the_distro_is_run_without_a_shell(self):
        self.prepare()
        for c in self.wsl_commands():
            if c[0] == "-d":
                self.assertIn("--exec", c)

    def test_a_declined_consent_creates_nothing(self):
        self.approve_all = False
        with self.assertRaises(ApprovalDeclined) as raised:
            self.prepare()
        self.assertIn("Nothing was installed", str(raised.exception))
        self.assertEqual((self.fake.imports, self.downloads, self.fake.stdins), ([], [], []))
        self.assertEqual(self.fake.distros, USER_DISTROS)

    def test_the_arm64_image_is_chosen_on_arm_windows(self):
        self.prepare(platform=pd.PlatformInfo("windows", "arm64", "11", True))
        self.assertIn("arm64", self.downloads[0][0].url)

    def test_a_failed_import_is_a_clear_error_that_deletes_nothing(self):
        self.fake.import_rc = 1
        with self.assertRaises(SetupError) as raised:
            self.prepare()
        self.assertIn("could not be created", str(raised.exception))
        self.assertEqual(self.fake.distros, USER_DISTROS, "no distro was registered, and none was removed")
        self.assertEqual(self.fake.user_distro_touched(), [])


class LaterLaunchTests(Base):
    def setUp(self):
        super().setUp()
        self.fake.distros.append("EkoDT-Ubuntu")
        self.fake.systemd, self.fake.docker_installed, self.fake.docker_active, self.fake.keepalive = True, True, True, True

    def test_everything_in_place_changes_and_downloads_nothing(self):
        self.assertEqual(self.prepare()[:3], ["wsl.exe", "-d", "EkoDT-Ubuntu"])
        self.assertEqual((self.asked, self.downloads, self.fake.imports, self.fake.stdins, self.fake.elevated_runs), ([], [], [], [], 0))
        self.assertEqual([c for c in self.fake.log if c[0] == "POPEN"], [])

    def test_a_stopped_docker_service_is_started_not_reinstalled(self):
        self.fake.docker_active = False
        self.prepare()
        self.assertEqual(self.fake.stdins, [])
        self.assertTrue(self.fake.docker_active)

    def test_a_distro_without_systemd_is_fixed_and_restarted_once(self):
        self.fake.systemd = False
        self.prepare()
        self.assertIsNotNone(self.fake.conf)
        self.assertTrue(self.fake.systemd)

    def test_without_systemd_dockerd_is_started_directly_and_is_the_keepalive(self):
        """Windows 10: Microsoft documents [boot] systemd for Windows 11 only. Not an error: the daemon runs as a detached process of the distro."""
        self.fake.systemd, self.fake.conf_makes_systemd = False, False
        self.fake.docker_active = self.fake.keepalive = False
        self.assertEqual(self.prepare()[:3], ["wsl.exe", "-d", "EkoDT-Ubuntu"])
        popen = [c for c in self.fake.log if c[0] == "POPEN"]
        self.assertEqual(len(popen), 1)
        self.assertEqual(popen[0][1:7], ["wsl.exe", "-d", "EkoDT-Ubuntu", "-u", "root", "--exec"])
        self.assertIn("exec dockerd", popen[0][-1])
        self.assertNotIn("sleep", " ".join(popen[0]), "dockerd itself keeps the distro running")
        self.assertTrue(self.fake.docker_active)

    def test_without_systemd_a_running_daemon_is_left_alone(self):
        self.fake.systemd, self.fake.conf_makes_systemd = False, False
        self.prepare()
        self.assertEqual([c for c in self.fake.log if c[0] == "POPEN"], [])

    def test_the_fresh_install_without_systemd_does_not_call_systemctl(self):
        self.fake.systemd, self.fake.conf_makes_systemd = False, False
        self.fake.docker_installed = self.fake.docker_active = False
        self.prepare()
        self.assertEqual(self.fake.stdins[0][1], ubuntu_install_script(upgrade=True, systemd=False))
        self.assertNotIn("systemctl", self.fake.stdins[0][1])

    def test_the_keepalive_is_started_detached_and_only_when_missing(self):
        self.fake.keepalive = False
        self.prepare()
        popen = [c for c in self.fake.log if c[0] == "POPEN"]
        self.assertEqual(popen, [["POPEN", "wsl.exe", "-d", "EkoDT-Ubuntu", "-u", "root", "--exec", "sleep", "2147483646"]])

    def test_wsl_output_in_utf16_still_finds_the_distro(self):
        self.fake.utf16 = True
        self.prepare()
        self.assertEqual(self.fake.imports, [], "the distro was recognised, not created again")


class DockerInstallTests(Base):
    def setUp(self):
        super().setUp()
        self.fake.distros.append("EkoDT-Ubuntu")
        self.fake.systemd = True

    def test_a_machine_proxy_reaches_the_installer_through_the_environment_not_the_script(self):
        self.env.update(HTTPS_PROXY=proxy_url())
        self.prepare()
        rest, script = self.fake.stdins[0]
        self.assertEqual(rest, ["env", "HTTPS_PROXY=" + proxy_url(), "sh", "-s"])
        self.assertNotIn(PROXY_HOST, script)
        with open(os.path.join(self.data, "logs", "setup.log"), encoding="utf-8") as f:
            self.assertNotIn(PASSWORD, f.read())

    def test_a_key_that_does_not_verify_stops_the_install_with_a_clear_message(self):
        self.fake.install_rc = 22
        with self.assertRaises(SetupError) as raised:
            self.prepare()
        self.assertIn("signing key could not be verified", str(raised.exception))

    def test_a_failed_install_says_what_to_check(self):
        self.fake.install_rc = 1
        with self.assertRaises(SetupError) as raised:
            self.prepare()
        self.assertIn("proxy", str(raised.exception))


class WslInstallTests(Base):
    def setUp(self):
        super().setUp()
        self.fake.wsl_installed = False

    def test_wsl_is_installed_after_one_approval_and_a_restart_is_requested(self):
        with self.assertRaises(RestartRequired) as raised:
            self.prepare()
        self.assertIn("must restart", str(raised.exception))
        self.assertEqual(self.fake.elevated_runs, 1)
        self.assertIn("wsl.exe --install --no-distribution", self.fake.elevated_script)
        self.assertIn("dism.exe /online /enable-feature", self.fake.elevated_script, "the older Windows 10 fallback")
        self.assertEqual(len(self.asked), 1)
        self.assertIn("administrator approval", self.asked[0])
        self.assertEqual(self.fake.imports, [], "no distro before the restart")

    def test_a_declined_approval_runs_nothing_elevated(self):
        self.approve_all = False
        with self.assertRaises(ApprovalDeclined):
            self.prepare()
        self.assertEqual(self.fake.elevated_runs, 0)

    def test_a_declined_uac_prompt_is_a_declined_approval(self):
        self.fake.elevated_code = 1223
        with self.assertRaises(ApprovalDeclined):
            self.prepare()

    def test_an_installer_failure_is_a_clear_error(self):
        self.fake.elevated_code = 5
        with self.assertRaises(SetupError) as raised:
            self.prepare()
        self.assertIn("code 5", str(raised.exception))

    def test_a_restart_code_and_a_wsl_that_is_not_usable_yet_both_mean_restart(self):
        for code in (0, 3010):
            self.fake.elevated_code, self.fake.wsl_installed, self.fake.restart_makes_wsl_work = code, False, False
            with self.assertRaises(RestartRequired):
                self.prepare()

    def test_after_the_restart_the_next_launch_continues_without_installing_wsl_again(self):
        self.fake.wsl_installed = True                       # the restart finished the installation
        self.prepare()
        self.assertEqual(self.fake.elevated_runs, 0)
        self.assertIn("EkoDT-Ubuntu", self.fake.distros)

    def test_wsl_update_is_tried_before_asking_for_administrator_rights(self):
        self.fake.update_installs = True                     # an older Windows 10 after its restart: the WSL package only needs `wsl --update`
        self.prepare()
        self.assertEqual((self.fake.elevated_runs, self.asked[0].startswith("Eko-DT will create")), (0, True))


class PrerequisiteTests(Base):
    def test_virtualization_off_stops_before_anything_is_installed(self):
        self.fake.cim = f"False|False|{16 * GIB}"
        with self.assertRaises(SetupError) as raised:
            self.prepare()
        self.assertIn("BIOS", str(raised.exception))
        self.assertEqual((self.asked, self.fake.elevated_runs, self.fake.imports), ([], 0, []))

    def test_an_unreadable_virtualization_state_is_not_reported_as_off(self):
        for cim in ("", "True|False|%d" % (16 * GIB), "False|True|%d" % (16 * GIB), "garbage"):
            self.fake.cim = cim
            self.assertIsNone(self.strategy.check_prerequisites(self.ctx(), self.strategy.inspect(self.ctx())), cim)

    def test_too_little_memory_or_disk_is_reported_before_installing(self):
        self.fake.cim = f"True|True|{4 * GIB}"
        with self.assertRaises(SetupError) as raised:
            self.prepare()
        self.assertIn("at least 8 GB", str(raised.exception))
        self.fake.cim = f"True|True|{16 * GIB}"
        self.strategy.free_bytes = lambda path: 5 * GIB
        with self.assertRaises(SetupError) as raised:
            self.prepare()
        self.assertIn("free disk space", str(raised.exception))
        self.assertEqual(self.fake.imports, [])

    def test_the_read_only_inspection_changes_nothing(self):
        s = self.strategy.inspect(self.ctx())
        self.assertEqual((s.wsl_ok, s.wsl_version, s.distros, s.has_distro, s.virtualization), (True, (2, 4, 12), USER_DISTROS, False, True))
        self.assertTrue(all(c[1] in ("--status", "--version", "--list") or os.path.basename(c[0]) == "powershell.exe" for c in self.fake.log))


class HintTests(Base):
    def test_localhost_forwarding_turned_off_is_named(self):
        with open(os.path.join(self.tmp.name, ".wslconfig"), "w") as f:
            f.write("[wsl2]\nmemory=4GB\nlocalhostForwarding=false\n")
        self.assertIn("localhostForwarding=false", self.strategy.hint_unreachable(self.ctx()))
        os.remove(os.path.join(self.tmp.name, ".wslconfig"))
        self.assertIn("localhost", self.strategy.hint_unreachable(self.ctx()))


class EndToEndTests(Base):
    """SetupManager + the Windows strategy + a fake Docker Engine + a fake Ollama server: the whole first launch, the restart/resume, and the second launch."""

    def setUp(self):
        super().setUp()
        self.backend = os.path.join(self.tmp.name, "backend")
        os.makedirs(self.backend)
        json.dump(CONFIG, open(os.path.join(self.backend, "config.json"), "w"))
        self.ollama = FakeOllama()
        self.ollama.start()
        self.addCleanup(self.ollama.stop)

    def manager(self):
        engine = self.fake.engine
        return SetupManager(self.backend, WIN11, ws.Strategy(), env=self.env, run=self.fake, rep=self.rep, state=SetupState(os.path.join(self.data, "setup-state.json")),
                            data_dir=self.data, approve=self.approve,
                            docker_factory=lambda prefix: DockerManager(prefix, self.fake, self.rep, probe=engine.probe),
                            ollama=OllamaManager(self.ollama.base, self.rep, sleep=lambda s: None), popen=self.fake.popen, downloader=self.downloader)

    def test_restart_then_resume_then_a_quiet_second_launch(self):
        s = ws.Strategy()
        s.free_bytes = lambda p: 100 * GIB
        self.fake.wsl_installed = False
        m = self.manager()
        m.strategy = s
        self.assertEqual(m.run(), EXIT_RESTART)
        self.assertIsNotNone(SetupState(os.path.join(self.data, "setup-state.json")).restart_pending)
        self.assertIsNone(None if not os.path.exists(os.path.join(self.backend, "config.local.json")) else 1)
        self.fake.wsl_installed = True                                         # Windows restarted
        m = self.manager()
        m.strategy = s
        self.assertEqual(m.run(), EXIT_READY, self.said)
        chat = json.load(open(os.path.join(self.backend, "config.local.json")))["chat"]
        self.assertEqual((chat["provider"], chat["base_url"]), ("ollama", C.BASE_URL))
        self.assertEqual(self.fake.user_distro_touched(), [])
        before = (len(self.fake.log), len(self.fake.engine.ran("run")), len(self.downloads))
        m = self.manager()
        m.strategy = s
        self.assertEqual(m.run(), EXIT_READY)
        self.assertEqual((len(self.fake.engine.ran("run")), len(self.downloads)), (before[1], before[2]))

    def test_a_windows_program_that_owns_the_port_is_refused_before_the_model_is_pulled(self):
        for owner in ("com.docker.backend", "vpnkit", "ollama"):
            with self.subTest(owner=owner):
                self.fake.owners = owner + "\n"
                m = self.manager()
                m.strategy = ws.Strategy()
                m.strategy.free_bytes = lambda p: 100 * GIB
                self.assertEqual(m.run(), EXIT_FAILED)
                self.assertIn(owner, " ".join(self.said))
                self.assertEqual([r for r in self.ollama.requests if "pull" in str(r)], [], "no model was pulled through the wrong endpoint")
                self.assertFalse(os.path.exists(os.path.join(self.backend, "config.local.json")))

    def test_an_unreadable_owner_is_logged_not_fatal(self):
        self.fake.owners = None
        m = self.manager()
        m.strategy = ws.Strategy()
        m.strategy.free_bytes = lambda p: 100 * GIB
        self.assertEqual(m.run(), EXIT_READY, self.said)

    def test_docker_desktop_as_the_engine_inside_the_distro_is_refused(self):
        self.fake.engine.os_name = "Docker Desktop"
        s = ws.Strategy()
        s.free_bytes = lambda p: 100 * GIB
        m = self.manager()
        m.strategy = s
        self.assertEqual(m.run(), EXIT_FAILED)
        self.assertIn("does not use Docker Desktop", " ".join(self.said))

    def test_a_port_held_by_the_users_docker_desktop_container_is_reported_and_nothing_is_stopped(self):
        self.fake.engine.port_held = True                                       # what this dev PC has: eko-dt-ollama in Docker Desktop on 11435
        s = ws.Strategy()
        s.free_bytes = lambda p: 100 * GIB
        m = self.manager()
        m.strategy = s
        self.assertEqual(m.run(), EXIT_FAILED)
        self.assertIn("11435", " ".join(self.said))
        self.assertEqual(self.fake.engine.ran("run"), [])
        self.assertEqual(self.fake.user_distro_touched(), [])


NO_RES = ("Insufficient system resources exist to complete the requested service. \n"
          "Error code: Wsl/Service/CreateInstance/CreateVm/HCS/ERROR_NO_SYSTEM_RESOURCES\n"
          "If this error was unexpected, please consider searching for existing issues or filing a new issue at https://github.com/microsoft/WSL/issues.\n")
OTHER_WSL_ERROR = "The WSL service could not do that.\nError code: Wsl/Service/CreateInstance/E_FAIL\n"


class WslStartupFailureTests(Base):
    """WSL could not start its virtual machine (seen for real: ERROR_NO_SYSTEM_RESOURCES on a PC with 3.5 GB of its 15 GB free). That says nothing about systemd, Docker or the
    distro: it must be reported as what it is, WSL's original message must be in the log, and nothing may be reconfigured, installed or retried because of it."""

    def setUp(self):
        super().setUp()
        self.fake.distros.append("EkoDT-Ubuntu")
        self.fake.vm_error = NO_RES

    def log_text(self):
        with open(os.path.join(self.data, "logs", "setup.log"), encoding="utf-8") as f:
            return f.read()

    def in_distro_commands(self):
        return [c for c in self.wsl_commands() if c[:1] == ["-d"]]

    def test_no_system_resources_stops_with_a_clear_message(self):
        with self.assertRaises(SetupError) as raised:
            self.prepare()
        msg = str(raised.exception)
        for part in ("does not have enough free resources right now", "private Linux environment", "ERROR_NO_SYSTEM_RESOURCES", "Close programs you do not need", "web browsers",
                     "start Eko-DT again", "Nothing else was changed"):
            self.assertIn(part, msg)
        self.assertNotIn("could not be configured", msg)
        self.assertNotIn("()", msg, "no empty parentheses where the reason should be")

    def test_wsls_original_message_is_kept_in_the_log(self):
        with self.assertRaises(SetupError):
            self.prepare()
        text = self.log_text()
        self.assertIn("Wsl/Service/CreateInstance/CreateVm/HCS/ERROR_NO_SYSTEM_RESOURCES", text)
        self.assertIn("Insufficient system resources exist", text)
        self.assertIn("WSL could not start its virtual machine", text)

    def test_the_message_names_the_available_memory_when_it_is_known_and_not_otherwise(self):
        self.fake.memory = f"{4 * 1024 * 1024}|{16 * 1024 * 1024}"
        with self.assertRaises(SetupError) as raised:
            self.prepare()
        self.assertIn("about 4.0 GB of memory available", str(raised.exception))
        self.fake.memory = None
        self.strategy = ws.Strategy()
        self.strategy.free_bytes = lambda path: 100 * GIB
        with self.assertRaises(SetupError) as raised:
            self.prepare()
        self.assertNotIn("of memory available", str(raised.exception))

    def test_a_failed_start_is_not_read_as_missing_systemd_and_wsl_conf_is_never_rewritten(self):
        self.fake.systemd = False
        with self.assertRaises(SetupError):
            self.prepare()
        self.assertIsNone(self.fake.conf, "/etc/wsl.conf was not written")
        self.assertEqual([c for c in self.wsl_commands() if "--terminate" in c or c[-2:] == ["sh", "-c"] or "sh" in c], [], "no reconfiguration, no restart of the distro")
        self.assertEqual(self.fake.stdins, [], "nothing was installed")

    def test_a_pid1_query_that_fails_silently_is_an_error_not_missing_systemd(self):
        self.fake.vm_error = None
        self.fake.systemd = False
        for override in ((1, "", ""), (0, "", ""), (-1, "", "")):
            self.fake.pid1_override = override
            with self.assertRaises(SetupError) as raised:
                self.strategy.ensure_systemd(self.ctx())
            self.assertIn("could not start the private Linux environment", str(raised.exception))
            self.assertIn("WSL gave no details", str(raised.exception))
            self.assertIsNone(self.fake.conf, override)

    def test_other_wsl_service_errors_are_a_clear_start_failure_and_not_missing_docker(self):
        self.fake.vm_error = OTHER_WSL_ERROR
        self.fake.systemd = True
        with self.assertRaises(SetupError) as raised:
            self.prepare()
        self.assertIn("could not start the private Linux environment", str(raised.exception))
        self.assertIn("The WSL service could not do that", str(raised.exception))
        self.assertIn("Error code: Wsl/Service/CreateInstance/E_FAIL", self.log_text())
        self.assertEqual((self.fake.stdins, self.fake.conf), ([], None))

    def test_the_docker_and_keepalive_queries_do_not_turn_a_failed_start_into_a_missing_docker(self):
        ctx = self.ctx()
        for query in (self.strategy.docker_installed, self.strategy.docker_active, self.strategy.keepalive_running):
            with self.assertRaises(SetupError):
                query(ctx)
        self.assertEqual(self.fake.stdins, [], "Docker is not installed because WSL would not start")

    def test_a_failed_import_gives_the_same_clear_message_and_creates_nothing(self):
        self.fake.distros = list(USER_DISTROS)
        with self.assertRaises(SetupError) as raised:
            self.prepare()
        self.assertIn("does not have enough free resources", str(raised.exception))
        self.assertEqual((self.fake.imports, self.fake.conf, self.fake.distros), ([], None, USER_DISTROS))
        self.assertEqual(self.fake.user_distro_touched(), [])

    def test_a_dockers_own_failure_is_still_just_that(self):
        """Not every failing exit code is WSL's: Docker saying it cannot connect is an answer, and the setup goes on to start it."""
        self.fake.vm_error = None
        self.fake.systemd, self.fake.docker_installed, self.fake.docker_active = True, True, False
        self.assertFalse(self.strategy.docker_active(self.ctx()))

    def test_nothing_is_retried(self):
        with self.assertRaises(SetupError):
            self.prepare()
        self.assertEqual(len(self.in_distro_commands()), 1, "one WSL start, then the setup stops")

    def test_the_whole_run_ends_with_that_message_and_changes_nothing(self):
        backend = os.path.join(self.tmp.name, "backend")
        os.makedirs(backend)
        json.dump(CONFIG, open(os.path.join(backend, "config.json"), "w"))
        ollama = FakeOllama()
        ollama.start()
        self.addCleanup(ollama.stop)
        engine = self.fake.engine
        m = SetupManager(backend, WIN11, ws.Strategy(), env=self.env, run=self.fake, rep=self.rep, state=SetupState(os.path.join(self.data, "setup-state.json")), data_dir=self.data,
                         approve=self.approve, docker_factory=lambda prefix: DockerManager(prefix, self.fake, self.rep, probe=engine.probe),
                         ollama=OllamaManager(ollama.base, self.rep, sleep=lambda s: None), popen=self.fake.popen, downloader=self.downloader)
        m.strategy.free_bytes = lambda p: 100 * GIB
        self.assertEqual(m.run(), EXIT_FAILED)
        self.assertIn("does not have enough free resources", " ".join(self.said))
        self.assertFalse(os.path.exists(os.path.join(backend, "config.local.json")), "the assistant was not turned on")
        self.assertEqual(engine.ran("run"), [], "no container was created")
        self.assertEqual(self.fake.user_distro_touched(), [])


class MemoryDiagnosticTests(Base):
    """Available memory is reported before WSL is started; low memory gets a helpful warning. There is no minimum of Eko-DT's own: the figure compared with is WSL's own limit
    (memory= in .wslconfig, else half of this PC's memory). Nothing is closed, terminated or changed, and the start is always attempted."""

    def setUp(self):
        super().setUp()
        self.fake.distros.append("EkoDT-Ubuntu")
        self.fake.systemd, self.fake.docker_installed, self.fake.docker_active, self.fake.keepalive = True, True, True, True

    def memory(self, free_gb, total_gb=16):
        self.fake.memory = f"{int(free_gb * 1024 * 1024)}|{total_gb * 1024 * 1024}"

    def log_lines(self):
        path = os.path.join(self.data, "logs", "setup.log")
        if not os.path.exists(path):
            return []
        with open(path, encoding="utf-8") as f:
            return f.read().splitlines()

    def warned(self):
        """the low-memory warnings in setup.log"""
        return [l for l in self.log_lines() if " WARNING " in l and "of memory available" in l]

    def shown(self):
        """the low-memory warnings on the screen"""
        return [m for m in self.said if "of memory available" in m]

    def test_the_available_memory_is_logged_before_wsl_is_started(self):
        self.memory(4)
        self.prepare()
        lines = self.log_lines()
        at = next(i for i, l in enumerate(lines) if "memory: 4.0 GB available of 16.0 GB; WSL's virtual machine may use up to 8.0 GB; EkoDT-Ubuntu is not running" in l)
        first_start = next(i for i, l in enumerate(lines) if "wsl: -d EkoDT-Ubuntu" in l)
        self.assertLess(at, first_start)

    def test_low_memory_gives_a_helpful_warning_in_the_log_only_and_the_setup_still_goes_on(self):
        self.memory(4)
        self.assertEqual(self.prepare()[:3], ["wsl.exe", "-d", "EkoDT-Ubuntu"], "the start is attempted anyway")
        warning = self.warned()
        self.assertEqual(len(warning), 1)
        for part in ("Windows reports 4.0 GB of memory available", "up to 8.0 GB", "close programs you do not need", "web browsers"):
            self.assertIn(part, warning[0])
        self.assertEqual(self.shown(), [], "nothing about memory is put on the screen by default")

    def test_the_warning_is_put_on_the_screen_only_when_asked_for(self):
        self.memory(4)
        self.env["EKO_DT_SHOW_MEMORY_WARNING"] = "1"
        self.prepare()
        self.assertEqual((len(self.shown()), len(self.warned())), (1, 1), "on the screen and in the log")
        self.said.clear()
        self.env["EKO_DT_SHOW_MEMORY_WARNING"] = "0"
        self.prepare()
        self.assertEqual(self.shown(), [])

    def test_a_start_that_really_fails_is_still_reported_on_the_screen_without_the_opt_in(self):
        self.memory(4)
        self.fake.vm_error = NO_RES
        with self.assertRaises(SetupError) as raised:
            self.prepare()
        self.assertIn("does not have enough free resources", str(raised.exception))
        self.assertEqual(self.shown(), [], "the preflight stays quiet; the failure itself is the message")

    def test_no_minimum_of_our_own_even_a_tiny_amount_only_warns(self):
        self.memory(0.5)
        self.prepare()
        self.assertEqual(len(self.warned()), 1)

    def test_enough_memory_gives_no_warning(self):
        self.memory(12)
        self.prepare()
        self.assertEqual(self.warned(), [])

    def test_a_distro_that_is_already_running_gets_no_warning_but_is_logged(self):
        self.memory(4)
        self.fake.running = ["EkoDT-Ubuntu"]
        self.prepare()
        self.assertEqual(self.warned(), [])
        self.assertTrue(any("EkoDT-Ubuntu is already running" in l for l in self.log_lines()))

    def test_wslconfig_memory_is_the_limit_and_the_file_is_only_read(self):
        path = os.path.join(self.tmp.name, ".wslconfig")
        for text, warns in (("[wsl2]\nmemory=2GB\n", False), ("[wsl2]\nmemory=12GB\n", True), ("[wsl2]\nMemory = 3072MB\nswap=0\n", False)):
            with open(path, "w", encoding="utf-8", newline="") as f:
                f.write(text)
            self.said.clear()
            self.memory(4)
            before = len(self.warned())
            self.prepare()
            self.assertEqual(len(self.warned()) > before, warns, text)
            with open(path, encoding="utf-8", newline="") as f:
                self.assertEqual(f.read(), text, "the .wslconfig is never modified")

    def test_unreadable_memory_is_logged_and_never_blocks(self):
        self.fake.memory = None
        self.assertEqual(self.prepare()[:3], ["wsl.exe", "-d", "EkoDT-Ubuntu"])
        self.assertTrue(any("available memory could not be read" in l for l in self.log_lines()))
        self.assertEqual(self.warned(), [])

    def test_the_diagnostic_closes_terminates_and_changes_nothing(self):
        self.memory(0.5)
        self.prepare()
        every = [" ".join(c) for c in self.fake.log if c[0] != "POPEN"]
        for forbidden in ("--shutdown", "--terminate", "taskkill", "Stop-Process", ".wslconfig", "pagefile", "memory="):
            self.assertFalse([c for c in every if forbidden.lower() in c.lower() and "Win32_OperatingSystem" not in c], forbidden)
        self.assertFalse(os.path.exists(os.path.join(self.tmp.name, ".wslconfig")), "no .wslconfig was created")
        query = [c for c in self.fake.log if c[0].lower().endswith("powershell.exe") and "Win32_OperatingSystem" in c[-1]]
        self.assertEqual(len(query), 1, "one read-only memory query")


if __name__ == "__main__":
    unittest.main()
