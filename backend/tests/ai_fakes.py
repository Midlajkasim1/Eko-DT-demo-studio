"""Fakes for the tests of backend/local_ai: a stateful Docker Engine simulator and a scripted platform strategy. Nothing here installs, downloads or starts anything real; every
command that would be run is recorded in `log`."""
import json
import os
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

from local_ai import constants as C  # noqa: E402
from local_ai.runner import Result  # noqa: E402


class FakeEngine:
    """Answers `<prefix> docker-subcommand ...` like a Docker Engine would, from its state. It is the Runner of DockerManager."""

    def __init__(self, prefix=("fake-engine",), os_name="Ubuntu 24.04.1 LTS", name="ekodt"):
        self.prefix = list(prefix)
        self.up, self.os_name, self.name = True, os_name, name
        self.no_server = False                  # answers `info` with an empty server version (an engine that did not really start)
        self.images, self.volumes = set(), set()
        self.container = None                   # {"running", "image", "bindings", "mounts"}
        self.port_held = False                  # something that is not our container listens on the host port
        self.pull_fails, self.start_fails, self.run_error = False, False, None
        self.hang_on = set()                    # subcommands that never answer
        self.log = []

    def __call__(self, cmd, timeout=120, env=None, stdin=None):
        assert list(cmd[:len(self.prefix)]) == self.prefix, f"a command that does not go through the platform's own engine: {cmd}"
        args = [str(a) for a in cmd[len(self.prefix):]]
        self.log.append(args)
        sub = args[0]
        if sub in self.hang_on:
            import subprocess
            raise subprocess.TimeoutExpired(cmd, timeout)
        if sub == "info":
            if not self.up:
                return Result(1, "", "Cannot connect to the Docker daemon")
            return Result(0, "|" if self.no_server else f"29.0.1|{self.os_name}|{self.name}")
        if not self.up:
            return Result(1, "", "Cannot connect to the Docker daemon")
        if sub == "image":
            return Result(0 if args[2] in self.images else 1, "", "no such image")
        if sub == "pull":
            if self.pull_fails:
                return Result(1, "", "network unreachable")
            self.images.add(args[1])
            return Result(0, "pulled")
        if sub == "volume":
            if args[1] == "inspect":
                return Result(0 if args[2] in self.volumes else 1)
            if args[1] == "create":
                self.volumes.add(args[2])
                return Result(0)
        if sub == "container" and args[1] == "inspect":
            c = self.container
            if not c:
                return Result(1, "", "No such container")
            return Result(0, json.dumps([{"State": {"Running": c["running"]}, "Config": {"Image": c["image"]}, "HostConfig": {"PortBindings": c["bindings"]}, "Mounts": c["mounts"]}]))
        if sub == "run":
            if self.run_error:
                return Result(125, "", self.run_error)
            if self.port_held:
                return Result(125, "", f"Bind for {C.HOST}:{C.HOST_PORT} failed: port is already allocated")
            publish = args[args.index("-p") + 1]
            host_ip, host_port, cport = publish.split(":")
            volume = args[args.index("-v") + 1].split(":")[0]
            self.container = {"running": True, "image": args[-1], "bindings": {f"{cport}/tcp": [{"HostIp": host_ip, "HostPort": host_port}]},
                              "mounts": [{"Name": volume, "Destination": "/root/.ollama"}], "args": args}
            return Result(0, "cid")
        if sub == "start":
            if self.start_fails:
                return Result(1, "", "start failed")
            self.container["running"] = True
            return Result(0)
        if sub == "rm":
            assert args[1:] == ["-f", C.CONTAINER], f"only Eko-DT's own container may be removed: {args}"
            self.container = None
            return Result(0)
        if sub == "logs":
            return Result(0, "log line")
        raise AssertionError(f"a docker command Eko-DT must never run: {args}")

    # ── what the tests look at ──
    def ran(self, *prefix):
        return [a for a in self.log if a[:len(prefix)] == list(prefix)]

    def probe(self, host, port):
        """The port probe of DockerManager: something listens when our container runs, or when another program holds the port."""
        return self.port_held or bool(self.container and self.container["running"])


class FakeStrategy:
    """A platform strategy that has 'prepared' the runtime: it returns the engine's prefix, or raises what a real one could."""
    name = "fake"

    def __init__(self, engine, raises=None):
        self.engine, self.raises, self.calls = engine, raises, 0

    def prepare(self, ctx):
        self.calls += 1
        if self.raises is not None:
            exc, self.raises = self.raises, None            # only the first call fails: the next launch (after a restart, an approval) works
            raise exc
        return self.engine.prefix


def temp_dir():
    d = tempfile.TemporaryDirectory()
    return d
