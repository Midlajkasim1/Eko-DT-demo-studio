"""LEGACY - superseded by the automatic setup in backend/local_ai/ and the launchers in launchers/. Kept, unused, until its retirement is approved; it is not part of any export.

Builds the Eko-DT distribution ZIP: the Studio's export plus the offline packages, with a SHA-256 manifest. Extract it on a PC and run Start_Viewer_Windows.bat.

    python scripts/build_distribution.py --export Eko-DT-export.zip --llm D:\\dist\\eko-llm --python D:\\dist\\eko-python --out D:\\dist\\Eko-DT-Distribution.zip

--export   the ZIP the Studio's Export writes (viewer, backend, models, Start_Viewer_Windows.bat). It is made in the browser, which cannot hold the packages
           (several GB), so they are added here, never by the Studio.
--llm      scripts/build_llm_package.py's folder: Ollama's Docker image and the model, optionally the Docker Desktop and WSL installers
--python   scripts/build_python_runtime.py's folder: Python and the backend's dependencies

The result is the export's own files unchanged, eko-llm/, eko-python/, and at the top
  SHA256SUMS.txt        every file in the ZIP: "<sha256>  <path>" (not itself)
  Verify_Files.bat      checks the extracted files against it (no internet, PowerShell only)
  Start_Here.txt        what a user does and what to expect
The packages are checked against their own manifests before anything is written, and the finished ZIP is read back and checked against SHA256SUMS.txt.
Files are stored (the packages are already compressed) and the ZIP uses ZIP64; Windows' Explorer, PowerShell's Expand-Archive and 7-Zip extract it.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "backend"))

try:
    import local_ai_docker as ld  # noqa: E402
except ImportError:
    raise SystemExit('This LEGACY script needs backend/local_ai_docker.py and backend/local_ai_setup.py, which were removed in the legacy cleanup (Phase 4). Check out the git tag pre-legacy-cleanup to use it, or use the lightweight export (Export with FIN Backend); the script itself is removed in Phase 5.')

CHUNK = 4 * 1024 * 1024

VERIFY_PS1 = r"""$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$bad = 0; $n = 0
foreach ($line in Get-Content -LiteralPath (Join-Path $root 'SHA256SUMS.txt')) {
  $hash, $rel = $line -split '  ', 2
  $file = Join-Path $root $rel
  $n++
  if (-not (Test-Path -LiteralPath $file)) { Write-Host "MISSING  $rel"; $bad++ }
  elseif ((Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash -ne $hash.ToUpper()) { Write-Host "DAMAGED  $rel"; $bad++ }
}
if ($bad) { Write-Host "$bad of $n files are missing or damaged. Extract the ZIP again."; exit 1 }
Write-Host "All $n files are intact."
"""
VERIFY_BAT = "@echo off\r\necho Checking the Eko-DT files (this can take a few minutes) ...\r\npowershell -NoProfile -ExecutionPolicy Bypass -File \"%~dp0Verify_Files.ps1\"\r\npause\r\n"
START_HERE = """EKO Digital Twin - how to start

1. Extract this whole ZIP to a folder on a local disk (for example C:\\EKO-DT). Do not run anything from inside the ZIP.
2. Double-click Start_Viewer_Windows.bat and sign in when the browser opens.

Nothing else is needed: Python, the AI assistant (Docker, WSL 2 and the language model) and all libraries are in this folder. No internet is used.

The first start on a new PC takes a while (about 15 to 30 minutes) because the AI assistant is prepared once:
  - If Docker is not installed, Windows asks for administrator approval once, then asks to restart. After the restart, Eko-DT continues by itself at the next
    sign-in. If it does not, double-click Start_Viewer_Windows.bat again: it always continues where it stopped.
  - Eko-DT works without the assistant too (rules-based answers) while it is being prepared, or if the PC cannot run it.
Later starts take a few seconds.

If something does not work:
  - Double-click Start_Viewer_Windows.bat again. It repairs and continues.
  - Verify_Files.bat checks that the extracted files are complete and not damaged.
  - The messages on screen say what to do. Technical details are in %LOCALAPPDATA%\\EKO-DT\\logs\\local-ai-setup.log - send that file to support.
"""


def sha256_file(path: str) -> str:
    return ld.sha256_file(path)


def walk(folder: str, prefix: str) -> list:
    out = []
    for dirpath, _, names in os.walk(folder):
        for n in sorted(names):
            full = os.path.join(dirpath, n)
            out.append((full, prefix + "/" + os.path.relpath(full, folder).replace(os.sep, "/")))
    return sorted(out, key=lambda t: t[1])


def check_packages(llm: str, python: str) -> None:
    with open(os.path.join(llm, ld.MANIFEST), encoding="utf-8-sig") as f:
        manifest = json.load(f)
    pkg = ld.Package(llm, manifest)
    print("Checking eko-llm against its manifest ...", flush=True)
    pkg.verify(sorted(pkg.files))
    listed = set(pkg.files) | {ld.MANIFEST}
    extra = sorted(r for r in (n.split("/", 1)[1] for _, n in walk(llm, "eko-llm")) if r not in listed)
    if extra:
        raise SystemExit(f"{llm} holds files its manifest does not list: {extra[:3]}")
    with open(os.path.join(python, "manifest.json"), encoding="utf-8") as f:
        pm = json.load(f)
    print("Checking eko-python against its manifest ...", flush=True)
    for name, digest in pm["wheels"].items():
        if sha256_file(os.path.join(python, "wheels", name)) != digest:
            raise SystemExit(f"eko-python/wheels/{name} does not match its checksum")
    if not os.path.isfile(os.path.join(python, "python.exe")) or not os.path.isdir(os.path.join(python, "site-packages")):
        raise SystemExit(f"{python} is not a built Python runtime")


def add_stream(zout: zipfile.ZipFile, name: str, src, compress: int, sums: dict) -> None:
    h = hashlib.sha256()
    info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
    info.compress_type = compress
    info.external_attr = 0o644 << 16
    with zout.open(info, "w", force_zip64=True) as dst:
        for chunk in iter(lambda: src.read(CHUNK), b""):
            h.update(chunk)
            dst.write(chunk)
    sums[name] = h.hexdigest()


def main(argv: list) -> int:
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("--export", required=True)
    p.add_argument("--llm", required=True)
    p.add_argument("--python", required=True)
    p.add_argument("--out", required=True)
    a = p.parse_args(argv)
    if os.path.exists(a.out):
        raise SystemExit(f"{a.out} already exists")
    check_packages(a.llm, a.python)

    sums: dict = {}
    with zipfile.ZipFile(a.export) as zin:
        names = [i.filename for i in zin.infolist() if not i.is_dir()]
        for need in ("Start_Viewer_Windows.bat", "backend/main.py", "backend/local_ai_setup.py", "backend/local_ai_docker.py", "backend/requirements.txt"):
            if need not in names:
                raise SystemExit(f"{a.export} is not a current Eko-DT export: {need} is missing (export again from the studio)")
        if any(n.startswith(("eko-llm/", "eko-python/")) for n in names):
            raise SystemExit(f"{a.export} already contains eko-llm/ or eko-python/")
        with zipfile.ZipFile(a.out, "w", allowZip64=True) as zout:
            print(f"Copying the export ({len(names)} files) ...", flush=True)
            for info in zin.infolist():
                if info.is_dir():
                    continue
                with zin.open(info) as src:
                    add_stream(zout, info.filename, src, zipfile.ZIP_DEFLATED if info.compress_type else zipfile.ZIP_STORED, sums)
            for folder, prefix in ((a.llm, "eko-llm"), (a.python, "eko-python")):
                for full, name in walk(folder, prefix):
                    print(f"Adding {name} ...", flush=True)
                    with open(full, "rb") as src:
                        add_stream(zout, name, src, zipfile.ZIP_STORED if full.endswith((".tar", ".exe", ".msi", ".whl", ".zip")) else zipfile.ZIP_DEFLATED, sums)
            for name, text in (("Verify_Files.ps1", VERIFY_PS1), ("Verify_Files.bat", VERIFY_BAT), ("Start_Here.txt", START_HERE.replace("\n", "\r\n"))):
                zout.writestr(zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0)), text.encode("utf-8"), zipfile.ZIP_DEFLATED)
                sums[name] = hashlib.sha256(text.encode("utf-8")).hexdigest()
            zout.writestr("SHA256SUMS.txt", "".join(f"{h}  {n}\n" for n, h in sorted(sums.items())), zipfile.ZIP_DEFLATED)

    print("Reading the finished ZIP back and checking every file against SHA256SUMS.txt ...", flush=True)
    with zipfile.ZipFile(a.out) as z:
        bad = z.testzip()
        if bad:
            raise SystemExit(f"the ZIP is damaged at {bad}")
        listed = dict(line.split("  ", 1)[::-1] for line in z.read("SHA256SUMS.txt").decode().splitlines())
        for n in listed:
            h = hashlib.sha256()
            with z.open(n) as f:
                for chunk in iter(lambda: f.read(CHUNK), b""):
                    h.update(chunk)
            if h.hexdigest() != listed[n].strip():
                raise SystemExit(f"{n} in the ZIP does not match SHA256SUMS.txt")
    print(f"Done: {a.out} ({os.path.getsize(a.out) / 1024 ** 3:.1f} GB, {len(sums)} files checked).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
