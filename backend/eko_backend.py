"""Entry point of the bundled Windows backend, eko-backend.exe: compiled to machine code by Nuitka (scripts/buildBackend.ts), with Python and every package inside, so
the PC it is installed on needs no Python, no uv and no package downloads.

The installed app (no terminal window):
    eko-backend.exe open         what the desktop/Start-menu shortcut runs: start the background copy if it is not running, wait until it answers, open the browser
    eko-backend.exe background   the always-on backend (also started at sign-in when chosen in Setup): the web server, the local AI check, restarts after a crash;
                                 everything goes to logs\\launcher.log and logs\\backend.log in the install folder. One copy per install.
    eko-backend.exe stop | restart   stop the background copy and its server / stop and open again

The same steps the source distribution's launcher runs (output in the console it was started from; Start_Viewer_Windows.bat, kept for diagnosis):
    eko-backend.exe [run]            the local AI setup, then the viewer          (python -m local_ai.cli run)
    eko-backend.exe setup | doctor   the local AI setup only / a read-only report  (python -m local_ai.cli setup | doctor)
    eko-backend.exe viewer           free the port, start the server, open the browser   (python -m start_viewer)
    eko-backend.exe serve [--host H] [--port P] [--log FILE]   the web server alone (python -m uvicorn main:app)

The program lives inside backend/ (Nuitka's standalone folder merged into it), so every module's __file__ is the backend folder, exactly as when run from source.
"""
import os
import subprocess
import sys
import time

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))


def serve(argv: list) -> int:
    host, port, log = "0.0.0.0", 8000, None
    it = iter(argv)
    for arg in it:
        if arg == "--host":
            host = next(it, host)
        elif arg == "--port":
            port = int(next(it, port))
        elif arg == "--log":
            log = next(it, None)
    if log:
        from local_ai.desktop import RotatingLog
        sys.stdout = sys.stderr = RotatingLog(log)
    os.chdir(BACKEND_DIR)
    if BACKEND_DIR not in sys.path:
        sys.path.insert(0, BACKEND_DIR)
    import uvicorn
    import main as backend_main
    uvicorn.run(backend_main.app, host=host, port=port)
    return 0


# ── the installed app ──
def _server_env() -> dict:
    from local_ai import constants as C
    from local_ai.config_policy import merged_no_proxy
    env = dict(os.environ)
    env.update(EKO_SKIP_LOCAL_AI="1", OLLAMA_BASE_URL=C.BASE_URL, OLLAMA_MODEL=C.MODEL, NO_PROXY=merged_no_proxy(env))
    return env


def _local_config() -> bytes:
    try:
        with open(os.path.join(BACKEND_DIR, "config.local.json"), "rb") as f:
            return f.read()
    except OSError:
        return b""


def _prepare_ai() -> int:
    """The local AI check/setup, with message boxes for its questions (there is no terminal). A failure only leaves the assistant off."""
    from local_ai import constants as C, desktop
    from local_ai.logger import Reporter
    from local_ai.platform_detector import detect_here
    from local_ai.setup_manager import EXIT_FAILED, SetupManager
    env = dict(os.environ)
    try:
        return SetupManager(BACKEND_DIR, detect_here(), env=env, rep=Reporter(), data_dir=C.app_data_dir(env), approve=desktop.ask).run()
    except Exception as exc:                              # never let the AI step take the web server down
        print(f"local AI setup stopped: {type(exc).__name__}: {exc}")
        return EXIT_FAILED


class _Server:
    """The web server as a child `serve` process, so it can be restarted (after the AI setup changes the settings, or after a crash) without restarting this one."""

    def __init__(self, port: int):
        from local_ai import desktop
        from local_ai.bundle import self_command
        self.command = self_command("serve", "--host", "0.0.0.0", "--port", str(port), "--log", os.path.join(desktop.LOG_DIR, "backend.log"))
        self.proc = None

    def start(self) -> None:
        self.proc = subprocess.Popen(self.command, cwd=BACKEND_DIR, env=_server_env(), stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        print(f"web server started (pid {self.proc.pid})")

    def stop(self) -> None:
        if self.proc and self.proc.poll() is None:
            self.proc.terminate()
            try:
                self.proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                self.proc.kill()


def background() -> int:
    from local_ai import desktop
    from local_ai.setup_manager import EXIT_RESTART
    desktop.redirect_output("launcher.log")
    desktop.hide_child_consoles()
    if not desktop.claim_single_instance():
        print("background: already running for this install")
        return 0
    os.chdir(BACKEND_DIR)
    port = desktop.choose_port()
    print(f"background: starting Eko-DT on port {port}")
    server = _Server(port)
    server.start()
    before = _local_config()
    code = _prepare_ai()
    if code == EXIT_RESTART:
        desktop.message("Windows must restart to finish setting up the Eko-DT AI assistant. Eko-DT works in the meantime, without the assistant; "
                        "the setup continues the next time Eko-DT starts after the restart.")
    if _local_config() != before:
        print("background: the AI setup changed the settings; restarting the web server to use them")
        server.stop()
        server.start()
    crashes = []
    while True:                                           # always on: restart the server if it stops, unless it keeps failing
        rc = server.proc.wait()
        now = time.time()
        crashes = [t for t in crashes if now - t < 600] + [now]
        print(f"background: the web server stopped (exit {rc})")
        if len(crashes) > 5:
            print("background: it stopped 6 times in 10 minutes; giving up. See logs\\backend.log.")
            desktop.message("Eko-DT's server keeps stopping, so it was not restarted again. Details are in the logs folder of the Eko-DT installation.",
                            icon=desktop.MB_ICONERROR)
            return 1
        time.sleep(min(30, 2 ** len(crashes)))
        server.start()


def open_app(timeout: float = 120) -> int:
    from local_ai import desktop
    from local_ai.bundle import self_command
    desktop.redirect_output("launcher.log")
    if not desktop.background_running():
        print("open: starting the background copy")
        subprocess.Popen(self_command("background"), cwd=BACKEND_DIR, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                         creationflags=desktop.DETACHED_PROCESS | desktop.CREATE_NEW_PROCESS_GROUP, close_fds=True)
    deadline = time.time() + timeout
    while time.time() < deadline:
        port = desktop.saved_port()
        if port and desktop.answers_as_us(port):
            import start_viewer
            start_viewer.open_browser(f"http://127.0.0.1:{port}/")
            print(f"open: browser opened on port {port}")
            return 0
        time.sleep(0.5)
    print("open: the background copy did not answer in time")
    desktop.message(f"Eko-DT did not start. Details are in {desktop.LOG_DIR}.", icon=desktop.MB_ICONERROR)
    return 1


def stop() -> int:
    from local_ai import desktop
    desktop.redirect_output("launcher.log")
    print(f"stop: stopped {desktop.stop_backend()} process(es)")
    return 0


def main(argv=None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    cmd = argv[0] if argv else "run"
    if cmd == "serve":
        return serve(argv[1:])
    if cmd == "background":
        return background()
    if cmd == "open":
        return open_app()
    if cmd == "stop":
        return stop()
    if cmd == "restart":
        stop()
        return open_app()
    if cmd == "viewer":
        import start_viewer
        return start_viewer.main()
    from local_ai import cli
    return cli.main(argv or ["run"])


if __name__ == "__main__":
    raise SystemExit(main())
