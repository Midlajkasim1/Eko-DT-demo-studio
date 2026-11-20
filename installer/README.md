# Eko-DT Windows installer (`Eko-DT-Setup.exe`)

> **DEPRECATED / LEGACY: frozen until a replacement installer for the lightweight distribution exists.** This installer packages the OLD offline distribution (`eko-llm/`, `eko-python/`, the old `local_ai_setup.py` that relies on Docker Desktop; that file is no longer in the repository, see the git tag `pre-legacy-cleanup`). "Export with FIN Backend" now produces the lightweight, online-first ZIP (see `backend/README.md`), which this installer cannot package and which never uses Docker Desktop. It is deliberately not adapted and not deleted; retiring it is a separate decision.

**Status: built and partly tested, not release-ready.** The wizard, administrator approval, restart/resume and a clean-PC install have never been run (see "What is not verified").

## Prerequisite: Docker Desktop

**Docker Desktop is a prerequisite. This installer does not bundle or redistribute it** until Docker's licensing and redistribution permission is confirmed (Docker Desktop is
free only for small businesses, personal use, education and open source; redistribution by a third party needs Docker's agreement).

- If Docker Desktop is installed, it is used as it is. Eko-DT adds only its own container (`eko-dt-ollama`), image (`ollama/ollama:0.40.16`) and volume (`eko-dt-ollama-data`);
  existing containers, images and volumes are never touched.
- If it is not installed, the pre-check says so, and Setup offers to install Eko-DT without the AI assistant (a silent install does that by itself). Install Docker Desktop,
  start it once, then open **Set up the local AI assistant** in the Start menu (or run `Start_Viewer_Windows.bat`). Eko-DT works without the assistant meanwhile.

**Ready for automatic setup once licensing is approved.** Everything else is already in place (`backend/local_ai_docker.py` installs Docker Desktop and WSL 2 with one UAC prompt,
verifies the installer's SHA-256 and Docker Inc.'s signature, and resumes after the restart). To turn it on:

1. (The three scripts of steps 1 and 2 were removed from the repository in the legacy cleanup; they exist in the git tag `pre-legacy-cleanup`, where this procedure still works.) Build the package with the installers: `python scripts/build_llm_package.py --out D:\dist\eko-llm --docker-installer "...\Docker Desktop Installer.exe" --wsl-installer ...\wsl.x64.msi`
2. Build the distribution ZIP (`scripts/build_distribution.py`), then `python scripts/build_installer.py ... --docker-redistribution-approved`.
   Without that flag the build **refuses** a package that contains a Docker Desktop installer. With it, Setup is compiled with `DockerBundled`, the pre-check no longer
   treats a missing Docker as a blocker, and the AI step installs Docker (administrator approval, restart, automatic resume).

## Compatibility after the legacy cleanup (Phase 5)

`scripts/build_llm_package.py`, `scripts/build_python_runtime.py` and `scripts/build_distribution.py`, which produced the old distribution ZIP this installer packages, were removed from the repository (the Docker Desktop based `backend/local_ai_docker.py` / `local_ai_setup.py` went in Phase 4). Consequences:

- `scripts/build_installer.py` is unchanged and imports none of them: it still turns an **existing** old-style distribution ZIP (one that holds `eko-python/`, `eko-llm/` and `backend/local_ai_setup.py`, such as one built earlier) into `Eko-DT-Setup.exe` + `.bin`, with Inno Setup 6.5.2+.
- A **new** old-style distribution ZIP can no longer be created from this branch. To make one, use the git tag `pre-legacy-cleanup` (a worktree of it has all the scripts and modules). Such a ZIP is the OLD product: it needs Docker Desktop, which the lightweight distribution never uses.
- The lightweight ZIP that "Export with FIN Backend" produces cannot be packaged by this installer; a replacement installer is the condition for retiring it.

## What it builds

`python scripts/build_installer.py --distribution D:\dist\Eko-DT-Distribution.zip --out D:\dist\installer [--version 1.0.0]` (Inno Setup 6.5.2+: `winget install JRSoftware.InnoSetup`)
turns the distribution ZIP into **`Eko-DT-Setup.exe` + `Eko-DT-Setup-1.bin`**. Hand both over together: one .exe is limited to 4 GB and the payload is about 5.5 GB. The ZIP is
extracted and checked against its `SHA256SUMS.txt` first, and `SHA256SUMS-installer.txt` lists the checksums of the two output files. `installer/EkoDT.iss` is only the wrapper.

## What Setup does

1. `precheck.ps1` (read-only): Windows build/edition, x64, RAM (installed and free), free disk, virtualization, WSL 2, Docker, a native Ollama on 11434, port 8000, administrator
   rights. A blocker is explained and Setup offers to install Eko-DT without the AI assistant; a silent install continues without it and logs why.
2. Copies the files for the current user (default `%LOCALAPPDATA%\Programs\Eko-DT`, no administrator rights). The machine-specific `config.local.json`, notification databases
   and `__pycache__` are never shipped.
3. Runs the AI step in a visible window: the same `backend/local_ai_setup.py` as `Start_Viewer_Windows.bat`, on the bundled Python. It loads the packaged image and `qwen3:4b`
   offline, picks a free port when 11434 is taken, and writes `config.local.json` (never `backend/config.json`).
4. If Windows must restart, the setup has registered its resume (HKCU `RunOnce`) and Setup shows the normal Windows restart prompt.
5. Start-menu shortcuts: **Eko Digital Twin** and **Set up the local AI assistant** (retry; every step checks before it acts). A failing AI step never fails the installation.

`/SKIPAI=1` skips step 3 (silent deployments); `/LOG=file` writes Setup's log. **Uninstall removes only the files Setup copied.** Docker Desktop, WSL, the Eko-DT container,
image and volume, `config.local.json` and Eko-DT's data stay (files the running app created, such as `__pycache__`, may stay in the folder).

## Tests

`cd backend && python -m unittest tests.test_installer_script` checks the scripts statically (restart-resume name, the bundled-Python call, slices and no recompression,
nothing machine-specific shipped or removed, no destructive Docker/WSL commands, a read-only pre-check, the Docker prerequisite and the licence guard).

## What is not verified

- The wizard pages and dialogs, the finish page and the restart prompt (only silent installs were run).
- Administrator approval, Docker/WSL installation, restart and automatic resume, on a clean Windows PC (`scripts/vm_acceptance_runbook.txt`, run `Eko-DT-Setup.exe` instead of
  extracting the ZIP).
- An install where the AI assistant becomes ready (the dev PC's Docker Desktop could not start with about 5 GB of free RAM).
- `Eko-DT-Setup.exe` is unsigned: Windows SmartScreen warns until it is code-signed.
