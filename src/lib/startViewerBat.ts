/** LEGACY - superseded by the automatic setup in backend/local_ai/ and the launchers in launchers/. Kept, unused, until its retirement is approved; it is not part of any export. */
/** The helper the batch file runs for the local AI step; it ships in backend/ (see backendExport.ts). */
export const LOCAL_AI_HELPER = 'local_ai_setup.py'

/**
 * Start_Viewer_Windows.bat, written into every exported ZIP (exportProjectAsZip). It checks Python, installs the backend's dependencies, sets up the local AI
 * assistant, and starts the FastAPI backend (which serves the viewer and the API).
 *
 * The Python check and the pip line are exactly what they were. The local AI step is one optional section between the dependency install and the server
 * start; it calls backend/local_ai_setup.py, which does the work (Ollama in Docker from the package eko-llm/ beside this file: Docker, the image, the container and
 * qwen3:4b; verify; and turn the assistant on in config.local.json when the administrator has not turned it off; a native Ollama is never used). Nothing in that step can stop Eko-DT: it never
 * exits the script, a failing, crashing or missing helper only prints a warning, and EKO_SKIP_LOCAL_AI=1 skips it. The logic is in the helper and not here
 * because a batch file cannot read or merge JSON, test an HTTP API or check a signature safely, and the helper is tested (backend/tests/test_local_ai_setup.py).
 *
 * Offline PCs: when the folder eko-python/ (scripts/build_python_runtime.py: python.org's embeddable Python and the dependency wheels already installed) sits next to
 * this file, it is put first on PATH for this script and the Python check and the pip install are skipped, so nothing needs to be installed or downloaded. The
 * lines of the original script are still all there, unchanged and in order; the bundled branch jumps over the two that need a system Python.
 *
 * The last line of the step keeps loopback (Ollama) out of any proxy the machine has configured, for the backend only: NO_PROXY gets 127.0.0.1 and localhost
 * added when a proxy is set. Traffic to FIN and everything else keeps using the proxy as before.
 */
export function startViewerWindowsBat(): string {
  return [
    '@echo off',
    'echo ============================================',
    'echo   EKO Digital Twin Viewer + FIN Backend',
    'echo ============================================',
    'echo.',
    'echo Checking Python...',
    'if exist "%~dp0eko-python\\python.exe" set "PATH=%~dp0eko-python;%PATH%"',
    'if exist "%~dp0eko-python\\python.exe" echo Using the Python that comes with Eko-DT.',
    'if exist "%~dp0eko-python\\python.exe" cd /d "%~dp0backend"',
    'if exist "%~dp0eko-python\\python.exe" goto :eko_python_ready',
    'python --version >nul 2>&1 || (echo Python not found. Please install Python 3.10+ && pause && exit /b 1)',
    'echo.',
    'echo Installing backend dependencies...',
    'cd /d "%~dp0backend"',
    'pip install -r requirements.txt --quiet',
    ':eko_python_ready',
    'echo.',
    'echo Local AI assistant: Ollama and the qwen3:4b model. This step is optional, Eko-DT starts without it.',
    'if /i "%EKO_SKIP_LOCAL_AI%"=="1" echo Local AI setup skipped because EKO_SKIP_LOCAL_AI is 1.',
    'if /i "%EKO_SKIP_LOCAL_AI%"=="1" goto :eko_local_ai_done',
    `if not exist "${LOCAL_AI_HELPER}" goto :eko_local_ai_done`,
    `python ${LOCAL_AI_HELPER}`,
    'if errorlevel 1 echo WARNING: the local AI assistant is not ready. Eko-DT will start with rules-based answers only. Details are above and in %LOCALAPPDATA%\\EKO-DT\\logs.',
    ':eko_local_ai_done',
    `if exist "${LOCAL_AI_HELPER}" for /f "usebackq delims=" %%A in (\`python ${LOCAL_AI_HELPER} --print-no-proxy\`) do set "NO_PROXY=%%A"`,
    'echo.',
    'echo Starting server on port 8000.',
    'echo   This device:    http://127.0.0.1:8000/',
    'echo   Other devices:  http://[this-machine-ip]:8000/',
    'echo.',
    'echo Sign in when the page opens. Press Ctrl+C to stop.',
    'echo.',
    'python start_viewer.py',
    'pause',
  ].join('\r\n')
}
