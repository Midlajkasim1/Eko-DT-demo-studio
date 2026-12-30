import { DISTRIBUTION_ROOT_FILES } from './backendExport.ts'

export const VIEWER_ASSETS_FILE = 'viewer-assets.json'
/** In dist/ only: which source the viewer was built from (scripts/buildViewer.ts) */
export const VIEWER_BUILD_FILE = 'viewer-build.json'
export const DASHBOARD_TEMPLATE = 'templates/index.html'
export const DASHBOARD_CLIPS = 'static/dashboard/assets/video/clips.json'

// Names the export must not take from the viewer build. Most are files the export writes itself.
// 'om-warranty.json' is retired: nothing writes it any more (a project's manuals travel inside
// project.json) and the client does not want it shipped, so a stray copy in dist/ is left out.
const RESERVED_ROOTS = new Set([
  'backend', 'models', 'mapassets', 'textures', 'wasm', 'project.json', 'models.json',
  'api-config.json', 'thumbnail.webp', 'om-warranty.json', 'config.local.json',
  VIEWER_ASSETS_FILE, VIEWER_BUILD_FILE, 'export-assets.json', 'sha256sums.txt',
  ...DISTRIBUTION_ROOT_FILES.map(name => name.toLowerCase()),
])

export interface ViewerAsset {
  path: string
  content: string
}

export function isReservedViewerPath(name: string): boolean {
  const root = name.split('/', 1)[0].toLowerCase()
  // The standalone export writes the viewer entry to index.html.
  return RESERVED_ROOTS.has(root) || (root === 'index.html' && name !== 'index.html')
}

export function isArchivePath(name: string): boolean {
  return name.split('/').every(part =>
    part.length > 0 && !/[\\<>:"|?*\x00-\x1f\x7f]|[ .]$/.test(part),
  )
}

const VIEWER_NOT_BUILT = 'The viewer is not built: viewer.html or its assets/ files are missing. Run `npm run build` in the Studio, then export again. Nothing was exported.'

function requiredPageAssets(files: Map<string, string>, page: string): void {
  const data = files.get(page)
  if (!data) throw new Error(`${VIEWER_NOT_BUILT} Missing ${page}.`)

  let html: string
  try {
    html = atob(data)
  } catch {
    throw new Error(`${VIEWER_NOT_BUILT} Invalid ${page}.`)
  }
  const base = page.slice(0, page.lastIndexOf('/') + 1)
  const references = html.replace(/<!--[^]*?-->/g, '')
    .matchAll(/<(?:script|link)\b[^>]*?\s(?:src|href)\s*=\s*["']([^"']+)["']/gi)
  for (const [, url] of references) {
    if (/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(url)) continue
    const asset = url.startsWith('/') ? url.slice(1) : base + url.replace(/^\.\//, '')
    const file = asset.split(/[?#]/, 1)[0]
    if (!files.get(file)) throw new Error(`${VIEWER_NOT_BUILT} ${page} requires ${file}.`)
  }
}

/** Validate the same manifest on the build server and before either ZIP reads project files. */
export function validateViewerAssets(data: unknown): ViewerAsset[] {
  if (!Array.isArray(data)) throw new Error(VIEWER_NOT_BUILT)

  const files = new Map<string, string>()
  const canonicalNames = new Set<string>()
  for (const asset of data) {
    if (typeof asset?.path !== 'string' || typeof asset.content !== 'string') throw new Error(VIEWER_NOT_BUILT)
    const name = asset.path
    const canonical = name.normalize('NFC').toLowerCase()
    if (!isArchivePath(name) || isReservedViewerPath(name) || canonicalNames.has(canonical)) {
      throw new Error(`Invalid or overlapping viewer asset path: ${name}. Nothing was exported.`)
    }
    files.set(name, asset.content)
    canonicalNames.add(canonical)
  }
  for (const name of canonicalNames) {
    for (let slash = name.lastIndexOf('/'); slash !== -1; slash = name.lastIndexOf('/', slash - 1)) {
      if (canonicalNames.has(name.slice(0, slash))) {
        throw new Error(`Overlapping viewer asset path: ${name}. Nothing was exported.`)
      }
    }
  }
  if (![...files].some(([name, content]) => name.startsWith('assets/') && content)) throw new Error(VIEWER_NOT_BUILT)
  requiredPageAssets(files, 'viewer.html')
  requiredPageAssets(files, DASHBOARD_TEMPLATE)
  return data
}

export async function loadViewerAssets(fetchFn: typeof fetch = fetch): Promise<ViewerAsset[]> {
  let response: Response
  try {
    response = await fetchFn(`/${VIEWER_ASSETS_FILE}?t=${Date.now()}`, { cache: 'no-store' })
  } catch {
    throw new Error(VIEWER_NOT_BUILT)
  }
  const data = await response.json().catch(() => null) as { error?: unknown } | null
  // The Studio's server builds an outdated viewer before it answers; when that fails it says why
  if (!response.ok && typeof data?.error === 'string') throw new Error(data.error)
  return validateViewerAssets(response.ok ? data : null)
}
