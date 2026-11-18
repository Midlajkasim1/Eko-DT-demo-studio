"""Downloads that are verified before anything uses them: the pinned tools of tool-pins.txt (and the pinned uv, which the launchers fetch with the same rule). A file whose SHA-256
differs from the pin is deleted and never used; only https is accepted; archives are unpacked without letting a name leave the target folder."""
import hashlib
import os
import tarfile
import urllib.parse
import urllib.request
import zipfile
from dataclasses import dataclass
from typing import Callable, Optional

from .errors import SetupError
from .logger import Reporter

CHUNK = 1024 * 1024
HERE = os.path.dirname(os.path.abspath(__file__))


@dataclass(frozen=True)
class Pin:
    sha256: str
    url: str


def read_pins(path: str = os.path.join(HERE, "tool-pins.txt")) -> dict:
    """{(name, "os-arch"): Pin} from a pins file (lines: name os-arch sha256 url; # comments)."""
    out = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            name, platform, digest, url = line.split()
            out[(name, platform)] = Pin(digest.lower(), url)
    return out


def pin_for(name: str, platform: str, pins: Optional[dict] = None) -> Pin:
    got = (pins if pins is not None else read_pins()).get((name, platform))
    if got is None:
        raise SetupError(f"There is no pinned download of {name} for {platform}.")
    return got


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(CHUNK), b""):
            h.update(chunk)
    return h.hexdigest()


def download_verified(pin: Pin, dest: str, rep: Optional[Reporter] = None, opener: Optional[Callable] = None, label: str = "") -> str:
    """`dest`, holding exactly the pinned bytes. A file already there with the right hash is reused (nothing is downloaded); a wrong one is replaced; a download that does not match
    the pin is deleted and refused. Uses the machine's own proxy settings."""
    rep = rep or Reporter()
    if urllib.parse.urlsplit(pin.url).scheme != "https":
        raise SetupError("Only https downloads are allowed.")
    if os.path.isfile(dest) and sha256_file(dest) == pin.sha256:
        rep.info(f"{label or os.path.basename(dest)}: already downloaded and verified")
        return dest
    os.makedirs(os.path.dirname(dest) or ".", exist_ok=True)
    part = dest + ".part"
    host = urllib.parse.urlsplit(pin.url).hostname
    rep.info(f"downloading {label or os.path.basename(dest)} from {host}")
    h, size, last = hashlib.sha256(), 0, -1
    try:
        with (opener or urllib.request.urlopen)(pin.url, timeout=60) as resp, open(part, "wb") as out:
            total = int(resp.headers.get("Content-Length") or 0) if hasattr(resp, "headers") else 0
            for chunk in iter(lambda: resp.read(CHUNK), b""):
                h.update(chunk)
                out.write(chunk)
                size += len(chunk)
                if total and size * 10 // total != last:
                    last = size * 10 // total
                    rep.info(f"{label or os.path.basename(dest)}: {size * 100 // total}%")
    except (OSError, ValueError) as exc:
        _remove(part)
        raise SetupError(f"{label or 'A required download'} could not be downloaded ({type(exc).__name__}). Check the internet connection and the proxy settings, then start Eko-DT again.") from None
    if h.hexdigest() != pin.sha256:
        _remove(part)
        rep.error(f"checksum mismatch for {pin.url}: got {h.hexdigest()}")
        raise SetupError(f"{label or 'A download'} does not match its pinned checksum, so it was deleted and not used. Nothing was installed. Try again; if it keeps failing, "
                         "a network device may be changing downloads (see the diagnostic log).")
    os.replace(part, dest)
    return dest


def _remove(path: str) -> None:
    try:
        os.remove(path)
    except OSError:
        pass


def _inside(root: str, name: str) -> bool:
    target = os.path.abspath(os.path.join(root, name))
    return target == root or target.startswith(root + os.sep)


def extract(archive: str, dest: str) -> list:
    """Unpacks a .zip / .tar.gz / .tgz into `dest` (created). A member that would land outside `dest`, an absolute name or a link that points outside is refused for the whole archive."""
    dest = os.path.abspath(dest)
    os.makedirs(dest, exist_ok=True)
    names = []
    if archive.endswith(".zip"):
        with zipfile.ZipFile(archive) as z:
            for info in z.infolist():
                if os.path.isabs(info.filename) or not _inside(dest, info.filename):
                    raise SetupError("A downloaded archive tried to write outside its folder, so it was refused. Nothing was installed.")
            z.extractall(dest)
            names = z.namelist()
    elif archive.endswith((".tar.gz", ".tgz")):
        with tarfile.open(archive, "r:gz") as t:
            for m in t.getmembers():
                link_ok = True
                if m.issym() or m.islnk():
                    base = dest if m.islnk() else os.path.dirname(os.path.join(dest, m.name))
                    link_ok = not os.path.isabs(m.linkname) and _inside(dest, os.path.relpath(os.path.join(base, m.linkname), dest))
                if os.path.isabs(m.name) or not _inside(dest, m.name) or not link_ok or m.isdev():
                    raise SetupError("A downloaded archive tried to write outside its folder, so it was refused. Nothing was installed.")
            t.extractall(dest)
            names = t.getnames()
    else:
        raise SetupError("Unsupported archive type.")
    return names
