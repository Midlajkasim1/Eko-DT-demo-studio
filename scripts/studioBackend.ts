/**
 * Connects the Studio (`npm run dev`, `vite preview`) to its own backend: the one started from this checkout's backend/ folder, on whatever port it runs. Another program on port
 * 8000 is never used, and an installed Eko-DT app least of all: the Studio sends the open project's FIN settings to its backend, which would switch that app to this project.
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { Connect, Logger, Plugin, ProxyOptions } from 'vite'

const BACKEND_PATHS = ['/api/fin', '/api/auth', '/api/notifications', '/api/chat']
// backend/local_ai/desktop.py takes the first free port from 8000 and remembers it in PORT_FILE; the others are for a backend started by hand
const USUAL_PORTS = Array.from({ length: 10 }, (_, i) => 8000 + i)
const PORT_FILE = 'eko-dt-port.txt'
const ANSWER_WITHIN_MS = 1500
const CHECK_AGAIN_MS = 2000

const NOT_RUNNING = "The Studio's own backend is not running on this PC. Start it in a second terminal: python backend/start_viewer.py"

/** What instance_id() in backend/local_ai/desktop.py answers for this checkout */
function instanceId(repoRoot: string): string {
  const folder = path.resolve(repoRoot, 'backend')
  return createHash('sha1').update(process.platform === 'win32' ? folder.toLowerCase() : folder).digest('hex').slice(0, 16)
}

export function studioBackend(repoRoot: string): { plugin: Plugin; proxy: Record<string, ProxyOptions> } {
  const id = instanceId(repoRoot)
  const targets = new Set<ProxyOptions>()
  let port: number | null | undefined        // undefined: not looked for yet
  let checkedAt = 0
  let looking: Promise<void> | null = null

  const whose = async (candidate: number): Promise<'ours' | 'other' | 'busy'> => {
    try {
      const res = await fetch(`http://127.0.0.1:${candidate}/__eko/instance`, { signal: AbortSignal.timeout(ANSWER_WITHIN_MS) })
      return (await res.json() as { instance?: string }).instance === id ? 'ours' : 'other'
    } catch (err) {
      return (err as Error).name === 'TimeoutError' ? 'busy' : 'other'      // a port nothing listens on refuses at once
    }
  }

  const find = async (): Promise<number | null> => {
    if (port && await whose(port) !== 'other') return port      // busy with a long request: still ours
    let saved = 0
    try { saved = Number(fs.readFileSync(path.join(repoRoot, PORT_FILE), 'utf8')) || 0 } catch { /* never started with start_viewer.py */ }
    const chosen = Number(process.env.EKO_DT_PORT) || 0      // start_viewer.py reads it too
    const candidates = [...new Set([chosen, saved, ...USUAL_PORTS])].filter(Boolean)
    return Promise.any(candidates.map(async p => { if (await whose(p) === 'ours') return p; throw new Error('not ours') })).catch(() => null)
  }

  const look = async (logger: Logger): Promise<void> => {
    const found = await find()
    checkedAt = Date.now()
    if (found === port) return
    port = found
    if (found === null) return logger.warn(NOT_RUNNING, { timestamp: true })
    for (const options of targets) options.target = `http://127.0.0.1:${found}`
    logger.info(`The Studio uses its backend on port ${found}.`, { timestamp: true })
  }

  const connect = (middlewares: Connect.Server, logger: Logger) => {
    middlewares.use(async (req, res, next) => {
      if (!BACKEND_PATHS.some(start => req.url?.startsWith(start))) return next()
      if (Date.now() - checkedAt > CHECK_AGAIN_MS) {
        looking ??= look(logger).finally(() => { looking = null })
        await looking
      }
      if (port) return next()
      res.statusCode = 503
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader('Cache-Control', 'no-store')
      // Eko-Chat (static/dashboard/js/llm/eko-chat.js) reads an error code, and takes a 503 without one for a language model that is down
      const detail = req.url?.startsWith('/api/chat') ? { error: 'connection_error', message: NOT_RUNNING } : NOT_RUNNING
      res.end(JSON.stringify({ detail }))
    })
  }

  return {
    plugin: {
      name: 'studio-backend',
      configureServer(server) { connect(server.middlewares, server.config.logger) },
      configurePreviewServer(server) { connect(server.middlewares, server.config.logger) },
    },
    proxy: Object.fromEntries(BACKEND_PATHS.map(start => [start, {
      target: `http://127.0.0.1:${USUAL_PORTS[0]}`,
      changeOrigin: true,
      secure: false,
      // Vite reads `target` from this object at every request
      configure: (_proxy, options) => { targets.add(options) },
    } satisfies ProxyOptions])),
  }
}
