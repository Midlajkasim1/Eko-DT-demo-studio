import fs from 'node:fs'
import path from 'node:path'
import {
  DASHBOARD_CLIPS, VIEWER_ASSETS_FILE, isReservedViewerPath, validateViewerAssets,
} from '../src/lib/viewerAssets.ts'

export const DASHBOARD_ASSET_ROOTS = ['templates', 'static'] as const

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
