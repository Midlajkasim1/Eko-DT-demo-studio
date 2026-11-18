"""LEGACY - superseded by the automatic setup in backend/local_ai/ and the launchers in launchers/. Kept, unused, until its retirement is approved; it is not part of any export.

Builds eko-python/, the Python runtime Start_Viewer_Windows.bat uses when it sits next to the batch file, so a PC needs no Python and no pip and no internet.

Run on a build machine with internet access (not the client's network), any Python 3 with pip:

    python scripts/build_python_runtime.py --out D:\\dist\\eko-python
    python scripts/build_python_runtime.py --out D:\\dist\\eko-python --embed-zip python-3.12.10-embed-amd64.zip     # already downloaded

It writes
  python.exe ... python312._pth   python.org's embeddable Python (signed by the Python Software Foundation; the signature is checked), with a ._pth that
                                  puts site-packages and ../backend on the path (an embeddable Python ignores PYTHONPATH and the current folder)
  wheels/                         the dependency wheels of backend/requirements.txt for this exact Python (Windows 64-bit, CPython 3.12), kept for repair
  site-packages/                  those wheels installed (pip --no-index from wheels/), so nothing is installed or downloaded on the target PC
  manifest.json                   Python version, the SHA-256 of the embeddable zip and of every wheel
and then starts the runtime itself and imports every dependency of the backend.

The batch file puts this folder first on PATH, so its unchanged `python start_viewer.py` and local_ai_setup.py run on it. The existing system-Python route
(python --version, pip install) is used only when this folder is absent.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import urllib.request
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
VERSION = "3.12.10"                        # the last 3.12 with a Windows binary release; every dependency has a cp312 win_amd64 wheel
EMBED_URL = f"https://www.python.org/ftp/python/{VERSION}/python-{VERSION}-embed-amd64.zip"
SIGNER = "Python Software Foundation"
PTH = "python312._pth"
PTH_TEXT = "python312.zip\n.\nsite-packages\n../backend\nimport site\n"     # relative to this file: eko-python/ and the export's backend/ beside it
CHECK = "import fastapi, uvicorn, httpx, aiofiles, pypdf, h11, click, starlette, pydantic, anyio, websockets, httptools, yaml, watchfiles, dotenv; print('imports ok')"
PIP_TARGET = ["--only-binary=:all:", "--platform", "win_amd64", "--python-version", "3.12", "--implementation", "cp", "--abi", "cp312"]


def sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def pip(*args: str) -> None:
    done = subprocess.run([sys.executable, "-m", "pip", *args], capture_output=True, text=True)
    if done.returncode != 0:
        raise SystemExit(f"pip {args[0]} failed:\n{(done.stdout + done.stderr)[-2000:]}")


def signed_by_psf(exe: str) -> bool:
    script = '$s = Get-AuthenticodeSignature -LiteralPath $env:EKO_FILE; "$($s.Status)|$($s.SignerCertificate.Subject)"'
    done = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", script], env=dict(os.environ, EKO_FILE=exe), capture_output=True, text=True)
    status, _, subject = done.stdout.strip().partition("|")
    return status == "Valid" and SIGNER in subject


def main(argv: list) -> int:
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("--out", required=True, help="folder to create (it must not exist or be empty)")
    p.add_argument("--embed-zip", help=f"python-{VERSION}-embed-amd64.zip, if already downloaded (else it is downloaded from python.org)")
    a = p.parse_args(argv)
    out = os.path.abspath(a.out)
    if os.path.isdir(out) and os.listdir(out):
        raise SystemExit(f"{out} is not empty")
    os.makedirs(out, exist_ok=True)

    zpath = a.embed_zip
    if not zpath:
        zpath = os.path.join(out, "_embed.zip")
        print(f"Downloading {EMBED_URL} ...", flush=True)
        urllib.request.urlretrieve(EMBED_URL, zpath)
    embed_sha = sha256(zpath)
    with zipfile.ZipFile(zpath) as z:
        z.extractall(out)
    if not a.embed_zip:
        os.remove(zpath)
    exe = os.path.join(out, "python.exe")
    if not os.path.isfile(exe) or not os.path.isfile(os.path.join(out, PTH)):
        raise SystemExit(f"{zpath} is not the embeddable Python {VERSION} for 64-bit Windows")
    if not signed_by_psf(exe):
        raise SystemExit("python.exe in the embeddable package is not validly signed by the Python Software Foundation")
    with open(os.path.join(out, PTH), "w", encoding="ascii", newline="\n") as f:
        f.write(PTH_TEXT)

    req = os.path.join(ROOT, "backend", "requirements.txt")
    wheels, site = os.path.join(out, "wheels"), os.path.join(out, "site-packages")
    print("Downloading the dependency wheels (Windows 64-bit, CPython 3.12) ...", flush=True)
    pip("download", "-r", req, "--dest", wheels, "--no-cache-dir", *PIP_TARGET)
    print("Installing them into site-packages from those wheels only ...", flush=True)
    pip("install", "-r", req, "--no-index", "--find-links", wheels, "--target", site, "--no-cache-dir", "--no-compile", *PIP_TARGET)

    done = subprocess.run([exe, "-c", CHECK], capture_output=True, text=True, cwd=os.environ.get("TEMP") or out)
    if done.returncode != 0 or "imports ok" not in done.stdout:
        raise SystemExit(f"the runtime does not start or lacks a dependency:\n{(done.stdout + done.stderr)[-1500:]}")
    manifest = {"format": 1, "python": VERSION, "embed_zip_sha256": embed_sha, "requirements": open(req, encoding="utf-8").read().split(),
                "wheels": {n: sha256(os.path.join(wheels, n)) for n in sorted(os.listdir(wheels))}}
    with open(os.path.join(out, "manifest.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(manifest, f, indent=2)
        f.write("\n")
    size = sum(os.path.getsize(os.path.join(d, n)) for d, _, ns in os.walk(out) for n in ns)
    print(f"Done: {out} (Python {VERSION}, {len(manifest['wheels'])} wheels, {size / 1024 ** 2:.0f} MB). Put it next to Start_Viewer_Windows.bat as eko-python/.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
