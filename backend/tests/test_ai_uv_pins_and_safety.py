"""The pinned uv downloads, and source-level guards for the hard rules: no Docker Desktop, no native Ollama, no destructive Docker commands, no downloaded scripts."""
import glob
import os
import re
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
BACKEND = os.path.dirname(HERE)
sys.path.insert(0, BACKEND)

from local_ai import constants as C  # noqa: E402

PKG = os.path.join(BACKEND, "local_ai")
PLATFORMS = {"windows-x86_64", "windows-arm64", "macos-x86_64", "macos-arm64", "linux-x86_64", "linux-arm64"}


def pins():
    out, version = {}, None
    with open(os.path.join(PKG, "uv-pins.txt"), encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            parts = line.split()
            if parts[0] == "version":
                version = parts[1]
            else:
                out[parts[0]] = (parts[1], parts[2])
    return version, out


class UvPinTests(unittest.TestCase):
    def test_every_platform_is_pinned_to_the_same_version_with_a_sha256_and_an_official_https_url(self):
        version, table = pins()
        self.assertEqual(version, C.UV_VERSION)
        self.assertEqual(set(table), PLATFORMS)
        for name, (digest, url) in table.items():
            self.assertRegex(digest, r"^[0-9a-f]{64}$", name)
            self.assertTrue(url.startswith(f"https://github.com/astral-sh/uv/releases/download/{version}/uv-"), url)
            self.assertTrue(url.endswith((".zip", ".tar.gz")), url)
            self.assertNotIn("install", url.lower(), "an archive, never an install script")
        self.assertEqual(len({d for d, _ in table.values()}), len(table), "each archive has its own checksum")

    def test_windows_uses_zip_and_the_others_tar_gz(self):
        _, table = pins()
        for name, (_, url) in table.items():
            self.assertEqual(url.endswith(".zip"), name.startswith("windows"), name)


def sources():
    for path in sorted(glob.glob(os.path.join(PKG, "*.py"))):
        with open(path, encoding="utf-8") as f:
            yield os.path.basename(path), f.read()


def code_lines(text):
    """The code of a module without its docstrings and comments (those may say what is forbidden)."""
    text = re.sub(r'"""[\s\S]*?"""', "", text)
    return [re.sub(r"\s#.*$", "", line) for line in text.splitlines() if not line.strip().startswith("#")]


class SafetyGuardTests(unittest.TestCase):
    def test_no_docker_desktop_is_started_installed_or_reached(self):
        for name, text in sources():
            for line in code_lines(text):
                low = line.lower()
                if name == "docker_manager.py" and "docker desktop" in low:
                    continue                                              # the refusal and its message
                self.assertNotIn("docker desktop.exe", low, f"{name}: {line}")
                self.assertNotIn("dockerdesktopinstaller", low, f"{name}: {line}")
                self.assertNotIn("docker-desktop", low.replace("name.strip().lower() == \"docker-desktop\"", ""), f"{name}: {line}") if name != "docker_manager.py" else None

    def test_the_native_ollama_is_never_started_probed_or_installed(self):
        for name, text in sources():
            for line in code_lines(text):
                low = line.lower()
                for bad in ("ollama serve", "ollama.exe", "ollamasetup", "ollama.com/download", "programs\\ollama", '"ollama", "list"', "ollama app"):
                    self.assertNotIn(bad, low, f"{name}: {line}")

    def test_the_default_ollama_port_appears_only_as_the_containers_internal_port_or_in_refusals(self):
        for name, text in sources():
            for line in code_lines(text):
                if "11434" in line:
                    self.assertTrue(name in ("constants.py", "ollama_manager.py", "config_policy.py") or "CONTAINER_PORT" in line, f"{name}: {line}")

    def test_no_destructive_docker_command_exists(self):
        for name, text in sources():
            for line in code_lines(text):
                low = line.lower()
                for bad in ("volume rm", '"prune"', "system prune", "volume prune", "image prune", '"rmi"', '"kill"', '"stop"', "wsl --unregister", "--unregister", "rm -rf /"):
                    self.assertNotIn(bad, low, f"{name}: {line}")
        text = dict(sources())["docker_manager.py"]
        self.assertEqual(len(re.findall(r'\["rm", "-f", C\.CONTAINER\]', text)), 1, "container removal exists in one place and names only Eko-DT's own container")
        self.assertNotIn('"rm"', text.replace('["rm", "-f", C.CONTAINER]', ""))

    def test_no_downloaded_script_is_executed_and_no_shell_is_used(self):
        for name, text in sources():
            for line in code_lines(text):
                low = line.lower()
                for bad in ("shell=true", "| sh", "| bash", "invoke-expression", "iex ", "get.docker.com", "install.ps1", "install.sh", "os.system("):
                    self.assertNotIn(bad, low, f"{name}: {line}")
                # curl may fetch a KEY or a file in the generated install script, but its output is never piped into a shell
                self.assertIsNone(re.search(r"(curl|wget)[^\n]*\|\s*(sudo\s+)?(ba|z)?sh", low), f"{name}: {line}")

    def test_the_standard_library_is_enough_here(self):
        stdlib_ok = {"__future__", "copy", "dataclasses", "glob", "hashlib", "importlib", "json", "os", "platform", "re", "shutil", "socket", "stat", "subprocess", "sys", "tarfile",
                     "tempfile", "time", "traceback", "typing", "urllib", "zipfile", "config_overlay"}
        for name, text in sources():
            for mod in re.findall(r"^(?:import|from)\s+([A-Za-z_][\w]*)", text, re.MULTILINE):
                self.assertTrue(mod in stdlib_ok or mod in ("local_ai",), f"{name} imports {mod}")


if __name__ == "__main__":
    unittest.main()
