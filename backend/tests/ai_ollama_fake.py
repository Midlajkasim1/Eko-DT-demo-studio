"""A fake Ollama server and the shipped-config fixture of the local AI tests. Nothing here touches a real Ollama, Docker, the network or a real config, and nothing here imports the
legacy offline setup (local_ai_setup.py, local_ai_docker.py): the tests of the automatic setup (backend/local_ai/) use this module, not ai_support.py.

FakeOllama is a loopback server that answers like Ollama and records every request. CONFIG is what the shipped backend/config.json says about the assistant.
"""
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

MODEL = "qwen3:4b"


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
