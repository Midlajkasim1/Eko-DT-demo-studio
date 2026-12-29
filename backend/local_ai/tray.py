"""The notification-area (tray) icon of the installed, always-on backend (eko_backend.py `background`): it shows that Eko-DT is running and gives a menu:

    Open <name>          (also a double-click on the icon; a right-click shows the menu) open the viewer in the browser
    Restart <name>       restart the web server
    Open the logs folder
    Quit <name>          stop the web server and the background copy (the desktop shortcut starts it again)

Windows only, standard library and ctypes only (no extra package to bundle). It runs its own window and message loop in a thread of its own; every action is a callback given
by the background copy, run on another short-lived thread so the menu never hangs. If the icon cannot be made (no desktop, for example a service), Eko-DT runs without it.
"""
import ctypes
import os
import threading
from ctypes import wintypes
from typing import Callable, Optional

WM_DESTROY, WM_CLOSE, WM_COMMAND, WM_NULL, WM_APP = 0x0002, 0x0010, 0x0111, 0x0000, 0x8000
WM_LBUTTONDBLCLK, WM_RBUTTONUP, WM_CONTEXTMENU = 0x0203, 0x0205, 0x007B
CALLBACK = WM_APP + 1
NIM_ADD, NIM_MODIFY, NIM_DELETE = 0, 1, 2
NIF_MESSAGE, NIF_ICON, NIF_TIP = 0x1, 0x2, 0x4
MF_STRING, MF_SEPARATOR = 0x0, 0x800
TPM_RIGHTBUTTON, TPM_NONOTIFY, TPM_RETURNCMD = 0x2, 0x80, 0x100
IMAGE_ICON, LR_LOADFROMFILE, LR_DEFAULTSIZE = 1, 0x10, 0x40
IDI_APPLICATION = 32512
ID_OPEN, ID_RESTART, ID_LOGS, ID_QUIT = 1, 2, 3, 4
CLASS_PREFIX = "EkoDTTray"                           # + the process id: desktop.stop_backend finds the window by it and closes it, so no dead icon is left

LRESULT = ctypes.c_ssize_t
WNDPROC = ctypes.WINFUNCTYPE(LRESULT, wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM)


class WNDCLASSW(ctypes.Structure):
    _fields_ = [("style", wintypes.UINT), ("lpfnWndProc", WNDPROC), ("cbClsExtra", ctypes.c_int), ("cbWndExtra", ctypes.c_int), ("hInstance", wintypes.HINSTANCE),
                ("hIcon", wintypes.HICON), ("hCursor", wintypes.HANDLE), ("hbrBackground", wintypes.HBRUSH), ("lpszMenuName", wintypes.LPCWSTR),
                ("lpszClassName", wintypes.LPCWSTR)]


class NOTIFYICONDATAW(ctypes.Structure):
    _fields_ = [("cbSize", wintypes.DWORD), ("hWnd", wintypes.HWND), ("uID", wintypes.UINT), ("uFlags", wintypes.UINT), ("uCallbackMessage", wintypes.UINT),
                ("hIcon", wintypes.HICON), ("szTip", wintypes.WCHAR * 128), ("dwState", wintypes.DWORD), ("dwStateMask", wintypes.DWORD),
                ("szInfo", wintypes.WCHAR * 256), ("uVersion", wintypes.UINT), ("szInfoTitle", wintypes.WCHAR * 64), ("dwInfoFlags", wintypes.DWORD),
                ("guidItem", ctypes.c_byte * 16), ("hBalloonIcon", wintypes.HICON)]


def _api():
    """user32/shell32/kernel32 with their argument types declared (without them, 64-bit handles and LPARAMs are cut to 32 bits)."""
    u, s, k = ctypes.WinDLL("user32", use_last_error=True), ctypes.WinDLL("shell32", use_last_error=True), ctypes.WinDLL("kernel32", use_last_error=True)
    H, U, W, L = wintypes.HWND, wintypes.UINT, wintypes.WPARAM, wintypes.LPARAM
    sig = [
        (u.DefWindowProcW, [H, U, W, L], LRESULT), (u.RegisterClassW, [ctypes.POINTER(WNDCLASSW)], wintypes.ATOM),
        (u.CreateWindowExW, [wintypes.DWORD, wintypes.LPCWSTR, wintypes.LPCWSTR, wintypes.DWORD, ctypes.c_int, ctypes.c_int, ctypes.c_int, ctypes.c_int, H,
                             wintypes.HMENU, wintypes.HINSTANCE, wintypes.LPVOID], H),
        (u.DestroyWindow, [H], wintypes.BOOL), (u.PostMessageW, [H, U, W, L], wintypes.BOOL), (u.PostQuitMessage, [ctypes.c_int], None),
        (u.GetMessageW, [ctypes.POINTER(wintypes.MSG), H, U, U], wintypes.BOOL), (u.TranslateMessage, [ctypes.POINTER(wintypes.MSG)], wintypes.BOOL),
        (u.DispatchMessageW, [ctypes.POINTER(wintypes.MSG)], LRESULT), (u.RegisterWindowMessageW, [wintypes.LPCWSTR], U),
        (u.CreatePopupMenu, [], wintypes.HMENU), (u.AppendMenuW, [wintypes.HMENU, U, ctypes.c_size_t, wintypes.LPCWSTR], wintypes.BOOL),
        (u.SetMenuDefaultItem, [wintypes.HMENU, U, U], wintypes.BOOL), (u.DestroyMenu, [wintypes.HMENU], wintypes.BOOL),
        (u.TrackPopupMenu, [wintypes.HMENU, U, ctypes.c_int, ctypes.c_int, ctypes.c_int, H, wintypes.LPVOID], wintypes.BOOL),
        (u.GetCursorPos, [ctypes.POINTER(wintypes.POINT)], wintypes.BOOL), (u.SetForegroundWindow, [H], wintypes.BOOL),
        (u.LoadImageW, [wintypes.HINSTANCE, wintypes.LPCWSTR, U, ctypes.c_int, ctypes.c_int, U], wintypes.HANDLE),
        (u.LoadIconW, [wintypes.HINSTANCE, wintypes.LPVOID], wintypes.HICON),
        (s.Shell_NotifyIconW, [wintypes.DWORD, ctypes.POINTER(NOTIFYICONDATAW)], wintypes.BOOL),
        (s.ExtractIconW, [wintypes.HINSTANCE, wintypes.LPCWSTR, U], wintypes.HICON),
        (k.GetModuleHandleW, [wintypes.LPCWSTR], wintypes.HMODULE),
    ]
    for fn, args, res in sig:
        fn.argtypes, fn.restype = args, res
    return u, s, k


class Tray:
    def __init__(self, name: str, tip: str, icon_file: str = "", program: str = "", on_open: Callable[[], None] = lambda: None,
                 on_restart: Callable[[], None] = lambda: None, on_logs: Callable[[], None] = lambda: None, on_quit: Callable[[], None] = lambda: None):
        self.name, self.tip, self.icon_file, self.program = name, tip, icon_file, program
        self.actions = {ID_OPEN: on_open, ID_RESTART: on_restart, ID_LOGS: on_logs, ID_QUIT: on_quit}
        self.hwnd = None
        self.icon = None
        self.ready = threading.Event()
        self.error: Optional[str] = None
        self._proc = WNDPROC(self._wndproc)                 # kept: a callback that is garbage-collected crashes the process
        self._taskbar_created = 0

    # ── public ──
    def start(self, wait: float = 5.0) -> bool:
        """Shows the icon (on a thread of its own). False, with .error, when it could not be made."""
        threading.Thread(target=self._run, name="eko-tray", daemon=True).start()
        self.ready.wait(wait)
        return self.hwnd is not None and self.error is None

    def close(self) -> None:
        """Removes the icon now (so no dead icon stays in the notification area) and ends the tray thread."""
        if self.hwnd:
            self._notify(NIM_DELETE)
            self.u.PostMessageW(self.hwnd, WM_CLOSE, 0, 0)

    def set_tip(self, tip: str) -> None:
        self.tip = tip
        if self.hwnd:
            self._notify(NIM_MODIFY)

    # ── the window and its icon ──
    def _data(self) -> NOTIFYICONDATAW:
        d = NOTIFYICONDATAW()
        d.cbSize = ctypes.sizeof(NOTIFYICONDATAW)
        d.hWnd, d.uID, d.uFlags, d.uCallbackMessage, d.hIcon = self.hwnd, 1, NIF_MESSAGE | NIF_ICON | NIF_TIP, CALLBACK, self.icon
        d.szTip = self.tip[:127]
        return d

    def _notify(self, what: int) -> bool:
        d = self._data()
        return bool(self.s.Shell_NotifyIconW(what, ctypes.byref(d)))

    def _load_icon(self):
        if self.icon_file and os.path.isfile(self.icon_file):
            icon = self.u.LoadImageW(None, self.icon_file, IMAGE_ICON, 0, 0, LR_LOADFROMFILE | LR_DEFAULTSIZE)
            if icon:
                return icon
        if self.program and os.path.isfile(self.program):         # the program's own icon (the EKO logo is built into eko-backend.exe)
            icon = self.s.ExtractIconW(self.k.GetModuleHandleW(None), self.program, 0)
            if icon and icon != 1:
                return icon
        return self.u.LoadIconW(None, ctypes.c_void_p(IDI_APPLICATION))

    def _run(self) -> None:
        try:
            self.u, self.s, self.k = _api()
            hinst = self.k.GetModuleHandleW(None)
            cls = WNDCLASSW()
            cls.lpfnWndProc, cls.hInstance, cls.lpszClassName = self._proc, hinst, f"{CLASS_PREFIX}{os.getpid()}"
            if not self.u.RegisterClassW(ctypes.byref(cls)):
                raise OSError(f"RegisterClassW failed ({ctypes.get_last_error()})")
            # a hidden top-level window (not a message-only one: those do not hear "TaskbarCreated", sent when Explorer restarts)
            self.hwnd = self.u.CreateWindowExW(0, cls.lpszClassName, self.name, 0, 0, 0, 0, 0, None, None, hinst, None)
            if not self.hwnd:
                raise OSError(f"CreateWindowExW failed ({ctypes.get_last_error()})")
            self._taskbar_created = self.u.RegisterWindowMessageW("TaskbarCreated")
            self.icon = self._load_icon()
            if not self._notify(NIM_ADD):
                raise OSError(f"Shell_NotifyIconW failed ({ctypes.get_last_error()})")
        except Exception as exc:
            self.error = f"{type(exc).__name__}: {exc}"
            self.hwnd = None
            self.ready.set()
            return
        self.ready.set()
        msg = wintypes.MSG()
        while self.u.GetMessageW(ctypes.byref(msg), None, 0, 0) > 0:
            self.u.TranslateMessage(ctypes.byref(msg))
            self.u.DispatchMessageW(ctypes.byref(msg))

    def _wndproc(self, hwnd, msg, wparam, lparam):
        try:
            if msg == CALLBACK:
                event = lparam & 0xFFFF
                if event == WM_LBUTTONDBLCLK:
                    self._do(ID_OPEN)
                elif event in (WM_RBUTTONUP, WM_CONTEXTMENU):
                    self._menu(hwnd)
                return 0
            if msg == self._taskbar_created and self._taskbar_created:   # Explorer restarted: the icon must be added again
                self._notify(NIM_ADD)
                return 0
            if msg == WM_CLOSE:                             # (also sent by `eko-backend.exe stop` before it ends this process)
                self._notify(NIM_DELETE)
                self.u.DestroyWindow(hwnd)
                return 0
            if msg == WM_DESTROY:
                self.u.PostQuitMessage(0)
                return 0
        except Exception as exc:                            # never let an exception cross back into Windows
            print(f"tray: {type(exc).__name__}: {exc}")
            return 0
        return self.u.DefWindowProcW(hwnd, msg, wparam, lparam)

    def _menu(self, hwnd) -> None:
        menu = self.u.CreatePopupMenu()
        for item, text in ((ID_OPEN, f"Open {self.name}"), (ID_RESTART, f"Restart {self.name}"), (ID_LOGS, "Open the logs folder"), (0, ""), (ID_QUIT, f"Quit {self.name}")):
            self.u.AppendMenuW(menu, MF_SEPARATOR if item == 0 else MF_STRING, item, None if item == 0 else text)
        self.u.SetMenuDefaultItem(menu, ID_OPEN, 0)
        pt = wintypes.POINT()
        self.u.GetCursorPos(ctypes.byref(pt))
        self.u.SetForegroundWindow(hwnd)                    # so the menu closes when the user clicks elsewhere
        chosen = self.u.TrackPopupMenu(menu, TPM_RIGHTBUTTON | TPM_NONOTIFY | TPM_RETURNCMD, pt.x, pt.y, 0, hwnd, None)
        self.u.PostMessageW(hwnd, WM_NULL, 0, 0)
        self.u.DestroyMenu(menu)
        if chosen:
            self._do(chosen)

    def _do(self, item: int) -> None:
        action = self.actions.get(item)
        if action is None:
            return

        def run():
            try:
                action()
            except Exception as exc:
                print(f"tray: the menu action failed: {type(exc).__name__}: {exc}")
        threading.Thread(target=run, name=f"eko-tray-{item}", daemon=True).start()
