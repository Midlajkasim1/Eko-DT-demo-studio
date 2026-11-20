/**
 * What "Export with FIN Backend" ships. The files themselves are read at build time by scripts/exportAssets.ts and reach the Studio as export-assets.json (dev server and
 * production build alike); this file only names them, so a test can check the list against the backend's real imports (backend/tests/test_backend_export.py).
 */
export const BACKEND_EXPORT_FILES = [
  'main.py',
  'fin_client.py',
  'eko_chat.py',
  'eko_chat_router.py',
  'eko_chat_llm.py',
  'eko_chat_capabilities.py',
  'eko_chat_trace.py',
  'eko_chat_context.py',
  'eko_chat_analytics.py',
  'eko_chat_planner.py',
  'eko_chat_text_ar.py',
  'eko_chat_spelling.py',
  'eko_chat_periods.py',
  'eko_chat_docs.py',
  'workorders.py',
  'point_control.py',
  'notifications.py',
  'fdd_recommendations.py',
  'start_viewer.py',
  'config_overlay.py',
  // The automatic local AI setup (Docker Engine in a private WSL distro / Colima / Ubuntu, Ollama in a container, qwen3:4b) that the three launchers run with
  // `python -m local_ai.cli run`. uv-pins.txt and tool-pins.txt hold the pinned download checksums the setup verifies. The OLD offline setup (local_ai_setup.py,
  // local_ai_docker.py, which could start or install Docker Desktop) is not shipped and was removed from the repository (git tag pre-legacy-cleanup has it).
  'local_ai/__init__.py',
  'local_ai/constants.py',
  'local_ai/errors.py',
  'local_ai/runner.py',
  'local_ai/logger.py',
  'local_ai/setup_state.py',
  'local_ai/platform_detector.py',
  'local_ai/docker_manager.py',
  'local_ai/ollama_manager.py',
  'local_ai/health_check.py',
  'local_ai/python_env.py',
  'local_ai/config_policy.py',
  'local_ai/setup_manager.py',
  'local_ai/downloader.py',
  'local_ai/docker_install.py',
  'local_ai/windows_setup.py',
  'local_ai/macos_setup.py',
  'local_ai/linux_setup.py',
  'local_ai/cli.py',
  'local_ai/bootstrap_uv.ps1',
  'local_ai/bootstrap_uv.sh',
  'local_ai/tool-pins.txt',
  'local_ai/uv-pins.txt',
  'requirements.txt',
  'requirements.lock',
  'login.html',
  'om-warranty.json',
]

/** backend/config.json is shipped too, but the export rewrites its connection fields from the project (exportedSiteConfig), so it is not part of the plain file list. */
export const BACKEND_CONFIG_FILE = 'config.json'

/** Files read from launchers/ into the ZIP's root: the three launchers, the user guide and the file check. */
export const DISTRIBUTION_ROOT_FILES = [
  'Start_Viewer_Windows.bat',
  'Start_Viewer_Mac.command',
  'Start_Viewer_Linux.sh',
  'Start_Here.txt',
  'Verify_Files.bat',
  'Verify_Files.ps1',
]

export const EXPORT_ASSETS_FORMAT = 1
