import { defineConfig, type ViteDevServer } from 'vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import react from '@vitejs/plugin-react'
import wasm from 'vite-plugin-wasm'
import topLevelAwait from 'vite-plugin-top-level-await'
import path from 'path'
import fs from 'fs'
import os from 'node:os'
import { buildInstaller, extractZip } from './scripts/installer.ts'
import { buildLogPath, ensureBackendBundle } from './scripts/buildBackend.ts'
import { EXPORT_ASSETS_FILE, exportAssetsJson } from './scripts/exportAssets.ts'
import { DASHBOARD_ASSET_ROOTS, dashboardClipsJson, viewerAssetsJson } from './scripts/viewerAssets.ts'
import { DASHBOARD_CLIPS, DASHBOARD_TEMPLATE, VIEWER_ASSETS_FILE, isArchivePath } from './src/lib/viewerAssets.ts'
import { ensureViewerBuild, markViewerBuild, viewerSourceHash } from './scripts/buildViewer.ts'
import { studioPresetsPlugin } from './scripts/studioPresets.ts'

function viewerAssetsPlugin() {
  let sourceHash = ''
  return {
    name: 'viewer-assets',
    configResolved(config: { command: string }) {
      if (config.command === 'build') sourceHash = viewerSourceHash(__dirname)
    },
    configureServer(server: ViteDevServer) {
      const dist = path.resolve(server.config.root, server.config.build.outDir)
      server.middlewares.use('/' + VIEWER_ASSETS_FILE, async (_req: IncomingMessage, res: ServerResponse) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        try {
          await ensureViewerBuild(__dirname, dist)
          res.end(viewerAssetsJson(__dirname, dist))
        } catch (err) {
          res.statusCode = 500
          res.end(JSON.stringify({ error: `The viewer could not be built, so nothing was exported: ${(err as Error).message}` }))
        }
      })
    },
    writeBundle({ dir }: { dir?: string }) {
      if (!dir) return
      viewerAssetsJson(__dirname, dir, true)
      markViewerBuild(dir, sourceHash)
    },
  }
}

// The backend, its config and the launchers the export ships (scripts/exportAssets.ts): served in dev and written into dist/ by the build, so a production Studio exports them too.
// A failing read stops the build (a listed file is missing): an export must never be silently incomplete.
function exportAssetsPlugin() {
  return {
    name: 'export-assets',
    configureServer(server: ViteDevServer) {
      server.middlewares.use('/' + EXPORT_ASSETS_FILE, (_req: IncomingMessage, res: ServerResponse) => {
        try {
          res.setHeader('Content-Type', 'application/json; charset=utf-8')
          res.setHeader('Cache-Control', 'no-store')
          res.end(exportAssetsJson(__dirname))
        } catch (err) {
          res.statusCode = 500
          res.end(JSON.stringify({ error: (err as Error).message }))
        }
      })
    },
    writeBundle({ dir }: { dir?: string }) {
      if (dir) fs.writeFileSync(path.join(dir, EXPORT_ASSETS_FILE), exportAssetsJson(__dirname))
    }
  }
}

// "Export with FIN Backend" posts the finished lightweight ZIP here; this turns it into ONE Windows installer (.exe) with Inno Setup and streams it back (scripts/installer.ts).
// It is the one-click path: the browser cannot run Inno Setup, so the Studio's own server does it. Loopback only, and only when Inno Setup is installed on Windows; otherwise
// the browser falls back to downloading the portable ZIP (src/store/useProjectStore.ts). The same middleware serves `npm run dev` and `vite preview`.
function installerPlugin() {
  const isLoopback = (req: IncomingMessage): boolean => {
    const addr = req.socket.remoteAddress || ''
    return addr === '127.0.0.1' || addr === '::1' || addr === '::ffff:127.0.0.1'
  }
  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    if (req.method !== 'POST') { res.statusCode = 405; res.end(); return }
    if (!isLoopback(req)) { res.statusCode = 403; res.end(); return }
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eko-installer-'))
    try {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(chunk as Buffer)
      const zipPath = path.join(tmp, 'export.zip')
      fs.writeFileSync(zipPath, Buffer.concat(chunks))
      const stageDir = extractZip(zipPath, path.join(tmp, 'stage'))
      const projectName = decodeURIComponent(String(req.headers['x-eko-project'] || 'Project'))
      const seed = decodeURIComponent(String(req.headers['x-eko-seed'] || projectName))
      // The bundled backend (scripts/buildBackend.ts): Python and every package compiled into eko-backend.exe, so the installed copy downloads nothing for itself. Built once
      // and cached (the first export after a backend change waits several minutes). If it cannot be built, the installer still ships the Python backend, and the Studio says so.
      let backendBundle: string | undefined
      let warning = ''
      if (process.env.EKO_NO_BUNDLE !== '1') {
        try {
          backendBundle = (await ensureBackendBundle(__dirname)).dir
        } catch (err) {
          warning = 'The backend could not be compiled, so this installer downloads Python on its first start and its Python code is readable ('
            + (err as Error).message.split('\n')[0].slice(0, 400) + '; see ' + buildLogPath(__dirname) + ').'
          console.warn(`[eko-backend] ${warning}`)
        }
      }
      const result = buildInstaller({ stageDir, outDir: path.join(tmp, 'out'), projectName, projectSeed: seed, repoRoot: __dirname, backendBundle })
      const exe = fs.readFileSync(result.exePath)
      if (warning) res.setHeader('X-Eko-Warning', encodeURIComponent(warning))
      res.setHeader('Content-Type', 'application/octet-stream')
      res.setHeader('X-Eko-Filename', encodeURIComponent(path.basename(result.exePath)))
      res.setHeader('Content-Disposition', `attachment; filename="${result.outputBase}.exe"`)
      res.setHeader('Cache-Control', 'no-store')
      res.end(exe)
    } catch (err) {
      res.statusCode = 500
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.end(JSON.stringify({ error: (err as Error).message }))
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true })
    }
  }
  return {
    name: 'eko-installer',
    configureServer(server: ViteDevServer) {
      server.middlewares.use('/__eko/installer', (req: IncomingMessage, res: ServerResponse) => { void handle(req, res) })
    },
    configurePreviewServer(server: { middlewares: ViteDevServer['middlewares'] }) {
      server.middlewares.use('/__eko/installer', (req: IncomingMessage, res: ServerResponse) => { void handle(req, res) })
    },
  }
}

// web-ifc's wasm, served locally so IFC conversion works with no internet. Studio only —
// the exported viewer loads .frag bytes and never converts.
function wasmAssetsPlugin() {
  const wasmDir = path.resolve(__dirname, 'node_modules', 'web-ifc')
  const files = ['web-ifc.wasm', 'web-ifc-mt.wasm']
  return {
    name: 'wasm-assets',
    configureServer(server: any) {
      server.middlewares.use('/wasm', (req: any, res: any, next: any) => {
        const name = path.basename((req.url || '').split('?')[0])
        if (!files.includes(name)) return next()
        res.setHeader('Content-Type', 'application/wasm')
        res.end(fs.readFileSync(path.join(wasmDir, name)))
      })
    },
    writeBundle({ dir }: { dir?: string }) {
      if (!dir) return
      const outDir = path.join(dir, 'wasm')
      fs.mkdirSync(outDir, { recursive: true })
      for (const name of files) {
        const from = path.join(wasmDir, name)
        if (fs.existsSync(from)) fs.copyFileSync(from, path.join(outDir, name))
      }
    }
  }
}

function backendFilesPlugin() {
  const backendPath = path.resolve(__dirname, 'backend')
  return {
    name: 'backend-files',
    configureServer(server: any) {
      server.middlewares.use('/backend', (req: any, res: any, next: any) => {
        // Strip query string and decode
        const rawUrl: string = req.url || ''
        const urlPath = rawUrl.split('?')[0]
        const filePath = path.join(backendPath, urlPath)
        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          const content = fs.readFileSync(filePath, 'utf-8')
          res.setHeader('Content-Type', 'text/plain; charset=utf-8')
          res.end(content)
        } else {
          next()
        }
      })
    }
  }
}

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.wav': 'audio/wav',
  '.glb': 'model/gltf-binary',
}

function dashboardFilesPlugin() {
  return {
    name: 'dashboard-files',
    configureServer(server: ViteDevServer) {
      for (const directory of DASHBOARD_ASSET_ROOTS) {
        server.middlewares.use('/' + directory, (req: IncomingMessage, res: ServerResponse) => {
          let name: string
          try {
            name = decodeURIComponent((req.url || '').split('?')[0]).replace(/^\//, '')
          } catch {
            res.statusCode = 400
            res.end()
            return
          }
          if (!name && directory === 'templates') {
            res.writeHead(301, { Location: '/' + DASHBOARD_TEMPLATE })
            res.end()
            return
          }
          if (!isArchivePath(name) || name.split('/').some(part => part.startsWith('.'))) {
            res.statusCode = 404
            res.end()
            return
          }
          const asset = directory + '/' + name
          if (asset === DASHBOARD_CLIPS) {
            res.setHeader('Content-Type', MIME_TYPES['.json'])
            res.setHeader('Cache-Control', 'no-store')
            res.end(dashboardClipsJson(__dirname))
            return
          }
          const source = path.join(__dirname, asset)
          if (!fs.statSync(source, { throwIfNoEntry: false })?.isFile()) {
            res.statusCode = 404
            res.end()
            return
          }
          res.setHeader('Content-Type', MIME_TYPES[path.extname(source).toLowerCase()] ?? 'application/octet-stream')
          res.end(fs.readFileSync(source))
        })
      }
    },
  }
}

export default defineConfig({
  base: './',
  plugins: [react(), wasm(), topLevelAwait(), viewerAssetsPlugin(), exportAssetsPlugin(), installerPlugin(), wasmAssetsPlugin(), backendFilesPlugin(), dashboardFilesPlugin(), studioPresetsPlugin()],
  server: {
    // The bundled backend's build (scripts/buildBackend.ts) writes and locks thousands of temporary files there while an export compiles it: watching them crashed
    // the dev server (EBUSY). Nothing in it is part of the Studio.
    watch: { ignored: ['**/.eko-build/**'] },
    proxy: {
      '/api/fin': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        secure: false,
      },
      '/api/auth': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        secure: false,
      },
      '/api/notifications': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        secure: false,
      },
      '/api/chat': {
        target: 'http://localhost:8000',
        changeOrigin: true,
        secure: false,
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  optimizeDeps: {
    include: ['meshoptimizer/simplifier', 'meshoptimizer/encoder'],
    exclude: ['@thatopen/fragments', 'web-ifc'],
  },
  worker: {
    format: 'es',
  },
  build: {
    // Disable chunk size warning
    chunkSizeWarningLimit: 10000,
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        viewer: path.resolve(__dirname, 'viewer.html')
      },
      output: {
        // Manual chunking to avoid OOM during build
        manualChunks: {
          'three': ['three'],
          'thatopen': ['@thatopen/fragments', '@thatopen/components'],
          'react': ['react', 'react-dom'],
        }
      }
    }
  }
})
