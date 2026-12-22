"""The one place that says what Eko-DT's managed AI is. Every platform and the backend use these values; nothing platform-specific lives here."""
import os
import sys

IMAGE = "ollama/ollama:0.40.16"            # pinned official image; never "latest"
CONTAINER = "eko-dt-ollama"
VOLUME = "eko-dt-ollama-data"              # holds the model; never removed by Eko-DT
LABEL = "eko.managed=1"
HOST = "127.0.0.1"                         # the published API is bound to loopback only
HOST_PORT = 11435
CONTAINER_PORT = 11434
BASE_URL = f"http://{HOST}:{HOST_PORT}"    # the ONLY Ollama endpoint Eko-DT uses
NATIVE_OLLAMA_PORT = 11434                 # a native Ollama's default port: Eko-DT never talks to it
MODEL = "qwen3:4b-instruct"                # Qwen3 4B, the build that answers directly (Ollama's plain "qwen3:4b" is now the thinking build: slow, often no answer)
OLD_MODELS = ("qwen3:4b",)                 # what earlier releases downloaded and saved: a saved one is the release's old default, not an operator's choice
PYTHON_VERSION = "3.12"
UV_VERSION = "0.12.23"                     # pinned in uv-pins.txt together with the SHA-256 of every release archive
WSL_DISTRO = "EkoDT-Ubuntu"                # Windows: the dedicated distro (the user's own distros are never touched)
APP_DIR_NAME = "EKO-DT"
PROXY_VARS = ("HTTP_PROXY", "HTTPS_PROXY", "NO_PROXY", "http_proxy", "https_proxy", "no_proxy")

# what the user is told (everything else goes to the log)
MSG_PREPARING = "Preparing the AI environment..."
MSG_INSTALLING = "Installing required components..."
MSG_DOWNLOADING = "Downloading the AI model..."
MSG_VERIFYING = "Verifying the AI service..."
MSG_READY = "Eko-DT is ready."
MSG_FAILED = "Setup could not continue. Please check the diagnostic log."


def app_data_dir(env=None, platform=None) -> str:
    """Where logs, setup state, tools and the Python environment live (never inside the extracted Eko-DT folder, so an update does not lose them)."""
    env = os.environ if env is None else env
    platform = sys.platform if platform is None else platform
    if env.get("EKO_DT_DATA"):                      # an explicit folder (a machine with a small system drive); the launchers and the uv bootstrap honour it too
        return env["EKO_DT_DATA"]
    home = env.get("USERPROFILE") or env.get("HOME") or os.path.expanduser("~")
    if platform.startswith("win"):
        return os.path.join(env.get("LOCALAPPDATA") or os.path.join(home, "AppData", "Local"), APP_DIR_NAME)
    if platform == "darwin":
        return os.path.join(home, "Library", "Application Support", APP_DIR_NAME)
    return os.path.join(env.get("XDG_DATA_HOME") or os.path.join(home, ".local", "share"), APP_DIR_NAME)


def is_native_ollama(url: str) -> bool:
    """True when `url` is the native Ollama of THIS computer (loopback, port 11434). Eko-DT's own container answers on 11435 and a server on another host is somebody else's
    configuration; only the native one is refused, by every client the backend has."""
    import ipaddress
    from urllib.parse import urlsplit
    try:
        parts = urlsplit(str(url or "").strip())
        host, port = (parts.hostname or "").lower(), parts.port
    except ValueError:
        return False
    if port != NATIVE_OLLAMA_PORT:
        return False
    if host in ("localhost", "0.0.0.0", ""):
        return True
    try:
        return ipaddress.ip_address(host).is_loopback
    except ValueError:
        return False
