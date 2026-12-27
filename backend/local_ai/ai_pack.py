"""The offline AI pack (Windows): everything the AI setup would download, made once on a PC where the AI already works, so a PC without internet (or behind a proxy
that breaks downloads, such as Zscaler) gets the same AI without downloading anything.

A pack is a folder, EkoDT-AI-Pack, that sits next to the installer (or anywhere: `eko-backend.exe ai-setup --pack DIR`, or the EKO_AI_PACK environment variable):

    EkoDT-AI-Pack\\
      pack.json             what is in it: format, the Ollama image and model it holds, file names, sizes and SHA-256
      ekodt-ubuntu.tar.gz   Eko-DT's private Linux environment (EkoDT-Ubuntu) exported with Docker Engine, the Ollama image and the model already in it
      wsl.msi               optional: Microsoft's WSL installer, for a PC that does not have WSL yet (from github.com/microsoft/WSL/releases)

With a pack the setup is the same as without one: the same steps, the same distro name, the same container. Only two steps change: the distro is imported from the pack
instead of being made from the Ubuntu download plus Docker's apt repository, and WSL itself (when it is missing) is installed from the pack's wsl.msi instead of
`wsl --install`. The image and the model are then already present, so nothing is downloaded. A pack made for another image or model is not used (the setup downloads instead).

`build` makes a pack from this PC's own EkoDT-Ubuntu: it exports it, imports the copy as a temporary distro, removes from the copy what does not belong in a pack (other models,
other images, the container, logs, caches), exports the copy and deletes it. The original distro is only stopped while it is exported and started again at the end.
"""
import hashlib
import json
import os
import shutil
import subprocess
import time
from dataclasses import dataclass
from typing import Callable, Optional

from . import constants as C
from .errors import SetupError
from .runner import Result, Runner, subprocess_runner

FORMAT = 1
DIR_NAME = "EkoDT-AI-Pack"
MANIFEST = "pack.json"
DISTRO_FILE = "ekodt-ubuntu.tar.gz"
MSI_FILE = "wsl.msi"
SAVED = "ai-pack-path.txt"                 # in the data folder: where the pack was, so the setup can continue from it after a Windows restart
BUILD_DISTRO = "EkoDT-PackBuild"           # the temporary copy that `build` makes and deletes (never the user's own distro)
GIB = 1024 ** 3


@dataclass
class PackFile:
    path: str
    sha256: str
    size: int


@dataclass
class Pack:
    root: str
    distro: PackFile
    unpacked: int                          # bytes the distro takes once imported (about)
    wsl_msi: Optional[PackFile] = None


# ── where the pack is ──
def remember(data_dir: str, root: str) -> None:
    os.makedirs(data_dir, exist_ok=True)
    with open(os.path.join(data_dir, SAVED), "w", encoding="utf-8") as f:
        f.write(os.path.abspath(root))


def forget(data_dir: str) -> None:
    try:
        os.remove(os.path.join(data_dir, SAVED))
    except OSError:
        pass


def location(env: dict, data_dir: str) -> Optional[str]:
    """EKO_AI_PACK, else the folder the installer last used."""
    root = (env.get("EKO_AI_PACK") or "").strip().strip('"')
    if root:
        return root
    try:
        with open(os.path.join(data_dir, SAVED), encoding="utf-8") as f:
            return f.read().strip() or None
    except OSError:
        return None


def _file(root: str, entry) -> Optional[PackFile]:
    if not isinstance(entry, dict):
        return None
    name, sha, size = entry.get("file"), entry.get("sha256"), entry.get("size")
    if not isinstance(name, str) or os.path.basename(name) != name or not isinstance(sha, str) or len(sha) != 64 or not isinstance(size, int):
        return None
    return PackFile(os.path.join(root, name), sha.lower(), size)


def load(root: str) -> tuple:
    """(Pack, "") or (None, why it cannot be used)."""
    path = os.path.join(root, MANIFEST)
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except FileNotFoundError:
        return None, f"no {MANIFEST} in {root}"
    except (OSError, ValueError) as exc:
        return None, f"{MANIFEST} could not be read ({type(exc).__name__})"
    if not isinstance(data, dict) or data.get("format") != FORMAT:
        return None, f"it is not a format {FORMAT} pack"
    if data.get("image") != C.IMAGE or data.get("model") != C.MODEL:
        return None, f"it holds {data.get('image')} and {data.get('model')}, but this version of Eko-DT uses {C.IMAGE} and {C.MODEL}"
    distro = _file(root, data.get("distro"))
    if distro is None:
        return None, f"{MANIFEST} does not describe the distro file"
    if not os.path.isfile(distro.path):
        return None, f"{os.path.basename(distro.path)} is missing"
    msi = _file(root, data.get("wsl_msi")) if data.get("wsl_msi") else None
    if msi is not None and not os.path.isfile(msi.path):
        msi = None
    unpacked = data["distro"].get("unpacked")
    return Pack(root, distro, unpacked if isinstance(unpacked, int) else distro.size * 2, msi), ""


def find(env: dict, data_dir: str, rep=None) -> Optional[Pack]:
    root = location(env, data_dir)
    if not root:
        return None
    pack, why = load(root)
    if pack is None and rep is not None:
        rep.warn(f"The offline AI pack in {root} is not used: {why}. The setup downloads instead.")
    elif rep is not None:
        rep.info(f"offline AI pack: {root} (distro {pack.distro.size / GIB:.1f} GB" + (", with wsl.msi" if pack.wsl_msi else ", no wsl.msi") + ")")
    return pack


def check(item: PackFile, rep=None, label: str = "") -> None:
    """The file is the one the pack was made with (a copy to a USB stick or a share can be cut short). Reads it once."""
    name = label or os.path.basename(item.path)
    try:
        size = os.path.getsize(item.path)
    except OSError:
        raise SetupError(f"The offline AI pack's {name} could not be read. Copy the pack again and run the setup again.") from None
    if size != item.size:
        raise SetupError(f"The offline AI pack's {name} is incomplete ({size} of {item.size} bytes). Copy the pack again and run the setup again.")
    h, done, last = hashlib.sha256(), 0, -1
    with open(item.path, "rb") as f:
        for block in iter(lambda: f.read(8 * 1024 * 1024), b""):
            h.update(block)
            done += len(block)
            pct = done * 100 // max(size, 1) // 25 * 25
            if rep is not None and pct != last:
                rep.info(f"checking {name}: {pct}%")
                last = pct
    if h.hexdigest() != item.sha256:
        raise SetupError(f"The offline AI pack's {name} is damaged (its checksum does not match). Copy the pack again and run the setup again.")


# ── making a pack (on a PC where the AI works) ──
CLEAN_SCRIPT = r"""set -u
for i in $(seq 1 90); do docker info >/dev/null 2>&1 && break; sleep 1; done
docker info >/dev/null 2>&1 || { echo "Docker did not start in the copy"; exit 10; }
docker image inspect __IMAGE__ >/dev/null 2>&1 || { echo "the image __IMAGE__ is not in this PC's distro"; exit 11; }
docker volume inspect __VOLUME__ >/dev/null 2>&1 || { echo "the model volume __VOLUME__ is not in this PC's distro"; exit 12; }
docker rm -f __CONTAINER__ eko-pack-tmp >/dev/null 2>&1
docker run -d --name eko-pack-tmp -v __VOLUME__:/root/.ollama __IMAGE__ >/dev/null || { echo "a temporary Ollama container could not start"; exit 13; }
for i in $(seq 1 60); do docker exec eko-pack-tmp ollama list >/dev/null 2>&1 && break; sleep 1; done
models=$(docker exec eko-pack-tmp ollama list | tail -n +2 | awk '{print $1}')
echo "models in the copy: $models"
echo "$models" | grep -qx '__MODEL__' || { docker rm -f eko-pack-tmp >/dev/null 2>&1; echo "the model __MODEL__ is not in this PC's distro"; exit 14; }
for m in $models; do [ "$m" = '__MODEL__' ] || { echo "removing $m"; docker exec eko-pack-tmp ollama rm "$m"; }; done
docker rm -f eko-pack-tmp >/dev/null
for ref in $(docker image ls --format '{{.Repository}}:{{.Tag}}'); do [ "$ref" = '__IMAGE__' ] || { echo "removing image $ref"; docker image rm -f "$ref" >/dev/null 2>&1; }; done
docker image prune -f >/dev/null 2>&1
docker container prune -f >/dev/null 2>&1
docker builder prune -af >/dev/null 2>&1
apt-get clean >/dev/null 2>&1
rm -rf /var/lib/apt/lists/* /tmp/* /var/tmp/* /root/.bash_history /var/log/journal/* 2>/dev/null
find /var/log -type f -exec truncate -s 0 {} + 2>/dev/null
truncate -s 0 /etc/machine-id 2>/dev/null
systemctl stop docker.service docker.socket containerd.service >/dev/null 2>&1
sync
echo "clean: done"
"""


def sha256_of(path: str, say: Callable[[str], None] = print) -> str:
    h, done, size, last = hashlib.sha256(), 0, os.path.getsize(path), -1
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(8 * 1024 * 1024), b""):
            h.update(block)
            done += len(block)
            pct = done * 100 // max(size, 1) // 10 * 10
            if pct != last:
                say(f"  checksum {pct}%")
                last = pct
    return h.hexdigest()


class Builder:
    def __init__(self, run: Runner = subprocess_runner, say: Callable[[str], None] = print, popen: Callable = subprocess.Popen, env: Optional[dict] = None):
        self.run, self.say, self.popen = run, say, popen
        self.env = dict(os.environ if env is None else env)
        self.env["WSL_UTF8"] = "1"

    def wsl(self, args: list, timeout: float = 120, stdin: Optional[str] = None) -> Result:
        got = self.run(["wsl.exe"] + [str(a) for a in args], timeout=timeout, env=self.env, stdin=stdin)
        clean = lambda t: (t or "").replace("\x00", "").replace("\ufeff", "")
        return Result(got.returncode, clean(got.stdout), clean(got.stderr))

    def distros(self, running: bool = False) -> list:
        got = self.wsl(["--list", "--quiet"] + (["--running"] if running else []))
        return [l.strip() for l in got.stdout.splitlines() if l.strip()] if got.returncode == 0 else []

    def must(self, got: Result, what: str) -> Result:
        if got.returncode != 0:
            raise SetupError(f"{what} failed (code {got.returncode}): {(got.stderr or got.stdout).strip()[-600:]}")
        return got

    def drop_build_distro(self) -> None:
        if BUILD_DISTRO in self.distros():
            self.wsl(["--unregister", BUILD_DISTRO], timeout=600)

    def keep_alive(self, distro: str) -> None:
        """Starts the distro again the way the setup does (one quiet process), so its Docker daemon and the AI container come back."""
        flags = 0x200 | 0x08000000                           # CREATE_NEW_PROCESS_GROUP | CREATE_NO_WINDOW (see windows_setup.HIDDEN: no black window)
        self.popen(["wsl.exe", "-d", distro, "-u", "root", "--exec", "sleep", "2147483646"], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                   stderr=subprocess.DEVNULL, creationflags=flags, close_fds=True)

    def export(self, distro: str, dest: str) -> str:
        """tar.gz when this WSL can write it (`--format`, WSL 2.4+), else a plain tar (`wsl --import` reads both)."""
        got = self.wsl(["--export", distro, dest, "--format", "tar.gz"], timeout=6 * 3600)
        if got.returncode == 0:
            return dest
        self.say(f"  this WSL cannot write tar.gz ({(got.stderr or got.stdout).strip()[-200:]}); writing a plain tar")
        plain = dest[:-3] if dest.endswith(".gz") else dest + ".tar"
        self.must(self.wsl(["--export", distro, plain], timeout=6 * 3600), f"Exporting {distro}")
        return plain

    def build(self, out_dir: str, work_dir: Optional[str] = None, source: str = C.WSL_DISTRO, wsl_msi: Optional[str] = None) -> str:
        out_dir = os.path.abspath(out_dir)
        work = os.path.abspath(work_dir or os.path.join(out_dir, ".work"))
        if source not in self.distros():
            raise SetupError(f"There is no {source} on this PC: set up the AI here first (start Eko-DT once with the AI on), then make the pack.")
        if wsl_msi and not (os.path.isfile(wsl_msi) and wsl_msi.lower().endswith(".msi")):
            raise SetupError(f"{wsl_msi} is not an .msi file.")
        if os.path.exists(os.path.join(out_dir, MANIFEST)):
            raise SetupError(f"{out_dir} already holds a pack. Choose an empty folder.")
        os.makedirs(out_dir, exist_ok=True)
        os.makedirs(work, exist_ok=True)
        self.say(f"Free space for the build: {shutil.disk_usage(work).free / GIB:.0f} GB (about 3 times the distro's size is used while it runs)")
        was_running = source in self.distros(running=True)
        raw = os.path.join(work, "source.tar")
        started = time.monotonic()
        try:
            self.drop_build_distro()
            self.say(f"1/5 Stopping {source} and exporting it (the AI on this PC is off until the build ends)...")
            self.must(self.wsl(["--terminate", source]), f"Stopping {source}")
            self.must(self.wsl(["--export", source, raw], timeout=6 * 3600), f"Exporting {source}")
            unpacked = os.path.getsize(raw)
            self.say(f"  {unpacked / GIB:.1f} GB")
            self.say("2/5 Importing a temporary copy...")
            self.must(self.wsl(["--import", BUILD_DISTRO, os.path.join(work, BUILD_DISTRO), raw, "--version", "2"], timeout=3 * 3600), "Importing the copy")
            os.remove(raw)
            self.say("3/5 Cleaning the copy (other models, other images, the container, logs and caches)...")
            script = (CLEAN_SCRIPT.replace("__IMAGE__", C.IMAGE).replace("__MODEL__", C.MODEL).replace("__VOLUME__", C.VOLUME).replace("__CONTAINER__", C.CONTAINER))
            got = self.wsl(["-d", BUILD_DISTRO, "-u", "root", "--exec", "sh", "-s"], timeout=1800, stdin=script)
            for line in (got.stdout + got.stderr).strip().splitlines()[-20:]:
                self.say("  " + line)
            self.must(got, "Cleaning the copy")
            self.must(self.wsl(["--terminate", BUILD_DISTRO]), "Stopping the copy")
            self.say("4/5 Exporting the pack (compressing; this is the long step)...")
            made = self.export(BUILD_DISTRO, os.path.join(out_dir, DISTRO_FILE))
            self.drop_build_distro()
            self.say("5/5 Checksums...")
            manifest = {"format": FORMAT, "made": time.strftime("%Y-%m-%dT%H:%M:%S"), "image": C.IMAGE, "model": C.MODEL,
                        "distro": {"file": os.path.basename(made), "sha256": sha256_of(made, self.say), "size": os.path.getsize(made), "unpacked": unpacked},
                        "wsl_msi": None}
            if wsl_msi:
                dest = os.path.join(out_dir, MSI_FILE)
                shutil.copyfile(wsl_msi, dest)
                manifest["wsl_msi"] = {"file": MSI_FILE, "sha256": sha256_of(dest, self.say), "size": os.path.getsize(dest)}
            with open(os.path.join(out_dir, MANIFEST), "w", encoding="utf-8") as f:
                json.dump(manifest, f, indent=2)
        finally:
            self.drop_build_distro()
            shutil.rmtree(work, ignore_errors=True)
            if was_running:
                self.keep_alive(source)
        size = sum(os.path.getsize(os.path.join(out_dir, n)) for n in os.listdir(out_dir))
        self.say(f"The offline AI pack is ready: {out_dir} ({size / GIB:.1f} GB, {int(time.monotonic() - started) // 60} min). Put the folder next to the installer.")
        return out_dir
