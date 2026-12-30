from __future__ import annotations

import os
import socket
import subprocess
import sys
import time
import webbrowser

from local_ai.bundle import bundled, self_command

PORT = int(os.environ.get("EKO_DT_PORT") or 8000)     # EKO_DT_PORT: another port, e.g. for a second installed project or a test beside a running copy
HOST = "127.0.0.1"
HERE = os.path.dirname(os.path.abspath(__file__))


def _listening(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(0.4)
        return sock.connect_ex((HOST, port)) == 0


def _pids_on_port_windows(port: int) -> list[int]:
    try:
        out = subprocess.check_output(["netstat", "-ano"], text=True, stderr=subprocess.DEVNULL)
    except (OSError, subprocess.CalledProcessError):
        return []
    pids: set[int] = set()
    needle = f":{port}"
    for line in out.splitlines():
        if needle not in line or "LISTENING" not in line.upper():
            continue
        parts = line.split()
        if parts and parts[-1].isdigit():
            pid = int(parts[-1])
            if pid not in (0, 4):
                pids.add(pid)
    return list(pids)


def free_port(port: int) -> None:
    if not _listening(port):
        return
    if os.name == "nt":
        for pid in _pids_on_port_windows(port):
            subprocess.run(
                ["taskkill", "/F", "/PID", str(pid), "/T"],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
    else:
        subprocess.run(
            ["fuser", "-k", f"{port}/tcp"],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    for _ in range(25):
        if not _listening(port):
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


def wait_ready(port: int, timeout: float = 45) -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline:
        if _listening(port):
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
    prepare_local_ai()
    print("EKO viewer  http://127.0.0.1:%s/" % PORT)
    print("Stopping any previous instance on this port...")
    free_port(PORT)
    args = ["--host", "0.0.0.0", "--port", str(PORT)]
    # The bundled eko-backend.exe has no python.exe to run uvicorn with: it serves through its own `serve` sub-command (eko_backend.py).
    command = self_command("serve", *args) if bundled() else [sys.executable, "-m", "uvicorn", server_app(), *args]
    proc = subprocess.Popen(command, cwd=HERE)
    try:
        if not wait_ready(PORT):
            print("Server did not start. Check the messages above.")
            proc.terminate()
            return 1
        open_browser("http://127.0.0.1:%s/" % PORT)
        print("Sign in when the page opens. Press Ctrl+C to stop.")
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
