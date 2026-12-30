/**
 * The files "Export with FIN Backend" ships besides the viewer and the project: the Python backend, its configuration, the three launchers and the user guide. They are read
 * from the repository ONCE, here, and published to the Studio as one JSON file, `export-assets.json`:
 *   - `npm run dev`   served at /export-assets.json by the Vite plugin (vite.config.ts)
 *   - `npm run build` written into dist/ at the end of the build, so a Studio that runs from dist/ (vite preview, any static host) exports exactly the same files
 *
 * HIDING THE CODE: the client receives the running app, not its source. Every Python source (.py) is compiled to sourceless bytecode here, at build time, and shipped as a
 * base64 .pyc under a .pyc path — no .py reaches the export (src/lib/backendExport.ts, EXPORT_ASSETS_FORMAT 2). The matching Python 3.12 the compile needs is found on the build
 * machine; the target runs the same bytecode on uv's managed 3.12 (the magic number is identical across 3.12.x). Set EKO_NO_PYC=1 to ship readable .py instead, for debugging.
 * Everything that is not Python (requirements.txt, login.html, the local_ai launchers and pin lists, the three platform launchers, the guide) ships as text, unchanged.
 *
 * The line endings of text files are fixed here, not left to the checkout (core.autocrlf turns tracked files into CRLF on Windows, and a CR in bootstrap_uv.sh or uv-pins.txt
 * breaks the Mac and Linux launchers): the Windows launchers (.bat, .ps1) are CRLF, everything else LF.
 *
 * A listed file that is missing is an error (the build stops): an export must never be silently incomplete.
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { BACKEND_EXPORT_FILES, DISTRIBUTION_ROOT_FILES, EXPORT_ASSETS_FORMAT, MULTI_PROJECT_BACKEND_FILES, type BackendAsset } from '../src/lib/backendExport.ts'

export const EXPORT_ASSETS_FILE = 'export-assets.json'

export interface RootAsset { text: string, executable: boolean }
export interface ExportAssets { format: number, backend: Record<string, BackendAsset>, root: Record<string, RootAsset> }

const CRLF_EXTENSIONS = new Set(['.bat', '.ps1'])
const EXECUTABLE_EXTENSIONS = new Set(['.command', '.sh'])

/** Shipping Python as source, not compiled .pyc. For debugging the exported backend; the default hides the code. */
const SHIP_PY_SOURCE = process.env.EKO_NO_PYC === '1'

/** The text with the line ending its file type needs. */
export function withLineEndings(name: string, text: string): string {
  const lf = (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text).replace(/\r\n?/g, '\n')
  return CRLF_EXTENSIONS.has(path.extname(name).toLowerCase()) ? lf.replace(/\n/g, '\r\n') : lf
}

function readText(file: string, what: string): string {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    throw new Error(`Export assets: ${what} is missing (${file}). Every file the export ships must exist in the repository.`)
  }
}

// --- Compiling the Python backend to sourceless .pyc ------------------------------------------------------------------------------------------------------------------------

/** An interpreter to compile with, as an argv prefix (so the `py` launcher's `-3.12` is carried): ['C:\\...\\python.exe'] or ['py','-3.12']. */
function reports312(argv: string[]): boolean {
  try {
    const out = execFileSync(argv[0], [...argv.slice(1), '-c', 'import sys;print("%d.%d"%sys.version_info[:2])'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    return out.trim() === '3.12'
  } catch {
    return false
  }
}

/** Finds a Python 3.12 on the build machine (its bytecode matches the target's uv-managed 3.12). EKO_PY312 overrides; the in-repo eko-python and the `py` launcher are tried next. */
function findPython312(root: string): string[] | null {
  const candidates: string[][] = []
  if (process.env.EKO_PY312) candidates.push([process.env.EKO_PY312])
  candidates.push([path.join(root, 'eko-python', 'python.exe')])
  candidates.push(['py', '-3.12'])
  const managed = path.join(process.env.LOCALAPPDATA || '', 'EKO-DT', 'python')        // the Python 3.12 Eko-DT's own setup installs (also used by scripts/buildBackend.ts)
  if (process.env.LOCALAPPDATA && fs.existsSync(managed)) {
    for (const name of fs.readdirSync(managed).filter((n) => n.startsWith('cpython-3.12')).sort().reverse()) candidates.push([path.join(managed, name, 'python.exe')])
  }
  candidates.push(['python3.12'], ['python3'], ['python'])
  for (const argv of candidates) {
    if (argv.length === 1 && argv[0].includes(path.sep) && !fs.existsSync(argv[0])) continue
    if (reports312(argv)) return argv
  }
  return null
}

const pycCache = new Map<string, Record<string, string>>()

// Compiled in one Python call: it reads a JSON list of {out, rel, src}, compiles each source to a sourceless .pyc (clean relative co_filename, so no build-machine path leaks into
// tracebacks), and writes {out: base64}. `bytes(4)+bytes(8)` is the 12-byte rest of the .pyc header after the magic (flags + the mtime/size that a sourceless import ignores).
const COMPILER = [
  'import sys, json, importlib.util, marshal, base64',
  'spec = json.load(open(sys.argv[1], encoding="utf-8"))',
  'res = {}',
  'for it in spec:',
  '    with open(it["src"], "rb") as f: source = f.read()',
  '    code = compile(source, it["rel"], "exec", dont_inherit=True)',
  '    data = importlib.util.MAGIC_NUMBER + bytes(4) + bytes(8) + marshal.dumps(code)',
  '    res[it["out"]] = base64.b64encode(data).decode("ascii")',
  'sys.stdout.write(json.dumps(res))',
].join('\n')

/**
 * Compiles the given backend .py files to sourceless .pyc, returning { '<path>.pyc': base64 }, or null when no Python 3.12 is available (or the compile fails): the caller then
 * ships readable .py so an export is never blocked, after a loud warning. A missing SOURCE file is still a hard error (the export would be incomplete, not merely un-hidden).
 */
function compilePyc(root: string, pyNames: string[]): Record<string, string> | null {
  const spec = pyNames.map(name => ({ out: name.replace(/\.py$/, '.pyc'), rel: name, src: path.join(root, 'backend', name) }))
  for (const it of spec) if (!fs.existsSync(it.src)) throw new Error(`Export assets: backend/${it.rel} is missing (${it.src}).`)
  const key = crypto.createHash('sha1').update(spec.map(it => `${it.rel}:${fs.readFileSync(it.src)}`).join('\u0000')).digest('hex')
  const cached = pycCache.get(key)
  if (cached) return cached

  const py = findPython312(root)
  if (!py) {
    console.warn('[export-assets] No Python 3.12 found, so the backend cannot be compiled: the export will ship READABLE .py source. To hide it, install Python 3.12 or set '
      + 'EKO_PY312=<path to python.exe> on the machine that runs the Studio, then export again. (EKO_NO_PYC=1 silences this and always ships source.)')
    return null
  }
  const specFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'eko-pyc-')), 'spec.json')
  fs.writeFileSync(specFile, JSON.stringify(spec))
  let stdout: string
  try {
    stdout = execFileSync(py[0], [...py.slice(1), '-I', '-c', COMPILER, specFile], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  } catch (err) {
    const e = err as { stderr?: string, message?: string }
    console.warn(`[export-assets] Compiling the backend to .pyc failed, so the export will ship READABLE .py source:\n${e.stderr || e.message || ''}`)
    return null
  } finally {
    fs.rmSync(path.dirname(specFile), { recursive: true, force: true })
  }
  const result = JSON.parse(stdout) as Record<string, string>
  pycCache.set(key, result)
  return result
}

// ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------

/** Reads every shipped file under `root` (the repository): Python compiled to .pyc (unless EKO_NO_PYC=1), everything else as text. */
export function buildExportAssets(root: string): ExportAssets {
  const backend: Record<string, BackendAsset> = {}
  const names = [...BACKEND_EXPORT_FILES, ...MULTI_PROJECT_BACKEND_FILES]
  const pyNames = names.filter(name => name.endsWith('.py'))
  const compiled = (!SHIP_PY_SOURCE && pyNames.length) ? compilePyc(root, pyNames) : null

  for (const name of names) {
    const out = name.replace(/\.py$/, '.pyc')
    if (name.endsWith('.py') && compiled && compiled[out]) {
      backend[out] = { encoding: 'base64', data: compiled[out] }
    } else {
      // A non-Python file, or Python we could not compile (no 3.12 / EKO_NO_PYC): ship it as text at its own path.
      backend[name] = { encoding: 'utf8', data: withLineEndings(name, readText(path.join(root, 'backend', name), `backend/${name}`)) }
    }
  }

  const rootFiles: Record<string, RootAsset> = {}
  for (const name of DISTRIBUTION_ROOT_FILES) {
    rootFiles[name] = {
      text: withLineEndings(name, readText(path.join(root, 'launchers', name), `launchers/${name}`)),
      executable: EXECUTABLE_EXTENSIONS.has(path.extname(name).toLowerCase()),
    }
  }
  return { format: EXPORT_ASSETS_FORMAT, backend, root: rootFiles }
}

export function exportAssetsJson(root: string): string {
  return JSON.stringify(buildExportAssets(root))
}
