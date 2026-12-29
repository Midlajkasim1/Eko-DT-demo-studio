import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { transformSync } from 'esbuild'
import {
  DASHBOARD_CLIPS, VIEWER_ASSETS_FILE, isReservedViewerPath, validateViewerAssets,
} from '../src/lib/viewerAssets.ts'

export const DASHBOARD_ASSET_ROOTS = ['templates', 'static'] as const

// The exported viewer's dashboard is plain .js (classic scripts sharing window.EKO_* globals). The client gets these files, so they are minified: comments and layout stripped,
// syntax compacted, but IDENTIFIERS KEPT — the scripts find each other by global name, and renaming would risk breaking that. The result is standard, hard-to-read minified
// JavaScript. Set EKO_NO_MINIFY=1 to keep the source readable while debugging the viewer. Already-minified files (*.min.js) and the Studio's own built bundles are left alone.
const MINIFY_DASHBOARD_JS = process.env.EKO_NO_MINIFY !== '1'
const minifyCache = new Map<string, Buffer>()

function minifyDashboardJs(name: string, bytes: Buffer): Buffer {
  if (!MINIFY_DASHBOARD_JS || !/\.js$/i.test(name) || /\.min\.js$/i.test(name)) return bytes
  const key = crypto.createHash('sha1').update(bytes).digest('hex')
  const cached = minifyCache.get(key)
  if (cached) return cached
  try {
    const out = transformSync(bytes.toString('utf8'), {
      loader: 'js', minifyWhitespace: true, minifySyntax: true, minifyIdentifiers: false, legalComments: 'none', charset: 'utf8',
    })
    const buf = Buffer.from(out.code, 'utf8')
    minifyCache.set(key, buf)
    return buf
  } catch {
    // A file esbuild cannot parse is shipped unchanged rather than dropped: an export must never be incomplete or broken.
    return bytes
  }
}

export function dashboardClipsJson(root: string): string {
  const directory = path.join(root, path.dirname(DASHBOARD_CLIPS))
  const entries = fs.existsSync(directory) ? fs.readdirSync(directory, { withFileTypes: true }) : []
  const names = entries.filter(entry => entry.isFile() && /\.mp4$/i.test(entry.name))
    .map(entry => entry.name.slice(0, -4))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
  return JSON.stringify(names)
}

function readDirectory(
  root: string, directory: string, files: Map<string, Buffer>, skip: (name: string) => boolean,
): void {
  const source = path.join(root, directory)
  if (!fs.existsSync(source)) return
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const name = directory ? `${directory}/${entry.name}` : entry.name
    if (skip(name)) continue
    if (entry.isDirectory()) readDirectory(root, name, files, skip)
    else if (entry.isFile()) files.set(name, fs.readFileSync(path.join(root, name)))
  }
}

/** Live dashboard sources take precedence over any earlier copies in dist. */
export function viewerAssetsJson(root: string, dist: string, publish = false): string {
  const dashboard = new Map<string, Buffer>()
  for (const directory of DASHBOARD_ASSET_ROOTS) {
    readDirectory(root, directory, dashboard, name => path.basename(name).startsWith('.'))
  }
  dashboard.set(DASHBOARD_CLIPS, Buffer.from(dashboardClipsJson(root)))
  // Minify the dashboard .js the client receives (both the manifest the export reads and the copies written into dist). Everything else passes through unchanged.
  for (const [name, bytes] of dashboard) dashboard.set(name, minifyDashboardJs(name, bytes))

  const files = new Map<string, Buffer>()
  readDirectory(dist, '', files, name => isReservedViewerPath(name) ||
    DASHBOARD_ASSET_ROOTS.some(dir => name === dir || name.startsWith(`${dir}/`)))
  if (![...files.keys()].some(name => name.startsWith('map/'))) {
    readDirectory(path.join(root, 'public'), 'map', files, isReservedViewerPath)
  }
  for (const [name, bytes] of dashboard) files.set(name, bytes)

  const manifest = Array.from(files, ([path, bytes]) => ({ path, content: bytes.toString('base64') }))
  if (publish) {
    validateViewerAssets(manifest)
    for (const [name, bytes] of dashboard) {
      const target = path.join(dist, name)
      fs.mkdirSync(path.dirname(target), { recursive: true })
      fs.writeFileSync(target, bytes)
    }
    fs.writeFileSync(path.join(dist, VIEWER_ASSETS_FILE), JSON.stringify(manifest))
  }
  return publish ? '' : JSON.stringify(manifest)
}
