"""The macOS (Colima) and Linux (Docker Engine on Ubuntu) strategies with FAKE commands. MOCKED TESTS ONLY: neither platform has been run on a real machine; these tests prove the
logic (what is downloaded and verified, which commands run, what is refused), not that Colima, Lima, Docker or apt behave as assumed."""
import io
import os
import stat
import sys
import tarfile
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)

from local_ai import linux_setup as ls  # noqa: E402
from local_ai import macos_setup as ms  # noqa: E402
from local_ai import platform_detector as pd  # noqa: E402
from local_ai.docker_install import ubuntu_install_script  # noqa: E402
from local_ai.errors import ApprovalDeclined, SetupError  # noqa: E402
from local_ai.logger import Reporter  # noqa: E402
from local_ai.runner import Result  # noqa: E402
from local_ai.setup_manager import Context  # noqa: E402
from local_ai.setup_state import SetupState  # noqa: E402
from fake_credentials import proxy_url  # noqa: E402

GIB = 1024 ** 3
ARM = pd.PlatformInfo("macos", "arm64", "14.5", True)
INTEL = pd.PlatformInfo("macos", "x86_64", "13.6", True)
UBUNTU = pd.PlatformInfo("linux", "x86_64", "Ubuntu 24.04", True, distro="ubuntu")


class Base(unittest.TestCase):
    approve_all = True

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.data = os.path.join(self.tmp.name, "data")
        os.makedirs(self.data)
        self.said, self.asked, self.log, self.downloads = [], [], [], []
        self.rep = Reporter(os.path.join(self.data, "logs"), say=self.said.append)
        self.env = {"PATH": "/usr/bin", "HOME": self.tmp.name}

    def approve(self, prompt):
        self.asked.append(prompt)
        return self.approve_all

    def ctx(self, platform, run):
        return Context(platform, SetupState(os.path.join(self.data, "state.json")), self.rep, run, self.data, self.env, self.approve, lambda *a, **k: None, self.downloader)

    def downloader(self, pin, dest, rep, label=""):
        """Writes a real (tiny) file or archive of the kind the pin names, so the strategy's unpacking runs for real."""
        self.downloads.append((pin.url, label))
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        if dest.endswith((".tar.gz", ".tgz")):
            with tarfile.open(dest, "w:gz") as t:
                for name, data in (("bin/limactl", b"lima"), ("share/lima/x", b"x")) if "lima" in dest else (("docker/docker", b"cli"),):
                    info = tarfile.TarInfo(name)
                    info.size, info.mode = len(data), 0o755
                    t.addfile(info, io.BytesIO(data))
        else:
            open(dest, "wb").write(b"colima")
        return dest


class FakeMac:
    def __init__(self, ram=16 * GIB, hv="1", running=False, start_rc=0):
        self.ram, self.hv, self.running, self.start_rc = ram, hv, running, start_rc
        self.log, self.envs = [], []

    def __call__(self, cmd, timeout=120, env=None, stdin=None):
        cmd = [str(c) for c in cmd]
        self.log.append(cmd)
        self.envs.append(env)
        exe = os.path.basename(cmd[0])
        if exe == "sysctl":
            return Result(0, {"hw.memsize": str(self.ram), "kern.hv_support": self.hv}[cmd[2]] + "\n")
        if exe == "colima" and cmd[1] == "status":
            return Result(0 if self.running else 1)
        if exe == "colima" and cmd[1] == "start":
            if self.start_rc == 0:
                self.running = True
            return Result(self.start_rc, "", "vz failed" if self.start_rc else "")
        raise AssertionError(f"an unexpected command: {cmd}")


class MacTests(Base):
    free = 100 * GIB

    def test_too_little_disk_space_is_reported_before_downloading(self):
        self.free = 5 * GIB
        with self.assertRaises(SetupError) as raised:
            self.prepare()
        self.assertIn("free disk space", str(raised.exception))
        self.assertEqual(self.downloads, [])

    def prepare(self, platform=ARM, mac=None):
        self.mac = mac or FakeMac()
        os.makedirs(os.path.join(self.data, "colima", ms.PROFILE), exist_ok=True)
        open(os.path.join(self.data, "colima", ms.PROFILE, "docker.sock"), "w").close()
        strategy = ms.Strategy()
        strategy.free_bytes = lambda path: self.free
        return strategy.prepare(self.ctx(platform, self.mac))

    def test_a_first_launch_downloads_verified_tools_starts_colima_and_returns_its_own_docker(self):
        prefix = self.prepare()
        tools = os.path.join(self.data, "tools", "mac")
        self.assertEqual(prefix, [os.path.join(tools, "bin", "docker"), "--config", os.path.join(self.data, "docker-config"), "--host",
                                  f"unix://{os.path.join(self.data, 'colima', 'ekodt', 'docker.sock')}"])
        self.assertEqual(len(self.asked), 1)
        self.assertIn("no administrator rights", self.asked[0])
        self.assertEqual([l for _, l in self.downloads], ["Colima", "Lima", "the Docker command-line tool"])
        self.assertIn("Darwin-arm64", self.downloads[0][0])
        for name in ("colima", "docker"):
            self.assertTrue(os.path.isfile(os.path.join(tools, "bin", name)), name)
            if os.name != "nt":                                              # (Windows has no execute bit to check; the test runs on the Mac/Linux developers' machines too)
                self.assertTrue(os.stat(os.path.join(tools, "bin", name)).st_mode & stat.S_IXUSR, name)
        self.assertTrue(os.path.isfile(os.path.join(tools, "lima", "bin", "limactl")))

    def test_colima_is_started_as_its_own_profile_with_the_virtualization_framework(self):
        self.prepare()
        start = [c for c in self.mac.log if len(c) > 1 and c[1] == "start"][0]
        self.assertEqual(start[2:4], ["-p", "ekodt"])
        for flag, value in (("--runtime", "docker"), ("--vm-type", "vz"), ("--arch", "aarch64")):
            self.assertEqual(start[start.index(flag) + 1], value)
        env = [e for c, e in zip(self.mac.log, self.mac.envs) if len(c) > 1 and c[1] == "start"][0]
        self.assertEqual(env["COLIMA_HOME"], os.path.join(self.data, "colima"), "the user's own ~/.colima is not used")
        self.assertTrue(env["PATH"].startswith(os.path.join(self.data, "tools", "mac", "bin")))

    def test_intel_gets_the_intel_binaries_and_architecture(self):
        self.prepare(INTEL)
        self.assertTrue(all("x86_64" in url or "amd64" in url or "Darwin-x86_64" in url for url, _ in self.downloads), self.downloads)
        start = [c for c in self.mac.log if len(c) > 1 and c[1] == "start"][0]
        self.assertEqual(start[start.index("--arch") + 1], "x86_64")

    def test_no_homebrew_no_sudo_no_system_install_anywhere(self):
        self.prepare()
        joined = " ".join(" ".join(c) for c in self.mac.log).lower()
        for bad in ("brew", "sudo", "/usr/local", "/opt/homebrew", "docker desktop", "install.sh", "curl"):
            self.assertNotIn(bad, joined)
        self.assertFalse([d for d in self.downloads if "homebrew" in d[0].lower()])

    def test_a_declined_consent_installs_and_starts_nothing(self):
        self.approve_all = False
        with self.assertRaises(ApprovalDeclined):
            self.prepare()
        self.assertEqual((self.downloads, [c for c in self.mac.log if c[0] != "sysctl"]), ([], []))

    def test_everything_in_place_and_running_downloads_and_starts_nothing(self):
        self.prepare()
        self.asked.clear(), self.downloads.clear()
        self.mac.log.clear()
        self.prepare(mac=self.mac)
        self.assertEqual((self.asked, self.downloads), ([], []))
        self.assertFalse([c for c in self.mac.log if len(c) > 1 and c[1] == "start"])

    def test_tools_installed_but_colima_stopped_only_starts_it(self):
        self.prepare()
        self.downloads.clear()
        mac = FakeMac(running=False)
        self.prepare(mac=mac)
        self.assertEqual(self.downloads, [])
        self.assertEqual(len([c for c in mac.log if len(c) > 1 and c[1] == "start"]), 1)

    def test_a_colima_that_will_not_start_is_a_clear_error(self):
        with self.assertRaises(SetupError) as raised:
            self.prepare(mac=FakeMac(start_rc=1))
        self.assertIn("could not be started", str(raised.exception))

    def test_low_memory_and_an_intel_mac_without_virtualization_are_reported_first(self):
        with self.assertRaises(SetupError) as raised:
            self.prepare(mac=FakeMac(ram=4 * GIB))
        self.assertIn("at least 8 GB", str(raised.exception))
        with self.assertRaises(SetupError) as raised:
            self.prepare(INTEL, FakeMac(hv="0"))
        self.assertIn("virtualization", str(raised.exception))
        self.assertEqual(self.downloads, [])

    def test_apple_silicon_does_not_ask_for_the_intel_virtualization_flag(self):
        mac = FakeMac(hv="0")
        self.prepare(ARM, mac)
        self.assertFalse([c for c in mac.log if c[:3] == ["sysctl", "-n", "kern.hv_support"]])

    def test_a_download_that_fails_its_checksum_stops_everything(self):
        def bad(pin, dest, rep, label=""):
            raise SetupError(f"{label} does not match its pinned checksum, so it was deleted and not used. Nothing was installed.")
        mac = FakeMac()
        ctx = self.ctx(ARM, mac)
        ctx.downloader = bad
        strategy = ms.Strategy()
        strategy.free_bytes = lambda path: self.free
        with self.assertRaises(SetupError) as raised:
            strategy.prepare(ctx)
        self.assertIn("pinned checksum", str(raised.exception))
        self.assertFalse([c for c in mac.log if len(c) > 1 and c[1] == "start"], "nothing unverified was run")


class FakeLinux:
    def __init__(self, docker=False, active=False, sudo_rc=0, install_rc=0):
        self.docker, self.active, self.sudo_rc, self.install_rc = docker, active, sudo_rc, install_rc
        self.log, self.stdins = [], []

    def __call__(self, cmd, timeout=120, env=None, stdin=None):
        cmd = [str(c) for c in cmd]
        self.log.append(cmd)
        if cmd[:2] == ["sudo", "-v"]:
            return Result(self.sudo_rc)
        c = cmd[1:] if cmd[0] == "sudo" else cmd
        if c[:2] == ["docker", "--version"]:
            return Result(0 if self.docker else 127)
        if c[:3] == ["systemctl", "is-active", "docker"]:
            return Result(0, "active\n" if self.active else "inactive\n")
        if c[:3] == ["systemctl", "enable", "--now"]:
            self.active = True
            return Result(0)
        if c[-2:] == ["sh", "-s"]:
            self.stdins.append((cmd, stdin))
            if self.install_rc == 0:
                self.docker = self.active = True
            return Result(self.install_rc)
        raise AssertionError(f"an unexpected command: {cmd}")


class LinuxTests(Base):
    def prepare(self, linux=None, root=False):
        self.linux = linux or FakeLinux()
        strategy = ls.Strategy()
        strategy.is_root = lambda ctx: root
        return strategy.prepare(self.ctx(UBUNTU, self.linux))

    def test_docker_engine_is_installed_with_consent_and_sudo_from_the_official_repository(self):
        prefix = self.prepare()
        self.assertEqual(prefix, ["sudo", "-n", "docker", "--host", "unix:///var/run/docker.sock"])
        self.assertEqual(len(self.asked), 1)
        self.assertIn("sudo", self.asked[0])
        cmd, script = self.linux.stdins[0]
        self.assertEqual(cmd, ["sudo", "sh", "-s"])
        self.assertEqual(script, ubuntu_install_script(upgrade=False))
        self.assertLess(self.linux.log.index(["sudo", "-v"]), self.linux.log.index(cmd), "the sudo password is asked for first")

    def test_an_existing_running_engine_installs_nothing_and_only_authenticates_for_sudo(self):
        self.prepare(FakeLinux(docker=True, active=True))
        self.assertEqual((self.asked, self.linux.stdins), ([], []))
        self.assertEqual([c for c in self.linux.log if c[0] == "sudo"], [["sudo", "-v"]])

    def test_an_installed_but_stopped_service_is_started_not_reinstalled(self):
        self.prepare(FakeLinux(docker=True, active=False))
        self.assertEqual(self.linux.stdins, [])
        self.assertIn(["sudo", "systemctl", "enable", "--now", "docker"], self.linux.log)

    def test_a_declined_consent_or_a_refused_sudo_installs_nothing(self):
        self.approve_all = False
        with self.assertRaises(ApprovalDeclined):
            self.prepare()
        self.assertEqual(self.linux.stdins, [])
        self.approve_all = True
        with self.assertRaises(ApprovalDeclined) as raised:
            self.prepare(FakeLinux(sudo_rc=1))
        self.assertIn("nothing was installed", str(raised.exception))

    def test_the_native_socket_is_explicit_so_docker_desktop_for_linux_is_never_reached(self):
        prefix = self.prepare(FakeLinux(docker=True, active=True))
        self.assertIn("--host", prefix)
        self.assertEqual(prefix[prefix.index("--host") + 1], "unix:///var/run/docker.sock")
        self.assertNotIn("--context", prefix)

    def test_the_user_is_never_added_to_the_docker_group_and_nothing_else_is_changed(self):
        self.prepare()
        joined = " ".join(" ".join(c) for c in self.linux.log).lower() + self.linux.stdins[0][1].lower()
        for bad in ("usermod", "groupadd", "gpasswd", "adduser", "chmod 666", "docker.sock"):
            self.assertNotIn(bad, joined.replace("unix:///var/run/docker.sock", ""))

    def test_a_proxy_is_passed_through_the_environment(self):
        self.env["HTTPS_PROXY"] = proxy_url()
        self.prepare()
        self.assertEqual(self.linux.stdins[0][0], ["sudo", "env", "HTTPS_PROXY=" + proxy_url(), "sh", "-s"])

    def test_as_root_no_sudo_is_used(self):
        prefix = self.prepare(root=True)
        self.assertEqual(prefix, ["docker", "--host", "unix:///var/run/docker.sock"])
        self.assertFalse([c for c in self.linux.log if c[0] == "sudo"])

    def test_a_key_that_does_not_verify_and_a_failed_install_are_clear_errors(self):
        with self.assertRaises(SetupError) as raised:
            self.prepare(FakeLinux(install_rc=22))
        self.assertIn("signing key could not be verified", str(raised.exception))
        with self.assertRaises(SetupError) as raised:
            self.prepare(FakeLinux(install_rc=1))
        self.assertIn("proxy", str(raised.exception))


if __name__ == "__main__":
    unittest.main()
