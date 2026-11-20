"""Ubuntu 22.04 / 24.04: Docker Engine CE straight on the machine, installed from Docker's official apt repository (docker_install.py, signing key fingerprint verified) when it is not
there yet. Other distributions are refused by the platform detector before anything runs.

Administrator rights: only `sudo`, with the user's consent and the normal sudo password prompt. The docker CLI is reached through `sudo -n docker --host unix:///var/run/docker.sock`:
the explicit native socket means a Docker Desktop for Linux (another context) is never reached, and Eko-DT does not add the user to the `docker` group (that is root-equivalent).

STATUS: written and unit-tested with mocked commands only. It has NOT been run on a real Ubuntu machine.
"""
import os
import time
from typing import Optional

from . import constants as C
from .docker_install import ubuntu_install_script
from .errors import ApprovalDeclined, SetupError
from .setup_manager import Context

SOCKET = "unix:///var/run/docker.sock"
APPROVE = ("Eko-DT needs Docker Engine for its AI service. It will be installed from Docker's official repository (this asks for your administrator password through sudo), "
           "then Eko-DT downloads the AI model (about 2.5 GB). Docker Desktop is not used. Continue?")


class Strategy:
    name = "linux-docker-engine"

    def is_root(self, ctx: Context) -> bool:
        return hasattr(os, "geteuid") and os.geteuid() == 0

    def sudo(self, ctx: Context) -> list:
        return [] if self.is_root(ctx) else ["sudo"]

    def docker_installed(self, ctx: Context) -> bool:
        return ctx.run(["docker", "--version"], timeout=30, env=None, stdin=None).returncode == 0

    def service_active(self, ctx: Context) -> bool:
        return ctx.run(["systemctl", "is-active", "docker"], timeout=30, env=None, stdin=None).stdout.strip() == "active"

    def authenticate(self, ctx: Context) -> None:
        """One sudo password prompt (on the terminal), cached by sudo for the commands that follow."""
        if self.is_root(ctx):
            return
        got = ctx.run(["sudo", "-v"], timeout=300, env=None, stdin=None)
        if got.returncode != 0:
            raise ApprovalDeclined("Administrator approval (sudo) was not given, so nothing was installed or started. Start Eko-DT again when you are ready.")

    def install(self, ctx: Context) -> None:
        if not ctx.approve(APPROVE):
            raise ApprovalDeclined("Nothing was installed: Docker Engine was not set up. Start Eko-DT again when you are ready.")
        self.authenticate(ctx)
        ctx.rep.user(C.MSG_INSTALLING)
        proxy = [f"{k}={v}" for k, v in sorted(ctx.env.items()) if k in C.PROXY_VARS and v]
        cmd = self.sudo(ctx) + (["env"] + proxy if proxy else []) + ["sh", "-s"]
        got = ctx.run(cmd, timeout=3600, env=None, stdin=ubuntu_install_script(upgrade=False))
        ctx.rep.info("docker install script: " + (got.stdout + got.stderr).strip()[-1200:])
        if got.returncode == 22:
            raise SetupError("Docker's signing key could not be verified, so Docker Engine was not installed. Nothing was changed.")
        if got.returncode != 0:
            raise SetupError("Docker Engine could not be installed. Check the internet connection and the proxy settings, then start Eko-DT again; details are in the diagnostic log.")

    def start_service(self, ctx: Context) -> None:
        self.authenticate(ctx)
        got = ctx.run(self.sudo(ctx) + ["systemctl", "enable", "--now", "docker"], timeout=120, env=None, stdin=None)
        if got.returncode != 0:
            raise SetupError("The Docker service could not be started. Restart the computer and start Eko-DT again; see the diagnostic log.")
        deadline = time.monotonic() + 60
        while not self.service_active(ctx):
            if time.monotonic() > deadline:
                raise SetupError("The Docker service did not start. Restart the computer and start Eko-DT again; see the diagnostic log.")
            time.sleep(1.0)

    def prepare(self, ctx: Context) -> list:
        if not self.docker_installed(ctx):
            self.install(ctx)
        elif not self.service_active(ctx):
            self.start_service(ctx)
        else:
            self.authenticate(ctx)                   # the docker commands below run through sudo
        return self.sudo(ctx) + (["-n"] if not self.is_root(ctx) else []) + ["docker", "--host", SOCKET]

    def hint_unreachable(self, ctx: Context) -> str:
        return "The container is running but this computer could not reach it on 127.0.0.1:11435; a firewall may be blocking local connections."
