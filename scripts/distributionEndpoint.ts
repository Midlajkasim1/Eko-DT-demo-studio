/**
 * LEGACY - superseded by the automatic setup in backend/local_ai/ and the launchers in launchers/. Kept, unused, until its retirement is approved; it is not part of any export.
 *
 * Dev-server endpoint behind "Export with FIN Backend": the Studio builds the project ZIP in the browser exactly as before and hands it here, and this runs the
 * existing scripts/build_distribution.py to add the two offline packages (eko-llm/ and eko-python/, several GB, which a browser cannot hold). The finished distribution
 * ZIP is saved in <repo>/export-output/ and scripts/build_installer.py takes it as it is.
 *
 *   GET  /__eko/distribution-status   are both packages there? (a quick look, no hashing) -> { ok, problems, output }
 *   POST /__eko/build-distribution    body: the project ZIP (application/zip) -> { ok, path, size, seconds }
 *
 * Nothing the browser sends can choose a path or a command: the script, the two package folders and the output folder are fixed from the repository root, the output
 * file name is made here (a project name reduced to letters, digits, "_" and "-", plus a timestamp), the upload goes to a temporary file in export-output/ that is
 * removed afterwards, and the only argument values are those paths. The package checksums are checked by build_distribution.py itself before it writes anything.
 *
 * Dev only: apply "serve" leaves it out of `vite build`, and it defines no preview-server hook. `vite --host` listens on the network, so every request must come from
 * this machine (loopback address, a localhost Host header), be same-origin (a page on another site cannot reach it, and its custom header triggers a CORS preflight that
 * is never allowed) and carry the X-Eko-Export header.
 */
import { spawn } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'

export const STATUS_URL = '/__eko/distribution-status'
export const BUILD_URL = '/__eko/build-distribution'
export const OUTPUT_DIR = 'export-output'
export const EXPORT_HEADER = 'x-eko-export'
export const PROJECT_HEADER = 'x-eko-project'
const MAX_UPLOAD_BYTES = 4 * 1024 ** 3        // a JSZip archive cannot be larger
const SCRIPT_TIMEOUT_MS = 30 * 60_000

export interface RunResult { code: number | null, output: string, error?: string }
/** Runs build_distribution.py with these arguments (the only thing tests replace). */
export type Runner = (args: string[], cwd: string) => Promise<RunResult>

export interface EndpointOptions { root: string, run?: Runner }

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1'])
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

function defaultRunner(args: string[], cwd: string): Promise<RunResult> {
  return new Promise(resolve => {
    let output = ''
    let child
    try {
      child = spawn('python', args, { cwd, env: { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' }, windowsHide: true })
    } catch (err) {
      resolve({ code: null, output, error: (err as Error).message })
      return
    }
    const timer = setTimeout(() => child.kill(), SCRIPT_TIMEOUT_MS)
    child.stdout.on('data', d => { output += d })
    child.stderr.on('data', d => { output += d })
    child.on('error', err => { clearTimeout(timer); resolve({ code: null, output, error: err.message }) })
    child.on('close', code => { clearTimeout(timer); resolve({ code, output }) })
  })
}

/** Why a request is refused, or null when it is a local, same-origin request from the Studio. */
export function refusal(req: IncomingMessage): string | null {
  if (!LOOPBACK.has(req.socket.remoteAddress || '')) return 'This endpoint answers requests from this machine only.'
  const host = String(req.headers.host || '')
  if (!LOCAL_HOSTS.has(host.replace(/:\d+$/, '').toLowerCase())) return 'Open the Studio as http://localhost:<port> to export (this address is not local).'
  const origin = req.headers.origin
  if (origin !== undefined && origin !== `http://${host}`) return 'Cross-site requests are not accepted.'
  const site = req.headers['sec-fetch-site']
  if (site !== undefined && site !== 'same-origin') return 'Cross-site requests are not accepted.'
  if (req.headers[EXPORT_HEADER] !== '1') return 'The request does not come from the Studio export.'
  return null
}

const present = (p: string, kind: 'file' | 'dir') => { try { const s = fs.statSync(p); return kind === 'file' ? s.isFile() : s.isDirectory() } catch { return false } }

/** What is missing in the two package folders. Only a look (names and files), no hashing: build_distribution.py checks every checksum before it writes anything. */
export function packageProblems(root: string): string[] {
  const problems: string[] = []
  const llm = path.join(root, 'eko-llm')
  const py = path.join(root, 'eko-python')
  if (!present(llm, 'dir') || !present(path.join(llm, 'manifest.json'), 'file')) {
    problems.push(`The Docker AI package is missing: ${llm}. Prepare it once with: python scripts\\build_llm_package.py --out eko-llm (it reuses the model of a running eko-dt-ollama container, `
      + `else downloads it), or link an existing one: mklink /J eko-llm D:\\dist\\eko-llm`)
  } else {
    try {
      const manifest = JSON.parse(fs.readFileSync(path.join(llm, 'manifest.json'), 'utf8').replace(/^\uFEFF/, ''))
      const names = [manifest.image_tar, manifest.model_tar]
      if (!names.every(n => typeof n === 'string' && n && !/[\\/]/.test(n) && present(path.join(llm, n), 'file'))) {
        problems.push(`The Docker AI package is incomplete: ${llm} must hold the image and the model files its manifest.json names. Prepare it again or copy it again.`)
      }
    } catch {
      problems.push(`The Docker AI package is invalid: ${path.join(llm, 'manifest.json')} cannot be read.`)
    }
  }
  if (!present(path.join(py, 'python.exe'), 'file') || !present(path.join(py, 'site-packages'), 'dir') || !present(path.join(py, 'wheels'), 'dir')
      || !present(path.join(py, 'manifest.json'), 'file')) {
    problems.push(`The bundled Python runtime is missing or incomplete: ${py}. Prepare it once with: python scripts\\build_python_runtime.py --out eko-python (needs internet), `
      + 'or link an existing one: mklink /J eko-python D:\\dist\\eko-python')
  }
  return problems
}

/** A project name reduced to something safe in a file name. */
export function safeName(raw: string): string {
  let name = raw
  try { name = decodeURIComponent(raw) } catch { /* keep as it is */ }
  return name.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 60) || 'project'
}

function stamp(): string {
  const d = new Date()
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}-${crypto.randomBytes(2).toString('hex')}`
}

/** The message of the script's failure: its own last line (SystemExit prints exactly the message), never a traceback frame. */
export function failureMessage(result: RunResult): string {
  if (result.error) {
    return /ENOENT/.test(result.error) ? 'Python was not found on PATH, so the distribution could not be built. Start the Studio from a terminal where `python` works.'
      : `The distribution script could not be started: ${result.error}`
  }
  const lines = result.output.split(/\r?\n/).map(l => l.trim()).filter(Boolean)
  const last = lines[lines.length - 1] || 'no message'
  return lines.some(l => l.startsWith('Traceback')) ? `The distribution script failed unexpectedly: ${last}` : last
}

function send(res: ServerResponse, status: number, body: Record<string, unknown>): void {
  if (res.headersSent) { res.end(); return }
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

/** Saves the request body to `file`, refusing more than MAX_UPLOAD_BYTES; false when the body was too large. */
function saveBody(req: IncomingMessage, file: string): Promise<boolean> {
  return new Promise((resolve, reject) => {
    const out = fs.createWriteStream(file)
    let size = 0
    let tooBig = false
    req.on('data', chunk => {
      size += chunk.length
      if (size > MAX_UPLOAD_BYTES) { tooBig = true; req.unpipe(out); out.end(); req.resume() }
    })
    req.on('error', reject)
    out.on('error', reject)
    out.on('finish', () => resolve(!tooBig))
    req.pipe(out)
  })
}

export function distributionHandler({ root, run = defaultRunner }: EndpointOptions) {
  const outDir = path.join(root, OUTPUT_DIR)
  let busy = false

  async function build(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (req.method !== 'POST') return send(res, 405, { ok: false, error: 'Use POST.' })
    if (!String(req.headers['content-type'] || '').toLowerCase().startsWith('application/zip')) return send(res, 415, { ok: false, error: 'The body must be the project ZIP (application/zip).' })
    if (busy) return send(res, 409, { ok: false, error: 'A distribution is already being built. Wait for it to finish.' })
    const problems = packageProblems(root)
    if (problems.length) return send(res, 412, { ok: false, error: problems.join(' '), problems })
    busy = true
    const started = Date.now()
    const incoming = path.join(outDir, `.incoming-${crypto.randomBytes(6).toString('hex')}.zip`)
    const out = path.join(outDir, `${safeName(String(req.headers[PROJECT_HEADER] || ''))}_distribution_${stamp()}.zip`)
    let ok = false
    try {
      fs.mkdirSync(outDir, { recursive: true })
      if (!(await saveBody(req, incoming))) return send(res, 413, { ok: false, error: 'The project ZIP is larger than 4 GB.' })
      const head = Buffer.alloc(4)
      const fd = fs.openSync(incoming, 'r')
      try { fs.readSync(fd, head, 0, 4, 0) } finally { fs.closeSync(fd) }
      if (head.toString('latin1') !== 'PK\u0003\u0004') return send(res, 400, { ok: false, error: 'The upload is not a ZIP file.' })
      const result = await run([path.join(root, 'scripts', 'build_distribution.py'), '--export', incoming, '--llm', path.join(root, 'eko-llm'),
        '--python', path.join(root, 'eko-python'), '--out', out], root)
      if (result.code !== 0 || !present(out, 'file')) {
        return send(res, 422, { ok: false, error: failureMessage(result), detail: result.output.split(/\r?\n/).slice(-12).join('\n') })
      }
      ok = true
      return send(res, 200, { ok: true, path: out, size: fs.statSync(out).size, seconds: Math.round((Date.now() - started) / 1000) })
    } catch (err) {
      return send(res, 500, { ok: false, error: `The distribution could not be built: ${(err as Error).message}` })
    } finally {
      busy = false
      fs.rmSync(incoming, { force: true })
      if (!ok) fs.rmSync(out, { force: true })        // never leave a half-written or unchecked distribution behind
    }
  }

  return (req: IncomingMessage, res: ServerResponse, next: () => void): void => {
    const url = (req.url || '').split('?')[0]
    if (url !== STATUS_URL && url !== BUILD_URL) { next(); return }
    const why = refusal(req)
    if (why) { send(res, 403, { ok: false, error: why }); return }
    if (url === STATUS_URL) {
      const problems = packageProblems(root)
      send(res, 200, { ok: problems.length === 0, problems, output: outDir })
      return
    }
    void build(req, res)
  }
}

/** The Vite plugin. */
export function distributionEndpoint(options: EndpointOptions) {
  return {
    name: 'eko-distribution-endpoint',
    apply: 'serve' as const,
    configureServer(server: { middlewares: { use: (fn: ReturnType<typeof distributionHandler>) => void } }) {
      server.middlewares.use(distributionHandler(options))
    },
  }
}
