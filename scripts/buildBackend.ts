/**
 * Builds the bundled Windows backend, eko-backend.exe: backend/eko_backend.py and everything it imports (our code, Python 3.12 and every package of
 * backend/requirements.lock) compiled to machine code by Nuitka into one standalone folder. The Windows installer ships that folder inside backend/ (scripts/installer.ts),
 * so an installed Eko-DT needs no Python, no uv and no package downloads, and holds no Python source or bytecode to read.
 *
 * The build is cached outside the checkout (buildRoot: %LOCALAPPDATA%\EKO-DT\build\<checkout id>) and redone only when the backend's Python files, the package lock or this recipe change, so exports stay fast:
 * the first build takes several minutes, later exports reuse it. Windows only. The build PC needs a full Python 3.12 (python.org / `winget install Python.Python.3.12`,
 * or the one Eko-DT's own setup installed) and internet access the first time (packages, Nuitka, and Nuitka's MinGW C compiler when no Microsoft C++ is installed).
 * EKO_BUILD_PYTHON names the Python to use, EKO_BUILD_DIR the build folder. Run it alone with `node scripts/buildBackend.ts`.
 * Behind a company proxy that inspects HTTPS (Zscaler and the like) Nuitka's own download of MinGW fails, because it trusts only pip's built-in certificate list: the build
 * environment's list is extended with this PC's Windows root certificates (trustWindowsCertificates), where IT installs the proxy's certificate.
 */
import { execFile, execFileSync, spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'

const NUITKA_VERSION = '4.4.4'
const EXE_NAME = 'eko-backend.exe'
/** Bump when the recipe below changes in a way the source hash does not see. */
const RECIPE_VERSION = 3

function nuitkaArgs(repoRoot: string, outDir: string): string[] {
  const icon = path.join(repoRoot, 'installer', 'eko.ico')
  return [
    '-m', 'nuitka', '--standalone', '--assume-yes-for-downloads',
    // local_ai picks its platform module by name (setup_manager: importlib "local_ai.<os>_setup"); uvicorn loads its loop/protocol classes by name too.
    '--include-package=local_ai', '--include-package=uvicorn', '--include-module=main', '--include-module=project_hub', '--include-module=start_viewer',
    `--output-dir=${outDir}`, `--output-filename=${EXE_NAME}`,
    '--company-name=EKO', '--product-name=Eko-DT Backend', '--file-version=1.0.0', '--product-version=1.0.0',
    ...(fs.existsSync(icon) ? [`--windows-icon-from-ico=${icon}`] : []),
    // attach: no console window when started from a shortcut or at sign-in (the installed app runs hidden); output still shows when run from a terminal.
    '--windows-console-mode=attach', '--remove-output',
    path.join(repoRoot, 'backend', 'eko_backend.py'),
  ]
}

export interface BackendBundle {
  dir: string               // the standalone folder: eko-backend.exe, python312.dll and the compiled packages; merged into the install's backend/
  hash: string
  rebuilt: boolean
}

/** Where the build lives: OUTSIDE the checkout, one folder per checkout. A checkout in OneDrive (or Dropbox) has its files locked while they sync, and Nuitka writes
 *  thousands of them; the path also has no spaces from "OneDrive - Company". EKO_BUILD_DIR overrides it. */
export function buildRoot(repoRoot: string): string {
  if (process.env.EKO_BUILD_DIR) return path.resolve(process.env.EKO_BUILD_DIR)
  const local = process.env.LOCALAPPDATA
  if (process.platform === 'win32' && local) {
    return path.join(local, 'EKO-DT', 'build', crypto.createHash('sha1').update(path.resolve(repoRoot).toLowerCase()).digest('hex').slice(0, 10))
  }
  return path.join(repoRoot, '.eko-build')
}

/** The build's log file (named in the messages). */
export function buildLogPath(repoRoot: string): string { return path.join(buildRoot(repoRoot), 'build.log') }

function pyFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '__pycache__' || entry.name.startsWith('.')) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) pyFiles(full, out)
    else if (entry.name.endsWith('.py')) out.push(full)
  }
  return out
}

/** What the bundle is built from: every backend .py, the package lock, the Nuitka version and the recipe. */
export function backendSourceHash(repoRoot: string): string {
  const backend = path.join(repoRoot, 'backend')
  const h = crypto.createHash('sha256').update(`recipe ${RECIPE_VERSION} nuitka ${NUITKA_VERSION}\n`)
  for (const file of [...pyFiles(backend), path.join(backend, 'requirements.lock')].sort()) {
    h.update(path.relative(backend, file).replace(/\\/g, '/') + '\n').update(fs.readFileSync(file))
  }
  return h.digest('hex')
}

/** The cached bundle if it matches the current sources, else null. */
export function cachedBackendBundle(repoRoot: string): BackendBundle | null {
  const root = buildRoot(repoRoot)
  const dir = path.join(root, 'eko-backend')
  try {
    const stamp = JSON.parse(fs.readFileSync(path.join(root, 'eko-backend.json'), 'utf8')) as { hash?: string }
    const hash = backendSourceHash(repoRoot)
    return stamp.hash === hash && fs.existsSync(path.join(dir, EXE_NAME)) ? { dir, hash, rebuilt: false } : null
  } catch {
    return null
  }
}

const CHECK_PY = [
  'import sys, os, venv, sysconfig',
  'ok = sys.version_info[:2] == (3, 12) and os.path.isfile(os.path.join(sys.base_prefix, "libs", "python312.lib"))',
  'print(sys.executable if ok else "")',
].join('\n')

/** A full Python 3.12 (with venv and the python312.lib Nuitka links against: the embeddable eko-python/ has neither). */
function findBuildPython(): string {
  const home = process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || '', 'AppData', 'Local')
  const managed = path.join(home, 'EKO-DT', 'python')
  const candidates: string[][] = []
  if (process.env.EKO_BUILD_PYTHON) candidates.push([process.env.EKO_BUILD_PYTHON])
  candidates.push(['py', '-3.12'])
  if (fs.existsSync(managed)) {
    for (const name of fs.readdirSync(managed).filter((n) => n.startsWith('cpython-3.12')).sort().reverse()) {
      candidates.push([path.join(managed, name, 'python.exe')])
    }
  }
  candidates.push(['python3.12'], ['python'])
  for (const [cmd, ...pre] of candidates) {
    try {
      const out = execFileSync(cmd, [...pre, '-I', '-c', CHECK_PY], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 30000 }).trim()
      if (out) return out
    } catch { /* not there, or not usable */ }
  }
  throw new Error('No full Python 3.12 was found to build the bundled backend. Install it (winget install Python.Python.3.12) or set EKO_BUILD_PYTHON.')
}

function run(cmd: string, args: string[], log: fs.WriteStream, cwd: string): Promise<void> {
  return new Promise((resolve, reject) => {
    log.write(`\n> ${cmd} ${args.join(' ')}\n`)
    const child = spawn(cmd, args, { cwd, windowsHide: true })
    let tail = ''
    const take = (chunk: Buffer) => {
      const text = chunk.toString()
      log.write(text)
      tail = (tail + text).slice(-4000)
      for (const line of text.split(/\r?\n/)) if (/^Nuitka(-\w+)?:/.test(line)) console.log(`[eko-backend] ${line.trim()}`)
    }
    child.stdout.on('data', take)
    child.stderr.on('data', take)
    child.on('error', reject)
    child.on('close', (code) => {
      if (code === 0) return resolve()
      // the lines that say why (Nuitka's FATAL, an SSL/certificate or download failure), first, so the one-line message in the console carries the reason
      const why = tail.split(/\r?\n/).map((l) => l.trim()).filter((l) => /FATAL|ERROR|Error|error:|SSL|CERTIFICATE|[Ff]ailed|[Dd]enied|being used by another/.test(l)).slice(-2).join(' | ')
      reject(new Error(`${path.basename(cmd)} exited with ${code}${why ? `: ${why.slice(0, 400)}` : ''}\n${tail}`))
    })
  })
}

/** The build environment: a venv with the locked packages and Nuitka, remade when the lock or the Nuitka version changes. Returns its python.exe. */
async function buildEnv(repoRoot: string, log: fs.WriteStream): Promise<string> {
  const root = buildRoot(repoRoot)
  const venv = path.join(root, 'venv')
  const python = path.join(venv, 'Scripts', 'python.exe')
  const lock = path.join(repoRoot, 'backend', 'requirements.lock')
  const want = `${crypto.createHash('sha256').update(fs.readFileSync(lock)).digest('hex')} nuitka ${NUITKA_VERSION}`
  const marker = path.join(venv, '.eko-build-env')
  if (fs.existsSync(python) && fs.existsSync(marker) && fs.readFileSync(marker, 'utf8') === want) return python
  fs.rmSync(venv, { recursive: true, force: true })
  const base = findBuildPython()
  console.log(`[eko-backend] preparing the build environment with ${base}`)
  await run(base, ['-m', 'venv', venv], log, root)
  await run(python, ['-m', 'pip', 'install', '--disable-pip-version-check', '--require-hashes', '-r', lock], log, root)
  await run(python, ['-m', 'pip', 'install', '--disable-pip-version-check', `nuitka==${NUITKA_VERSION}`, 'ordered-set'], log, root)
  fs.writeFileSync(marker, want)
  return python
}

// Adds this PC's Windows root certificates to the certificate lists of the BUILD environment (pip's vendored certifi, which Nuitka's downloader uses, and certifi if
// installed). Without it Nuitka cannot download MinGW behind an HTTPS-inspecting proxy such as Zscaler (pip itself already trusts Windows). Rerun at every build, so a
// certificate IT added later is picked up; the part it adds is replaced, never appended twice. Only the build venv is touched.
const TRUST_PY = String.raw`
import ssl
paths = set()
try:
    from pip._vendor import certifi as c
    paths.add(c.where())
except Exception:
    pass
try:
    import certifi as c2
    paths.add(c2.where())
except Exception:
    pass
MARK = "\n# --- added by the Eko-DT build: this PC's Windows root certificates (HTTPS-inspecting company proxies such as Zscaler) ---\n"
pems = set()
try:
    for der, enc, trust in ssl.enum_certificates("ROOT"):
        if enc == "x509_asn" and (trust is True or "1.3.6.1.5.5.7.3.1" in trust):
            pems.add(ssl.DER_cert_to_PEM_cert(der))
except (OSError, AttributeError):
    pass
for p in paths:
    with open(p, encoding="utf-8", errors="replace") as f:
        text = f.read().split(MARK)[0]
    with open(p, "w", encoding="utf-8") as f:
        f.write(text + MARK + "".join(sorted(pems)))
print(f"trusted {len(pems)} Windows root certificates in {len(paths)} certificate list(s)")
`

async function trustWindowsCertificates(python: string, log: fs.WriteStream, root: string): Promise<void> {
  try {
    await run(python, ['-c', TRUST_PY], log, root)
  } catch (err) {
    log.write(`\n(the Windows certificates could not be added: ${(err as Error).message.split('\n')[0]})\n`)
  }
}

// The MinGW C compiler Nuitka 4.4.4 downloads when no Microsoft C++ is installed (pinned to GitHub's published SHA-256). Nuitka's own download gives up when no data
// arrives for 30 s, which is what happens behind Zscaler and similar proxies: they hold a large ZIP back while they scan it. So the build fetches it first, through
// Windows' own networking (the system proxy and the Windows certificates), with a long timeout, into the cache folder where Nuitka looks for it; Nuitka then only unpacks it.
const MINGW = {
  url: 'https://github.com/brechtsanders/winlibs_mingw/releases/download/15.2.0posix-13.0.0-msvcrt-r6/winlibs-x86_64-posix-seh-gcc-15.2.0-mingw-w64msvcrt-13.0.0-r6.zip',
  sha256: 'd73d02c9caed172db0f3331fb4030e0a3b85947aefff9cc1da4dd81b7423c3a1',
  size: 267135426,
}

/** Nuitka's download cache (nuitka/utils/AppDirs.py, Download.py): NUITKA_CACHE_DIR_DOWNLOADS, else <NUITKA_CACHE_DIR or %LOCALAPPDATA%\Nuitka\Nuitka\Cache>\downloads. */
function nuitkaDownloads(): string {
  if (process.env.NUITKA_CACHE_DIR_DOWNLOADS) return path.resolve(process.env.NUITKA_CACHE_DIR_DOWNLOADS)
  return path.join(process.env.NUITKA_CACHE_DIR || path.join(process.env.LOCALAPPDATA || '', 'Nuitka', 'Nuitka', 'Cache'), 'downloads')
}

/** Microsoft C++ build tools are installed (Nuitka then uses them and downloads nothing). */
function hasMsvc(): boolean {
  const vswhere = path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft Visual Studio', 'Installer', 'vswhere.exe')
  if (!fs.existsSync(vswhere)) return false
  try {
    return execFileSync(vswhere, ['-products', '*', '-requires', 'Microsoft.VisualStudio.Component.VC.Tools.x86.x64', '-property', 'installationPath'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 30000 }).trim() !== ''
  } catch { return false }
}

async function sha256File(file: string): Promise<string> {
  const hash = crypto.createHash('sha256')
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk as Buffer)
  return hash.digest('hex')
}

async function isMinGWZip(file: string): Promise<boolean> {
  return fs.existsSync(file) && fs.statSync(file).size === MINGW.size && await sha256File(file) === MINGW.sha256
}

const FETCH_PS = [
  "$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'",
  '[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12',
  "Invoke-WebRequest -Uri $env:EKO_FETCH_URL -OutFile $env:EKO_FETCH_OUT -UseBasicParsing -TimeoutSec 3600 -UserAgent 'Eko-DT build'",
].join('; ')

/** Puts the MinGW ZIP where Nuitka looks for it, unless it is there already or not needed. Never throws: if it cannot, Nuitka tries its own download as before. */
export async function prefetchMinGW(log: fs.WriteStream): Promise<void> {
  if (process.arch !== 'x64') return
  const dir = path.join(nuitkaDownloads(), 'gcc', 'x86_64', MINGW.url.split('/').slice(-2)[0])
  const zip = path.join(dir, path.basename(MINGW.url))
  if (fs.existsSync(path.join(dir, 'mingw64', 'bin', 'gcc.exe')) || await isMinGWZip(zip) || hasMsvc()) return
  console.log('[eko-backend] downloading the MinGW C compiler for Nuitka (267 MB, once per PC) through Windows, so a company proxy such as Zscaler is honoured')
  fs.mkdirSync(dir, { recursive: true })
  const part = `${zip}.part`
  const attempts: [string, string[]][] = [
    ['powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', FETCH_PS]],
    // curl.exe ships with Windows 10/11 and also uses the Windows certificates; "best effort" because such proxies often block certificate revocation checks
    ['curl.exe', ['-L', '--fail', '--retry', '3', '--max-time', '3600', '--ssl-revoke-best-effort', '-A', 'Eko-DT build', '-o', part, MINGW.url]],
  ]
  for (const [cmd, args] of attempts) {
    fs.rmSync(part, { force: true })
    try {
      log.write(`\n> ${cmd} (MinGW download)\n`)
      await promisify(execFile)(cmd, args, { env: { ...process.env, EKO_FETCH_URL: MINGW.url, EKO_FETCH_OUT: part }, timeout: 3700_000, windowsHide: true, maxBuffer: 16 * 1024 * 1024 })   // (async: the Studio's dev server keeps answering)
      if (await isMinGWZip(part)) {
        fs.renameSync(part, zip)
        console.log('[eko-backend] MinGW downloaded and verified')
        return
      }
      log.write(`${cmd}: the downloaded file does not match MinGW's SHA-256\n`)
    } catch (err) {
      const e = err as { stderr?: string, message: string }
      log.write(`${cmd} failed: ${(e.stderr || e.message).slice(-1500)}\n`)
    }
  }
  fs.rmSync(part, { force: true })
  console.log(`[eko-backend] MinGW could not be downloaded through Windows either (see the build log). On a PC where the build works, copy the folder ${dir} to the same place on this PC, then export again.`)
}

let inFlight: Promise<BackendBundle> | null = null

/** The bundled backend for the current sources: the cached one, or a fresh build (several minutes). One build at a time. Throws when it cannot be built. */
export function ensureBackendBundle(repoRoot: string): Promise<BackendBundle> {
  if (process.platform !== 'win32') return Promise.reject(new Error('The bundled backend is built on Windows only.'))
  const cached = cachedBackendBundle(repoRoot)
  if (cached) return Promise.resolve(cached)
  if (!inFlight) {
    inFlight = (async () => {
      const root = buildRoot(repoRoot)
      fs.mkdirSync(root, { recursive: true })
      const log = fs.createWriteStream(path.join(root, 'build.log'))
      try {
        const hash = backendSourceHash(repoRoot)
        console.log('[eko-backend] compiling the backend with Nuitka (the first build takes several minutes; later exports reuse it)')
        const python = await buildEnv(repoRoot, log)
        await trustWindowsCertificates(python, log, root)
        await prefetchMinGW(log)
        const out = path.join(root, 'out')
        fs.rmSync(out, { recursive: true, force: true })
        await run(python, nuitkaArgs(repoRoot, out), log, path.join(repoRoot, 'backend'))
        const built = path.join(out, 'eko_backend.dist')
        if (!fs.existsSync(path.join(built, EXE_NAME))) throw new Error(`Nuitka finished but ${EXE_NAME} is missing (see ${buildLogPath(repoRoot)}).`)
        const dir = path.join(root, 'eko-backend')
        fs.rmSync(dir, { recursive: true, force: true })
        fs.renameSync(built, dir)
        fs.rmSync(out, { recursive: true, force: true })
        fs.writeFileSync(path.join(root, 'eko-backend.json'), JSON.stringify({ hash, builtAt: new Date().toISOString(), nuitka: NUITKA_VERSION }, null, 2))
        console.log(`[eko-backend] built ${path.join(dir, EXE_NAME)}`)
        return { dir, hash, rebuilt: true }
      } finally {
        log.end()
        inFlight = null
      }
    })()
  }
  return inFlight
}

// `node scripts/buildBackend.ts`: build (or confirm) the bundle ahead of an export.
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))) {
  const repoRoot = path.resolve(path.dirname(process.argv[1]), '..')
  ensureBackendBundle(repoRoot).then(
    (b) => console.log(b.rebuilt ? `Built: ${b.dir}` : `Up to date: ${b.dir}`),
    (err: Error) => { console.error(err.message); process.exit(1) },
  )
}
