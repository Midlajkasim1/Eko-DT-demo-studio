"""Container lifecycle: the pinned image, the persistent volume, the localhost-only port, port conflicts, recreation, and the commands Eko-DT may and may not run.
Every command goes to FakeEngine; nothing real is run."""
import os
import subprocess
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)

from ai_fakes import FakeEngine  # noqa: E402
from local_ai import constants as C  # noqa: E402
from local_ai.docker_manager import DockerManager  # noqa: E402
from local_ai.errors import PortConflict, SetupError  # noqa: E402
from local_ai.logger import Reporter  # noqa: E402
from fake_credentials import PASSWORD, proxy_url  # noqa: E402


class Base(unittest.TestCase):
    def setUp(self):
        import tempfile
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.engine = FakeEngine()
        self.said = []
        self.rep = Reporter(self.tmp.name, say=self.said.append)
        self.docker = DockerManager(self.engine.prefix, self.engine, self.rep, probe=self.engine.probe)

    def log_text(self):
        with open(self.rep.path, encoding="utf-8") as f:
            return f.read()


class EngineTests(Base):
    def test_a_running_engine_is_described(self):
        got = self.docker.engine()
        self.assertEqual((got.version, got.os_name, got.name), ("29.0.1", "Ubuntu 24.04.1 LTS", "ekodt"))

    def test_a_stopped_engine_is_none_and_an_engine_without_a_server_is_none_too(self):
        self.engine.up = False
        self.assertIsNone(self.docker.engine())
        self.engine.up, self.engine.no_server = True, True
        self.assertIsNone(self.docker.engine(), "the CLI answered but there is no server: not a running engine")

    def test_docker_desktop_is_refused_whatever_the_prefix(self):
        for os_name, name in (("Docker Desktop", "docker-desktop"), ("Docker Desktop", "x"), ("Ubuntu", "docker-desktop")):
            engine = FakeEngine(os_name=os_name, name=name)
            with self.assertRaises(SetupError) as raised:
                DockerManager(engine.prefix, engine, self.rep, probe=engine.probe).engine()
            self.assertIn("does not use Docker Desktop", str(raised.exception))

    def test_a_command_that_never_answers_says_what_to_do(self):
        self.engine.hang_on = {"image"}
        with self.assertRaises(SetupError) as raised:
            self.docker.image_present()
        self.assertIn("did not respond", str(raised.exception))
        self.assertIn("rules only", str(raised.exception))

    def test_a_missing_program_is_a_clear_error(self):
        def missing(cmd, **kw):
            raise FileNotFoundError("no wsl")
        with self.assertRaises(SetupError):
            DockerManager(["wsl"], missing, self.rep).engine()


class ImageAndVolumeTests(Base):
    def test_the_pinned_image_is_downloaded_once_and_only_when_missing(self):
        self.assertTrue(self.docker.ensure_image())
        self.assertEqual(self.engine.ran("pull"), [["pull", "ollama/ollama:0.40.16"]])
        self.assertFalse(self.docker.ensure_image())
        self.assertEqual(len(self.engine.ran("pull")), 1)
        self.assertIn(C.MSG_INSTALLING, self.said)

    def test_a_failed_download_names_the_network_and_proxy(self):
        self.engine.pull_fails = True
        with self.assertRaises(SetupError) as raised:
            self.docker.ensure_image()
        self.assertIn("proxy", str(raised.exception))

    def test_the_model_volume_is_created_if_missing_and_never_removed(self):
        self.docker.ensure_volume()
        self.docker.ensure_volume()
        self.assertEqual(self.engine.ran("volume", "create"), [["volume", "create", "eko-dt-ollama-data"]])
        self.assertEqual(self.engine.volumes, {"eko-dt-ollama-data"})


class ContainerTests(Base):
    def prepared(self):
        self.docker.ensure_image()
        return self.docker.ensure_container()

    def test_the_container_is_created_as_specified(self):
        self.assertEqual(self.prepared(), "created")
        args = self.engine.container["args"]
        self.assertEqual(args[args.index("-p") + 1], "127.0.0.1:11435:11434", "published on loopback only, on the managed port")
        self.assertEqual(args[args.index("-v") + 1], "eko-dt-ollama-data:/root/.ollama", "the persistent model volume")
        self.assertEqual(args[args.index("--name") + 1], "eko-dt-ollama")
        self.assertEqual(args[args.index("--restart") + 1], "unless-stopped")
        self.assertEqual(args[-1], "ollama/ollama:0.40.16", "the pinned image, never latest")
        self.assertIn("eko.managed=1", args)
        self.assertNotIn("0.0.0.0", " ".join(args))
        self.assertNotIn("--gpus", args)

    def test_a_second_start_finds_it_running_and_changes_nothing(self):
        self.prepared()
        n = len(self.engine.log)
        self.assertEqual(self.docker.ensure_container(), "running")
        self.assertEqual([a[0] for a in self.engine.log[n:] if a[0] in ("run", "rm", "start", "pull")], [])

    def test_a_stopped_container_is_started_not_recreated(self):
        self.prepared()
        self.engine.container["running"] = False
        self.assertEqual(self.docker.ensure_container(), "started")
        self.assertEqual(len(self.engine.ran("run")), 1)
        self.assertEqual(self.engine.ran("rm"), [])

    def test_a_container_that_is_not_as_specified_is_recreated_and_the_volume_is_kept(self):
        self.prepared()
        for damage in (lambda c: c.update(image="ollama/ollama:latest"), lambda c: c.update(bindings={"11434/tcp": [{"HostIp": "0.0.0.0", "HostPort": "11435"}]}),
                       lambda c: c.update(bindings={"11434/tcp": [{"HostIp": "127.0.0.1", "HostPort": "11434"}]}), lambda c: c.update(mounts=[])):
            damage(self.engine.container)
            self.assertEqual(self.docker.ensure_container(), "recreated")
            self.assertEqual(self.engine.container["image"], "ollama/ollama:0.40.16")
        self.assertEqual(self.engine.volumes, {"eko-dt-ollama-data"})
        self.assertTrue(all(a == ["rm", "-f", "eko-dt-ollama"] for a in self.engine.ran("rm")))

    def test_a_container_that_will_not_start_is_recreated(self):
        self.prepared()
        self.engine.container["running"], self.engine.start_fails = False, True
        self.assertEqual(self.docker.ensure_container(), "recreated")

    def test_the_model_machine_proxy_is_passed_on_but_never_logged(self):
        self.docker.ensure_volume()
        self.docker.run_container(proxy_env={"HTTPS_PROXY": proxy_url(), "NO_PROXY": "corp", "OTHER": "x"})
        args = self.engine.container["args"]
        self.assertIn("HTTPS_PROXY=" + proxy_url(), args)
        self.assertNotIn("OTHER=x", args)
        self.assertNotIn(PASSWORD, self.log_text())

    def test_gpu_is_only_requested_when_asked(self):
        self.docker.ensure_volume()
        self.docker.run_container(gpu=True)
        self.assertIn("--gpus", self.engine.container["args"])


class PortConflictTests(Base):
    def test_a_port_held_by_something_else_is_reported_and_nothing_is_created_or_used(self):
        self.engine.port_held = True
        self.docker.ensure_image()
        with self.assertRaises(PortConflict) as raised:
            self.docker.ensure_container()
        text = str(raised.exception)
        self.assertIn("11435", text)
        self.assertIn("will not use that program or another port", text)
        self.assertEqual(self.engine.ran("run"), [], "no container was even attempted")
        self.assertIsNone(self.engine.container)

    def test_a_refusal_by_docker_itself_is_the_same_conflict(self):
        self.docker = DockerManager(self.engine.prefix, self.engine, self.rep, probe=lambda h, p: False)       # the probe saw nothing, Docker still refuses
        self.engine.port_held = True
        with self.assertRaises(PortConflict):
            self.docker.ensure_container()

    def test_a_stopped_container_whose_port_was_taken_meanwhile_is_a_conflict_not_a_new_port(self):
        self.docker.ensure_image()
        self.docker.ensure_container()
        self.engine.container["running"], self.engine.start_fails, self.engine.port_held = False, True, True
        with self.assertRaises(PortConflict):
            self.docker.ensure_container()
        self.assertEqual(len(self.engine.ran("run")), 1, "it did not create another container on another port")

    def test_no_other_port_is_ever_tried(self):
        self.engine.port_held = True
        with self.assertRaises(PortConflict):
            self.docker.ensure_container()
        self.assertFalse([a for a in self.engine.log if a[0] == "run" and "127.0.0.1:11435:11434" not in a])


class SafetyTests(Base):
    def test_only_the_allowed_docker_subcommands_are_ever_used_across_a_full_lifecycle(self):
        self.docker.engine()
        self.docker.ensure_image()
        self.docker.ensure_container()
        self.engine.container["image"] = "other"
        self.docker.ensure_container()
        self.engine.container["running"] = False
        self.docker.ensure_container()
        self.docker.logs_tail()
        allowed = {"info", "image", "pull", "volume", "container", "run", "start", "rm", "logs"}
        self.assertTrue({a[0] for a in self.engine.log} <= allowed)
        self.assertFalse([a for a in self.engine.log if a[0] == "volume" and a[1] not in ("inspect", "create")])
        self.assertFalse([a for a in self.engine.log if a[0] in ("system", "prune", "kill", "stop", "exec")])

    def test_the_engine_is_reached_only_through_its_own_prefix(self):
        # FakeEngine asserts every command starts with the platform's prefix; a bare "docker" (Docker Desktop's CLI on PATH) would fail this
        manager = DockerManager(["wsl", "-d", "EkoDT-Ubuntu", "-u", "root", "--", "docker"], FakeEngine(["wsl", "-d", "EkoDT-Ubuntu", "-u", "root", "--", "docker"]), self.rep)
        self.assertIsNotNone(manager.engine())
        with self.assertRaises(AssertionError):
            DockerManager(["docker"], FakeEngine(["wsl"]), self.rep).engine()

    def test_a_timeout_is_not_swallowed(self):
        def slow(cmd, **kw):
            raise subprocess.TimeoutExpired(cmd, 1)
        with self.assertRaises(SetupError):
            DockerManager(["x"], slow, self.rep).ensure_volume()


if __name__ == "__main__":
    unittest.main()
