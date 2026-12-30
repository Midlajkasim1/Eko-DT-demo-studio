"""Entry point of the bundled Windows backend, eko-backend.exe: compiled to machine code by Nuitka (scripts/buildBackend.ts), with Python and every package inside, so
the PC it is installed on needs no Python, no uv and no package downloads.

The installed app (no terminal window):
    eko-backend.exe open         what the desktop/Start-menu shortcut runs: start the background copy if it is not running, wait until it answers, open the browser
    eko-backend.exe background   the always-on backend (also started at sign-in when chosen in Setup): the web server, the local AI check, restarts after a crash,
                                 an icon in the notification area (Open / Restart / Open the logs folder / Quit; local_ai/tray.py);
                                 everything goes to logs\\launcher.log and logs\\backend.log in the install folder. One copy per install.
    eko-backend.exe stop | restart   stop the background copy and its server / stop and open again

The same steps the source distribution's launcher runs (output in the console it was started from; Start_Viewer_Windows.bat, kept for diagnosis):
    eko-backend.exe [run]            the local AI setup, then the viewer          (python -m local_ai.cli run)
    eko-backend.exe setup | doctor   the local AI setup only / a read-only report  (python -m local_ai.cli setup | doctor)
    eko-backend.exe pack --out DIR   make the offline AI pack from this PC's EkoDT-Ubuntu     (python -m local_ai.cli pack)
    eko-backend.exe viewer           free the port, start the server, open the browser   (python -m start_viewer)
    eko-backend.exe serve [--host H] [--port P] [--log FILE]   the web server alone (python -m uvicorn main:app, or project_hub:app for several projects)

The program lives inside backend/ (Nuitka's standalone folder merged into it), so every module's __file__ is the backend folder, exactly as when run from source.
"""
import os
import subprocess
import sys
import threading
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
    import importlib
    import uvicorn
    from start_viewer import server_app
    module, name = server_app().split(":")
    uvicorn.run(getattr(importlib.import_module(module), name), host=host, port=port)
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
        return SetupManager(BACKEND_DIR, detect_here(), env=env, rep=Reporter(), data_dir=C.app_data_dir(env), approve=desktop.approver()).run()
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
        self.lock = threading.Lock()                      # a restart on purpose (the tray menu, new settings) is not mistaken for a crash: see background()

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

    def restart(self) -> None:
        with self.lock:
            self.stop()
            self.start()


def _app_name() -> str:
    """The install folder is named after the app ("ADNOC Eko-DT", Setup's DefaultDirName); a source checkout is just "Eko-DT"."""
    from local_ai import desktop
    name = os.path.basename(desktop.APP_DIR)
    return name if "eko" in name.lower() else "Eko-DT"


def _start_tray(server: "_Server", port: int):
    """The notification-area icon and its menu (local_ai/tray.py). Eko-DT runs without it when it cannot be shown."""
    from local_ai import desktop
    from local_ai.bundle import program_path
    try:
        from local_ai.tray import Tray
    except Exception as exc:                              # (not Windows)
        print(f"background: no tray icon ({type(exc).__name__})")
        return None
    name, url = _app_name(), f"http://127.0.0.1:{port}/"
    holder = {}

    def do_open():
        import start_viewer
        start_viewer.open_browser(url)

    def do_restart():
        print("background: restarting the web server (tray menu)")
        server.restart()

    def do_quit():
        print("background: quit from the tray menu")
        with server.lock:                                 # (held until the process ends: the supervisor loop must not start the server again)
            server.stop()
            if holder.get("tray"):
                holder["tray"].close()
            sys.stdout.flush()
            os._exit(0)

    tray = Tray(name, f"{name} is running ({url})", icon_file=os.path.join(desktop.APP_DIR, "eko.ico"), program=program_path(),
                on_open=do_open, on_restart=do_restart, on_logs=lambda: os.startfile(desktop.LOG_DIR), on_quit=do_quit)
    holder["tray"] = tray
    if not tray.start():
        print(f"background: no tray icon ({tray.error or 'it did not appear in time'})")
        return None
    return tray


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
    _start_tray(server, port)
    before = _local_config()
    code = _prepare_ai()
    if code == EXIT_RESTART:
        desktop.message("Windows must restart to finish setting up the Eko-DT AI assistant. Eko-DT works in the meantime, without the assistant; "
                        "the setup continues the next time Eko-DT starts after the restart.")
    if _local_config() != before:
        print("background: the AI setup changed the settings; restarting the web server to use them")
        server.restart()
    crashes = []
    while True:                                           # always on: restart the server if it stops, unless it keeps failing
        proc = server.proc
        rc = proc.wait()
        with server.lock:                                 # (a restart on purpose holds the lock until the new server runs)
            if server.proc is not proc:
                continue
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
    desktop.hide_child_consoles()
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


# ── the installer's "Ask EKO AI assistant" component ──
# Progress of the setup steps on the installer's page: where each step starts (the model download fills its own range by percentage).
AI_STEPS = {"platform": (0, "Checking this PC..."),
            "runtime": (2, "Preparing Eko-DT's private Linux environment (WSL 2, Ubuntu, Docker). Windows may ask for administrator approval..."),
            "engine": (30, "Starting the container engine..."),
            "image": (34, "Downloading the AI engine (about 3 GB). This can take a while..."),
            "container": (62, "Starting the AI service..."),
            "model": (64, "Downloading the AI model (2.5 GB)..."),
            "verify": (96, "Checking the AI assistant..."),
            "config": (98, "Turning the AI assistant on...")}
MODEL_RANGE = (64, 95)
PACK_STEPS = {"runtime": (2, "Installing the AI from the offline pack (nothing is downloaded). Checking the pack and unpacking it takes several minutes..."),
              "image": (60, "The AI engine is already in the pack..."),
              "model": (66, "The AI model is already in the pack...")}


def ai_switch(argv: list) -> int:
    """`ai on` / `ai off`: the component ticked or not in Setup. Off sets chat.local_ai to "off" in config.local.json, so neither this nor a later start installs the AI;
    on sets it back to "auto" and records the approval (mark_ai_approved)."""
    from local_ai import desktop
    from local_ai import config_policy as cp
    import config_overlay as co
    on = bool(argv) and argv[0] == "on"
    local, _exists, problem = co.read_local(os.path.join(BACKEND_DIR, co.LOCAL_NAME))
    if problem:
        print(f"ai {argv[:1]}: {problem}")
        return 1
    cp.write_local(BACKEND_DIR, local or {}, {"chat": {"local_ai": "auto" if on else "off"}})
    desktop.mark_ai_approved(on)
    return 0


def ai_setup(argv: list) -> int:
    """`ai-setup --status FILE [--pack DIR]`: the local AI setup for the installer's page, writing its progress to FILE (percent, message, done, code). Same steps as at every start.
    --pack: the offline AI pack (local_ai/ai_pack.py) to install from instead of downloading; remembered, so the setup can continue from it after a Windows restart."""
    import threading
    from local_ai import ai_pack, constants as C, desktop
    from local_ai.logger import Reporter
    from local_ai.platform_detector import detect_here
    from local_ai.setup_manager import EXIT_FAILED, SetupManager
    status = argv[argv.index("--status") + 1] if "--status" in argv else os.path.join(desktop.LOG_DIR, "ai-setup.status")
    desktop.redirect_output("launcher.log")
    desktop.hide_child_consoles()
    os.chdir(BACKEND_DIR)
    shown = {"message": "Checking this PC...", "percent": 0}

    progress = (C.MSG_PREPARING, C.MSG_INSTALLING, C.MSG_DOWNLOADING, C.MSG_VERIFYING)

    def said(text: str) -> None:                           # the setup's own messages (failures, the restart notice): keep the latest for the page
        print(f"[Eko-DT] {text}")
        if text.startswith(C.MSG_FAILED) and shown.get("said") not in (None, *progress):
            return                                         # a failure is told as its reason, then "see the log": the page keeps the reason
        shown["said"] = text

    def model_pct(pct: int) -> None:
        lo, hi = MODEL_RANGE
        shown.update(percent=lo + (hi - lo) * pct // 100, message=f"Downloading the AI model (2.5 GB): {pct}%")

    env = dict(os.environ)
    data_dir = C.app_data_dir(env)
    steps = dict(AI_STEPS)
    pack = argv[argv.index("--pack") + 1] if "--pack" in argv and argv.index("--pack") + 1 < len(argv) else ""
    if pack:
        usable, why = ai_pack.load(pack)
        if usable is not None:
            ai_pack.remember(data_dir, pack)
            env["EKO_AI_PACK"] = pack
            steps.update(PACK_STEPS)
        else:
            print(f"ai-setup: the offline AI pack in {pack} is not used: {why}")
            ai_pack.forget(data_dir)
    manager = SetupManager(BACKEND_DIR, detect_here(), env=env, rep=Reporter(say=said), data_dir=data_dir, approve=desktop.approver(),
                           on_model_progress=model_pct)
    result = {}
    worker = threading.Thread(target=lambda: result.update(code=manager.run()), daemon=True)
    worker.start()
    step, beat = None, 0
    while worker.is_alive():
        if manager.step != step:
            step = manager.step
            if step in steps:
                pct, text = steps[step]
                shown.update(percent=max(shown["percent"], pct), message=text)
        beat += 1                                          # the heartbeat: the installer treats a status that stops changing as a setup that stopped
        desktop.write_status(status, done=0, code="", beat=beat, percent=shown["percent"], message=shown["message"])
        worker.join(0.5)
    code = result.get("code", EXIT_FAILED)
    final = "The AI assistant is ready." if code == 0 and manager.ready else shown.get("said") or ("The AI setup was skipped." if code == 0 else "The AI setup did not finish.")
    for _ in range(3):                                    # the final status must arrive
        if desktop.write_status(status, done=1, code=code, beat=beat + 1, percent=100 if code == 0 else shown["percent"], message=final):
            break
    print(f"ai-setup: finished with {code}: {final}")
    return code


def stop() -> int:
    from local_ai import desktop
    desktop.redirect_output("launcher.log")
    desktop.hide_child_consoles()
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
    if cmd == "ai":
        return ai_switch(argv[1:])
    if cmd == "ai-setup":
        return ai_setup(argv[1:])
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
