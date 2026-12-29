"""Whether this code runs inside the bundled Windows backend (eko-backend.exe, compiled by Nuitka from eko_backend.py; scripts/buildBackend.ts) rather than on a Python
interpreter. The bundled program holds Python and every package, so there is no virtual environment to prepare and no python.exe to start: the steps that would start
one start eko-backend.exe again with a sub-command instead (see eko_backend.py)."""
import os
import sys


def bundled() -> bool:
    """True when compiled: Nuitka defines __compiled__ in every module it compiles, and in a standalone build it compiles them all."""
    return "__compiled__" in globals()


def program_path() -> str:
    """The running program's own file. Not sys.executable: in a Nuitka standalone build that names a python.exe beside the program, which does not exist."""
    if os.name == "nt":
        try:
            import ctypes
            buf = ctypes.create_unicode_buffer(32768)
            n = ctypes.windll.kernel32.GetModuleFileNameW(None, buf, len(buf))
            if n:
                return buf.value
        except (OSError, AttributeError):
            pass
    return os.path.abspath(sys.argv[0])


def self_command(*args: str) -> list:
    """The command line that starts this same bundled program with a sub-command."""
    return [program_path() if bundled() else sys.executable, *args]
