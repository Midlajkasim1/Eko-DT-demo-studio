"""Entry point of the bundled Windows backend, eko-backend.exe: compiled to machine code by Nuitka (scripts/buildBackend.ts), with Python and every package inside, so
the PC it is installed on needs no Python, no uv and no package downloads. It does what the source distribution's launcher does with a Python interpreter:

    eko-backend.exe [run]            the local AI setup, then the viewer          (python -m local_ai.cli run)
    eko-backend.exe setup | doctor   the local AI setup only / a read-only report  (python -m local_ai.cli setup | doctor)
    eko-backend.exe viewer           free the port, start the server, open the browser   (python -m start_viewer; `run` starts it after the setup)
    eko-backend.exe serve [--host H] [--port P]   the web server alone        (python -m uvicorn main:app; `viewer` starts it)

The program lives inside backend/ (Nuitka's standalone folder merged into it), so every module's __file__ is the backend folder, exactly as when run from source.
"""
import os
import sys

BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))


def serve(argv: list) -> int:
    host, port = "0.0.0.0", 8000
    it = iter(argv)
    for arg in it:
        if arg == "--host":
            host = next(it, host)
        elif arg == "--port":
            port = int(next(it, port))
    os.chdir(BACKEND_DIR)
    if BACKEND_DIR not in sys.path:
        sys.path.insert(0, BACKEND_DIR)
    import uvicorn
    import main as backend_main
    uvicorn.run(backend_main.app, host=host, port=port)
    return 0


def main(argv=None) -> int:
    argv = list(sys.argv[1:] if argv is None else argv)
    cmd = argv[0] if argv else "run"
    if cmd == "serve":
        return serve(argv[1:])
    if cmd == "viewer":
        import start_viewer
        return start_viewer.main()
    from local_ai import cli
    return cli.main(argv or ["run"])


if __name__ == "__main__":
    raise SystemExit(main())
