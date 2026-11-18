"""Shared fakes of the local AI tests (test_local_ai_setup, test_local_ai_docker, ...). Nothing here touches a real Ollama, Docker, the network or a real config.

FakeOllama is a loopback server that answers like Ollama and records every request. FakeDocker answers docker / nvidia-smi / powershell / wsl / reg like the real
tools would, from its state (images, one container, the model volume), and publishes a container's port as a FakeOllama. DockerBase is a throwaway Eko-DT folder
(backend/config.json) with a LocalAI wired to them; write_package adds the offline package eko-llm/ with real checksums.
"""
import json
import os
import subprocess
import sys
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from unittest import mock

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import config_overlay as co  # noqa: E402
import local_ai_docker as ld  # noqa: E402
import local_ai_setup as las  # noqa: E402

MODEL = "qwen3:4b"
GIB = 1024 ** 3


class FakeOllama:
    """A loopback server that answers like Ollama (version, tags, show, pull, chat) and records every request. `up` switches it on and off."""

    def __init__(self):
        self.models = []
        self.requests = []
        self.tools = True
        self.pull_error = None
        self.pull_stalls = False
        self.chat_done = True
        self.httpd = None

    def start(self, port=0):
        outer = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def _send(self, code, obj, raw=None):
                body = raw if raw is not None else json.dumps(obj).encode()
                self.send_response(code)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(body)))
                self.end_headers()
                self.wfile.write(body)

            def _body(self):
                n = int(self.headers.get("Content-Length") or 0)
                return json.loads(self.rfile.read(n) or b"{}")

            def do_GET(self):
                outer.requests.append(("GET", self.path, None))
                if self.path == "/api/version":
                    self._send(200, {"version": "0.40.14"})
                elif self.path == "/api/tags":
                    self._send(200, {"models": [{"name": m, "model": m} for m in outer.models]})
                else:
                    self._send(404, {})

            def do_POST(self):
                body = self._body()
                outer.requests.append(("POST", self.path, body))
                if self.path == "/api/show":
                    if body.get("model") in outer.models:
                        self._send(200, {"capabilities": ["completion"] + (["tools"] if outer.tools else [])})
                    else:
                        self._send(404, {"error": "model not found"})
                elif self.path == "/api/pull":
                    lines = [{"status": "pulling manifest"}, {"status": "pulling abc", "total": 100, "completed": 40}, {"status": "pulling abc", "total": 100, "completed": 100}]
                    if outer.pull_error:
                        lines = [{"status": "pulling manifest"}, {"error": outer.pull_error}]
                    elif not outer.pull_stalls:
                        lines.append({"status": "success"})
                        outer.models.append(body["model"])
                    raw = b"".join(json.dumps(x).encode() + b"\n" for x in lines)
                    self._send(200, None, raw)
                elif self.path == "/api/chat":
                    self._send(200, {"message": {"role": "assistant", "content": "ok"}, "done": outer.chat_done})
                else:
                    self._send(404, {})

        self.httpd = ThreadingHTTPServer(("127.0.0.1", port), Handler)
        self.port = self.httpd.server_address[1]
        self.thread = threading.Thread(target=lambda: self.httpd.serve_forever(poll_interval=0.02), daemon=True)
        self.thread.start()

    def stop(self):
        if self.httpd:
            self.httpd.shutdown()
            self.httpd.server_close()
            self.httpd = None

    @property
    def base(self):
        return f"http://127.0.0.1:{self.port}"

    def paths(self, method=None):
        return [(m, p) for m, p, _ in self.requests if method in (None, m)]


CONFIG = {
    "project_name": "marsaAlArab",
    "fin_server_url": "https://localhost",
    "chat": {"enabled": False, "fast_router": True, "max_concurrent_llm": 2, "provider": "rules", "base_url": "http://127.0.0.1:11435/v1", "model": "qwen3:4b",
             "api_key_env": "EKO_CHAT_API_KEY", "timeout_s": 60, "allowed_projects": ["marsaAlArab", "ekoHospital"], "local_ai": "auto"},
    "polling": {"live_ms": 5000},
}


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
        self.calls = []                           # the docker subcommands that change something: load, run, cp, rm, start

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
        if cmd in ("load", "run", "cp", "rm", "start"):
            self.calls.append(cmd)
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
            if self.container["port"] == self.ollama.port:
                self.up["up"] = True
            return ok()
        if cmd == "rm":
            if self.container and self.container["port"] == self.ollama.port:
                self.up["up"] = False
            self.container = None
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

    def make(self, env=None):
        d = self.docker

        def popen(args, **kw):
            self.popened.append(args)
            d.desktop_started = True

        def exists(path):
            return d.installed and ("Docker Desktop.exe" in path or path.endswith("docker.exe"))

        env = {"LOCALAPPDATA": os.path.join(self.root, "lad"), "ProgramFiles": r"C:\PF", "USERDOMAIN": "PC", "USERNAME": "user", **(env or {})}
        ai = las.LocalAI(self.backend, env=env, base_url=self.fake.base, say=lambda lvl, t: self.said.append((lvl, t)), sleep=lambda s: None, wait_s=0.2,
                         popen=popen, run=d, which=lambda name: None, exists=exists, os_name="nt")
        real = ai.running
        ai.running = lambda: d.is_up(int(ai.base.rsplit(":", 1)[1])) and real()
        return ai

    def run_setup(self, env=None):
        return self.make(env).run()

    def native_up(self):
        """A native Ollama answers on the first port and already has the model. Eko-DT must never use, probe or change it: this is the main fake server."""
        self.fake.models.append(MODEL)
        self.up["up"], self.taken = True, {self.fake.port}

    @property
    def calls(self):
        return self.docker.calls

    def warnings(self):
        return [t for lvl, t in self.said if lvl == "WARNING"]

    def write_config(self, cfg):
        with open(os.path.join(self.backend, "config.json"), "w", encoding="utf-8") as f:
            json.dump(cfg, f, indent=2)

    def write_local(self, cfg):
        with open(os.path.join(self.backend, "config.local.json"), "w", encoding="utf-8") as f:
            json.dump(cfg, f, indent=2)

    def config(self):
        """The configuration the backend would use: config.json with config.local.json laid over it."""
        with open(os.path.join(self.backend, "config.json"), encoding="utf-8") as f:
            return co.apply_local(json.load(f), os.path.join(self.backend, "config.local.json"))[0]

    def config_bytes(self):
        """(config.json, config.local.json or None) as bytes: equal before and after means nothing was written to either."""
        out = []
        for name in ("config.json", "config.local.json"):
            path = os.path.join(self.backend, name)
            if os.path.exists(path):
                with open(path, "rb") as f:
                    out.append(f.read())
            else:
                out.append(None)
        return tuple(out)

    def text(self):
        return "\n".join(t for _, t in self.said if _ != "DEBUG")

    def local(self):
        path = os.path.join(self.backend, "config.local.json")
        if not os.path.exists(path):
            return None
        with open(path, encoding="utf-8") as f:
            return json.load(f)
