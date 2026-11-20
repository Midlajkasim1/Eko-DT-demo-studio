"""Installing Docker Engine CE on Ubuntu from Docker's OFFICIAL apt repository, exactly as Docker's documentation describes (https://docs.docker.com/engine/install/ubuntu/). One script,
written here (never downloaded), shared by Windows (run as root inside the dedicated WSL distro) and Linux (run with sudo). Docker's signing key is downloaded over https and its
fingerprint is checked against the published one before the repository is trusted; if it differs, nothing is installed and the key is deleted.

Docker Desktop is not involved; only the engine, its CLI and containerd are installed, and the daemon listens on its local unix socket only.
"""
KEY_URL = "https://download.docker.com/linux/ubuntu/gpg"
REPO_URL = "https://download.docker.com/linux/ubuntu"
# Docker's published signing key fingerprint (docs.docker.com: "9DC8 5822 9FC7 DD38 854A E2D8 8D81 803C 0EBF CD88")
KEY_FINGERPRINT = "9DC858229FC7DD38854AE2D88D81803C0EBFCD88"
PACKAGES = "docker-ce docker-ce-cli containerd.io"


def ubuntu_install_script(upgrade: bool = False, systemd: bool = True) -> str:
    """The shell script (POSIX sh, run as root). `upgrade`: apt-get upgrade first (the WSL image is older than the latest updates). `systemd`: False in a WSL distro where systemd
    is not running: the service is then neither enabled nor checked here (the caller starts dockerd itself). A machine proxy is not written into the script: the caller passes it
    as the process environment, which apt and curl read."""
    lines = [
        "set -eu",
        "export DEBIAN_FRONTEND=noninteractive",
        "log() { echo \"[eko-dt] $*\"; }",
        ". /etc/os-release",
        '[ "${ID:-}" = "ubuntu" ] || { echo "not Ubuntu: refusing to install" >&2; exit 20; }',
        'case "${VERSION_ID:-}" in 22.04|24.04) ;; *) echo "unsupported Ubuntu release ${VERSION_ID:-?}: refusing to install" >&2; exit 21;; esac',
        "log 'updating the package index'",
        "apt-get update -y",
    ]
    if upgrade:
        lines += ["log 'updating installed packages'", 'apt-get -y -o Dpkg::Options::="--force-confold" upgrade']
    lines += [
        "apt-get install -y ca-certificates curl gnupg",
        "install -m 0755 -d /etc/apt/keyrings",
        f"log 'downloading Docker signing key from {KEY_URL}'",
        f"curl -fsSL {KEY_URL} -o /etc/apt/keyrings/docker.asc",
        "chmod a+r /etc/apt/keyrings/docker.asc",
        "# the key must be exactly Docker's published one",
        "got=$(gpg --show-keys --with-colons /etc/apt/keyrings/docker.asc | awk -F: '/^fpr:/ {print $10}')",
        f'echo "$got" | grep -qx {KEY_FINGERPRINT} || {{ rm -f /etc/apt/keyrings/docker.asc; echo "Docker signing key fingerprint mismatch: nothing was installed" >&2; exit 22; }}',
        f'echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] {REPO_URL} ${{VERSION_CODENAME}} stable" > /etc/apt/sources.list.d/docker.list',
        "apt-get update -y",
        "log 'installing Docker Engine'",
        f"apt-get install -y {PACKAGES}",
    ]
    lines += ["systemctl enable --now docker", "docker info >/dev/null", "log 'Docker Engine is running'"] if systemd else ["log 'Docker Engine is installed'"]
    return "\n".join(lines) + "\n"
