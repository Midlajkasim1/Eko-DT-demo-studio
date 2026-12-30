/**
 * What "Export with FIN Backend" ships. The files themselves are read at build time by scripts/exportAssets.ts and reach the Studio as export-assets.json (dev server and
 * production build alike); this file only names them. Keep it in step with the backend's real imports: a module an exported file imports that is missing here makes the exported backend fail at start with ModuleNotFoundError.
 */
export const BACKEND_EXPORT_FILES = [
  'main.py',
  'fin/__init__.py',
  'fin/client.py',
  'eko_chat/__init__.py',
  'eko_chat/router.py',
  'eko_chat/llm.py',
  'eko_chat/capabilities.py',
  'eko_chat/trace.py',
  'eko_chat/context.py',
  'eko_chat/analytics.py',
  'eko_chat/planner.py',
  'eko_chat/text_ar.py',
  'eko_chat/spelling.py',
  'eko_chat/periods.py',
  'eko_chat/docs.py',
  'workorders/__init__.py',
  'point_control/__init__.py',
  'notifications/__init__.py',
  'recommendations/__init__.py',
  'start_viewer.py',
  'config_overlay.py',
  'site_defaults.py',
  // The automatic local AI setup (Docker Engine in a private WSL distro / Colima / Ubuntu, Ollama in a container, qwen3:4b-instruct) that the three launchers run with
  // `python -m local_ai.cli run`. uv-pins.txt and tool-pins.txt hold the pinned download checksums the setup verifies. The OLD offline setup (local_ai_setup.py,
  // local_ai_docker.py, which could start or install Docker Desktop) is not shipped and was removed from the repository (git tag pre-legacy-cleanup has it).
  'local_ai/__init__.py',
  'local_ai/ai_pack.py',
  'local_ai/bundle.py',
  'local_ai/desktop.py',
  'local_ai/tray.py',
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
]

/** Shipped only when an export holds several projects: start_viewer.py starts it instead of main.py when projects.json exists */
export const MULTI_PROJECT_BACKEND_FILES = ['project_hub.py']

/** There is no config.json in the repository: the backend's built-in settings are site_defaults.py (listed above), and the export writes backend/config.json from the project (exportedSiteConfig). */

/** Files read from launchers/ into the ZIP's root: the three launchers, the user guide and the file check. */
export const DISTRIBUTION_ROOT_FILES = [
  'Start_Viewer_Windows.bat',
  'Start_Viewer_Mac.command',
  'Start_Viewer_Linux.sh',
  'Start_Here.txt',
  'Verify_Files.bat',
  'Verify_Files.ps1',
  // Used only by the Windows installer (installer/EkoDT-Lite.iss): it stops THIS installation's backend before an upgrade or uninstall replaces or removes its files. Harmless
  // in the portable ZIP, where nothing runs it.
  'stop-eko-dt.ps1',
]

// v2: backend files carry an encoding. Python sources (.py) are compiled to sourceless bytecode at build time and ship as base64 .pyc under a .pyc path (the client never gets
// readable Python); everything else (requirements.txt, login.html, the local_ai launchers/pins) stays utf8 text. Set EKO_NO_PYC=1 at build time to ship .py source instead.
export const EXPORT_ASSETS_FORMAT = 2

/** One backend file in export-assets.json: utf8 text, or base64 bytes (a compiled .pyc). The key it is stored under is the path it is written to inside backend/. */
export interface BackendAsset { encoding: 'utf8' | 'base64', data: string }
