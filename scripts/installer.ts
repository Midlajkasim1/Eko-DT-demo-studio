/**
 * Turns an already-extracted lightweight export (a folder with Start_Viewer_Windows.bat and backend/ in it) into ONE Windows installer, <name>_Eko-DT_Setup.exe, by
 * running Inno Setup's compiler (ISCC) on installer/EkoDT-Lite.iss. This is the shared core: the Studio's "Export with FIN Backend" button reaches it through the Vite
 * endpoint (vite.config.ts), and scripts/buildInstaller.mjs is a standalone command for the same thing. Windows only — ISCC is a Windows tool. On any failure it throws
 * with ISCC's own output, and the caller falls back to handing over the portable ZIP.
 */
import { execFile } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { promisify } from 'node:util'

const run = promisify(execFile)
const ISS_FILE = 'EkoDT-Lite.iss'

/** Known places ISCC lives, in the order we try them. EKO_ISCC in the environment wins, for a non-standard install. */
function isccCandidates(): string[] {
  const home = process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || '', 'AppData', 'Local')
  const pf = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)'
  const pf64 = process.env.ProgramFiles || 'C:\\Program Files'
  return [
    process.env.EKO_ISCC || '',
    path.join(home, 'Programs', 'Inno Setup 6', 'ISCC.exe'),
    path.join(pf, 'Inno Setup 6', 'ISCC.exe'),
    path.join(pf64, 'Inno Setup 6', 'ISCC.exe'),
  ].filter(Boolean)
}

/** The ISCC executable, or null if Inno Setup is not installed. */
export function findISCC(): string | null {
  for (const candidate of isccCandidates()) {
    if (fs.existsSync(candidate)) return candidate
  }
  return null
}

/** A stable GUID (Inno AppId) derived from a project seed, so a newer export upgrades the same installation in place instead of installing beside it. */
export function appIdFor(seed: string): string {
  const h = crypto.createHash('sha256').update(seed).digest('hex').toUpperCase()
  return `{${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}}`
}

/** A file-name-safe form of the project name, matching the ZIP's naming (useProjectStore). */
export function safeName(name: string): string {
  return (name || 'Project').replace(/[^a-z0-9]/gi, '_')
}

/** Extracts a lightweight export ZIP into destDir (emptied first) with Windows' built-in Expand-Archive. Returns destDir. Windows only. */
export async function extractZip(zipPath: string, destDir: string, signal?: AbortSignal): Promise<string> {
  fs.rmSync(destDir, { recursive: true, force: true })
  fs.mkdirSync(destDir, { recursive: true })
  const ps = `$ErrorActionPreference='Stop'; Expand-Archive -LiteralPath ${JSON.stringify(zipPath)} -DestinationPath ${JSON.stringify(destDir)} -Force`
  await run('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], { signal, windowsHide: true, maxBuffer: 64 * 1024 * 1024 })
  return destDir
}

export interface BuildInstallerOptions {
  stageDir: string          // folder holding the extracted export (contains Start_Viewer_Windows.bat and backend/)
  outDir: string            // where the .exe is written
  projectName: string       // e.g. "ADNOC" — shown in the wizard and Add/Remove Programs
  projectSeed: string       // stable per project (the project id), for the upgrade GUID
  appName?: string          // the installed app's name; default "<projectName> Eko-DT"
  signal?: AbortSignal
  version?: string          // default 1.0.0
  signTool?: string         // an Inno SignTool name; omit to leave the installer unsigned
  repoRoot?: string         // where installer/EkoDT-Lite.iss lives; default: two levels up from this file's dir at build time
  backendBundle?: string    // the bundled backend's folder (scripts/buildBackend.ts); omit to install the export's Python backend as it is (first start downloads Python)
}

/** What the bundled backend replaces in the export's backend/: the Python code (compiled into eko-backend.exe) and the files only the uv/Python path needs. */
const REPLACED_BY_BUNDLE = new Set(['requirements.txt', 'requirements.lock', 'local_ai/bootstrap_uv.ps1', 'local_ai/bootstrap_uv.sh', 'local_ai/uv-pins.txt'])

function removeBackendCode(dir: string, backendRoot: string, keep: string[]): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    const rel = path.relative(backendRoot, full).replace(/\\/g, '/')
    if (entry.isDirectory()) {
      if (entry.name === '__pycache__') fs.rmSync(full, { recursive: true, force: true })
      else removeBackendCode(full, backendRoot, keep)
    } else if (keep.includes(rel)) {
      continue
    } else if (entry.name.endsWith('.py') || entry.name.endsWith('.pyc') || REPLACED_BY_BUNDLE.has(rel)) {
      fs.rmSync(full, { force: true })
    }
  }
}

/** Turns an extracted export into the installer's offline form: the backend's Python code and the uv bootstrap out, the compiled eko-backend.exe folder merged into
 * backend/ (so the program's modules sit where their source did, and every path the backend computes from __file__ is unchanged), and the launcher that runs it. */
export function applyBackendBundle(stageDir: string, bundleDir: string, repoRoot: string): void {
  const backend = path.join(stageDir, 'backend')
  if (!fs.existsSync(path.join(bundleDir, 'eko-backend.exe'))) throw new Error(`The bundled backend is incomplete: ${bundleDir} has no eko-backend.exe.`)
  // project_hub.py loads one copy of main per project from this file
  removeBackendCode(backend, backend, fs.existsSync(path.join(backend, 'projects.json')) ? ['main.py', 'main.pyc'] : [])
  fs.cpSync(bundleDir, backend, { recursive: true, force: true })
  const launcher = fs.readFileSync(path.join(repoRoot, 'launchers', 'Start_Viewer_Windows_Bundled.bat'), 'utf8')
  fs.writeFileSync(path.join(stageDir, 'Start_Viewer_Windows.bat'), launcher.replace(/\r\n?/g, '\n').replace(/\n/g, '\r\n'))
}

export interface BuildInstallerResult {
  exePath: string
  outputBase: string
  log: string
}

/** Runs ISCC and returns the built .exe path. Throws (with ISCC's output) if Inno Setup is missing, the stage is incomplete, or the compile fails. */
export async function buildInstaller(opts: BuildInstallerOptions): Promise<BuildInstallerResult> {
  const iscc = findISCC()
  if (!iscc) {
    throw new Error('Inno Setup (ISCC.exe) was not found. Install Inno Setup 6, or set EKO_ISCC to its ISCC.exe, to build the Windows installer.')
  }
  const launcher = path.join(opts.stageDir, 'Start_Viewer_Windows.bat')
  if (!fs.existsSync(launcher)) {
    throw new Error(`The export folder is not complete: ${launcher} is missing. The installer is built from an extracted "Export with FIN Backend" ZIP.`)
  }
  const repoRoot = opts.repoRoot || path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..')
  const iss = path.join(repoRoot, 'installer', ISS_FILE)
  if (!fs.existsSync(iss)) throw new Error(`The installer script is missing: ${iss}`)
  if (opts.backendBundle) applyBackendBundle(opts.stageDir, opts.backendBundle, repoRoot)

  const name = safeName(opts.projectName)
  const outputBase = `${name}_Eko-DT_Setup`
  fs.mkdirSync(opts.outDir, { recursive: true })

  // Values can contain spaces (project names, Windows paths), and ISCC's own command-line parser mis-splits /D values with spaces. So instead of passing /D defines, we
  // write a tiny wrapper script that #defines everything as string literals and #includes the real one, then compile the wrapper: one script argument, nothing to quote.
  const q = (v: string) => `"${v.replace(/"/g, '""')}"`
  const wrapperLines = [
    `#define Stage ${q(opts.stageDir)}`,
    `#define AppName ${q(opts.appName || `${opts.projectName} Eko-DT`)}`,
    `#define AppId ${q(appIdFor(opts.projectSeed))}`,
    `#define AppVer ${q(opts.version || '1.0.0')}`,
    `#define OutputDir ${q(opts.outDir)}`,
    `#define OutputBase ${q(outputBase)}`,
  ]
  if (opts.signTool) wrapperLines.push(`#define SignTool ${q(opts.signTool)}`)
  // The compiled backend went in: the .iss then makes the app run without a terminal (shortcuts to `eko-backend.exe open`, start-with-Windows option).
  if (opts.backendBundle) wrapperLines.push('#define Bundled')
  // The EKO logo for Setup.exe, the shortcuts (and so the launcher window and its taskbar button) and the Apps list entry. Absolute, because a relative path in the
  // included script would resolve against this wrapper's folder. Without the file the installer still builds, with Windows' default icons.
  const icon = path.join(repoRoot, 'installer', 'eko.ico')
  if (fs.existsSync(icon)) wrapperLines.push(`#define IconFile ${q(icon)}`)
  wrapperLines.push(`#include ${q(iss)}`)
  const wrapper = path.join(opts.outDir, `_build_${name}.iss`)
  fs.writeFileSync(wrapper, wrapperLines.join('\r\n') + '\r\n')

  let log: string
  try {
    log = (await run(iscc, [wrapper], { signal: opts.signal, windowsHide: true, maxBuffer: 64 * 1024 * 1024 })).stdout
  } catch (err) {
    const e = err as { stdout?: string, stderr?: string, message?: string }
    throw new Error(`Inno Setup failed to build the installer:\n${e.stdout || ''}${e.stderr || ''}${e.message || ''}`, { cause: err })
  }

  const exePath = path.join(opts.outDir, `${outputBase}.exe`)
  if (!fs.existsSync(exePath)) throw new Error(`Inno Setup reported success but ${exePath} is not there.\n${log}`)
  return { exePath, outputBase, log }
}
