"""macOS 13+ (Intel and Apple Silicon): Docker Engine inside a private Colima virtual machine (Apple's Virtualization framework), with no Homebrew, no Docker Desktop and no
administrator rights. Colima, Lima and the Docker command-line client are downloaded as pinned release binaries (tool-pins.txt, SHA-256 verified before use) into Eko-DT's own folder
and never installed system-wide. Colima runs as its own profile "ekodt" with its own home folder, so an existing Colima or Lima setup of the user is neither used nor changed.

STATUS: written and unit-tested with mocked commands only. It has NOT been run on a real Mac; in particular the Colima 0.10.3 + Lima 2.2.1 pairing and the location of the Colima
socket below are assumptions to verify (docs/archive/local-ai-setup-plan.md).
"""
import os
import shutil
import stat
import subprocess
from typing import Optional

from . import constants as C
from .downloader import extract, pin_for
from .errors import ApprovalDeclined, SetupError
from .runner import Result
from .setup_manager import Context

GIB = 1024 ** 3
MIN_RAM = int(7.5 * GIB)
MIN_FREE = 20 * GIB
PROFILE = "ekodt"
APPROVE = ("Eko-DT will download Colima, Lima and the Docker command-line tool (about 100 MB) into its own folder (no administrator rights, nothing is installed system-wide), "
           "start a small private Linux virtual machine for the AI service (about 6 GB of memory and 30 GB of disk at most), and download the AI model (about 2.5 GB). Any "
           "Docker or Colima you already use is not used or changed. Continue?")


class Strategy:
    name = "macos-colima"

    def tools(self, ctx: Context) -> str:
        return os.path.join(ctx.data_dir, "tools", "mac")

    def home(self, ctx: Context) -> str:
        return os.path.join(ctx.data_dir, "colima")

    def socket(self, ctx: Context) -> str:
        return os.path.join(self.home(ctx), PROFILE, "docker.sock")

    def bin(self, ctx: Context, name: str) -> str:
        return os.path.join(self.tools(ctx), "bin", name)

    def tool_env(self, ctx: Context) -> dict:
        """The environment for colima/limactl: its own tools first on PATH, its own home folder."""
        env = dict(ctx.env)
        env["PATH"] = os.pathsep.join([os.path.join(self.tools(ctx), "bin"), os.path.join(self.tools(ctx), "lima", "bin"), env.get("PATH", "")])
        env["COLIMA_HOME"] = self.home(ctx)
        return env

    def sysctl(self, ctx: Context, key: str) -> Optional[str]:
        got = ctx.run(["sysctl", "-n", key], timeout=10, env=None, stdin=None)
        return got.stdout.strip() if got.returncode == 0 else None

    def free_bytes(self, path: str) -> int:
        try:
            return shutil.disk_usage(path).free
        except OSError:
            return 1 << 62

    def check_prerequisites(self, ctx: Context) -> int:
        """Returns the memory (GB) to give the VM. Apple Silicon always has virtualization; an Intel Mac must report it."""
        ram = self.sysctl(ctx, "hw.memsize")
        if ram and ram.isdigit() and int(ram) < MIN_RAM:
            raise SetupError(f"This Mac has {int(ram) / GIB:.1f} GB of memory; the AI environment needs at least 8 GB. Nothing was installed.")
        if ctx.platform.arch == "x86_64" and self.sysctl(ctx, "kern.hv_support") != "1":
            raise SetupError("This Mac does not report hardware virtualization support, which the AI environment needs. Nothing was installed.")
        free = self.free_bytes(ctx.data_dir if os.path.isdir(ctx.data_dir) else os.path.expanduser("~"))
        if free < MIN_FREE:
            raise SetupError(f"There is not enough free disk space ({free / GIB:.0f} GB): about {MIN_FREE // GIB} GB are needed. Nothing was installed.")
        return 6 if (not ram or not ram.isdigit() or int(ram) >= 12 * GIB) else 4

    def installed(self, ctx: Context) -> bool:
        return all(os.path.isfile(self.bin(ctx, n)) for n in ("colima", "docker")) and os.path.isfile(os.path.join(self.tools(ctx), "lima", "bin", "limactl"))

    def install_tools(self, ctx: Context) -> None:
        if not ctx.approve(APPROVE):
            raise ApprovalDeclined("Nothing was installed: Eko-DT's private container environment was not set up. Start Eko-DT again when you are ready.")
        ctx.rep.user(C.MSG_INSTALLING)
        arch = f"macos-{ctx.platform.arch}"
        tools = self.tools(ctx)
        os.makedirs(os.path.join(tools, "bin"), exist_ok=True)
        down = os.path.join(ctx.data_dir, "downloads")
        colima = ctx.downloader(pin_for("colima", arch), os.path.join(down, "colima"), ctx.rep, label="Colima")
        shutil.copy2(colima, self.bin(ctx, "colima"))
        os.chmod(self.bin(ctx, "colima"), os.stat(self.bin(ctx, "colima")).st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
        lima = ctx.downloader(pin_for("lima", arch), os.path.join(down, "lima.tar.gz"), ctx.rep, label="Lima")
        extract(lima, os.path.join(tools, "lima"))
        docker = ctx.downloader(pin_for("docker-cli", arch), os.path.join(down, "docker-cli.tgz"), ctx.rep, label="the Docker command-line tool")
        scratch = os.path.join(tools, "docker-extract")
        extract(docker, scratch)
        shutil.copy2(os.path.join(scratch, "docker", "docker"), self.bin(ctx, "docker"))
        os.chmod(self.bin(ctx, "docker"), os.stat(self.bin(ctx, "docker")).st_mode | stat.S_IXUSR | stat.S_IXGRP | stat.S_IXOTH)
        shutil.rmtree(scratch, ignore_errors=True)
        if not self.installed(ctx):
            raise SetupError("The downloaded tools do not have the expected files. Nothing was started; start Eko-DT again, and if it keeps failing see the diagnostic log.")

    def colima_running(self, ctx: Context) -> bool:
        got = ctx.run([self.bin(ctx, "colima"), "status", "-p", PROFILE], timeout=60, env=self.tool_env(ctx), stdin=None)
        return got.returncode == 0

    def start_colima(self, ctx: Context, memory: int) -> None:
        cmd = [self.bin(ctx, "colima"), "start", "-p", PROFILE, "--runtime", "docker", "--vm-type", "vz", "--cpu", "2", "--memory", str(memory), "--disk", "30",
               "--arch", "aarch64" if ctx.platform.arch == "arm64" else "x86_64"]
        got = ctx.run(cmd, timeout=1800, env=self.tool_env(ctx), stdin=None)
        if got.returncode != 0:
            ctx.rep.error("colima start failed: " + (got.stderr or got.stdout).strip()[-800:])
            raise SetupError("The private container environment could not be started. Restart the Mac and start Eko-DT again; if it keeps failing, see the diagnostic log.")

    def prepare(self, ctx: Context) -> list:
        memory = self.check_prerequisites(ctx)
        if not self.installed(ctx):
            self.install_tools(ctx)
        if not self.colima_running(ctx):
            ctx.rep.user(C.MSG_INSTALLING)
            self.start_colima(ctx, memory)
        sock = self.socket(ctx)
        if not os.path.exists(sock):
            ctx.rep.warn(f"the Colima socket {sock} was not found right after the start")
        return [self.bin(ctx, "docker"), "--config", os.path.join(ctx.data_dir, "docker-config"), "--host", f"unix://{sock}"]

    def hint_unreachable(self, ctx: Context) -> str:
        return "The container environment runs, but this Mac could not reach the AI service on 127.0.0.1:11435; a VPN or firewall tool may be blocking local connections."
