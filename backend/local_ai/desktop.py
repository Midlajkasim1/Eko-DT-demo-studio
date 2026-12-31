"""Windows desktop plumbing for the installed, always-on backend (eko_backend.py `background` / `open` / `stop` / `restart`): no terminal window, so questions become
message boxes, output goes to rotating log files in the install folder, console child programs (wsl.exe, powershell.exe) get no window, one background copy per install,
and a port per install that is remembered. Standard library and ctypes only.

The install folder (APP_DIR) is the parent of backend/. It holds logs\\launcher.log (the background program and the AI setup), logs\\backend.log (the web server) and
eko-dt-port.txt (this install's port, so a bookmark keeps working)."""
import datetime
import errno
import hashlib
import io
import json
import os
import socket
import subprocess
import threading
import time
import urllib.request

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
APP_DIR = os.path.dirname(BACKEND_DIR)
LOG_DIR = os.path.join(APP_DIR, "logs")
PORT_FILE = os.path.join(APP_DIR, "eko-dt-port.txt")
FIRST_PORT, LAST_PORT = 8000, 8099
CREATE_NO_WINDOW, DETACHED_PROCESS, CREATE_NEW_CONSOLE, CREATE_NEW_PROCESS_GROUP = 0x08000000, 0x8, 0x10, 0x200


def instance_id() -> str:
    """Identifies THIS install (its backend folder); the server reports it at /__eko/instance so the launcher knows the port answers with its own backend."""
    return hashlib.sha1(os.path.normcase(os.path.abspath(BACKEND_DIR)).encode("utf-8")).hexdigest()[:16]


# ── output to rotating log files ──
class RotatingLog(io.TextIOBase):
    """A text stream for sys.stdout/sys.stderr: each line timestamped, the file rotated at max_bytes into .1 … .<backups> so logs never fill the disk."""

    def __init__(self, path: str, max_bytes: int = 10 * 1024 * 1024, backups: int = 5):
        super().__init__()
        self.path, self.max_bytes, self.backups = path, max_bytes, backups
        self.lock = threading.Lock()
        self.line_start = True
        os.makedirs(os.path.dirname(path), exist_ok=True)
        self.f = open(path, "a", encoding="utf-8", errors="replace")

    def _rotate(self) -> None:
        self.f.close()
        for i in range(self.backups - 1, 0, -1):
            src = f"{self.path}.{i}"
            if os.path.exists(src):
                os.replace(src, f"{self.path}.{i + 1}")
        os.replace(self.path, f"{self.path}.1")
        self.f = open(self.path, "a", encoding="utf-8", errors="replace")

    def write(self, s: str) -> int:
        if not s:
            return 0
        with self.lock:
            try:
                if self.f.tell() > self.max_bytes:
                    self._rotate()
                out = []
                for part in s.splitlines(keepends=True):
                    if self.line_start:
                        out.append(datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S "))
                    out.append(part)
                    self.line_start = part.endswith("\n")
                self.f.write("".join(out))
                self.f.flush()
            except (OSError, ValueError):
                pass
        return len(s)

    def flush(self) -> None:
        with self.lock:
            try:
                self.f.flush()
            except (OSError, ValueError):
                pass

    def isatty(self) -> bool:
        return False

    @property
    def encoding(self):
        return "utf-8"


def redirect_output(name: str) -> str:
    """Sends print() and errors to logs\\<name> (there is no console to show them)."""
    import sys
    path = os.path.join(LOG_DIR, name)
    sys.stdout = sys.stderr = RotatingLog(path)
    return path


_patched = False


def hide_child_consoles() -> None:
    """Windowless mode for every program we start. Without a console of our own, each console program (wsl.exe, powershell.exe, netstat) would open a window of its
    own: give them none. And a program started by Setup or a shortcut may have NO usable standard input/output: a child that inherits those fails at start
    ("[WinError 6] The handle is invalid"), so a child gets an empty one unless the caller chose (a pipe for captured output, a file)."""
    global _patched
    if os.name != "nt" or _patched:
        return
    _patched = True
    original = subprocess.Popen.__init__

    def init(self, *args, **kwargs):
        flags = kwargs.get("creationflags", 0) or 0
        if not flags & (CREATE_NEW_CONSOLE | DETACHED_PROCESS):
            kwargs["creationflags"] = flags | CREATE_NO_WINDOW
        for stream in ("stdin", "stdout", "stderr"):
            if kwargs.get(stream) is None:
                kwargs[stream] = subprocess.DEVNULL
        original(self, *args, **kwargs)

    subprocess.Popen.__init__ = init


# ── message boxes instead of terminal prompts ──
MB_YESNO, MB_ICONERROR, MB_ICONQUESTION, MB_ICONINFO, MB_TOPMOST, MB_SETFOREGROUND, IDYES = 0x4, 0x10, 0x20, 0x40, 0x40000, 0x10000, 6


def message(text: str, title: str = "Eko-DT", icon: int = MB_ICONINFO) -> None:
    try:
        import ctypes
        ctypes.windll.user32.MessageBoxW(None, text, title, icon | MB_TOPMOST | MB_SETFOREGROUND)
    except (OSError, AttributeError):
        print(f"{title}: {text}")


def ask(prompt: str) -> bool:
    """A Yes/No question (the local AI setup's approval questions)."""
    try:
        import ctypes
        return ctypes.windll.user32.MessageBoxW(None, prompt, "Eko-DT", MB_YESNO | MB_ICONQUESTION | MB_TOPMOST | MB_SETFOREGROUND) == IDYES
    except (OSError, AttributeError):
        return False


# ── one background copy per install ──
_mutex = None


def _mutex_name() -> str:
    return "Local\\EkoDT-" + instance_id()


def claim_single_instance() -> bool:
    """True if this process is now THE background copy for this install; False if another one already runs. Held until the process ends."""
    global _mutex
    import ctypes
    kernel32 = ctypes.windll.kernel32
    handle = kernel32.CreateMutexW(None, False, _mutex_name())
    if not handle:
        return False
    if kernel32.GetLastError() == 183:      # ERROR_ALREADY_EXISTS
        kernel32.CloseHandle(handle)
        return False
    _mutex = handle
    return True


def background_running() -> bool:
    import ctypes
    kernel32 = ctypes.windll.kernel32
    handle = kernel32.OpenMutexW(0x00100000, False, _mutex_name())     # SYNCHRONIZE
    if handle:
        kernel32.CloseHandle(handle)
        return True
    return False


# ── this install's port ──
def saved_port():
    try:
        with open(PORT_FILE, encoding="utf-8") as f:
            port = int(f.read().strip())
        return port if FIRST_PORT <= port <= LAST_PORT else None
    except (OSError, ValueError):
        return None


def listeners(port: int) -> list:
    """[(address, process id)] of the programs that listen on this port, from Windows' own list. Empty on other systems."""
    found: list = []
    if os.name != "nt":
        return found
    import ctypes
    ask = ctypes.windll.iphlpapi.GetExtendedTcpTable
    # MIB_TCPROW_OWNER_PID, MIB_TCP6ROW_OWNER_PID: the length of a row and of its address, then where the address, the port and the process id start
    for family, row, length, address, number, pid in ((socket.AF_INET, 24, 4, 4, 8, 20), (socket.AF_INET6, 56, 16, 0, 20, 52)):
        size, table = ctypes.c_ulong(0), None
        while (answer := ask(table, ctypes.byref(size), False, int(family), 3, 0)) == 122:     # 3: listening programs only; 122: the list needs `size` bytes
            table = ctypes.create_string_buffer(size.value)
        if answer or table is None:
            continue
        rows = table.raw
        for at in range(4, 4 + row * int.from_bytes(rows[:4], "little"), row):
            if int.from_bytes(rows[at + number:at + number + 2], "big") == port:
                found.append((socket.inet_ntop(family, rows[at + address:at + address + length]), int.from_bytes(rows[at + pid:at + pid + 4], "little")))
    return found


def port_free(port: int) -> bool:
    """Whether no program uses this port, on any address of this computer. Trying to take it is not enough on Windows: it gives 0.0.0.0 to a second program while another one
    listens on 127.0.0.1 only, or on IPv4 and IPv6 together as most web servers do, and each of the two then gets some of the visitors."""
    if listeners(port):
        return False
    for family, host in ((socket.AF_INET, "0.0.0.0"), (socket.AF_INET, "127.0.0.1"), (socket.AF_INET6, "::"), (socket.AF_INET6, "::1")):
        try:
            with socket.socket(family, socket.SOCK_STREAM) as s:
                if os.name != "nt":
                    s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)     # as the server does there: connections of a copy that just stopped do not count
                s.bind((host, port))
        except OSError as exc:
            if host == "0.0.0.0" or exc.errno in (errno.EADDRINUSE, errno.EACCES):
                return False                            # (any other error: this computer has no IPv6)
    return True


_direct = urllib.request.build_opener(urllib.request.ProxyHandler({}))      # this PC itself, never through a company proxy


def answers_as_us(port: int, timeout: float = 1.5) -> bool:
    try:
        with _direct.open(f"http://127.0.0.1:{port}/__eko/instance", timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8")).get("instance") == instance_id()
    except (OSError, ValueError, AttributeError):
        return False


def choose_port(wanted: int = 0) -> int:
    """`wanted` (EKO_DT_PORT, start_viewer.py) if it is free, else this install's remembered port if it is free, else the first free one from 8000 (remembered from then on).
    Never stops another program to take a port."""
    if wanted and port_free(wanted):
        return wanted
    preferred = saved_port()
    candidates = ([preferred] if preferred else []) + [p for p in range(FIRST_PORT, LAST_PORT + 1) if p != preferred]
    for port in candidates:
        if port_free(port):
            if port != preferred:
                try:
                    with open(PORT_FILE, "w", encoding="utf-8") as f:
                        f.write(str(port))
                except OSError as exc:
                    print(f"the port could not be remembered in {PORT_FILE}: {type(exc).__name__}")
            return port
    raise OSError(f"No free port between {FIRST_PORT} and {LAST_PORT}.")


# ── this program's other running copies ──
def program_processes() -> list:
    """[(pid, command line)] of every running copy of this program except this process (Win32_Process: the command line says which sub-command each runs)."""
    from .bundle import program_path
    exe = program_path().replace("'", "''")
    script = ("Get-CimInstance Win32_Process | Where-Object { $_.ExecutablePath -eq '" + exe + "' } | "
              "ForEach-Object { [pscustomobject]@{ pid = $_.ProcessId; cmd = $_.CommandLine } } | ConvertTo-Json -Compress")
    try:
        out = subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", script], capture_output=True, text=True, timeout=60,
                             creationflags=CREATE_NO_WINDOW).stdout.strip()
        rows = json.loads(out) if out else []
    except (OSError, ValueError, subprocess.SubprocessError):
        return []
    rows = rows if isinstance(rows, list) else [rows]
    return [(int(r["pid"]), str(r.get("cmd") or "")) for r in rows if int(r["pid"]) != os.getpid()]


def sub_command(cmd: str) -> str:
    """The sub-command in a command line: the first argument after the program (no argument = `run`)."""
    cmd = cmd.strip()
    at = cmd.lower().find(".exe")                   # the program path may hold spaces and may or may not be quoted: the arguments start after ".exe"
    rest = cmd[at + 4:].lstrip('"') if at >= 0 else ""
    args = rest.split()
    return args[0].lower() if args else "run"


def close_tray(pid: int) -> bool:
    """Asks a background copy's tray icon (local_ai/tray.py, window class EkoDTTray<pid>) to remove itself. True when there was one."""
    try:
        import ctypes
        from ctypes import wintypes
        u = ctypes.WinDLL("user32")
        u.FindWindowW.argtypes, u.FindWindowW.restype = [wintypes.LPCWSTR, wintypes.LPCWSTR], wintypes.HWND
        u.PostMessageW.argtypes = [wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM]
        hwnd = u.FindWindowW(f"EkoDTTray{pid}", None)
        return bool(hwnd) and bool(u.PostMessageW(hwnd, 0x0010, 0, 0))      # WM_CLOSE
    except (OSError, AttributeError):
        return False


def stop_backend() -> int:
    """Stops this install's background copy and its web server (not a waiting `open`, not this process). Returns how many were stopped."""
    stopped = 0
    for _ in range(5):                                   # the background copy restarts its server if the server alone dies: repeat until none is left
        found = [(pid, sub_command(cmd)) for pid, cmd in program_processes()]
        targets = [pid for pid, sub in found if sub in ("background", "serve", "run", "viewer")]
        if not targets:
            break
        closing = [pid for pid, sub in found if sub == "background" and close_tray(pid)]
        if closing:
            time.sleep(0.5)                              # (its icon goes away now, not when the mouse next passes over it)
        for pid in targets:
            subprocess.run(["taskkill", "/F", "/T", "/PID", str(pid)], capture_output=True, creationflags=CREATE_NO_WINDOW)
            stopped += 1
    return stopped


# ── the AI component chosen in the installer ──
def _approval_file() -> str:
    from . import constants as C
    return os.path.join(C.app_data_dir(), "ai-approved-by-installer")


def mark_ai_approved(on: bool) -> None:
    """Ticking "Ask EKO AI assistant" in Setup is the approval the setup's questions ask for (WSL 2, the private Linux environment): remember it for this Windows user,
    so the background copy finishing the setup after a restart does not ask again. Unticking it removes the approval."""
    path = _approval_file()
    if on:
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8") as f:
            f.write(datetime.datetime.now().isoformat(timespec="seconds"))
    else:
        try:
            os.remove(path)
        except OSError:
            pass


def ai_approved() -> bool:
    return os.path.isfile(_approval_file())


def approver():
    """The setup's approval questions: answered yes when the installer's AI component was ticked, else a message box."""
    return (lambda prompt: True) if ai_approved() else ask


def write_status(path: str, **fields) -> bool:
    """The installer's AI page reads this: plain key=value lines (simple to read from Inno Setup's Pascal), replaced atomically. The installer reads it twice a second,
    and Windows refuses to replace a file while it is open: retry briefly, and never let a status update stop the setup (the next one, half a second later, catches up).
    Returns whether it was written."""
    import time
    text = "".join(f"{k}={str(v).replace(chr(10), ' ').replace(chr(13), ' ')}\n" for k, v in fields.items())
    tmp = path + ".tmp"
    for _ in range(20):
        try:
            with open(tmp, "w", encoding="utf-8") as f:
                f.write(text)
            os.replace(tmp, path)
            return True
        except OSError:
            time.sleep(0.05)
    return False
