"""The Docker path of the local AI step: backend/local_ai_docker.py, used when the offline package eko-llm/ is next to Start_Viewer_Windows.bat.

Run from backend/:   python -m unittest tests.test_local_ai_docker
No real Docker, PowerShell, registry or network: every command goes to FakeDocker (which records it and keeps the state Docker would: images, one
container, the model volume), Ollama is the fake server of test_local_ai_setup, and the package is a small throwaway folder with real checksums.
"""
import json
import os
import subprocess
import sys
import tempfile
import unittest
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)

import config_overlay as co  # noqa: E402
import eko_chat_llm as llm  # noqa: E402
import local_ai_docker as ld  # noqa: E402
import local_ai_setup as las  # noqa: E402
from test_local_ai_setup import CONFIG, MODEL, FakeOllama  # noqa: E402

IMAGE = "ollama/ollama:0.40.16"


class FakeDocker:
    """Answers docker / nvidia-smi / powershell / wsl / reg like the real tools would, from its state. `log` is every command run."""

    def __init__(self, ollama, up):
        self.ollama, self.up = ollama, up          # up: the "Ollama answers" flag the LocalAI sees
        self.installed, self.engine = True, True
        self.engine_after = 0                     # engine comes up after this many `docker info` calls once Desktop was started
        self.desktop_started = False
        self.images, self.container = set(), None
        self.gpu_host, self.gpu_run_fails, self.run_fails, self.start_fails = True, False, False, False
        self.engine_no_server = False
        self.refused_ports = set()                # ports Docker refuses to publish ("port is already allocated")
        self.extra = {}                           # port -> the FakeOllama a container published on another port answers with
        self.virtualization, self.wsl = True, True
        self.elevated_code = 0
        self.hang_on = set()                      # docker subcommands that never answer (the CLI call times out), like `image inspect` did on 2026-11-17 13:22
        self.log = []

    def __call__(self, args, **kw):
        args = [str(a) for a in args]
        self.log.append(args)
        tool, rest = os.path.basename(args[0]).lower(), args[1:]
        ok = lambda out="": subprocess.CompletedProcess(args, 0, out, "")
        bad = lambda err="error": subprocess.CompletedProcess(args, 1, "", err)
        if tool in ("docker", "docker.exe"):
            return self.docker(rest, ok, bad)
        if tool == "nvidia-smi":
            return ok("GPU 0: NVIDIA GeForce RTX 3050 Laptop GPU") if self.gpu_host else bad()
        if tool == "wsl":
            return ok() if self.wsl else bad()
        if tool == "reg":
            return ok()
        if tool == "powershell":
            script = rest[-1]
            if "HypervisorPresent" in script:
                return ok("False|False" if not self.virtualization else "True|True")
            if "Get-AuthenticodeSignature" in script:
                return ok("Valid|CN=Docker Inc, O=Docker Inc, C=US")
            if "RunAs" in script:
                return subprocess.CompletedProcess(args, self.elevated_code, "", "")
        return bad(f"unexpected {args}")

    def docker(self, rest, ok, bad):
        cmd = rest[0]
        if cmd == "info":
            if self.desktop_started and not self.engine:
                self.engine_after -= 1
                self.engine = self.engine_after <= 0
            if self.engine_no_server:                 # Docker Desktop's proxy answers, its engine did not start: exit 0 and an empty server version
                return ok("|")
            return ok("linux|29.0.0") if self.engine else bad("cannot connect")
        if not self.engine:
            return bad("cannot connect")
        if cmd in self.hang_on:
            raise subprocess.TimeoutExpired(["docker", cmd], 30)
        if cmd == "image":
            return ok("sha256:img") if rest[-1] in self.images else bad("no such image")
        if cmd == "load":
            self.images.add(IMAGE)
            return ok("Loaded image")
        if cmd == "container":
            c = self.container
            return ok(f"{'true' if c['running'] else 'false'}|{c['image']}|{c['gpu']}|{c['port']}") if c else bad("no such container")
        if cmd == "run":
            gpu = "--gpus" in rest
            port = int(rest[rest.index("-p") + 1].split(":")[1])
            if self.run_fails or (gpu and self.gpu_run_fails):
                return bad("could not select device driver with capabilities: [[gpu]]" if gpu else "boom")
            if port in self.refused_ports:
                return bad(f"Bind for 127.0.0.1:{port} failed: port is already allocated")
            self.container = {"running": True, "image": "sha256:img", "gpu": "1" if gpu else "0", "port": port}
            if port == self.ollama.port:
                self.up["up"] = True
            else:
                self.extra[port] = FakeOllama()
                self.extra[port].start(port)
            return ok("cid")
        if cmd == "start":
            if self.start_fails:
                return bad("start failed")
            self.container["running"] = True
            self.up["up"] = True
            return ok()
        if cmd == "rm":
            self.container = None
            self.up["up"] = False
            return ok()
        if cmd == "cp":
            (self.extra.get(self.container["port"]) or self.ollama).models.append(MODEL)       # the volume now holds the model
            return ok()
        if cmd == "logs":
            return ok("log line")
        return bad(f"unexpected docker {rest}")

    def is_up(self, port):
        """Does an Ollama answer on this port: the main fake as `up` says, an extra one while its container runs."""
        if port == self.ollama.port:
            return self.up["up"]
        return port in self.extra and bool(self.container and self.container["running"] and self.container["port"] == port)

    def stop_all(self):
        for srv in self.extra.values():
            srv.stop()

    def ran(self, *prefix):
        return [a for a in self.log if os.path.basename(a[0]).lower().startswith("docker") and a[1:1 + len(prefix)] == list(prefix)]


def write_package(root, model=MODEL, installer=False, corrupt=None, manifest_patch=None):
    pkg = os.path.join(root, ld.PACKAGE_DIR)
    files = {"models.tar": b"model store tar" * 100, "ollama-image.tar": b"image tar"}
    if installer:
        files["DockerDesktopInstaller.exe"] = b"MZ installer"
    digests = {}
    for rel, data in files.items():
        path = os.path.join(pkg, *rel.split("/"))
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "wb") as f:
            f.write(data)
        digests[rel] = ld.hashlib.sha256(data).hexdigest()
    if corrupt:
        with open(os.path.join(pkg, *corrupt.split("/")), "ab") as f:
            f.write(b"x")
    manifest = {"format": 1, "model": model, "image": IMAGE, "image_tar": "ollama-image.tar", "model_tar": "models.tar", "files": digests}
    if installer:
        manifest["docker_installer"] = "DockerDesktopInstaller.exe"
    manifest.update(manifest_patch or {})
    with open(os.path.join(pkg, ld.MANIFEST), "w", encoding="utf-8") as f:
        json.dump(manifest, f)


class DockerBase(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = self.tmp.name
        self.backend = os.path.join(self.root, "backend")
        os.makedirs(self.backend)
        with open(os.path.join(self.backend, "config.json"), "w", encoding="utf-8") as f:
            json.dump(CONFIG, f)
        self.fake = FakeOllama()
        self.fake.start()
        self.addCleanup(self.fake.stop)
        self.up = {"up": False}
        self.docker = FakeDocker(self.fake, self.up)
        self.addCleanup(self.docker.stop_all)
        self.said, self.popened = [], []
        for target, value in ((ld, "total_ram"), (ld, "free_ram"), (ld.DockerOllama, "free_bytes")):
            p = mock.patch.object(target, value, (lambda *a: 16 * ld.GIB))
            p.start()
            self.addCleanup(p.stop)
        self.taken = set()                         # the fake server always listens; "taken by another program" is this set of ports
        p = mock.patch.object(ld.DockerOllama, "port_taken", lambda _self, port: port in self.taken)
        p.start()
        self.addCleanup(p.stop)
        p = mock.patch.object(ld, "ENGINE_WAIT_S", 5)
        p.start()
        self.addCleanup(p.stop)

    def make(self):
        d = self.docker

        def popen(args, **kw):
            self.popened.append(args)
            d.desktop_started = True

        def exists(path):
            return d.installed and ("Docker Desktop.exe" in path or path.endswith("docker.exe"))

        env = {"LOCALAPPDATA": os.path.join(self.root, "lad"), "ProgramFiles": r"C:\PF", "USERDOMAIN": "PC", "USERNAME": "user"}
        ai = las.LocalAI(self.backend, env=env, base_url=self.fake.base, say=lambda lvl, t: self.said.append((lvl, t)), sleep=lambda s: None, wait_s=0.2,
                         popen=popen, run=d, which=lambda name: None, exists=exists, os_name="nt")
        real = ai.running
        ai.running = lambda: d.is_up(int(ai.base.rsplit(":", 1)[1])) and real()
        return ai

    def run_setup(self):
        return self.make().run()

    def text(self):
        return "\n".join(t for _, t in self.said if _ != "DEBUG")

    def local(self):
        path = os.path.join(self.backend, "config.local.json")
        if not os.path.exists(path):
            return None
        with open(path, encoding="utf-8") as f:
            return json.load(f)


class FreshInstallTests(DockerBase):
    def test_docker_ready_loads_image_creates_container_copies_model_and_turns_chat_on(self):
        write_package(self.root)
        self.assertEqual(self.run_setup(), 0, self.text())
        self.assertEqual(len(self.docker.ran("load")), 1)
        run = self.docker.ran("run")
        self.assertEqual(len(run), 1)
        self.assertIn(f"127.0.0.1:{self.fake.port}:11434", run[0], "published on loopback only, on the setup's port (11434 in production)")
        self.assertIn(f"{ld.VOLUME}:/root/.ollama", run[0])
        self.assertIn("--gpus", run[0])
        self.assertEqual(self.docker.ran("cp"), [[self.docker.ran("cp")[0][0], "cp", "-", f"{ld.CONTAINER}:/root/.ollama/"]])
        self.assertTrue(any(p == "/api/chat" for _, p in self.fake.paths("POST")), "a real test question was asked")
        self.assertNotIn(("POST", "/api/pull"), self.fake.paths("POST"), "nothing is downloaded: the model comes from the package")
        self.assertEqual(self.local()["chat"]["provider"], "ollama")
        self.assertIn("Local AI is ready", self.text())

    def test_a_second_start_loads_creates_and_copies_nothing(self):
        write_package(self.root)
        self.assertEqual(self.run_setup(), 0)
        before = list(self.docker.log)
        self.assertEqual(self.run_setup(), 0, self.text())
        after = self.docker.log[len(before):]
        self.assertFalse([a for a in after if a[1:2] in (["load"], ["run"], ["cp"], ["rm"], ["start"])], after)

    def test_a_stopped_container_is_started_not_recreated(self):
        write_package(self.root)
        self.run_setup()
        self.docker.container["running"] = False
        self.up["up"] = False
        n = len(self.docker.log)
        self.assertEqual(self.run_setup(), 0, self.text())
        new = [a[1] for a in self.docker.log[n:] if os.path.basename(a[0]).lower().startswith("docker")]
        self.assertIn("start", new)
        self.assertNotIn("run", new)
        self.assertNotIn("cp", new, "the model in the volume survived")

    def test_a_new_image_recreates_the_container_and_keeps_the_model(self):
        write_package(self.root)
        self.run_setup()
        self.docker.container["image"] = "sha256:older"
        n = len(self.docker.log)
        self.assertEqual(self.run_setup(), 0, self.text())
        new = [a[1] for a in self.docker.log[n:] if os.path.basename(a[0]).lower().startswith("docker")]
        self.assertEqual((new.count("rm"), new.count("run"), new.count("cp")), (1, 1, 0))

    def test_gpu_failure_falls_back_to_cpu(self):
        write_package(self.root)
        self.docker.gpu_run_fails = True
        self.assertEqual(self.run_setup(), 0, self.text())
        runs = self.docker.ran("run")
        self.assertEqual(["--gpus" in r for r in runs], [True, False])
        self.assertIn("runs on the CPU", self.text())

    def test_no_gpu_on_the_host_means_cpu_without_trying(self):
        write_package(self.root)
        self.docker.gpu_host = False
        self.assertEqual(self.run_setup(), 0)
        self.assertEqual(["--gpus" in r for r in self.docker.ran("run")], [False])

    def test_a_model_that_does_not_answer_is_a_failure_and_chat_stays_off(self):
        write_package(self.root)
        self.fake.chat_done = False
        self.assertEqual(self.run_setup(), 1)
        self.assertIsNone(self.local())
        self.assertIn("did not answer a test question", self.text())


class IntegrityTests(DockerBase):
    def test_a_damaged_model_file_is_never_copied(self):
        write_package(self.root, corrupt="models.tar")
        self.assertEqual(self.run_setup(), 1)
        self.assertEqual(self.docker.ran("cp"), [])
        self.assertIn("does not match its checksum", self.text())
        self.assertIsNone(self.local())

    def test_a_manifest_without_the_model_checksum_is_refused(self):
        write_package(self.root, manifest_patch={"model_tar": "other.tar"})
        self.assertEqual(self.run_setup(), 1)
        self.assertIn("no checksum for other.tar", self.text())
        self.assertEqual(self.docker.log, [])

    def test_a_damaged_image_is_never_loaded(self):
        write_package(self.root, corrupt="ollama-image.tar")
        self.assertEqual(self.run_setup(), 1)
        self.assertEqual(self.docker.ran("load"), [])

    def test_a_manifest_pointing_outside_the_package_is_refused(self):
        write_package(self.root, manifest_patch={"files": {"../backend/config.json": "0" * 64, "ollama-image.tar": "0" * 64}})
        self.assertEqual(self.run_setup(), 1)
        self.assertIn("invalid entry", self.text())
        self.assertEqual(self.docker.log, [])

    def test_another_model_in_the_package_is_not_used_for_the_configured_one(self):
        write_package(self.root, model="other:1b")
        self.assertEqual(self.run_setup(), 1)
        self.assertEqual(self.docker.ran("cp"), [])


class PortTests(DockerBase):
    def native_with_the_model(self):
        """The native Ollama: answers on the first port and already has the model. It must come out of every run exactly as it went in."""
        self.fake.models.append(MODEL)
        self.up["up"] = True
        self.taken = {self.fake.port}
        return list(self.fake.models)

    def assert_docker_selected(self, native_models):
        port = self.docker.container["port"]
        self.assertGreater(port, self.fake.port, "Docker took another port than the native Ollama")
        chat = self.local()["chat"]
        self.assertEqual((chat["base_url"], chat["local_ai_port"]), (f"http://127.0.0.1:{port}", port), "config.local.json holds the Docker endpoint")
        self.assertEqual(self.fake.paths("POST"), [], "the native Ollama was never asked anything (no test question, no pull)")
        self.assertEqual((list(self.fake.models), self.up["up"]), (native_models, True), "the native Ollama and its models are untouched")
        self.assertEqual([a for a in self.docker.log if a[0].lower().endswith(("taskkill.exe", "taskkill"))], [])
        return port

    def test_a_native_ollama_that_has_the_model_does_not_replace_docker(self):
        write_package(self.root)
        native = self.native_with_the_model()
        self.assertEqual(self.run_setup(), 0, self.text())
        self.assertEqual((len(self.docker.ran("load")), len(self.docker.ran("run")), len(self.docker.ran("cp"))), (1, 1, 1), "the package was loaded and the model imported into Docker")
        self.assert_docker_selected(native)

    def test_with_the_model_in_both_the_next_start_reuses_the_docker_container_and_changes_nothing(self):
        write_package(self.root)
        native = self.native_with_the_model()
        self.assertEqual(self.run_setup(), 0, self.text())
        port, config_before, n = self.docker.container["port"], self.local(), len(self.docker.log)
        self.assertEqual(self.run_setup(), 0, self.text())
        self.assertFalse([a for a in self.docker.log[n:] if a[1:2] in (["run"], ["rm"], ["cp"], ["load"], ["start"])])
        self.assertEqual((self.docker.container["port"], self.local()), (port, config_before))
        self.assert_docker_selected(native)

    def test_with_the_model_in_both_a_stopped_container_is_started_not_the_native_ollama_used(self):
        write_package(self.root)
        native = self.native_with_the_model()
        self.assertEqual(self.run_setup(), 0, self.text())
        self.docker.container["running"] = False
        n = len(self.docker.log)
        self.assertEqual(self.run_setup(), 0, self.text())
        new = [a[1] for a in self.docker.log[n:] if os.path.basename(a[0]).lower().startswith("docker")]
        self.assertIn("start", new)
        self.assertNotIn("run", new)
        self.assertNotIn("cp", new)
        self.assert_docker_selected(native)

    def test_docker_that_is_not_there_is_reported_and_the_native_ollama_is_not_used_instead(self):
        write_package(self.root)
        native = self.native_with_the_model()
        self.docker.installed, self.docker.engine = False, False
        self.assertEqual(self.run_setup(), 1)
        self.assertIn("Docker Desktop is not installed", self.text())
        self.assertNotIn("Local AI is ready", self.text())
        self.assertIsNone(self.local(), "no endpoint was saved: the backend is not pointed at the native Ollama")
        self.assertEqual(self.fake.paths("POST"), [])
        self.assertEqual((list(self.fake.models), self.up["up"]), (native, True))

    def foreign_ollama_without_the_model(self):
        self.docker.engine = False
        self.up["up"] = True                       # the existing (native) Ollama answers on the first port, without the model
        self.taken = {self.fake.port}

    def test_an_ollama_already_running_without_the_model_is_left_alone_and_ours_uses_the_next_port(self):
        write_package(self.root)
        self.foreign_ollama_without_the_model()
        before = (list(self.fake.models), self.up["up"])
        self.assertEqual(self.run_setup(), 0, self.text())
        run = self.docker.ran("run")
        self.assertEqual(len(run), 1)
        port = self.docker.container["port"]
        self.assertGreater(port, self.fake.port)
        self.assertIn(f"127.0.0.1:{port}:11434", run[0])
        self.assertEqual(self.fake.paths("POST"), [("POST", "/api/chat")][:0] + [p for p in self.fake.paths("POST") if p[1] != "/api/chat"], "no model call went to the other Ollama")
        self.assertEqual((list(self.fake.models), self.up["up"]), before, "the existing Ollama was not changed or stopped")
        self.assertEqual([a for a in self.docker.log if a[0].lower().endswith(("taskkill.exe", "taskkill"))], [])
        chat = self.local()["chat"]
        self.assertEqual((chat["base_url"], chat["local_ai_port"]), (f"http://127.0.0.1:{port}", port), "the backend is pointed at the Ollama that was checked")
        self.assertIn("left alone", self.text())

    def test_the_next_start_keeps_the_port_and_changes_nothing(self):
        write_package(self.root)
        self.foreign_ollama_without_the_model()
        self.assertEqual(self.run_setup(), 0, self.text())
        port = self.docker.container["port"]
        config_before = self.local()
        n = len(self.docker.log)
        self.assertEqual(self.run_setup(), 0, self.text())
        self.assertEqual(self.local(), config_before)
        self.assertFalse([a for a in self.docker.log[n:] if a[1:2] in (["run"], ["rm"], ["cp"], ["load"], ["start"])])
        self.assertEqual(self.docker.container["port"], port)

    def test_after_a_restart_with_docker_down_the_recorded_port_is_where_it_looks(self):
        write_package(self.root)
        self.foreign_ollama_without_the_model()
        self.assertEqual(self.run_setup(), 0, self.text())
        port = self.docker.container["port"]
        self.docker.engine, self.docker.desktop_started, self.docker.engine_after = False, False, 1     # a reboot: Docker is down, its container comes back with it
        n = len(self.docker.log)
        self.assertEqual(self.run_setup(), 0, self.text())
        self.assertEqual(self.docker.container["port"], port)
        self.assertEqual([a for a in self.docker.log[n:] if a[1:2] in (["run"], ["rm"], ["cp"])], [])
        self.assertEqual(self.local()["chat"]["base_url"], f"http://127.0.0.1:{port}")


    def test_a_port_held_by_something_that_is_not_ollama_is_skipped(self):
        write_package(self.root)
        self.taken = {self.fake.port}
        self.assertEqual(self.run_setup(), 0, self.text())
        self.assertNotEqual(self.docker.container["port"], self.fake.port)
        self.assertEqual(self.local()["chat"]["base_url"], f"http://127.0.0.1:{self.docker.container['port']}")

    def test_a_port_docker_refuses_is_skipped_too(self):
        write_package(self.root)
        self.docker.refused_ports = {self.fake.port}
        self.assertEqual(self.run_setup(), 0, self.text())
        self.assertEqual(self.docker.container["port"], self.fake.port + 1)
        self.assertEqual(len(self.docker.ran("run")), 2)

    def test_when_every_port_is_taken_it_is_reported(self):
        write_package(self.root)
        self.taken = set(range(self.fake.port, self.fake.port + 10))
        self.assertEqual(self.run_setup(), 1)
        self.assertIn("all used by other programs", self.text())
        self.assertEqual(self.docker.ran("run"), [])

    def test_a_stopped_container_whose_port_was_taken_meanwhile_is_recreated_on_another(self):
        write_package(self.root)
        self.assertEqual(self.run_setup(), 0, self.text())
        first = self.docker.container["port"]
        self.docker.container["running"], self.docker.start_fails, self.up["up"] = False, True, False
        self.taken = {first}
        self.assertEqual(self.run_setup(), 0, self.text())
        self.assertNotEqual(self.docker.container["port"], first)
        self.assertEqual(self.local()["chat"]["base_url"], f"http://127.0.0.1:{self.docker.container['port']}")


class StaleNativeConfigTests(DockerBase):
    """config.local.json written by a build that preferred the native Ollama (provider ollama, base_url the default 11434) plus settings that have nothing to do with AI."""
    OLD = {"chat": {"enabled": True, "local_ai_enabled_by_setup": True, "provider": "ollama", "base_url": "http://127.0.0.1:11434", "model": MODEL, "timeout_s": 90},
           "polling": {"live_ms": 7000}, "custom": {"keep": [1, 2]}}

    def put_local(self, data):
        with open(os.path.join(self.backend, "config.local.json"), "w", encoding="utf-8") as f:
            json.dump(data, f)

    def backend_chat(self, env=None, bundled=True):
        """chat as the backend sees it: config.json with config.local.json laid over it (main.py), then the provider/endpoint the chat client is built from.
        These tests are the bundled installation (eko-python/ or eko-llm/ next to the backend), so the backend is told so."""
        with open(os.path.join(self.backend, "config.json"), encoding="utf-8") as f:
            merged = co.apply_local(json.load(f), os.path.join(self.backend, "config.local.json"))[0]
        return llm.effective(merged["chat"], env or {}, bundled=bundled)

    FORCE_NATIVE = {"LLM_PROVIDER": "ollama", "LLM_ENABLED": "true", "OLLAMA_BASE_URL": "http://localhost:11434"}    # every way the environment could aim the backend at the native Ollama

    def test_eko_python_without_eko_llm_is_an_error_and_never_the_native_ollama(self):
        os.makedirs(os.path.join(self.root, "eko-python"))
        self.put_local(self.OLD)
        self.native_up()
        self.assertEqual(self.run_setup(), 1)
        self.assertIn("required Docker AI package (eko-llm) is missing", self.text())
        self.assertIn("rules-only", self.text())
        self.assertNotIn("Local AI is ready", self.text())
        self.assert_nothing_went_native()
        self.assertEqual(self.local()["chat"], dict(self.OLD["chat"], provider="rules"))
        self.assertEqual(self.backend_chat(self.FORCE_NATIVE)["provider"], "rules")

    def test_eko_python_without_eko_llm_writes_nothing_when_no_config_exists(self):
        os.makedirs(os.path.join(self.root, "eko-python"))
        self.native_up()
        self.assertEqual(self.run_setup(), 1)
        self.assertIsNone(self.local())
        self.assert_nothing_went_native()

    def test_a_docker_command_that_times_out_is_rules_only_with_instructions_and_the_next_start_retries(self):
        write_package(self.root)
        self.put_local(self.OLD)
        self.native_up()
        self.docker.hang_on = {"image"}
        self.assertEqual(self.run_setup(), 1)
        text = self.text()
        self.assertIn("Docker did not respond", text)
        self.assertIn("open Docker Desktop", text)
        self.assertNotIn("did not finish in time", text)
        self.assertEqual(self.backend_chat(self.FORCE_NATIVE)["provider"], "rules", "the stale native endpoint cannot serve the chat meanwhile")
        self.assertEqual(self.fake.paths("POST"), [])
        self.assertEqual(self.docker.ran("run"), [])
        self.docker.hang_on = set()                              # Docker Desktop answers again: the next Start Viewer launch
        self.said.clear()
        self.assertEqual(self.run_setup(), 0, self.text())
        port = self.docker.container["port"]
        chat = self.backend_chat(self.FORCE_NATIVE)
        self.assertEqual((chat["provider"], chat["base_url"], chat["local_ai_port"]), ("ollama", f"http://127.0.0.1:{port}", port))
        self.assertGreater(port, self.fake.port)
        self.assertEqual(self.local()["chat"]["timeout_s"], 90)
        self.assertEqual(self.fake.paths("POST"), [])

    def test_forced_environment_cannot_aim_a_bundled_backend_at_the_native_ollama_before_any_setup_worked(self):
        os.makedirs(os.path.join(self.root, "eko-python"))
        self.assertIsNone(self.local())
        self.assertEqual(self.backend_chat(self.FORCE_NATIVE)["provider"], "rules")

    def test_the_setup_does_not_probe_the_native_ollama_at_all(self):
        write_package(self.root)
        self.native_up()
        self.assertEqual(self.run_setup(), 0, self.text())
        self.assertEqual(self.fake.requests, [], "not even a GET went to the native Ollama")

    def test_a_container_without_a_recorded_port_is_recreated_on_a_free_port_and_never_read_on_the_default_one(self):
        write_package(self.root)
        self.native_up()
        self.assertEqual(self.run_setup(), 0, self.text())
        os.remove(os.path.join(self.backend, "config.local.json"))            # an early build's container: no port label, no recorded port
        self.docker.container["port"] = 0
        n = len(self.docker.log)
        self.assertEqual(self.run_setup(), 0, self.text())
        new = [a[1] for a in self.docker.log[n:] if os.path.basename(a[0]).lower().startswith("docker")]
        self.assertEqual((new.count("rm"), new.count("run"), new.count("cp")), (1, 1, 0))
        port = self.docker.container["port"]
        self.assertGreater(port, self.fake.port)
        self.assertEqual(self.backend_chat()["base_url"], f"http://127.0.0.1:{port}")
        self.assertEqual(self.fake.requests, [], "the native Ollama was never asked anything")

    def native_up(self):
        self.fake.models.append(MODEL)
        self.up["up"], self.taken = True, {self.fake.port}

    def assert_nothing_went_native(self, docker_untouched=True):
        self.assertEqual(self.fake.paths("POST"), [], "the native Ollama was never asked anything")
        self.assertIn(MODEL, self.fake.models)
        if docker_untouched:
            self.assertEqual(self.docker.log, [], "the package was refused before Docker was touched")

    def test_an_eko_llm_folder_without_its_manifest_is_an_error_and_never_the_native_ollama(self):
        os.makedirs(os.path.join(self.root, ld.PACKAGE_DIR))
        self.put_local(self.OLD)
        self.native_up()
        self.assertEqual(self.run_setup(), 1)
        self.assertIn("eko-llm/manifest.json is missing", self.text())
        self.assertNotIn("Local AI is ready", self.text())
        self.assert_nothing_went_native()
        self.assertEqual(self.backend_chat()["provider"], "rules", "the stale native endpoint is switched off too")
        self.assertEqual(self.local()["chat"], dict(self.OLD["chat"], provider="rules"))

    def test_a_manifest_whose_image_or_model_file_is_missing_is_an_error_and_never_the_native_ollama(self):
        self.native_up()
        for name in ("ollama-image.tar", "models.tar"):
            with self.subTest(missing=name):
                write_package(self.root)
                os.remove(os.path.join(self.root, ld.PACKAGE_DIR, name))
                self.said.clear()
                self.assertEqual(self.run_setup(), 1)
                self.assertIn(f"incomplete: {name} is missing", self.text())
                self.assert_nothing_went_native()
                self.assertIsNone(self.local())

    def test_an_invalid_manifest_is_an_error_and_never_the_native_ollama(self):
        self.native_up()
        for label, expect in (("not json", "could not be read"), ("format", "is not a package manifest"), ("no files", "lists no files")):
            with self.subTest(label):
                write_package(self.root, manifest_patch={"format": 2} if label == "format" else ({"files": {}} if label == "no files" else None))
                if label == "not json":
                    with open(os.path.join(self.root, ld.PACKAGE_DIR, ld.MANIFEST), "w", encoding="utf-8") as f:
                        f.write("{not json")
                self.said.clear()
                self.assertEqual(self.run_setup(), 1)
                self.assertIn(expect, self.text())
                self.assert_nothing_went_native()
                self.assertIsNone(self.local())

    def docker_succeeds_with_ollama_base_url(self, url):
        write_package(self.root)
        self.put_local(self.OLD)
        self.native_up()
        ai = self.make()
        ai.env["OLLAMA_BASE_URL"] = url
        self.assertEqual(ai.run(), 0, self.text())
        port = self.docker.container["port"]
        chat = self.backend_chat({"OLLAMA_BASE_URL": url})
        self.assertEqual((chat["provider"], chat["base_url"]), ("ollama", f"http://127.0.0.1:{port}"))
        self.assertGreater(port, self.fake.port)
        self.assertEqual(self.local()["chat"]["timeout_s"], 90, "unrelated settings stay")
        self.assertEqual(self.fake.paths("POST"), [])

    def test_docker_succeeding_while_ollama_base_url_is_the_native_default_the_backend_uses_docker(self):
        self.docker_succeeds_with_ollama_base_url("http://localhost:11434")

    def test_docker_succeeding_while_ollama_base_url_is_another_native_port_the_backend_uses_docker(self):
        self.docker_succeeds_with_ollama_base_url("http://127.0.0.1:11500/v1")

    def test_docker_failing_while_ollama_base_url_points_to_the_native_ollama_the_backend_still_cannot_use_it(self):
        write_package(self.root)
        self.put_local(self.OLD)
        self.native_up()
        self.docker.installed, self.docker.engine = False, False
        ai = self.make()
        ai.env["OLLAMA_BASE_URL"] = "http://localhost:11434"
        self.assertEqual(ai.run(), 1)
        self.assertIn("Docker Desktop is not installed", self.text())
        chat = self.backend_chat({"OLLAMA_BASE_URL": "http://localhost:11434"})
        self.assertEqual(chat["provider"], "rules", "the variable only applies to the ollama provider, which is switched off")
        self.assertEqual(self.local()["chat"], dict(self.OLD["chat"], provider="rules"))
        self.assertEqual(self.fake.paths("POST"), [])

    def test_docker_failing_switches_a_native_endpoint_off_and_keeps_everything_else(self):
        write_package(self.root)
        self.put_local(self.OLD)
        self.fake.models.append(MODEL)
        self.up["up"] = True                                    # the native Ollama is up, with the model
        self.docker.installed, self.docker.engine = False, False
        self.assertEqual(self.run_setup(), 1)
        self.assertIn("Docker Desktop is not installed", self.text())
        self.assertEqual(self.backend_chat()["provider"], "rules", "the backend cannot reach the native Ollama")
        local = self.local()
        self.assertEqual(local["chat"], dict(self.OLD["chat"], provider="rules"), "only the provider changed")
        self.assertEqual((local["polling"], local["custom"]), (self.OLD["polling"], self.OLD["custom"]))
        self.assertEqual(self.fake.paths("POST"), [])
        self.assertEqual(self.docker.ran("run"), [])

    def test_docker_working_later_puts_the_docker_endpoint_back_and_turns_the_assistant_on(self):
        write_package(self.root)
        self.put_local(self.OLD)
        self.fake.models.append(MODEL)
        self.up["up"], self.taken = True, {self.fake.port}
        self.docker.installed, self.docker.engine = False, False
        self.assertEqual(self.run_setup(), 1)
        self.assertEqual(self.run_setup(), 1, "every start retries, and fails the same way")
        self.docker.installed, self.docker.engine = True, True      # Docker is there now
        self.assertEqual(self.run_setup(), 0, self.text())
        port = self.docker.container["port"]
        self.assertGreater(port, self.fake.port)
        chat = self.backend_chat()
        self.assertEqual((chat["provider"], chat["base_url"], chat["local_ai_port"]), ("ollama", f"http://127.0.0.1:{port}", port))
        local = self.local()
        self.assertEqual((local["chat"]["timeout_s"], local["polling"], local["custom"]), (90, self.OLD["polling"], self.OLD["custom"]))
        self.assertEqual(self.fake.paths("POST"), [], "the native Ollama was never asked anything")

    def test_docker_failing_leaves_dockers_own_saved_endpoint_alone(self):
        write_package(self.root)
        self.assertEqual(self.run_setup(), 0, self.text())
        before = self.local()
        self.docker.installed, self.docker.engine = False, False
        self.assertEqual(self.run_setup(), 1)
        self.assertEqual(self.local(), before)

    def test_a_config_that_never_used_ollama_is_not_written_when_docker_fails(self):
        write_package(self.root)
        self.docker.installed, self.docker.engine = False, False
        self.assertEqual(self.run_setup(), 1)
        self.assertIsNone(self.local())


class DockerRuntimeTests(DockerBase):
    def test_installed_docker_desktop_is_started_and_waited_for(self):
        write_package(self.root)
        self.docker.engine, self.docker.engine_after = False, 3
        self.assertEqual(self.run_setup(), 0, self.text())
        self.assertEqual(len(self.popened), 1)
        self.assertTrue(self.popened[0][0].endswith("Docker Desktop.exe"))

    def test_an_engine_that_did_not_start_is_not_docker_running_even_though_docker_info_exits_0(self):
        write_package(self.root)
        self.docker.engine_no_server = True
        self.assertEqual(self.run_setup(), 1)
        self.assertEqual(self.docker.ran("load"), [], "no image is loaded into an engine that is not there")
        self.assertNotIn("Docker is running", self.text())
        self.assertIn("Docker did not start", self.text())
        self.assertIsNone(self.local())

    def test_low_free_memory_is_named_as_the_reason_docker_did_not_start(self):
        write_package(self.root)
        self.docker.engine_no_server = True
        with mock.patch.object(ld, "free_ram", lambda: int(1.5 * ld.GIB)):
            self.assertEqual(self.run_setup(), 1)
        self.assertIn("Only 1.5 GB of memory is free", self.text())
        self.assertIn("Close other programs", self.text())

    def test_docker_that_never_starts_with_virtualization_off_says_so(self):
        write_package(self.root)
        self.docker.engine, self.docker.engine_after, self.docker.virtualization = False, 10 ** 6, False
        self.assertEqual(self.run_setup(), 1)
        self.assertIn("virtualization is turned off", self.text())

    def test_docker_cli_without_docker_desktop_is_reported_and_never_reinstalled(self):
        write_package(self.root, installer=True)
        self.docker.engine = False
        ai = self.make()
        ai.which = lambda name: r"D:\Tools\docker\resources\bin\docker.exe" if name == "docker" else None
        ai.exists = lambda path: False                     # no Docker Desktop.exe anywhere: some other Docker setup
        self.assertEqual(ai.run(), 1)
        self.assertIn("Docker Desktop was not found", self.text())
        self.assertFalse([a for a in self.docker.log if a[0] == "powershell" and "RunAs" in a[-1]], "no install, so no restart loop")

    def test_docker_desktop_in_a_custom_folder_is_found_from_the_cli_on_path(self):
        write_package(self.root)
        self.docker.engine, self.docker.engine_after = False, 2
        ai = self.make()
        cli = r"D:\Apps\Docker\resources\bin\docker.exe"
        ai.which = lambda name: cli if name == "docker" else None
        ai.exists = lambda path: path == r"D:\Apps\Docker\Docker Desktop.exe"
        self.assertEqual(ai.run(), 0, self.text())
        self.assertEqual(self.popened, [[r"D:\Apps\Docker\Docker Desktop.exe"]])

    def test_per_machine_docker_desktop_is_found_whatever_the_case_of_the_environment_keys(self):
        ai = self.make()
        ai.env = {"PROGRAMFILES": "C:/PF"}               # how a copy of os.environ looks on Windows
        found = ld.DockerOllama(ai, None)
        ai.exists = lambda path: path == os.path.join("C:/PF", "Docker", "Docker", "Docker Desktop.exe")
        self.assertEqual(found.find_desktop(), os.path.join("C:/PF", "Docker", "Docker", "Docker Desktop.exe"))

    def test_an_installer_named_without_a_checksum_is_refused_cleanly(self):
        write_package(self.root, installer=True)
        with open(os.path.join(self.root, ld.PACKAGE_DIR, ld.MANIFEST), encoding="utf-8") as f:
            m = json.load(f)
        del m["files"]["DockerDesktopInstaller.exe"]
        with open(os.path.join(self.root, ld.PACKAGE_DIR, ld.MANIFEST), "w", encoding="utf-8") as f:
            json.dump(m, f)
        self.docker.installed, self.docker.engine = False, False
        self.assertEqual(self.run_setup(), 1)
        self.assertIn("has no checksum for DockerDesktopInstaller.exe", self.text())

    def test_missing_docker_without_an_installer_in_the_package_is_reported(self):
        write_package(self.root)
        self.docker.installed, self.docker.engine = False, False
        self.assertEqual(self.run_setup(), 1)
        self.assertIn("no Docker Desktop installer", self.text())

    def test_missing_docker_is_installed_elevated_then_a_restart_resumes_the_setup(self):
        write_package(self.root, installer=True)
        with open(os.path.join(self.root, "Start_Viewer_Windows.bat"), "w") as f:
            f.write("@echo off")
        self.docker.installed, self.docker.engine, self.docker.wsl = False, False, False
        self.assertEqual(self.run_setup(), 1)
        self.assertTrue([a for a in self.docker.log if a[0] == "powershell" and "RunAs" in a[-1]], "one elevated run")
        reg = [a for a in self.docker.log if a[0] == "reg"]
        self.assertEqual(len(reg), 1)
        self.assertIn(ld.RUNONCE, reg[0])
        self.assertIn(f'"{os.path.join(self.root, "Start_Viewer_Windows.bat")}"', reg[0])
        self.assertIn("Windows must restart", self.text())
        self.assertIsNone(self.local(), "chat is not turned on before the checks pass")

    def test_a_declined_administrator_prompt_is_reported(self):
        write_package(self.root, installer=True)
        self.docker.installed, self.docker.engine, self.docker.elevated_code = False, False, 1223
        self.assertEqual(self.run_setup(), 1)
        self.assertIn("Administrator approval was not given", self.text())

    def test_virtualization_off_stops_before_installing(self):
        write_package(self.root, installer=True)
        self.docker.installed, self.docker.engine, self.docker.virtualization = False, False, False
        self.assertEqual(self.run_setup(), 1)
        self.assertFalse([a for a in self.docker.log if a[0] == "powershell" and "RunAs" in a[-1]])

    def test_too_little_memory_stops_before_installing(self):
        write_package(self.root, installer=True)
        self.docker.installed, self.docker.engine = False, False
        with mock.patch.object(ld, "total_ram", lambda: 4 * ld.GIB):
            self.assertEqual(self.run_setup(), 1)
        self.assertIn("at least 8 GB", self.text())


class ElevatedScriptTests(unittest.TestCase):
    def test_paths_are_quoted_literally(self):
        self.assertEqual(ld.ps_literal("C:\\it's $(evil)"), "'C:\\it''s $(evil)'")

    def test_no_package_means_the_native_path(self):
        with tempfile.TemporaryDirectory() as root:
            self.assertIsNone(ld.find_package(root))


if __name__ == "__main__":
    unittest.main()
