import type { IncomingMessage } from 'node:http'
import http from 'node:http'
import net from 'node:net'
import type { Duplex } from 'node:stream'
import type { Plugin } from 'vite'

/**
 * Serves both graphics engines from one address in `npm run dev`. The browser's `eko-engine` cookie
 * (set by src/lib/rendererSwitch.ts) says which one it wants. WebGL is this server as always. For
 * WebGPU the app's pages and code come from the WebGPU build (`--mode webgpu`), started here on
 * first use on a private port. One address means one browser storage, so projects and settings are
 * the same in both.
 *
 * Only the app is handed over. The routes the other plugins serve (export files, wasm, templates,
 * presets) and the API stay here: they are registered before this one, and an export always ships
 * the WebGL viewer.
 */
const HMR_PATH = '/__eko_webgpu_hmr'

/** A port nothing listens on, picked by the system */
const freePort = () => new Promise<number>((resolve, reject) => {
  const probe = net.createServer()
  probe.once('error', reject)
  probe.listen(0, '127.0.0.1', () => {
    const address = probe.address()
    probe.close(() => (typeof address === 'object' && address ? resolve(address.port) : reject(new Error('no free port'))))
  })
})

const wantsWebgpu = (req: IncomingMessage) => /(?:^|;\s*)eko-engine=webgpu(?:;|$)/.test(req.headers.cookie ?? '')

export function engineSwitchPlugin(configFile: string): Plugin {
  return {
    name: 'engine-switch',
    apply: 'serve',
    configureServer(server) {
      // The WebGPU build itself (started below, or on its own with `npm run dev:webgpu`) serves only itself
      if (server.config.mode === 'webgpu') return

      let started: Promise<number | null> | null = null
      const webgpuPort = () => started ??= (async () => {
        try {
          const { createServer } = await import('vite')
          const port = await freePort()
          const inner = await createServer({
            configFile,
            mode: 'webgpu',
            clearScreen: false,
            logLevel: 'warn',
            // Its live-reload socket is reached through this server's port, on its own path
            server: { host: '127.0.0.1', port, strictPort: true, open: false, hmr: { path: HMR_PATH } },
          })
          await inner.listen()
          server.httpServer?.once('close', () => void inner.close())
          server.config.logger.info(`  WebGPU build ready for browsers set to WebGPU (internal port ${port})`)
          return port
        } catch (err) {
          server.config.logger.error(`[engine-switch] the WebGPU build did not start, serving WebGL: ${(err as Error).message}`)
          return null
        }
      })()

      server.middlewares.use(async (req, res, next) => {
        if (!wantsWebgpu(req) || req.url?.startsWith('/api/')) return next()
        const port = await webgpuPort()
        // No WebGPU build: the page gets WebGL, and the app notices the switch did not happen
        if (!port) return next()
        const upstream = http.request(
          { host: '127.0.0.1', port, method: req.method, path: req.url, headers: { ...req.headers, host: `127.0.0.1:${port}` } },
          answer => {
            res.writeHead(answer.statusCode ?? 502, answer.headers)
            answer.pipe(res)
          },
        )
        upstream.on('error', err => {
          if (!res.headersSent) {
            res.statusCode = 502
            res.end(`WebGPU build not reachable: ${err.message}`)
          } else res.end()
        })
        req.pipe(upstream)
      })

      server.httpServer?.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
        if (!req.url?.startsWith(HMR_PATH)) return
        void webgpuPort().then(port => {
          if (!port) return socket.destroy()
          const upstream = net.connect(port, '127.0.0.1', () => {
            const lines = [`${req.method} ${req.url} HTTP/${req.httpVersion}`]
            for (let i = 0; i < req.rawHeaders.length; i += 2) {
              const name = req.rawHeaders[i]
              lines.push(`${name}: ${name.toLowerCase() === 'host' ? `127.0.0.1:${port}` : req.rawHeaders[i + 1]}`)
            }
            upstream.write(lines.join('\r\n') + '\r\n\r\n')
            if (head?.length) upstream.write(head)
            socket.pipe(upstream).pipe(socket)
          })
          upstream.on('error', () => socket.destroy())
          socket.on('error', () => upstream.destroy())
        })
      })
    },
  }
}
