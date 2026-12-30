import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import type { IncomingMessage, ServerResponse } from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { pipeline } from 'node:stream/promises'
import type { InstallerApp, InstallerStatus, InstallerStep } from '../src/lib/installerStatus.ts'
import { buildLogPath, cachedBackendBundle, ensureBackendBundle } from './buildBackend.ts'
import { buildInstaller, extractZip, findISCC, safeName } from './installer.ts'
import { saveExport } from './saveExport.ts'

interface FromZipOptions { appName?: string; signal?: AbortSignal; onStep?: (step: InstallerStep) => void }

/** Builds Setup.exe from an "Export with FIN Backend" ZIP. `warning` says when the backend could not be compiled into it. */
export async function installerFromZip(repoRoot: string, zipPath: string, workDir: string, projectName: string, projectSeed: string, { appName, signal, onStep }: FromZipOptions = {}) {
  const stageDir = await extractZip(zipPath, path.join(workDir, 'stage'), signal)
  let backendBundle: string | undefined
  let warning = ''
  if (process.env.EKO_NO_BUNDLE !== '1') {
    if (!cachedBackendBundle(repoRoot)) onStep?.('compiling')
    try {
      backendBundle = (await ensureBackendBundle(repoRoot)).dir
    } catch (err) {
      warning = 'The backend could not be compiled, so this installer downloads Python on its first start and its Python code is readable ('
        + (err as Error).message.split('\n')[0].slice(0, 400) + '; see ' + buildLogPath(repoRoot) + ').'
      console.warn(`[eko-backend] ${warning}`)
    }
  }
  signal?.throwIfAborted()
  onStep?.('building')
  const { exePath } = await buildInstaller({ stageDir, outDir: path.join(workDir, 'out'), projectName, projectSeed, appName, repoRoot, backendBundle, signal })
  return { exePath, warning }
}

interface Job { id: string; dir: string; zip: string; file: string; status: InstallerStatus; stop: AbortController }

const firstLine = (err: unknown) => (err instanceof Error ? err.message : String(err)).split('\n').map(line => line.trim()).filter(Boolean)[0]?.slice(0, 200) ?? 'unknown error'

async function readJson(req: IncomingMessage): Promise<Partial<InstallerApp>> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Partial<InstallerApp>
}

/** Answers /__eko/installer/jobs: a new export removes the one before it. */
export function installerJobs(repoRoot: string) {
  let current: Job | null = null

  const remove = (job: Job) => {
    job.stop.abort()
    if (current === job) current = null
    fs.rmSync(job.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
  process.once('exit', () => { if (current) remove(current) })

  const build = async (job: Job, { projectName, projectSeed, appName }: InstallerApp) => {
    try {
      const { exePath, warning } = await installerFromZip(repoRoot, job.zip, job.dir, projectName, projectSeed, {
        appName, signal: job.stop.signal, onStep: step => { job.status = { state: 'building', step } },
      })
      job.file = exePath
      job.status = { state: 'ready', kind: 'installer', fileName: path.basename(exePath), size: fs.statSync(exePath).size, note: warning || undefined }
    } catch (err) {
      if (job.stop.signal.aborted) return
      console.warn(`[eko-installer] ${(err as Error).message}`)
      job.file = job.zip
      job.status = {
        state: 'ready', kind: 'zip', fileName: `${safeName(projectName)}.zip`, size: fs.statSync(job.zip).size,
        note: `The Windows installer could not be built (${firstLine(err)}). The ZIP was downloaded instead.`,
      }
    } finally {
      fs.rmSync(path.join(job.dir, 'stage'), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
    }
  }

  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    const answer = (code: number, body?: object) => {
      res.statusCode = code
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      res.end(JSON.stringify(body ?? {}))
    }
    const [, , id, action] = (req.url ?? '').split('?')[0].split('/')
    try {
      if (!id) {
        if (req.method !== 'POST') return answer(405)
        if (!findISCC()) return answer(501, { error: 'The Windows installer needs Inno Setup 6 on this PC. Install it, or use Export selected as ZIP.' })
        if (current) remove(current)
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eko-installer-'))
        const zip = path.join(dir, 'export.zip')
        current = { id: randomUUID(), dir, zip, file: '', status: { state: 'receiving' }, stop: new AbortController() }
        return answer(201, { id: current.id })
      }
      const job = current?.id === id ? current : null
      if (!job) return answer(404, { error: 'This export is no longer there.' })
      if (req.method === 'DELETE' && !action) {
        remove(job)
        return answer(200)
      }
      if (req.method === 'GET' && !action) return answer(200, job.status)
      if (req.method === 'POST' && action === 'parts' && job.status.state === 'receiving') {
        await pipeline(req, fs.createWriteStream(job.zip, { flags: 'a' }))
        return answer(200)
      }
      if (req.method === 'POST' && action === 'build' && job.status.state === 'receiving') {
        const { projectName, projectSeed, appName } = await readJson(req)
        if (!projectName || !projectSeed) return answer(400, { error: 'The installer needs a name.' })
        job.status = { state: 'building', step: 'building' }
        void build(job, { projectName, projectSeed, appName })
        return answer(202)
      }
      if (req.method === 'POST' && action === 'save' && job.status.state === 'ready') {
        const saved = await saveExport(job.file)
        remove(job)
        return answer(200, saved)
      }
      if (req.method === 'GET' && action === 'file' && job.status.state === 'ready') {
        res.setHeader('Content-Type', 'application/octet-stream')
        res.setHeader('Content-Length', job.status.size)
        res.setHeader('Content-Disposition', `attachment; filename="${job.status.fileName}"`)
        res.setHeader('Cache-Control', 'no-store')
        await pipeline(fs.createReadStream(job.file), res)
        return remove(job)
      }
      answer(405)
    } catch (err) {
      const full = (err as NodeJS.ErrnoException).code === 'ENOSPC'
      if (!res.headersSent) answer(500, { error: full ? 'The disk has no room left for building the installer.' : firstLine(err) })
    }
  }
}
