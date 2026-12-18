import { defineConfig, type ViteDevServer } from 'vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import react from '@vitejs/plugin-react'
import wasm from 'vite-plugin-wasm'
import topLevelAwait from 'vite-plugin-top-level-await'
import path from 'path'
import fs from 'fs'
import { EXPORT_ASSETS_FILE, exportAssetsJson } from './scripts/exportAssets.ts'
import { DASHBOARD_ASSET_ROOTS, dashboardClipsJson, viewerAssetsJson } from './scripts/viewerAssets.ts'
import { DASHBOARD_CLIPS, DASHBOARD_TEMPLATE, VIEWER_ASSETS_FILE, isArchivePath } from './src/lib/viewerAssets.ts'
import { studioPresetsPlugin } from './scripts/studioPresets.ts'
import { engineSwitchPlugin } from './scripts/engineSwitch.ts'

function viewerAssetsPlugin() {
  return {
    name: 'viewer-assets',
    configureServer(server: ViteDevServer) {
      const dist = path.resolve(server.config.root, server.config.build.outDir)
      server.middlewares.use('/' + VIEWER_ASSETS_FILE, (_req: IncomingMessage, res: ServerResponse) => {
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        res.setHeader('Cache-Control', 'no-store')
        res.end(viewerAssetsJson(__dirname, dist))
      })
    },
    writeBundle({ dir }: { dir?: string }) {
      if (dir) viewerAssetsJson(__dirname, dir, true)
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

// `vite --mode webgpu` builds the WebGPU test: three resolves to its WebGPU build, and the
// WebGL-only addons are swapped for the stand-ins That Open and src/webgpu provide. The normal
// build (no mode) is today's WebGL viewer and is untouched by any of this.
const webgpuAliases = [
  { find: /^three$/, replacement: 'three/webgpu' },
  {
    find: /^three\/(examples\/jsm|addons)\/lines\/(Line2|LineSegments2|LineMaterial|Wireframe)\.js$/,
    replacement: '@thatopen/components-front/webgpu/lines.mjs',
  },
  {
    find: /^three\/(examples\/jsm|addons)\/postprocessing\/.*$/,
    replacement: path.resolve(__dirname, './src/webgpu/webglAddonsStub.ts'),
  },
  {
    find: /^three\/(examples\/jsm|addons)\/objects\/Sky\.js$/,
    replacement: path.resolve(__dirname, './src/webgpu/Sky.ts'),
  },
]

export default defineConfig(({ mode }) => ({
  base: './',
  // Each build pre-bundles three differently, so they must not share a cache
  ...(mode === 'webgpu' ? { cacheDir: 'node_modules/.vite-webgpu' } : {}),
  plugins: [react(), wasm(), topLevelAwait(), viewerAssetsPlugin(), exportAssetsPlugin(), wasmAssetsPlugin(), backendFilesPlugin(), dashboardFilesPlugin(), studioPresetsPlugin(),
    // Last, so the routes above stay on this server: the app itself goes to the WebGPU build for browsers set to it
    engineSwitchPlugin(path.resolve(__dirname, 'vite.config.ts'))],
  server: {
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
    alias: [
      ...(mode === 'webgpu' ? webgpuAliases : []),
      { find: '@', replacement: path.resolve(__dirname, './src') },
    ],
  },
  optimizeDeps: {
    include: ['meshoptimizer/simplifier', 'meshoptimizer/encoder'],
    exclude: ['@thatopen/fragments', 'web-ifc'],
  },
  worker: {
    format: 'es',
  },
  build: {
    ...(mode === 'webgpu' ? { outDir: 'dist-webgpu' } : {}),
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
}))
