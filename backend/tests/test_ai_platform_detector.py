"""Operating-system detection: pure decisions over made-up facts (no real machine is read)."""
import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

from local_ai import platform_detector as pd  # noqa: E402

UBUNTU = 'NAME="Ubuntu"\nVERSION_ID="{v}"\nID=ubuntu\nID_LIKE=debian\n'


class WindowsTests(unittest.TestCase):
    def test_windows_10_and_11_are_supported_and_told_apart(self):
        ten = pd.detect(pd.Facts("Windows", "AMD64", windows_build=19045))
        eleven = pd.detect(pd.Facts("Windows", "AMD64", windows_build=22631))
        self.assertEqual((ten.os, ten.arch, ten.supported, ten.version), ("windows", "x86_64", True, "10 (build 19045)"))
        self.assertEqual((eleven.supported, eleven.version), (True, "11 (build 22631)"))
        self.assertTrue(pd.detect(pd.Facts("Windows", "ARM64", windows_build=22631)).supported)
        self.assertEqual(pd.detect(pd.Facts("Windows", "ARM64", windows_build=22631)).arch, "arm64")

    def test_a_windows_without_wsl2_support_is_refused_with_what_to_do(self):
        old = pd.detect(pd.Facts("Windows", "AMD64", windows_build=18363))
        self.assertFalse(old.supported)
        self.assertIn("Update Windows", old.reason)
        self.assertIn("19041", old.reason)
        self.assertTrue(pd.detect(pd.Facts("Windows", "AMD64", windows_build=19041)).supported, "the minimum itself")

    def test_an_unknown_cpu_is_refused(self):
        self.assertFalse(pd.detect(pd.Facts("Windows", "x86", windows_build=22631)).supported)


class MacTests(unittest.TestCase):
    def test_intel_and_apple_silicon_with_macos_13_or_newer(self):
        intel = pd.detect(pd.Facts("Darwin", "x86_64", mac_version="13.6.1"))
        arm = pd.detect(pd.Facts("Darwin", "arm64", mac_version="14.5"))
        self.assertEqual((intel.os, intel.arch, intel.supported), ("macos", "x86_64", True))
        self.assertEqual((arm.os, arm.arch, arm.supported), ("macos", "arm64", True))
        self.assertTrue(pd.detect(pd.Facts("Darwin", "arm64", mac_version="26.0")).supported)

    def test_macos_12_and_older_is_refused(self):
        got = pd.detect(pd.Facts("Darwin", "arm64", mac_version="12.7"))
        self.assertFalse(got.supported)
        self.assertIn("macOS 13", got.reason)
        self.assertFalse(pd.detect(pd.Facts("Darwin", "x86_64", mac_version="")).supported, "a version that cannot be read is not assumed to be fine")

    def test_an_intel_python_under_rosetta_is_an_apple_silicon_mac(self):
        got = pd.detect(pd.Facts("Darwin", "x86_64", mac_version="14.0", rosetta=True))
        self.assertEqual((got.arch, got.supported), ("arm64", True))
        self.assertTrue(got.notes)


class LinuxTests(unittest.TestCase):
    def test_ubuntu_22_04_and_24_04_are_supported(self):
        for v in ("22.04", "24.04"):
            got = pd.detect(pd.Facts("Linux", "x86_64", os_release=UBUNTU.format(v=v), proc_version="Linux version 6.8.0-generic"))
            self.assertEqual((got.os, got.supported, got.distro, got.version), ("linux", True, "ubuntu", f"Ubuntu {v}"), v)
        self.assertEqual(pd.detect(pd.Facts("Linux", "aarch64", os_release=UBUNTU.format(v="24.04"))).arch, "arm64")

    def test_other_ubuntu_releases_and_other_distributions_are_refused_without_a_guess(self):
        for text, expect in ((UBUNTU.format(v="20.04"), "Ubuntu 20.04"), (UBUNTU.format(v="24.10"), "Ubuntu 24.10"),
                             ('NAME="Fedora Linux"\nVERSION_ID="40"\nID=fedora\n', "Fedora Linux 40"), ('NAME="Debian GNU/Linux"\nVERSION_ID="12"\nID=debian\nID_LIKE=""\n', "Debian"),
                             ('NAME="Linux Mint"\nVERSION_ID="21"\nID=linuxmint\nID_LIKE="ubuntu debian"\n', "Linux Mint")):
            got = pd.detect(pd.Facts("Linux", "x86_64", os_release=text))
            self.assertFalse(got.supported, text)
            self.assertIn("Nothing was installed", got.reason)
            self.assertIn(expect, got.reason)

    def test_missing_os_release_is_unsupported(self):
        self.assertFalse(pd.detect(pd.Facts("Linux", "x86_64", os_release="")).supported)

    def test_linux_inside_wsl_is_sent_to_the_windows_launcher(self):
        got = pd.detect(pd.Facts("Linux", "x86_64", os_release=UBUNTU.format(v="24.04"), proc_version="Linux version 5.15.153.1-microsoft-standard-WSL2"))
        self.assertEqual((got.os, got.supported), ("unsupported", False))
        self.assertIn("Start_Viewer_Windows.bat", got.reason)


class OtherTests(unittest.TestCase):
    def test_an_unknown_system_is_unsupported(self):
        got = pd.detect(pd.Facts("FreeBSD", "amd64"))
        self.assertEqual((got.os, got.supported), ("unsupported", False))

    def test_os_release_parsing(self):
        self.assertEqual(pd.parse_os_release('# c\nID="ubuntu"\nVERSION_ID=\'22.04\'\nBAD LINE\n')["ID"], "ubuntu")
        self.assertEqual(pd.parse_os_release("")["ID"] if "ID" in pd.parse_os_release("") else "", "")

    def test_the_facts_of_this_machine_can_be_read_and_judged(self):
        info = pd.detect_here()
        self.assertIn(info.os, ("windows", "macos", "linux", "unsupported"))
        self.assertIsInstance(info.supported, bool)


if __name__ == "__main__":
    unittest.main()
