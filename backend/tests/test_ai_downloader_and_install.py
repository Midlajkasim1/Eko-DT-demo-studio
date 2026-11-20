"""Verified downloads, the pinned tool list and the Docker Engine install script. No network: the downloader is given an in-memory opener."""
import hashlib
import io
import os
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import unittest
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.dirname(HERE)
sys.path.insert(0, BACKEND)

from local_ai import docker_install as di  # noqa: E402
from local_ai import downloader as dl  # noqa: E402
from local_ai.errors import SetupError  # noqa: E402
from local_ai.logger import Reporter  # noqa: E402


def find_sh():
    """A POSIX sh that is not WSL's launcher (C:\\Windows\\System32\\bash.exe would start the user's Ubuntu distro, which a test must never do)."""
    candidates = [shutil.which("sh")]
    git = shutil.which("git")
    if git:
        candidates.append(os.path.join(os.path.dirname(os.path.dirname(git)), "usr", "bin", "sh.exe"))
    for c in candidates:
        if c and os.path.isfile(c) and "system32" not in c.lower():
            return c
    return None


class FakeResponse(io.BytesIO):
    def __init__(self, data):
        super().__init__(data)
        self.headers = {"Content-Length": str(len(data))}

    def __enter__(self):
        return self

    def __exit__(self, *a):
        self.close()


class DownloadTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.rep = Reporter(os.path.join(self.tmp.name, "logs"), say=lambda t: None)
        self.data = b"pinned bytes" * 1000
        self.pin = dl.Pin(hashlib.sha256(self.data).hexdigest(), "https://example.org/tool.tar.gz")
        self.dest = os.path.join(self.tmp.name, "dl", "tool.tar.gz")
        self.calls = []

    def opener(self, data=None):
        def opener(url, timeout=None):
            self.calls.append(url)
            return FakeResponse(self.data if data is None else data)
        return opener

    def test_a_download_that_matches_its_pin_is_kept(self):
        self.assertEqual(dl.download_verified(self.pin, self.dest, self.rep, self.opener()), self.dest)
        self.assertEqual(open(self.dest, "rb").read(), self.data)
        self.assertEqual(os.listdir(os.path.dirname(self.dest)), ["tool.tar.gz"], "no .part file is left")

    def test_a_download_that_does_not_match_is_deleted_and_refused(self):
        with self.assertRaises(SetupError) as raised:
            dl.download_verified(self.pin, self.dest, self.rep, self.opener(b"tampered"))
        self.assertIn("does not match its pinned checksum", str(raised.exception))
        self.assertIn("Nothing was installed", str(raised.exception))
        self.assertFalse(os.path.exists(self.dest))
        self.assertEqual(os.listdir(os.path.dirname(self.dest)), [], "the bad file is not left behind")

    def test_a_verified_file_that_is_already_there_is_not_downloaded_again(self):
        dl.download_verified(self.pin, self.dest, self.rep, self.opener())
        self.calls.clear()
        dl.download_verified(self.pin, self.dest, self.rep, self.opener())
        self.assertEqual(self.calls, [])

    def test_a_damaged_file_that_is_already_there_is_replaced(self):
        os.makedirs(os.path.dirname(self.dest))
        open(self.dest, "wb").write(b"half")
        dl.download_verified(self.pin, self.dest, self.rep, self.opener())
        self.assertEqual(open(self.dest, "rb").read(), self.data)

    def test_only_https_is_accepted(self):
        for url in ("http://example.org/x", "ftp://example.org/x", "file:///etc/passwd"):
            with self.assertRaises(SetupError):
                dl.download_verified(dl.Pin(self.pin.sha256, url), self.dest, self.rep, self.opener())
        self.assertEqual(self.calls, [])

    def test_a_network_failure_says_what_to_check(self):
        def broken(url, timeout=None):
            raise OSError("unreachable")
        with self.assertRaises(SetupError) as raised:
            dl.download_verified(self.pin, self.dest, self.rep, broken, label="Colima")
        self.assertIn("proxy", str(raised.exception))
        self.assertIn("Colima", str(raised.exception))


class ExtractTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.out = os.path.join(self.tmp.name, "out")

    def test_a_normal_zip_and_tar_are_unpacked(self):
        z = os.path.join(self.tmp.name, "a.zip")
        with zipfile.ZipFile(z, "w") as f:
            f.writestr("uv.exe", "x")
        self.assertIn("uv.exe", dl.extract(z, self.out))
        t = os.path.join(self.tmp.name, "b.tar.gz")
        with tarfile.open(t, "w:gz") as f:
            info = tarfile.TarInfo("docker/docker")
            info.size = 3
            f.addfile(info, io.BytesIO(b"bin"))
        dl.extract(t, os.path.join(self.tmp.name, "out2"))
        self.assertTrue(os.path.isfile(os.path.join(self.tmp.name, "out2", "docker", "docker")))

    def test_an_archive_that_would_write_outside_its_folder_is_refused_whole(self):
        z = os.path.join(self.tmp.name, "evil.zip")
        with zipfile.ZipFile(z, "w") as f:
            f.writestr("fine.txt", "x")
            f.writestr("../escaped.txt", "x")
        with self.assertRaises(SetupError):
            dl.extract(z, self.out)
        self.assertFalse(os.path.exists(os.path.join(self.tmp.name, "escaped.txt")))
        self.assertFalse(os.path.exists(os.path.join(self.out, "fine.txt")), "nothing at all was unpacked")
        t = os.path.join(self.tmp.name, "evil.tar.gz")
        with tarfile.open(t, "w:gz") as f:
            for name in ("../escaped2.txt", "/abs.txt"):
                info = tarfile.TarInfo(name)
                f.addfile(info, io.BytesIO(b""))
        with self.assertRaises(SetupError):
            dl.extract(t, self.out)
        link = os.path.join(self.tmp.name, "link.tar.gz")
        with tarfile.open(link, "w:gz") as f:
            info = tarfile.TarInfo("bin/tool")
            info.type, info.linkname = tarfile.SYMTYPE, "../../../../etc/passwd"
            f.addfile(info)
        with self.assertRaises(SetupError):
            dl.extract(link, self.out)

    def test_an_unknown_archive_type_is_refused(self):
        with self.assertRaises(SetupError):
            dl.extract(os.path.join(self.tmp.name, "x.rar"), self.out)


class PinFileTests(unittest.TestCase):
    def test_every_tool_is_pinned_for_its_platforms_with_a_sha256_and_an_official_https_url(self):
        pins = dl.read_pins()
        expected = {("ubuntu-rootfs", "windows-x86_64"), ("ubuntu-rootfs", "windows-arm64"), ("colima", "macos-x86_64"), ("colima", "macos-arm64"), ("lima", "macos-x86_64"),
                    ("lima", "macos-arm64"), ("docker-cli", "macos-x86_64"), ("docker-cli", "macos-arm64")}
        self.assertEqual(set(pins), expected)
        hosts = {"ubuntu-rootfs": ("releases.ubuntu.com", "cdimage.ubuntu.com"), "colima": ("github.com",), "lima": ("github.com",), "docker-cli": ("download.docker.com",)}
        for (name, platform), pin in pins.items():
            self.assertRegex(pin.sha256, r"^[0-9a-f]{64}$", (name, platform))
            self.assertTrue(any(pin.url.startswith(f"https://{h}/") for h in hosts[name]), pin.url)
        self.assertEqual(len({p.sha256 for p in pins.values()}), len(pins))

    def test_the_ubuntu_image_is_a_current_pinned_24_04_lts_point_release_from_canonical(self):
        amd, arm = dl.pin_for("ubuntu-rootfs", "windows-x86_64"), dl.pin_for("ubuntu-rootfs", "windows-arm64")
        self.assertEqual(amd.url, "https://releases.ubuntu.com/noble/ubuntu-24.04.5-wsl-amd64.wsl")
        self.assertEqual(arm.url, "https://cdimage.ubuntu.com/releases/noble/release/ubuntu-24.04.5-wsl-arm64.wsl")
        for pin in (amd, arm):
            self.assertRegex(pin.url, r"/ubuntu-24\.04\.\d+-wsl-(amd64|arm64)\.wsl$")
            self.assertNotIn("/current/", pin.url)
            self.assertNotIn("cloud-images", pin.url, "the 2024 image is no longer used")
        self.assertIn("24.04.5", open(os.path.join(BACKEND, "local_ai", "tool-pins.txt"), encoding="utf-8").read())
        self.assertIn("843938DF228D22F7B3742BC0D94AA3F0EFE21092", open(os.path.join(BACKEND, "local_ai", "tool-pins.txt"), encoding="utf-8").read(), "the signature that was verified is recorded")

    def test_an_unpinned_download_is_an_error(self):
        with self.assertRaises(SetupError):
            dl.pin_for("colima", "linux-x86_64")


class InstallScriptTests(unittest.TestCase):
    def script(self, **kw):
        return di.ubuntu_install_script(**kw)

    def test_it_uses_only_docker_official_repository_and_verifies_the_signing_key(self):
        s = self.script()
        self.assertIn("https://download.docker.com/linux/ubuntu/gpg", s)
        self.assertIn("https://download.docker.com/linux/ubuntu ", s)
        self.assertIn("9DC858229FC7DD38854AE2D88D81803C0EBFCD88", s)
        self.assertLess(s.index("gpg --show-keys"), s.index("docker.list"), "the key is checked before the repository is trusted")
        self.assertIn("rm -f /etc/apt/keyrings/docker.asc", s, "a wrong key is deleted")
        self.assertIn("exit 22", s)
        self.assertIn("signed-by=/etc/apt/keyrings/docker.asc", s)
        for url in re.findall(r"https?://[^\s'\"]+", s):
            self.assertTrue(url.startswith("https://download.docker.com/"), url)

    def test_it_installs_the_engine_only_not_desktop_and_refuses_other_releases(self):
        s = self.script()
        self.assertIn("docker-ce docker-ce-cli containerd.io", s)
        self.assertNotIn("docker-desktop", s.lower())
        self.assertNotIn("docker.io", s)
        self.assertIn('[ "${ID:-}" = "ubuntu" ]', s)
        self.assertIn("22.04|24.04", s)
        self.assertIn("systemctl enable --now docker", s)

    def test_it_is_a_strict_noninteractive_script_that_runs_no_downloaded_code(self):
        s = self.script()
        self.assertTrue(s.startswith("set -eu"))
        self.assertIn("DEBIAN_FRONTEND=noninteractive", s)
        for bad in ("| sh", "| bash", "bash -c", "eval ", "get.docker.com", "usermod", "docker group", "chmod 777", "--allow-unauthenticated", "trusted=yes"):
            self.assertNotIn(bad, s)
        self.assertIn("curl -fsSL", s)

    def test_upgrade_is_only_added_when_asked(self):
        self.assertNotIn("apt-get -y -o", self.script())
        self.assertIn("upgrade", self.script(upgrade=True))
        self.assertLess(self.script(upgrade=True).index("upgrade"), self.script(upgrade=True).index("docker-ce"))

    def test_the_script_is_valid_shell(self):
        sh = find_sh()
        if not sh:
            self.skipTest("no POSIX sh on this machine")
        got = subprocess.run([sh, "-n"], input=self.script(upgrade=True), capture_output=True, text=True, timeout=30)
        self.assertEqual((got.returncode, got.stderr), (0, ""))

    def test_the_key_check_really_rejects_a_wrong_fingerprint(self):
        sh = find_sh()
        if not sh:
            self.skipTest("no POSIX sh on this machine")
        # the exact check line, with a fake gpg output: matching passes, anything else fails and deletes the key
        line = [l for l in self.script().splitlines() if l.startswith('echo "$got" | grep -qx')][0].replace("/etc/apt/keyrings/docker.asc", "key.asc")
        env = dict(os.environ, PATH=os.path.dirname(sh) + os.pathsep + os.environ.get("PATH", ""))        # grep and rm live next to Git's sh
        for got, expect in ((di.KEY_FINGERPRINT, 0), (di.KEY_FINGERPRINT[:-1] + "9", 22), ("", 22), (di.KEY_FINGERPRINT + "\nEVIL", 0)):   # (a key file may list subkeys too)
            with tempfile.TemporaryDirectory() as d:
                open(os.path.join(d, "key.asc"), "w").write("k")
                run = subprocess.run([sh, "-c", f'cd "{d.replace(chr(92), "/")}" && got="$1"; {line}', "sh", got], capture_output=True, text=True, timeout=30, env=env)
                self.assertEqual(run.returncode, expect, (got, run.stderr))
                if expect == 22:
                    self.assertFalse(os.path.exists(os.path.join(d, "key.asc")), "the key is deleted")


if __name__ == "__main__":
    unittest.main()
