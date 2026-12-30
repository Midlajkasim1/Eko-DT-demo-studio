from __future__ import annotations

import os
import subprocess
import sys
import time
import webbrowser

from local_ai import desktop
from local_ai.bundle import bundled, self_command

WANTED_PORT = int(os.environ.get("EKO_DT_PORT") or 0)     # EKO_DT_PORT: start on this port (if it is free), e.g. for a test beside a running copy
HERE = os.path.dirname(os.path.abspath(__file__))


def _pid_answering_windows(port: int) -> int:
    """The process behind http://127.0.0.1:<port>: the one listening on exactly that address, else the one on all addresses. 0 when it is not found."""
    try:
        out = subprocess.check_output(["netstat", "-ano", "-p", "TCP"], text=True, errors="replace", stderr=subprocess.DEVNULL)
    except (OSError, subprocess.CalledProcessError):
        return 0
    listening: dict[str, int] = {}
    for line in out.splitlines():
        parts = line.split()
        if len(parts) >= 5 and parts[2] == "0.0.0.0:0" and parts[-1].isdigit():     # (the word LISTENING is translated on other Windows languages)
            listening[parts[1]] = int(parts[-1])
    return listening.get(f"127.0.0.1:{port}") or listening.get(f"0.0.0.0:{port}") or 0


def stop_earlier_copy(port: int) -> None:
    """Stops the server that was started from this same folder earlier and still runs on this port. Any other program there, another Eko-DT too, is left alone."""
    if desktop.port_free(port) or not desktop.answers_as_us(port):
        return
    print("Stopping the copy of Eko-DT that was started from this folder earlier...")
    if os.name == "nt":
        pid = _pid_answering_windows(port)
        if pid:
            subprocess.run(["taskkill", "/F", "/PID", str(pid), "/T"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    else:
        try:
            subprocess.run(["fuser", "-k", f"{port}/tcp"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        except OSError:
            pass                                          # (no fuser: this copy takes the next free port)
    for _ in range(25):
        if desktop.port_free(port):
            return
        time.sleep(0.2)


def _default_browser_progid() -> str:
    """The ProgId Windows opens http:// links with for this user ("ChromeHTML", "MSEdgeHTM", "IE.HTTP", "FirefoxURL-..."), or "" when none is set."""
    try:
        import winreg
        key = r"Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http\UserChoice"
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, key) as k:
            return str(winreg.QueryValueEx(k, "ProgId")[0] or "")
    except OSError:
        return ""


def _modern_browsers() -> list[str]:
    """Installed Edge, Chrome and Firefox executables, in that order. Edge comes with every supported Windows 10/11."""
    roots = [os.environ.get(v, "") for v in ("ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA")]
    rels = [r"Microsoft\Edge\Application\msedge.exe", r"Google\Chrome\Application\chrome.exe", r"Mozilla Firefox\firefox.exe"]
    found: list[str] = []
    for rel in rels:
        for root in roots:
            exe = os.path.join(root, rel) if root else ""
            if exe and os.path.isfile(exe) and exe not in found:
                found.append(exe)
                break
    return found


def _launch(exe: str, url: str) -> bool:
    try:
        subprocess.Popen([exe, url], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                         creationflags=getattr(subprocess, "DETACHED_PROCESS", 0) | getattr(subprocess, "CREATE_NEW_PROCESS_GROUP", 0))
        return True
    except OSError:
        return False


def open_browser(url: str) -> None:
    """Open the viewer in a browser that can run it. The default browser is used unless it is Internet Explorer (which cannot run the 3D viewer) or none is set;
    then, or if Windows refuses to open the default (webbrowser.open fails silently), Edge, Chrome or Firefox is started directly. If nothing works, say so."""
    if os.name == "nt":
        progid = _default_browser_progid()
        if progid and not progid.upper().startswith("IE.") and webbrowser.open(url):
            return
        for exe in _modern_browsers():
            if _launch(exe, url):
                return
        if not progid.upper().startswith("IE.") and webbrowser.open(url):
            return
    elif webbrowser.open(url):
        return
    print("Could not open a browser automatically. Open %s in Microsoft Edge or Google Chrome." % url)


def wait_ready(port: int, proc: subprocess.Popen, timeout: float = 45) -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline and proc.poll() is None:
        if desktop.answers_as_us(port):
            return True
        time.sleep(0.3)
    return False


def prepare_local_ai() -> None:
    """The automatic local AI setup (local_ai.cli: Docker Engine in a private WSL distro / Colima / Ubuntu, then Ollama in Docker with qwen3:4b-instruct) in a development checkout. An
    export or installed Eko-DT has a launcher that has already run it (Start_Viewer_Windows.bat beside backend/, or EKO_SKIP_LOCAL_AI=1 set by the launcher's own `local_ai.cli run`), so it is not repeated there. A failure is only a warning: Eko-DT then answers with rules only."""
    if os.path.isfile(os.path.join(os.path.dirname(HERE), "Start_Viewer_Windows.bat")) or os.environ.get("EKO_SKIP_LOCAL_AI") == "1" or bundled():
        return
    try:
        done = subprocess.run([sys.executable, "-m", "local_ai.cli", "setup"], cwd=HERE)
    except OSError as exc:
        print("WARNING: the local AI step could not be run (%s). Eko-DT will answer with rules only." % type(exc).__name__)
        return
    if done.returncode != 0:
        print("WARNING: the local AI assistant is not ready. Eko-DT will answer with rules only; start it again to retry. Details are above and in %LOCALAPPDATA%\\EKO-DT\\logs.")


def server_app() -> str:
    if not os.path.isfile(os.path.join(HERE, "projects.json")):
        return "main:app"
    # A one-project ZIP extracted over an export of several leaves projects.json behind; its file list tells
    try:
        with open(os.path.join(os.path.dirname(HERE), "SHA256SUMS.txt"), encoding="utf-8") as listed:
            several = any(line.split(maxsplit=1)[-1].strip() == "backend/projects.json" for line in listed)
    except OSError:
        several = True
    return "project_hub:app" if several else "main:app"


def main() -> int:
    os.chdir(HERE)
    if bundled() and desktop.background_running():        # the installed app's always-on copy: a second server would only fight it for the port
        address = "http://127.0.0.1:%s/" % (desktop.saved_port() or desktop.FIRST_PORT)
        print("Eko-DT is already running in the background: %s\nTo run it in this window instead, stop that copy first: backend\\eko-backend.exe stop" % address)
        open_browser(address)
        return 0
    has_viewer = bundled() or os.path.isfile(os.path.join(HERE, "static", "viewer.html"))     # not in a development checkout: its pages come from the Studio
    prepare_local_ai()
    usual = WANTED_PORT or desktop.saved_port() or desktop.FIRST_PORT
    for port in dict.fromkeys((usual, desktop.saved_port() or usual, desktop.FIRST_PORT)):
        stop_earlier_copy(port)
    port = desktop.choose_port(WANTED_PORT)
    if port != usual:
        print("Port %s is used by another program on this computer, so Eko-DT uses port %s." % (usual, port))
    print("%s  http://127.0.0.1:%s/" % ("EKO viewer" if has_viewer else "The Studio's backend", port))
    args = ["--host", "0.0.0.0", "--port", str(port)]
    # The bundled eko-backend.exe has no python.exe to run uvicorn with: it serves through its own `serve` sub-command (eko_backend.py).
    command = self_command("serve", *args) if bundled() else [sys.executable, "-m", "uvicorn", server_app(), *args]
    proc = subprocess.Popen(command, cwd=HERE)
    try:
        if not wait_ready(port, proc):
            print("Server did not start. Check the messages above.")
            proc.terminate()
            return 1
        if has_viewer:
            open_browser("http://127.0.0.1:%s/" % port)
            print("Sign in when the page opens. Press Ctrl+C to stop.")
        else:
            print("The Studio's backend is running. Leave this window open and use the Studio (npm run dev). Press Ctrl+C to stop.")
        return proc.wait()
    except KeyboardInterrupt:
        print("\nStopping.")
        proc.terminate()
        try:
            proc.wait(timeout=8)
        except subprocess.TimeoutExpired:
            proc.kill()
        return 0


if __name__ == "__main__":
    raise SystemExit(main())
