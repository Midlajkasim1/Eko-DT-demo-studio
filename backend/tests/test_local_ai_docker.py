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
from local_ai import constants as managed  # noqa: E402
import local_ai_docker as ld  # noqa: E402
import local_ai_setup as las  # noqa: E402
from ai_support import CONFIG, MODEL, IMAGE, DockerBase, FakeDocker, FakeOllama, write_package  # noqa: E402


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


class DockerOnlyTests(DockerBase):
    """Docker is the ONLY Ollama, in every layout. The package is always <root>/eko-llm, next to backend/: a development checkout (built there with
    scripts/build_llm_package.py, or linked), a plain Studio export (copied next to Start_Viewer_Windows.bat) and an installed Eko-DT (put there by the installer) differ
    only in the other files beside it. The native Ollama (the main fake server on the first port, with the model) is never used, probed or changed."""
    OLD = {"chat": {"enabled": True, "local_ai_enabled_by_setup": True, "provider": "ollama", "base_url": "http://127.0.0.1:11434", "model": MODEL, "timeout_s": 90},
           "polling": {"live_ms": 7000}, "custom": {"keep": [1, 2]}}
    FORCE_NATIVE = {"LLM_PROVIDER": "ollama", "LLM_ENABLED": "true", "OLLAMA_BASE_URL": "http://localhost:11434"}    # every way the environment could aim the backend at the native Ollama

    def put_local(self, data):
        self.write_local(data)

    def backend_chat(self, env=None):
        """chat as the backend sees it: config.json with config.local.json laid over it (main.py), then the provider/endpoint the chat client is built from.
        The backend only accepts the managed endpoint (127.0.0.1:11435); this legacy path's fake container is on a random port, so that port stands in for 11435 here
        (the legacy Docker Desktop path, and these tests, stay until its retirement is approved)."""
        port = self.docker.container["port"] if self.docker.container else managed.HOST_PORT
        with mock.patch.object(managed, "HOST_PORT", port):
            return llm.effective(self.config()["chat"], env or {})

    def layout(self, kind):
        """Files beside backend/ in each layout (the package itself is written by write_package)."""
        if kind in ("plain export", "installed"):
            with open(os.path.join(self.root, "Start_Viewer_Windows.bat"), "w") as f:
                f.write("@echo off\n")
        if kind == "installed":
            os.makedirs(os.path.join(self.root, "eko-python"))

    def assert_nothing_went_native(self, docker_untouched=True):
        self.assertEqual(self.fake.requests, [], "the native Ollama was never asked anything (not even a probe)")
        self.assertIn(MODEL, self.fake.models)
        if docker_untouched:
            self.assertEqual(self.docker.log, [], "the package was refused before Docker was touched")

    # ── the three layouts, with the package ──
    def docker_is_used_beside_a_native_ollama(self, kind):
        write_package(self.root)
        self.layout(kind)
        self.put_local(self.OLD)
        self.native_up()
        self.assertEqual(self.run_setup(self.FORCE_NATIVE), 0, self.text())
        port = self.docker.container["port"]
        self.assertGreater(port, self.fake.port, "Docker took another port than the native Ollama")
        self.assertEqual((len(self.docker.ran("load")), len(self.docker.ran("run")), len(self.docker.ran("cp"))), (1, 1, 1))
        chat = self.backend_chat(self.FORCE_NATIVE)
        self.assertEqual((chat["provider"], chat["base_url"], chat["local_ai_port"]), ("ollama", f"http://127.0.0.1:{port}", port))
        self.assertEqual(self.local()["chat"]["timeout_s"], 90, "unrelated settings stay")
        self.assertEqual(self.fake.requests, [], "the native Ollama was never asked anything")
        self.assertEqual([a for a in self.docker.log if a[0].lower().endswith(("taskkill.exe", "taskkill"))], [])

    def test_a_development_checkout_with_the_package_uses_docker_beside_a_native_ollama(self):
        self.docker_is_used_beside_a_native_ollama("development checkout")

    def test_a_plain_studio_export_with_the_package_uses_docker_beside_a_native_ollama(self):
        self.docker_is_used_beside_a_native_ollama("plain export")

    def test_an_installed_eko_dt_uses_docker_beside_a_native_ollama(self):
        self.docker_is_used_beside_a_native_ollama("installed")

    # ── the three layouts, without the package ──
    def missing_package_is_an_error(self, kind):
        self.layout(kind)
        self.put_local(self.OLD)
        self.native_up()
        self.assertEqual(self.run_setup(self.FORCE_NATIVE), 1)
        text = self.text()
        self.assertIn("Docker AI package is required and is missing", text)
        self.assertIn("build_llm_package.py --out", text, "the message says how to prepare it")
        self.assertIn(os.path.join(self.root, "eko-llm"), text)
        self.assertNotIn("Local AI is ready", text)
        self.assert_nothing_went_native()
        self.assertEqual(self.backend_chat(self.FORCE_NATIVE)["provider"], "rules", "the stale native endpoint is switched off")
        self.assertEqual(self.local()["chat"], dict(self.OLD["chat"], provider="rules"))
        self.assertEqual((self.local()["polling"], self.local()["custom"]), (self.OLD["polling"], self.OLD["custom"]))

    def test_a_development_checkout_without_the_package_is_an_error_never_the_native_ollama(self):
        self.missing_package_is_an_error("development checkout")

    def test_a_plain_studio_export_without_the_package_is_an_error_never_the_native_ollama(self):
        self.missing_package_is_an_error("plain export")

    def test_an_installed_eko_dt_without_the_package_is_an_error_never_the_native_ollama(self):
        self.missing_package_is_an_error("installed")

    def test_a_missing_package_writes_nothing_when_no_config_exists(self):
        self.native_up()
        self.assertEqual(self.run_setup(), 1)
        self.assertIsNone(self.local())
        self.assert_nothing_went_native()

    def test_the_package_supplied_later_is_picked_up_by_the_next_start(self):
        self.put_local(self.OLD)
        self.native_up()
        self.assertEqual(self.run_setup(), 1)
        write_package(self.root)                                  # copied or built into <root>/eko-llm
        self.assertEqual(self.run_setup(), 0, self.text())
        self.assertEqual(self.backend_chat()["base_url"], f"http://127.0.0.1:{self.docker.container['port']}")

    # ── a package that is there but not usable ──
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

    # ── native Ollama on the default port while Docker uses another ──
    def test_a_native_ollama_that_has_the_model_does_not_replace_docker(self):
        write_package(self.root)
        self.native_up()
        self.assertEqual(self.run_setup(), 0, self.text())
        self.assertEqual((len(self.docker.ran("load")), len(self.docker.ran("run")), len(self.docker.ran("cp"))), (1, 1, 1), "the package was loaded and the model imported")
        self.assertEqual(self.fake.requests, [])

    def test_with_the_model_in_both_the_next_start_reuses_the_docker_container_and_changes_nothing(self):
        write_package(self.root)
        self.native_up()
        self.assertEqual(self.run_setup(), 0, self.text())
        port, config_before, n = self.docker.container["port"], self.local(), len(self.docker.log)
        self.assertEqual(self.run_setup(), 0, self.text())
        self.assertFalse([a for a in self.docker.log[n:] if a[1:2] in (["run"], ["rm"], ["cp"], ["load"], ["start"])])
        self.assertEqual((self.docker.container["port"], self.local()), (port, config_before))
        self.assertEqual(self.fake.requests, [])

    def test_with_the_model_in_both_a_stopped_container_is_started_not_the_native_ollama_used(self):
        write_package(self.root)
        self.native_up()
        self.assertEqual(self.run_setup(), 0, self.text())
        self.docker.container["running"] = False
        n = len(self.docker.log)
        self.assertEqual(self.run_setup(), 0, self.text())
        new = [a[1] for a in self.docker.log[n:] if os.path.basename(a[0]).lower().startswith("docker")]
        self.assertIn("start", new)
        self.assertNotIn("run", new)
        self.assertNotIn("cp", new)
        self.assertEqual(self.fake.requests, [])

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

    # ── Docker unavailable: rules-only, never native, retried ──
    def test_docker_that_is_not_there_is_reported_and_the_native_ollama_is_not_used_instead(self):
        write_package(self.root)
        self.native_up()
        self.docker.installed, self.docker.engine = False, False
        self.assertEqual(self.run_setup(), 1)
        self.assertIn("Docker Desktop is not installed", self.text())
        self.assertNotIn("Local AI is ready", self.text())
        self.assertIsNone(self.local(), "no endpoint was saved: the backend is not pointed at the native Ollama")
        self.assertEqual(self.fake.requests, [])

    def test_docker_failing_switches_a_native_endpoint_off_and_keeps_everything_else(self):
        write_package(self.root)
        self.put_local(self.OLD)
        self.native_up()
        self.docker.installed, self.docker.engine = False, False
        self.assertEqual(self.run_setup(), 1)
        self.assertIn("Docker Desktop is not installed", self.text())
        self.assertEqual(self.backend_chat()["provider"], "rules", "the backend cannot reach the native Ollama")
        local = self.local()
        self.assertEqual(local["chat"], dict(self.OLD["chat"], provider="rules"), "only the provider changed")
        self.assertEqual((local["polling"], local["custom"]), (self.OLD["polling"], self.OLD["custom"]))
        self.assertEqual(self.fake.requests, [])
        self.assertEqual(self.docker.ran("run"), [])

    def test_docker_working_later_puts_the_docker_endpoint_back_and_turns_the_assistant_on(self):
        write_package(self.root)
        self.put_local(self.OLD)
        self.native_up()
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
        self.assertEqual(self.fake.requests, [], "the native Ollama was never asked anything")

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
        self.assertEqual(self.fake.requests, [])
        self.assertEqual(self.docker.ran("run"), [])
        self.docker.hang_on = set()                              # Docker Desktop answers again: the next Start Viewer launch
        self.said.clear()
        self.assertEqual(self.run_setup(), 0, self.text())
        port = self.docker.container["port"]
        chat = self.backend_chat(self.FORCE_NATIVE)
        self.assertEqual((chat["provider"], chat["base_url"], chat["local_ai_port"]), ("ollama", f"http://127.0.0.1:{port}", port))
        self.assertGreater(port, self.fake.port)
        self.assertEqual(self.local()["chat"]["timeout_s"], 90)
        self.assertEqual(self.fake.requests, [])

    def test_docker_desktop_installed_but_stopped_is_started_not_the_native_ollama_used(self):
        write_package(self.root)
        self.native_up()
        self.docker.engine, self.docker.engine_after = False, 2
        self.assertEqual(self.run_setup(), 0, self.text())
        self.assertTrue(self.popened, "Docker Desktop was started")
        self.assertEqual(self.fake.requests, [])

    # ── environment variables ──
    def docker_succeeds_with_environment(self, env):
        write_package(self.root)
        self.put_local(self.OLD)
        self.native_up()
        self.assertEqual(self.run_setup(env), 0, self.text())
        port = self.docker.container["port"]
        chat = self.backend_chat(env)
        self.assertEqual((chat["provider"], chat["base_url"]), ("ollama", f"http://127.0.0.1:{port}"))
        self.assertGreater(port, self.fake.port)
        self.assertEqual(self.local()["chat"]["timeout_s"], 90, "unrelated settings stay")
        self.assertEqual(self.fake.requests, [])

    def test_docker_succeeding_while_ollama_base_url_is_the_native_default_the_backend_uses_docker(self):
        self.docker_succeeds_with_environment({"OLLAMA_BASE_URL": "http://localhost:11434"})

    def test_docker_succeeding_while_ollama_base_url_is_another_native_port_the_backend_uses_docker(self):
        self.docker_succeeds_with_environment({"OLLAMA_BASE_URL": "http://127.0.0.1:11500/v1"})

    def test_docker_succeeding_with_every_environment_override_at_once_the_backend_uses_docker(self):
        self.docker_succeeds_with_environment(self.FORCE_NATIVE)

    def test_docker_failing_while_ollama_base_url_points_to_the_native_ollama_the_backend_still_cannot_use_it(self):
        write_package(self.root)
        self.put_local(self.OLD)
        self.native_up()
        self.docker.installed, self.docker.engine = False, False
        self.assertEqual(self.run_setup({"OLLAMA_BASE_URL": "http://localhost:11434"}), 1)
        self.assertIn("Docker Desktop is not installed", self.text())
        chat = self.backend_chat({"OLLAMA_BASE_URL": "http://localhost:11434"})
        self.assertEqual(chat["provider"], "rules", "no environment variable can bring the native Ollama back")
        self.assertEqual(self.local()["chat"], dict(self.OLD["chat"], provider="rules"))
        self.assertEqual(self.fake.requests, [])

    def test_forced_environment_cannot_aim_the_backend_at_the_native_ollama_before_any_setup_worked(self):
        self.assertIsNone(self.local())
        self.assertEqual(self.backend_chat(self.FORCE_NATIVE)["provider"], "rules")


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

    def test_no_package_folder_is_none_which_the_setup_reports_as_missing(self):
        with tempfile.TemporaryDirectory() as root:
            self.assertIsNone(ld.find_package(root))


if __name__ == "__main__":
    unittest.main()
