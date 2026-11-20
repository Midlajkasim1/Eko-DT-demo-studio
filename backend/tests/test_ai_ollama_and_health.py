"""The managed Ollama over HTTP (a real loopback fake server, so the HTTP code runs) and the health check."""
import os
import sys
import tempfile
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)

from ai_fakes import FakeEngine  # noqa: E402
from ai_ollama_fake import FakeOllama  # noqa: E402
from local_ai import constants as C  # noqa: E402
from local_ai.docker_manager import DockerManager  # noqa: E402
from local_ai.errors import SetupError  # noqa: E402
from local_ai.health_check import backend_config_ok, run_health_check  # noqa: E402
from local_ai.logger import Reporter  # noqa: E402
from local_ai.ollama_manager import OllamaManager  # noqa: E402

MODEL = C.MODEL


class Base(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.fake = FakeOllama()
        self.fake.start()
        self.addCleanup(self.fake.stop)
        self.said = []
        self.rep = Reporter(self.tmp.name, say=self.said.append)
        self.ollama = OllamaManager(self.fake.base, self.rep, sleep=lambda s: None)


class OnlyTheManagedOllamaTests(unittest.TestCase):
    def test_only_the_managed_loopback_endpoint_is_accepted(self):
        OllamaManager()                                                     # the default is the managed endpoint
        self.assertEqual(OllamaManager().base, "http://127.0.0.1:11435")
        for bad in ("http://127.0.0.1:11434", "http://localhost:11435", "http://10.0.0.5:11435", "https://127.0.0.1:11435", "http://user@127.0.0.1:11435",
                    "http://127.0.0.1", "http://127.0.0.1:11435/api", "ftp://127.0.0.1:11435", "http://example.com:11435"):
            with self.assertRaises(ValueError, msg=bad):
                OllamaManager(bad)

    def test_the_native_ollama_port_is_refused_even_on_loopback(self):
        with self.assertRaises(ValueError) as raised:
            OllamaManager("http://127.0.0.1:11434")
        self.assertIn("native Ollama", str(raised.exception))


class ApiTests(Base):
    def test_readiness_and_model_listing(self):
        self.assertTrue(self.ollama.api_ready())
        self.assertFalse(self.ollama.has_model())
        self.fake.models.append(MODEL)
        self.assertTrue(self.ollama.has_model())
        self.assertEqual(self.ollama.model_names(), [MODEL])

    def test_a_service_that_is_down_is_not_ready_and_wait_gives_up(self):
        self.fake.stop()
        self.assertFalse(self.ollama.api_ready())
        self.assertFalse(OllamaManager(self.fake.base, self.rep, sleep=lambda s: None).wait_ready(0.05))
        with self.assertRaises(SetupError):
            self.ollama.model_names()

    def test_a_model_that_is_missing_is_downloaded_once_with_progress(self):
        progress = []
        self.assertTrue(self.ollama.pull_model(shown=progress.append))
        self.assertEqual(self.fake.models, [MODEL])
        self.assertEqual(progress[-1], 100)
        self.assertEqual([p for m, p in self.fake.paths("POST") if p == "/api/pull"], ["/api/pull"])
        self.assertIn(C.MSG_DOWNLOADING, self.said)

    def test_a_model_that_is_already_there_is_never_downloaded_again(self):
        self.fake.models.append(MODEL)
        self.assertFalse(self.ollama.pull_model())
        self.assertNotIn("/api/pull", [p for _, p in self.fake.paths()])
        self.assertNotIn(C.MSG_DOWNLOADING, self.said)

    def test_a_download_that_fails_or_does_not_finish_is_an_error_and_resumes_later(self):
        self.fake.pull_error = "no network"
        with self.assertRaises(SetupError) as raised:
            self.ollama.pull_model()
        self.assertIn("proxy", str(raised.exception))
        self.fake.pull_error, self.fake.pull_stalls = None, True
        with self.assertRaises(SetupError):
            self.ollama.pull_model()
        self.fake.pull_stalls = False
        self.assertTrue(self.ollama.pull_model(), "the next launch downloads it")

    def test_only_the_managed_model_is_ever_downloaded(self):
        with self.assertRaises(SetupError):
            self.ollama.pull_model("llama3.1:8b")
        self.assertNotIn("/api/pull", [p for _, p in self.fake.paths()])


class VerifyTests(Base):
    def test_verification_asks_a_real_question(self):
        self.fake.models.append(MODEL)
        self.ollama.verify()
        self.assertIn("/api/chat", [p for _, p in self.fake.paths("POST")])
        self.assertIn(C.MSG_VERIFYING, self.said)

    def test_a_missing_model_a_model_without_tools_and_a_model_that_does_not_answer_are_errors(self):
        with self.assertRaises(SetupError):
            self.ollama.verify()
        self.fake.models.append(MODEL)
        self.fake.tools = False
        with self.assertRaises(SetupError) as raised:
            self.ollama.verify()
        self.assertIn("tools", str(raised.exception))
        self.fake.tools, self.fake.chat_done = True, False
        with self.assertRaises(SetupError) as raised:
            self.ollama.verify()
        self.assertIn("did not answer", str(raised.exception))

    def test_loopback_traffic_does_not_use_a_machine_proxy(self):
        dead = {"HTTP_PROXY": "http://127.0.0.1:9", "http_proxy": "http://127.0.0.1:9"}
        old = {k: os.environ.get(k) for k in dead}
        os.environ.update(dead)
        try:
            self.assertTrue(OllamaManager(self.fake.base, self.rep).api_ready())
        finally:
            for k, v in old.items():
                os.environ.pop(k, None) if v is None else os.environ.__setitem__(k, v)


class HealthTests(Base):
    def setUp(self):
        super().setUp()
        self.engine = FakeEngine()
        self.docker = DockerManager(self.engine.prefix, self.engine, self.rep, probe=self.engine.probe)

    def healthy(self):
        self.docker.ensure_image()
        self.docker.ensure_container()
        self.fake.models.append(MODEL)

    GOOD = {"provider": "ollama", "base_url": C.BASE_URL, "model": MODEL}

    def test_everything_is_checked_and_reported(self):
        self.healthy()
        report = run_health_check(self.docker, self.ollama, self.GOOD)
        self.assertTrue(report.ok, report.summary())
        self.assertEqual([c.name for c in report.checks], ["container engine", "container", "AI service", "model", "backend configuration"])

    def test_each_failure_is_named(self):
        self.healthy()
        self.engine.container["running"] = False
        self.assertEqual([c.name for c in run_health_check(self.docker, self.ollama, self.GOOD).failed()], ["container"])
        self.engine.container["running"] = True
        self.fake.models.clear()
        self.assertEqual([c.name for c in run_health_check(self.docker, self.ollama, self.GOOD).failed()], ["model"])
        self.fake.models.append(MODEL)
        self.fake.stop()
        self.assertEqual([c.name for c in run_health_check(self.docker, self.ollama, self.GOOD).failed()], ["AI service", "model"])

    def test_an_engine_that_is_down_or_is_docker_desktop_stops_the_check_with_the_reason(self):
        self.engine.up = False
        report = run_health_check(self.docker, self.ollama)
        self.assertFalse(report.ok)
        self.assertEqual([c.name for c in report.checks], ["container engine"])
        desktop = FakeEngine(os_name="Docker Desktop")
        report = run_health_check(DockerManager(desktop.prefix, desktop, self.rep), self.ollama)
        self.assertFalse(report.ok)
        self.assertIn("Docker Desktop", report.checks[0].detail)

    def test_the_backend_configuration_must_be_the_managed_endpoint_and_nothing_else(self):
        self.assertTrue(backend_config_ok(self.GOOD).ok)
        self.assertTrue(backend_config_ok(dict(self.GOOD, base_url="http://localhost:11435/v1")).ok)
        for chat in (None, {}, dict(self.GOOD, provider="rules"), dict(self.GOOD, base_url="http://127.0.0.1:11434"), dict(self.GOOD, base_url="http://127.0.0.1:11500"),
                     dict(self.GOOD, base_url="http://10.0.0.5:11435"), dict(self.GOOD, model="other:3b")):
            self.assertFalse(backend_config_ok(chat).ok, chat)


if __name__ == "__main__":
    unittest.main()
