"""LEGACY - superseded by the automatic setup in backend/local_ai/ and the launchers in launchers/. Kept, unused, until its retirement is approved; it is not part of any export.

Builds eko-llm/, the offline package of Eko-DT's local AI assistant (Ollama in Docker with the approved model), for backend/local_ai_docker.py.

Run on a build machine with Docker running (the image and the model are taken from what Docker already has: a running container eko-dt-ollama that
holds the model is copied from, read-only; otherwise Docker Hub and registry.ollama.ai are needed, not the client's network):

    python scripts/build_llm_package.py --out D:\\eko-llm
    python scripts/build_llm_package.py --out D:\\eko-llm --docker-installer "Docker Desktop Installer.exe" --wsl-installer wsl.2.x.x.x64.msi

The model is the one the backend uses (local_ai_setup.MODEL, never chosen here). The image is pinned (--image). The installers are optional; without them a
target PC must already have Docker Desktop. Copy the folder next to Start_Viewer_Windows.bat of an export (it is several GB, so it is not in the ZIP).
Every file's SHA-256 is in manifest.json and the setup checks them before it uses a file. The script checks the finished package itself before it ends.
"""
from __future__ import annotations

import argparse
import datetime
import json
import os
import shutil
import subprocess
import sys
import tarfile
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(ROOT, "backend"))

try:
    import local_ai_docker as ld  # noqa: E402
    import local_ai_setup  # noqa: E402
except ImportError:
    raise SystemExit('This LEGACY script needs backend/local_ai_docker.py and backend/local_ai_setup.py, which were removed in the legacy cleanup (Phase 4). Check out the git tag pre-legacy-cleanup to use it, or use the lightweight export (Export with FIN Backend); the script itself is removed in Phase 5.')

IMAGE = "ollama/ollama:0.40.16"      # the Ollama version Eko-DT was tested with
IMAGE_TAR = "ollama-image.tar"
MODEL_TAR = "models.tar"
BUILD_VOLUME = "eko-llm-build-models"   # kept until the package is complete, so a failed build does not download the model again


def docker(*args: str, capture: bool = True) -> str:
    done = subprocess.run(["docker", *args], capture_output=capture, text=True, encoding="utf-8", errors="replace")
    if done.returncode != 0:
        raise SystemExit(f"docker {' '.join(args[:2])} failed: {(done.stderr or '').strip() if capture else ''}")
    return (done.stdout or "").strip() if capture else ""


def source_has_model(model: str) -> bool:
    """The existing container runs and `ollama list` shows the model. Read-only: inspect and list, never stop/start/rm."""
    state = subprocess.run(["docker", "inspect", "--format", "{{.State.Running}}", ld.CONTAINER], capture_output=True, text=True)
    if state.returncode != 0 or state.stdout.strip() != "true":
        return False
    listed = subprocess.run(["docker", "exec", ld.CONTAINER, "ollama", "list"], capture_output=True, text=True, encoding="utf-8", errors="replace")
    return listed.returncode == 0 and any(line.split()[:1] == [model] for line in listed.stdout.splitlines()[1:])


def export_models(container: str, out: str, model: str) -> None:
    """models.tar from /root/.ollama/models of the container, then checked to hold the model's manifest and blobs."""
    dest = os.path.join(out, MODEL_TAR)
    # a tar stream, never unpacked on Windows: Ollama's store holds Linux symlinks (manifests-v2/... -> blobs)
    with open(dest, "wb") as tar:
        if subprocess.run(["docker", "cp", f"{container}:/root/.ollama/models", "-"], stdout=tar).returncode != 0:
            raise SystemExit("docker cp of the model store failed")
    name, _, tag = model.partition(":")
    manifest = f"models/manifests/registry.ollama.ai/library/{name}/{tag or 'latest'}"
    try:
        with tarfile.open(dest, "r:") as t:
            names = t.getnames()
    except tarfile.TarError:
        names = []
    if manifest not in names or not any(n.startswith("models/blobs/sha256-") for n in names):
        raise SystemExit(f"{MODEL_TAR} does not hold {model} ({manifest} or the blobs are missing)")


def main(argv: list) -> int:
    p = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    p.add_argument("--out", required=True, help="folder to create (it must not exist or be empty)")
    p.add_argument("--image", default=IMAGE)
    p.add_argument("--docker-installer", help="Docker Desktop Installer.exe to include (for PCs without Docker)")
    p.add_argument("--wsl-installer", help="WSL .msi to include (for offline PCs without WSL 2)")
    a = p.parse_args(argv)
    out = os.path.abspath(a.out)
    if os.path.isdir(out) and os.listdir(out):
        raise SystemExit(f"{out} is not empty")
    os.makedirs(out, exist_ok=True)
    model = local_ai_setup.MODEL

    docker("info", "--format", "{{.ServerVersion}}")
    if subprocess.run(["docker", "image", "inspect", a.image], capture_output=True).returncode == 0:
        print(f"{a.image} is already here, not pulling it.", flush=True)
    else:
        print(f"Pulling {a.image} ...", flush=True)
        docker("pull", a.image, capture=False)
    downloaded = not source_has_model(model)
    if not downloaded:
        print(f"Reusing {model} from the running container {ld.CONTAINER} (nothing is downloaded, the container is not touched) ...", flush=True)
        export_models(ld.CONTAINER, out, model)
    else:
        print(f"{ld.CONTAINER} is not running or does not hold {model}: downloading it into the temporary volume {BUILD_VOLUME} ...", flush=True)
        name = f"eko-llm-build-{os.getpid()}"
        docker("run", "-d", "--name", name, "-v", f"{BUILD_VOLUME}:/root/.ollama", a.image)
        try:
            for _ in range(60):
                if subprocess.run(["docker", "exec", name, "ollama", "list"], capture_output=True).returncode == 0:
                    break
                time.sleep(1)
            print(f"Pulling {model} from registry.ollama.ai ...", flush=True)
            docker("exec", name, "ollama", "pull", model, capture=False)
            export_models(name, out, model)
        finally:
            subprocess.run(["docker", "rm", "-f", name], capture_output=True)   # only the temporary container, named above
    print(f"Saving {a.image} ...", flush=True)
    docker("save", "-o", os.path.join(out, IMAGE_TAR), a.image)

    extra = {}
    for key, src in (("docker_installer", a.docker_installer), ("wsl_installer", a.wsl_installer)):
        if src:
            dest = "DockerDesktopInstaller.exe" if key == "docker_installer" else "wsl.msi"
            shutil.copy2(src, os.path.join(out, dest))
            extra[key] = dest

    print("Computing checksums ...", flush=True)
    files = {}
    for dirpath, _, names in os.walk(out):
        for n in names:
            rel = os.path.relpath(os.path.join(dirpath, n), out).replace(os.sep, "/")
            files[rel] = ld.sha256_file(os.path.join(dirpath, n))
    manifest = {"format": 1, "model": model, "image": a.image, "image_id": docker("image", "inspect", "--format", "{{.Id}}", a.image),
                "image_tar": IMAGE_TAR, "model_tar": MODEL_TAR, **extra, "built": datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "files": dict(sorted(files.items()))}
    with open(os.path.join(out, ld.MANIFEST), "w", encoding="utf-8", newline="\n") as f:
        json.dump(manifest, f, indent=2)
        f.write("\n")

    ld.Package(out, manifest).verify(sorted(files))
    if downloaded:
        subprocess.run(["docker", "volume", "rm", BUILD_VOLUME], capture_output=True)   # our temporary volume only, never eko-dt-ollama-data
    size = sum(os.path.getsize(os.path.join(out, *r.split("/"))) for r in files)
    print(f"Done: {out} ({size / ld.GIB:.1f} GB, {len(files)} files, {model}, {a.image}). Put it next to Start_Viewer_Windows.bat as {ld.PACKAGE_DIR}/.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
