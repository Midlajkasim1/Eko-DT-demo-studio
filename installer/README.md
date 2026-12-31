# Eko-DT Windows installer (`<Project>_Eko-DT_Setup.exe`)

The Studio's **"Export Windows Installer"** turns the lightweight "Export with FIN Backend" ZIP into **one Windows installer** for the client. One file, a normal
install experience (Start-menu and desktop shortcuts, Add/Remove Programs, uninstaller), and no loose scripts or readable source for the client to see.

## How it is built

The browser builds the lightweight ZIP exactly as before (`src/store/useProjectStore.ts`, `exportAsInstaller`) and POSTs it to the Studio's own Vite server, which
extracts it and compiles **`installer/EkoDT-Lite.iss`** with Inno Setup's command-line compiler (ISCC):

- The Studio endpoint is the installer plugin in `vite.config.ts` (route `/__eko/installer`, loopback callers only; runs under `npm run dev` and `vite preview`).
- The compile core is `scripts/installer.ts`. It is also a standalone command: `node scripts/buildInstaller.mjs --zip <Project_Eko-DT.zip> --name "ADNOC"` (or `--stage <extracted-folder>`).
- Inno Setup 6 must be installed (`winget install JRSoftware.InnoSetup`). It is found automatically; set `EKO_ISCC=<path to ISCC.exe>` for a non-standard install.

### The bundled backend (`eko-backend.exe`)

The installer does not ship the export's Python code. `scripts/buildBackend.ts` compiles `backend/eko_backend.py` and everything it imports — our code, Python 3.12 and every
package of `backend/requirements.lock` — to machine code with **Nuitka**, into one standalone folder (about 90 MB) with `eko-backend.exe`. `scripts/installer.ts`
(`applyBackendBundle`) then removes the backend's `.py`/`.pyc`, `requirements.*` and the uv bootstrap from the extracted export, merges that folder into `backend\` (so every
module sits where its source did and every path the backend derives from `__file__` is unchanged), and installs `launchers/Start_Viewer_Windows_Bundled.bat` as
`Start_Viewer_Windows.bat`. The installed copy then downloads nothing for Eko-DT itself (only the optional local AI setup still downloads) and holds no Python source or
bytecode. `eko-backend.exe` has the launcher's sub-commands: `run` (default), `setup`, `doctor`, `viewer`, `serve` (see `backend/eko_backend.py`).

- The build is cached outside the checkout, in `%LOCALAPPDATA%\EKO-DT\build\<checkout id>\` (`EKO_BUILD_DIR` overrides it): a checkout in OneDrive has its
  files locked while they sync, and Nuitka writes thousands. It is redone only when a backend `.py` file, the package lock, the Nuitka version or the recipe changes. The first export
  after such a change waits several minutes; later exports reuse it. Build it ahead with `node scripts/buildBackend.ts` (prints "Up to date" when nothing changed).
- The build PC needs a **full Python 3.12** (`winget install Python.Python.3.12`, or the one Eko-DT's own setup installed under `%LOCALAPPDATA%\EKO-DT\python`;
  `EKO_BUILD_PYTHON` names another) and internet the first time: the packages, Nuitka, and — when no Microsoft C++ compiler is installed — Nuitka's own MinGW compiler,
  which it downloads by itself. The log is `build.log` in the build folder (the Studio's warning names it).
- Behind a proxy that inspects HTTPS (Zscaler), Nuitka's MinGW download fails with a certificate error, because Nuitka trusts only pip's built-in certificate
  list, and it gives up when no data arrives for 30 s (such proxies hold a large ZIP back while they scan it). So the build adds this PC's Windows root
  certificates to the build environment's list, and downloads MinGW itself first (267 MB, pinned SHA-256) through Windows' own networking (PowerShell, then
  curl.exe) with a long timeout, into Nuitka's cache; it is skipped when Microsoft C++ is installed or MinGW is already there.
  If it still fails, copy `%LOCALAPPDATA%\Nuitka\Nuitka\Cache\downloads\gcc` from a PC where the build works to the same folder on this one.
- If the backend cannot be compiled, the installer is still built with the export's Python backend (first start downloads Python, as from the ZIP) and the Studio's
  notice says so. `EKO_NO_BUNDLE=1` (Studio) or `--bundle no` (`buildInstaller.mjs`) skips the bundle on purpose.
- The portable ZIP (and so Mac and Linux) keeps the Python backend; only the Windows installer is bundled.

If Inno Setup is not installed, or the Studio is served from a plain static host (no server), the browser downloads the **portable ZIP** instead and the notice says why.
The sidebar's **"Portable ZIP instead"** link always gives the ZIP. Mac and Linux are served by the ZIP's launchers; there is no separate installer for them.

`installer/EkoDT-Lite.iss` is parameterised and never edited per release — `scripts/installer.ts` injects the values (project name, a stable per-project AppId for in-place
upgrades, version, output path, and an optional code-signing tool) through a tiny generated wrapper script.

## What Setup does

1. Installs per user into `%LOCALAPPDATA%\Programs\<Project> Eko-DT` — **no administrator prompt**. One folder per project, so two different projects install side by side; a
   re-export of the same project (same AppId) upgrades its own folder in place.
2. On an upgrade, clears the previously shipped `backend\models`, `backend\static`, `backend\textures` and `backend\mapassets` before copying, so renamed or removed files do
   not linger. The operator's own `backend\config.local.json` and the runtime data under `%LOCALAPPDATA%\EKO-DT` are never touched.
3. With the bundled backend: creates Start-menu entries ("<Project> Eko-DT" and "Restart <Project> Eko-DT") and an optional desktop shortcut, all running
   `backend\eko-backend.exe` (`open` / `restart`), an optional **start with Windows** entry (HKCU `...\Run`, `eko-backend.exe background`), and offers to open Eko-DT at
   the end. Without the bundle, the shortcuts run `Start_Viewer_Windows.bat` as before.
4. **The automatic first-run AI setup is unchanged in what it does**; with the bundled backend it runs in the background (see below) and has no uv or Python step.

### The AI assistant is an optional component (Visual Studio style)

With the bundled backend, Setup has a components page: **Eko-DT** (fixed: everything is in the installer, nothing is downloaded) and **Ask EKO AI assistant**
(optional, ticked by default). The types are "Eko-DT with the Ask EKO AI assistant", "Eko-DT only" and Custom.

- **Ticked:** after the files are copied, Setup runs `eko-backend.exe ai on` (chat.local_ai = "auto" in `config.local.json`, and the tick is recorded as the approval
  the setup's questions ask for: `%LOCALAPPDATA%\EKO-DT\ai-approved-by-installer`), then `eko-backend.exe ai-setup --status <file>` — the same local AI setup as at
  every start (WSL 2, Ubuntu, Docker, the Ollama container, the model) — and shows its progress on a page ("Setting up Ask EKO"; the model download by percentage).
  Windows asks for administrator approval itself (UAC) when WSL 2 must be installed. If WSL 2 needs a restart (code 3010), the last page offers it, and the background
  copy finishes the setup after the restart without asking again. If the setup fails, a message says why and that Eko-DT works without the assistant (it retries at
  each start). Silent installs run the setup without the page.
- **Unticked:** `eko-backend.exe ai off` sets chat.local_ai = "off", so neither Setup nor any later start installs the AI. Running Setup again with it ticked adds it.

### The offline AI pack (no download: PCs without internet, or behind Zscaler)

The pack is a folder, `EkoDT-AI-Pack`, holding everything the AI setup would download: Eko-DT's private Linux environment (EkoDT-Ubuntu) with Docker Engine,
the Ollama image and the model already in it, and optionally Microsoft's WSL installer. Put it **next to Setup.exe** (same folder, a USB stick or a share), or
pass `/AIPACK=<folder>`. Setup then says so on the components page, passes `--pack <folder>` to `ai-setup`, and the same setup installs from the pack:
the distro is imported from `ekodt-ubuntu.tar.gz` (checked against its SHA-256 first) instead of the Ubuntu download and Docker's apt repository, and a
missing WSL is installed from `wsl.msi` instead of `wsl --install`. The image and the model are then already there, so nothing is downloaded. The pack's
folder is remembered (`%LOCALAPPDATA%\EKO-DT\ai-pack-path.txt`), so after a Windows restart the background copy continues from it. A pack made for another
Ollama image or model is not used (the setup downloads instead), and a damaged copy is refused with a message.

Make it once per Eko-DT version that changes the image or the model, on a PC where the AI already works, on a drive with about 3× the distro's size free:

    backend\eko-backend.exe pack --out D:\EkoDT-AI-Pack --wsl-msi D:\Downloads\wsl.2.x.x.0.x64.msi
    (source checkout: cd backend && python -m local_ai.cli pack --out D:\EkoDT-AI-Pack ...)

It stops this PC's EkoDT-Ubuntu (the AI here is off while it runs), exports it, imports a temporary copy (`EkoDT-PackBuild`), removes from the copy other
models, other images, the container, logs and caches, exports the copy as `tar.gz` (a plain `tar` on a WSL without `--format`), deletes the copy and starts
EkoDT-Ubuntu again. `--wsl-msi` is optional (from github.com/microsoft/WSL/releases): without it a PC that has no WSL yet still needs the internet for that
one step. The pack is about 6–7 GB; it is not inside Setup.exe, so the installer stays small and the pack can be reused for every project's installer.

### The installed app runs in the background, without a terminal

`eko-backend.exe` is built as a windowless program (Nuitka `--windows-console-mode=attach`: no window from a shortcut, output still shown when run from a terminal).

- **`open`** (the shortcuts): starts the background copy if it is not running, waits until this install's server answers (`/__eko/instance` reports a hash of its
  backend folder, so another program on the port is never mistaken for it), then opens the browser. A second click opens the browser at once.
- **`background`** (from `open`, or at sign-in): one copy per install (a named mutex). It picks the port — this install's remembered port (`eko-dt-port.txt`) if free,
  else the first free one from 8000 to 8099, never stopping another program — starts the web server as a child (`serve`), then runs the local AI check. A port counts as
  free only when nothing listens on it on any address of this PC: Windows would let Eko-DT start beside a program that listens on 127.0.0.1 only, or on IPv4 and IPv6 together
  as most web servers do, and each of the two would get some of the visitors. When the port changes, other PCs must use the new number too (`http://<this PC>:8001/`); the tray icon's tooltip shows it. Its questions (WSL
  approval) and the "restart Windows" notice are message boxes. If the check changed `config.local.json` (chat turned on) the server is restarted once to use it. If the
  server stops, it is restarted (given up after 6 stops in 10 minutes, with a message).
- **Tray icon** (notification area, the EKO logo; `local_ai/tray.py`, ctypes only): the tooltip shows the address; double-click opens the browser; the right-click
  menu has **Open**, **Restart** (restarts the web server; not counted as a crash), **Open the logs folder** and **Quit** (stops the server and the background copy;
  the desktop shortcut starts it again). It comes back if Explorer restarts. Without a desktop (for example a future Windows service) Eko-DT runs without it.
- **`stop`** / **`restart`**: stop the background copy and its server / and open again (the "Restart" shortcut). A copy stopped this way leaves its tray icon until
  the mouse passes over it (Windows removes it then).
- **Logs** in the install folder: `logs\launcher.log` (open/background/AI setup) and `logs\backend.log` (the web server), timestamped, rotated at 10 MB × 5. The AI
  setup's detailed log stays at `%LOCALAPPDATA%\EKO-DT\logs\setup.log`.
- `Start_Viewer_Windows.bat` stays in the folder without a shortcut, for diagnosis: it runs the steps in a window (stop the background copy first).

Before an upgrade or uninstall, `stop-eko-dt.ps1` (shipped in the ZIP's root, so it is present in the install folder) stops only the backend process tree started from THIS
install folder — this install's `backend\eko-backend.exe` by its exact path, or `local_ai.cli` / the launcher on its command line AND the install path. It never stops another installation, another program, or the shared
Docker/Ollama/AI. Uninstall removes the shipped files, the app's `__pycache__`/`logs`/`eko-dt-port.txt`, the start-with-Windows entry, and what the backend wrote into its folder (`config.local.json` with its backup, `doc_cache`), so the folder is gone. An upgrade keeps them.

The WSL programs that keep the shared AI running (`wsl.exe`, `wslhost.exe`) outlive the app. Windows does not delete a folder a program runs from ("Folder In Use"), so the backend
starts them from System32 (`local_ai/runner.py`, `NEUTRAL_DIR`). Uninstall also runs `wsl --terminate EkoDT-Ubuntu` when no other Eko-DT is running, for those an older version started
from the install folder; the AI's files stay and the next start of any Eko-DT starts it again. An upgrade leaves the AI running.

## Code signing

The installer is **unsigned** by default. Microsoft SmartScreen does not know a new unsigned file, and every export is a new file: Edge holds back each one it downloads ("isn't commonly
downloaded", until someone clicks Keep) and Windows asks before running one that came from the internet. Therefore the Studio saves its exports itself (below).

To sign it, define an Inno Setup `SignTool` (ISCC `/S<name>=...`) and pass its name as `signTool` to `buildInstaller` (the .iss picks it up via `/DSignTool`). This needs a code-signing
certificate whose key every exporting PC can reach (a USB token or a signing service). The warnings do not stop at once: Microsoft first has to see enough installs of files from that publisher.

## Where the Studio saves an export

The Studio's server builds the installer on the PC the browser runs on, so it moves the finished file straight into this Windows user's Downloads folder (`scripts/saveExport.ts`), under a free
name ("… (1).exe"). No browser download means no SmartScreen check and no Keep click, and the file carries no mark of the web, so Windows does not ask when it is opened on this PC. The notice
names the folder and has **Show in folder**. `EKO_EXPORT_DIR` in the environment of `npm run dev` chooses another folder. If the file cannot be saved there, the browser downloads it as before.
On another PC that receives the file by email, chat or a link, Edge and Windows still ask.
