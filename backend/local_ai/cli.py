"""The command the three launchers run (on the managed Python 3.12, standard library only):

    python -m local_ai.cli run      prepare the Python environment and the AI, then start Eko-DT (the backend and the viewer)
    python -m local_ai.cli setup    only the AI (container runtime, Ollama container, qwen3:4b-instruct)
    python -m local_ai.cli python   only the Python environment
    python -m local_ai.cli doctor   a read-only report of what is installed; changes nothing
    python -m local_ai.cli pack --out DIR [--work DIR] [--wsl-msi FILE]
                                    Windows: make the offline AI pack from this PC's own EkoDT-Ubuntu (local_ai/ai_pack.py); DIR must be empty

`run` starts Eko-DT even when the AI could not be prepared (the next launch retries; the assistant then answers with rules only), but not when the Python environment failed.
The uv program is given by the launcher (EKO_DT_UV, already verified against its pinned SHA-256). Exit codes: 0 ready, 1 failed, 2 Windows must restart first.
"""
import os
import subprocess
import sys
from typing import Optional

from . import constants as C
from .bundle import bundled, program_path, self_command
from .config_policy import merged_no_proxy
from .errors import SetupError
from .logger import Reporter
from .platform_detector import detect_here
from .python_env import PythonEnv
from .setup_manager import EXIT_FAILED, EXIT_READY, EXIT_RESTART, SetupManager

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def interactive_approve(env: dict):
    """Asks the person at the terminal; EKO_DT_ASSUME_YES=1 answers yes for unattended installs. Without a terminal and without that variable the answer is no."""
    def ask(prompt: str) -> bool:
        if env.get("EKO_DT_ASSUME_YES") == "1":
            return True
        if sys.stdin is None or not sys.stdin.isatty():
            return False
        try:
            return input(f"\n[Eko-DT] {prompt} [Y/N] ").strip().lower() in ("y", "yes")
        except EOFError:
            return False
    return ask


def uv_path(env: dict, data_dir: str) -> str:
    return env.get("EKO_DT_UV") or os.path.join(data_dir, "tools", "uv.exe" if sys.platform.startswith("win") else "uv")


def doctor(rep: Reporter, env: dict, data_dir: str) -> int:
    info = detect_here()
    print(f"system: {info.label}  supported: {info.supported}")
    if not info.supported:
        print(f"  {info.reason}")
        return EXIT_FAILED
    if bundled():
        print(f"python environment: bundled in {program_path()}")
    else:
        try:
            penv = PythonEnv(uv_path(env, data_dir), BACKEND_DIR, data_dir, reporter=rep)
            print(f"python environment: {penv.status()}  ({penv.venv})")
        except SetupError as exc:
            print(f"python environment: {exc}")
    if info.os == "windows":
        from .windows_setup import Strategy
        from .setup_manager import Context
        from .runner import subprocess_runner
        from .setup_state import SetupState
        ctx = Context(info, SetupState(os.path.join(data_dir, "setup-state.json")), rep, subprocess_runner, data_dir, env)
        s = Strategy().inspect(ctx)
        print(f"virtualization: {s.virtualization}  memory GB: {None if s.ram is None else round(s.ram / 1024 ** 3, 1)}  free GB at {data_dir}: {s.free // 1024 ** 3}")
        print(f"WSL: ok={s.wsl_ok} version={s.wsl_version}  distros: {s.distros}  {C.WSL_DISTRO} present: {s.has_distro}")
        print(f"Windows features (True = enabled): {s.features or 'not readable'}  last Windows start: {s.boot}  WSL install needed: {s.needs_wsl_install}")
    from .runner import tcp_listening
    print(f"something listens on {C.HOST}:{C.HOST_PORT}: {tcp_listening(C.HOST, C.HOST_PORT)}  (Eko-DT's own container, or another program: not distinguished without the container runtime)")
    return EXIT_READY


def make_pack(argv: list) -> int:
    from .ai_pack import DIR_NAME, Builder
    opts = {"--out": None, "--work": None, "--wsl-msi": None}
    it = iter(argv)
    for arg in it:
        if arg not in opts:
            print(f"pack: unknown option {arg}")
            return EXIT_FAILED
        opts[arg] = next(it, None)
    if not opts["--out"]:
        print(f"pack: give the folder to make the pack in, for example: pack --out D:\\{DIR_NAME}")
        return EXIT_FAILED
    try:
        Builder().build(opts["--out"], work_dir=opts["--work"], wsl_msi=opts["--wsl-msi"])
    except SetupError as exc:
        print(f"pack: {exc}")
        return EXIT_FAILED
    return EXIT_READY


def main(argv: Optional[list] = None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    cmd = argv[0] if argv else "run"
    env = dict(os.environ)
    data_dir = C.app_data_dir(env)
    rep = Reporter()
    if cmd == "doctor":
        return doctor(rep, env, data_dir)
    if cmd == "pack":
        return make_pack(argv[1:])
    if cmd not in ("run", "setup", "python"):
        print(__doc__)
        return EXIT_FAILED
    python = None
    if cmd in ("run", "python") and not bundled():          # the bundled eko-backend.exe holds Python and the packages: no environment to prepare
        penv = PythonEnv(uv_path(env, data_dir), BACKEND_DIR, data_dir, reporter=rep)
        try:
            penv.ensure()
        except SetupError as exc:
            rep.error(f"python: {exc}")
            rep.user(str(exc))
            rep.user(f"{C.MSG_FAILED} ({rep.path})")
            return EXIT_FAILED
        python = penv.python
    code = EXIT_READY
    if cmd in ("run", "setup"):
        manager = SetupManager(BACKEND_DIR, detect_here(), env=env, rep=rep, data_dir=data_dir, approve=interactive_approve(env))
        code = manager.run()
        if code == EXIT_RESTART:
            return code                                   # Windows must restart first: the launcher says so and waits
    if cmd != "run":
        return code
    child_env = dict(env)
    child_env.update(EKO_SKIP_LOCAL_AI="1",                    # the setup above already ran; the development hook in start_viewer.py must not run the old one
                     OLLAMA_BASE_URL=C.BASE_URL, OLLAMA_MODEL=C.MODEL,
                     NO_PROXY=merged_no_proxy(env))
    # `-m start_viewer` (not "start_viewer.py") so this works whether the export ships the source or only the compiled start_viewer.pyc (scripts/exportAssets.ts);
    # the bundled program starts itself with its `viewer` sub-command (eko_backend.py).
    command = self_command("viewer") if bundled() else [python, "-m", "start_viewer"]
    return subprocess.call(command, cwd=BACKEND_DIR, env=child_env)


if __name__ == "__main__":
    sys.exit(main())
