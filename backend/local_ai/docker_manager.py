"""Eko-DT's Ollama container, through whichever Docker Engine the platform prepared (Docker Engine CE in the WSL distro EkoDT-Ubuntu, in Colima, or on Linux).

`prefix` is how the platform reaches that engine's docker CLI (for example ["wsl", "-d", "EkoDT-Ubuntu", "-u", "root", "--", "docker"]). The Docker CLI of Docker Desktop is never
reached this way, and an engine that turns out to be Docker Desktop is refused. Eko-DT only ever runs these docker subcommands: info, image inspect / pull, volume inspect /
create, container inspect / start / run / logs, and `rm -f eko-dt-ollama` (its own container, to recreate it). It never removes a volume, never prunes, never touches any other
container, image or volume: the model lives in the volume eko-dt-ollama-data and survives everything.
"""
import json
import subprocess
from dataclasses import dataclass
from typing import Callable, Optional

from . import constants as C
from .errors import PortConflict, SetupError
from .logger import Reporter, describe
from .runner import Result, Runner, subprocess_runner, tcp_listening


@dataclass
class EngineInfo:
    version: str
    os_name: str
    name: str


@dataclass
class ContainerInfo:
    running: bool
    image: str
    publishes: bool              # 127.0.0.1:11435 -> 11434/tcp, and nothing wider
    has_volume: bool             # the named volume holds /root/.ollama

    @property
    def matches(self) -> bool:
        return self.image == C.IMAGE and self.publishes and self.has_volume


class DockerManager:
    def __init__(self, prefix: list, run: Runner = subprocess_runner, reporter: Optional[Reporter] = None,
                 probe: Callable[[str, int], bool] = tcp_listening, env: Optional[dict] = None):
        self.prefix, self.run, self.rep, self.probe, self.env = list(prefix), run, reporter or Reporter(), probe, env

    # ── commands ──
    def cmd(self, args: list, timeout: float = 120, stdin: Optional[str] = None) -> Result:
        full = self.prefix + [str(a) for a in args]
        self.rep.debug("run: " + describe(full))
        try:
            got = self.run(full, timeout=timeout, env=self.env, stdin=stdin)
        except subprocess.TimeoutExpired:
            self.rep.debug(f"timeout after {timeout}s")
            raise SetupError("Docker did not respond (a Docker command took longer than "
                             f"{timeout:.0f} seconds). The container runtime may still be starting or may be stuck: wait a minute and start Eko-DT again; if it keeps failing, "
                             "restart the computer. Until then Eko-DT answers with rules only.") from None
        except OSError as exc:
            raise SetupError(f"The container runtime could not be run ({type(exc).__name__}). Start Eko-DT again; if it keeps failing, check the diagnostic log.") from None
        if got.returncode != 0:
            self.rep.debug(f"exit {got.returncode}: {(got.stderr or got.stdout).strip()[-600:]}")
        return got

    # ── the engine ──
    def engine(self) -> Optional[EngineInfo]:
        """The engine's facts when it answers (with a real server version), None when it is down. Docker Desktop is refused."""
        got = self.cmd(["info", "--format", "{{.ServerVersion}}|{{.OperatingSystem}}|{{.Name}}"], timeout=30)
        if got.returncode != 0:
            return None
        version, _, rest = got.stdout.strip().partition("|")
        os_name, _, name = rest.partition("|")
        if not version.strip():
            return None
        if "docker desktop" in os_name.lower() or name.strip().lower() == "docker-desktop":
            raise SetupError("The Docker engine found is Docker Desktop. Eko-DT does not use Docker Desktop: it prepares its own Docker Engine. Nothing was changed.")
        return EngineInfo(version.strip(), os_name.strip(), name.strip())

    # ── image and volume ──
    def image_present(self) -> bool:
        return self.cmd(["image", "inspect", C.IMAGE], timeout=30).returncode == 0

    def ensure_image(self) -> bool:
        """True when the image had to be downloaded (about 3 GB the first time; nothing happens when it is already there)."""
        if self.image_present():
            return False
        self.rep.user(C.MSG_INSTALLING)
        got = self.cmd(["pull", C.IMAGE], timeout=3600)
        if got.returncode != 0:
            raise SetupError(f"The Ollama image {C.IMAGE} could not be downloaded. Check the internet connection and the proxy settings, then start Eko-DT again.")
        return True

    def ensure_volume(self) -> None:
        if self.cmd(["volume", "inspect", C.VOLUME], timeout=30).returncode != 0:
            if self.cmd(["volume", "create", C.VOLUME], timeout=60).returncode != 0:
                raise SetupError(f"The model storage ({C.VOLUME}) could not be created. Check the diagnostic log.")

    # ── the container ──
    def container(self) -> Optional[ContainerInfo]:
        got = self.cmd(["container", "inspect", C.CONTAINER], timeout=30)
        if got.returncode != 0:
            return None
        try:
            data = json.loads(got.stdout)
            item = data[0] if isinstance(data, list) else data
            state, config, host = item.get("State") or {}, item.get("Config") or {}, item.get("HostConfig") or {}
            bindings = host.get("PortBindings") or {}
            wanted = bindings.get(f"{C.CONTAINER_PORT}/tcp") or []
            publishes = (len(bindings) == 1 and len(wanted) == 1 and wanted[0].get("HostIp") == C.HOST and str(wanted[0].get("HostPort")) == str(C.HOST_PORT))
            has_volume = any(m.get("Name") == C.VOLUME and m.get("Destination") == "/root/.ollama" for m in (item.get("Mounts") or []))
            return ContainerInfo(bool(state.get("Running")), str(config.get("Image") or ""), publishes, has_volume)
        except (ValueError, AttributeError, IndexError, TypeError):
            return ContainerInfo(False, "", False, False)           # unreadable: not ours as specified, so it is recreated

    def remove_container(self) -> None:
        """Only Eko-DT's own container (its model is in the volume, which stays)."""
        self.cmd(["rm", "-f", C.CONTAINER], timeout=120)

    def _port_conflict(self) -> PortConflict:
        return PortConflict(f"Port {C.HOST_PORT} on this computer is used by another program, so Eko-DT's AI service cannot start. Eko-DT will not use that program or another port. "
                            f"Close whatever uses port {C.HOST_PORT} (it may be another Docker container or an old Eko-DT test setup), then start Eko-DT again.")

    def run_container(self, gpu: bool = False, proxy_env: Optional[dict] = None) -> None:
        if self.probe(C.HOST, C.HOST_PORT):
            raise self._port_conflict()
        args = ["run", "-d", "--name", C.CONTAINER, "--restart", "unless-stopped", "--label", C.LABEL, "-p", f"{C.HOST}:{C.HOST_PORT}:{C.CONTAINER_PORT}",
                "-v", f"{C.VOLUME}:/root/.ollama"]
        if gpu:
            args += ["--gpus", "all"]
        for name, value in sorted((proxy_env or {}).items()):
            if name in C.PROXY_VARS and value:
                args += ["-e", f"{name}={value}"]                      # the model download follows the machine's proxy; the value is never logged
        got = self.cmd(args + [C.IMAGE], timeout=300)
        if got.returncode != 0:
            text = (got.stderr or got.stdout).lower()
            if any(w in text for w in ("port is already allocated", "address already in use", "bind for")):
                raise self._port_conflict()
            raise SetupError("The Ollama container could not be created. Check the diagnostic log.")

    def ensure_container(self, gpu: bool = False, proxy_env: Optional[dict] = None) -> str:
        """Makes sure eko-dt-ollama exists as specified and runs. Returns what was done: "running", "started", "created" or "recreated"."""
        self.ensure_volume()
        info = self.container()
        if info is None:
            self.run_container(gpu, proxy_env)
            return "created"
        if not info.matches:
            self.rep.info("The Ollama container differs from the pinned specification; recreating it (the model storage is kept).")
            self.remove_container()
            self.run_container(gpu, proxy_env)
            return "recreated"
        if info.running:
            return "running"
        if self.probe(C.HOST, C.HOST_PORT):
            # our container is stopped, so whatever listens here is not it: starting would leave Eko-DT talking to that other program (the container's own port would not be reachable)
            raise self._port_conflict()
        if self.cmd(["start", C.CONTAINER], timeout=120).returncode == 0:
            return "started"
        self.rep.info("The container did not start; recreating it (the model storage is kept).")
        self.remove_container()
        self.run_container(gpu, proxy_env)
        return "recreated"

    def logs_tail(self, lines: int = 40) -> str:
        got = self.cmd(["logs", "--tail", str(lines), C.CONTAINER], timeout=30)
        return (got.stdout + got.stderr)[-3000:]
