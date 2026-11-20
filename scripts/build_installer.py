"""DEPRECATED / LEGACY - frozen until a replacement installer for the lightweight distribution exists. It packages the OLD offline distribution (eko-llm/, eko-python/, the Docker Desktop based backend/local_ai_setup.py) and cannot package the lightweight ZIP that "Export with FIN Backend" now produces. Not adapted, not to be used for new releases.

Builds the Eko-DT Windows installer (Eko-DT-Setup.exe + Eko-DT-Setup-1.bin) from an old-style distribution ZIP (made by scripts/build_distribution.py, which was removed in the legacy cleanup; git tag pre-legacy-cleanup has it. An existing ZIP still works).

    python scripts/build_installer.py --distribution D:\\dist\\Eko-DT-Distribution.zip --out D:\\dist\\installer [--version 1.0.0]

The ZIP is extracted into <out>\\stage (every file checked against SHA256SUMS.txt while it is written), then Inno Setup 6.5.2+ (installer/EkoDT.iss, which refuses older versions) packs it. Setup.exe
cannot exceed 4 GB, so the payload goes into the .bin next to it: the two files are handed over together. <out>\\SHA256SUMS-installer.txt lists their checksums.
Inno Setup: winget install JRSoftware.InnoSetup (or pass --iscc). The stage folder can be deleted afterwards.
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import subprocess
import sys
import zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CHUNK = 4 * 1024 * 1024


def find_iscc(given: str | None) -> str:
    for c in [given, shutil.which("ISCC")] + [os.path.join(os.environ.get(v, ""), p, "ISCC.exe") for v in ("LOCALAPPDATA", "ProgramFiles(x86)", "ProgramFiles")
                                               for p in ("Programs\\Inno Setup 6", "Inno Setup 6")]:
        if c and os.path.isfile(c):
            return c
    raise SystemExit("Inno Setup was not found. Install it (winget install JRSoftware.InnoSetup) or pass --iscc <path to ISCC.exe>.")


def extract_verified(zip_path: str, stage: str) -> int:
    with zipfile.ZipFile(zip_path) as z:
        listed = dict(line.split("  ", 1)[::-1] for line in z.read("SHA256SUMS.txt").decode().splitlines())
        for name in listed:
            h = hashlib.sha256()
            target = os.path.join(stage, *name.split("/"))
            os.makedirs(os.path.dirname(target), exist_ok=True)
            with z.open(name) as src, open(target, "wb") as dst:
                for chunk in iter(lambda: src.read(CHUNK), b""):
                    h.update(chunk)
                    dst.write(chunk)
            if h.hexdigest() != listed[name].strip():
                raise SystemExit(f"{name} does not match SHA256SUMS.txt: the distribution ZIP is damaged")
        for need in ("Start_Viewer_Windows.bat", "backend/local_ai_setup.py", "eko-python/python.exe", "eko-llm/manifest.json"):
            if need not in listed:
                raise SystemExit(f"{zip_path} is not a complete distribution: {need} is missing")
        # config.local.json is the PC's own setting; a distribution must never carry one (Setup excludes it too)
        if "backend/config.local.json" in listed:
            raise SystemExit(f"{zip_path} contains backend/config.local.json; build the distribution from a Studio export")
    return len(listed)


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(CHUNK), b""):
            h.update(chunk)
    return h.hexdigest()


def main(argv: list) -> int:
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("--distribution", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--version", default="1.0.0")
    p.add_argument("--iscc")
    p.add_argument("--docker-redistribution-approved", action="store_true", help="only after Docker has confirmed in writing that its installer may be redistributed")
    a = p.parse_args(argv)
    iscc = find_iscc(a.iscc)
    stage = os.path.join(a.out, "stage")
    if os.path.exists(stage):
        raise SystemExit(f"{stage} already exists; remove it or choose another --out")
    os.makedirs(stage)
    print("Extracting and checking the distribution ...", flush=True)
    n = extract_verified(a.distribution, stage)
    with open(os.path.join(stage, "eko-llm", "manifest.json"), encoding="utf-8-sig") as f:
        bundled = bool(json.load(f).get("docker_installer"))
    if bundled and not a.docker_redistribution_approved:
        raise SystemExit("The package contains a Docker Desktop installer. Docker Desktop may only be redistributed with Docker's permission: build the package without "
                         "--docker-installer (Docker Desktop is then a prerequisite), or pass --docker-redistribution-approved once the permission is confirmed.")
    print(f"{n} files checked. Compiling the installer ({'with' if bundled else 'without'} a bundled Docker Desktop installer) ...", flush=True)
    done = subprocess.run([iscc, f"/DStage={stage}", f"/DAppVer={a.version}", f"/O{a.out}"] + (["/DDockerBundled=1"] if bundled else []) + [os.path.join(ROOT, "installer", "EkoDT.iss")])
    if done.returncode != 0:
        raise SystemExit(f"Inno Setup failed (exit {done.returncode})")
    outputs = sorted(f for f in os.listdir(a.out) if f.startswith("Eko-DT-Setup"))
    with open(os.path.join(a.out, "SHA256SUMS-installer.txt"), "w", encoding="ascii") as f:
        for name in outputs:
            f.write(f"{sha256_file(os.path.join(a.out, name))}  {name}\n")
            print(f"  {name}  {os.path.getsize(os.path.join(a.out, name)) / 1024 ** 3:.2f} GB")
    print("Done. Hand over all the Eko-DT-Setup files together.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
