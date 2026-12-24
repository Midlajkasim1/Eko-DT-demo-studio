/** Client side of scripts/exportAssets.ts: the backend, config and launcher files the Studio ships, read from /export-assets.json (dev server and production build alike). */
import { EXPORT_ASSETS_FORMAT, BACKEND_EXPORT_FILES, DISTRIBUTION_ROOT_FILES, MULTI_PROJECT_BACKEND_FILES } from '@/lib/backendExport'

export interface RootAsset { text: string, executable: boolean }
export interface ExportAssets { format: number, backend: Record<string, string>, root: Record<string, RootAsset> }

export const EXPORT_ASSETS_URL = '/export-assets.json'

const NOT_BUILT = 'The export files are not available. Run `npm run build` (or `npm run dev`) in the Studio, then export again. Nothing was exported.'

/** Checks the shape and completeness of the downloaded assets: an export is never built from a partial set. */
export function validateExportAssets(data: unknown): ExportAssets {
  const a = data as Partial<ExportAssets> | null
  if (!a || a.format !== EXPORT_ASSETS_FORMAT || typeof a.backend !== 'object' || a.backend === null || typeof a.root !== 'object' || a.root === null) throw new Error(NOT_BUILT)
  for (const name of [...BACKEND_EXPORT_FILES, ...MULTI_PROJECT_BACKEND_FILES]) {
    if (typeof a.backend[name] !== 'string') throw new Error(`${NOT_BUILT} (backend/${name} is missing from the export files.)`)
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
