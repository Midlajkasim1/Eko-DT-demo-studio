#!/bin/sh
# Double-click to start Eko-DT on a Mac (Intel or Apple Silicon, macOS 13 or newer).
cd "$(dirname "$0")" || exit 1
echo "============================================"
echo "  EKO Digital Twin Viewer + FIN Backend"
echo "============================================"
echo
echo "Preparing Eko-DT. The first start installs what it needs and downloads the AI model"
echo "(this can take a while); later starts take a few seconds."
echo
data="${EKO_DT_DATA:-$HOME/Library/Application Support/EKO-DT}"
export EKO_DT_DATA="$data"
uv=$(sh backend/local_ai/bootstrap_uv.sh) || {
  echo
  echo "Setup could not continue. Please check the diagnostic log:"
  echo "  $data/logs/setup.log"
  exit 1
}
export EKO_DT_UV="$uv"
export UV_PYTHON_INSTALL_DIR="$data/python"
export UV_CACHE_DIR="$data/uv-cache"
export UV_PYTHON_PREFERENCE=only-managed
cd backend || exit 1
"$uv" run --no-project --python 3.12 python -m local_ai.cli run
code=$?
if [ "$code" -ne 0 ]; then
  echo
  echo "Setup could not continue. Please check the diagnostic log:"
  echo "  $data/logs/setup.log"
fi
exit "$code"
