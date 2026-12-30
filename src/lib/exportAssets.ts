/** Client side of scripts/exportAssets.ts: the backend, config and launcher files the Studio ships, read from /export-assets.json (dev server and production build alike).
 *  Python ships compiled (base64 .pyc); everything else is utf8 text (src/lib/backendExport.ts, format 2). */
import { EXPORT_ASSETS_FORMAT, BACKEND_EXPORT_FILES, DISTRIBUTION_ROOT_FILES, MULTI_PROJECT_BACKEND_FILES, type BackendAsset } from '@/lib/backendExport'

export interface RootAsset { text: string, executable: boolean }
export interface ExportAssets { format: number, backend: Record<string, BackendAsset>, root: Record<string, RootAsset> }

export const EXPORT_ASSETS_URL = '/export-assets.json'

const NOT_BUILT = 'The export files are not available. Run `npm run build` (or `npm run dev`) in the Studio, then export again. Nothing was exported.'

function validBackendAsset(v: unknown): v is BackendAsset {
  const a = v as Partial<BackendAsset> | null
  return !!a && (a.encoding === 'utf8' || a.encoding === 'base64') && typeof a.data === 'string'
}

/** Where a backend file goes in the export, and its content: a Python file as its .pyc, or as its source when the build could not compile it */
export function backendFile(backend: Record<string, unknown>, name: string): [path: string, file: BackendAsset] | null {
  for (const path of [name.replace(/\.py$/, '.pyc'), name]) {
    const file = backend[path]
    if (validBackendAsset(file)) return [path, file]
  }
  return null
}

/** Checks the shape and completeness of the downloaded assets: an export is never built from a partial set. A Python file may arrive as its source name or as its .pyc. */
export function validateExportAssets(data: unknown): ExportAssets {
  const a = data as Partial<ExportAssets> | null
  if (!a || a.format !== EXPORT_ASSETS_FORMAT || typeof a.backend !== 'object' || a.backend === null || typeof a.root !== 'object' || a.root === null) throw new Error(NOT_BUILT)
  const backend = a.backend as Record<string, unknown>
  for (const name of [...BACKEND_EXPORT_FILES, ...MULTI_PROJECT_BACKEND_FILES]) {
    if (!backendFile(backend, name)) throw new Error(`${NOT_BUILT} (backend/${name} is missing from the export files.)`)
  }
  for (const name of DISTRIBUTION_ROOT_FILES) {
    if (typeof a.root[name]?.text !== 'string') throw new Error(`${NOT_BUILT} (${name} is missing from the export files.)`)
  }
  return a as ExportAssets
}

export async function loadExportAssets(fetchFn: typeof fetch = fetch): Promise<ExportAssets> {
  let res: Response
  try { res = await fetchFn(EXPORT_ASSETS_URL + '?t=' + Date.now(), { cache: 'no-store' }) } catch { throw new Error(NOT_BUILT) }
  if (!res.ok) throw new Error(NOT_BUILT)
  let data: unknown
  try { data = await res.json() } catch { throw new Error(NOT_BUILT) }
  return validateExportAssets(data)
}
