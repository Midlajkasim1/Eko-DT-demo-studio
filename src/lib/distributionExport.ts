/**
 * LEGACY - superseded by the automatic setup in backend/local_ai/ and the launchers in launchers/. Kept, unused, until its retirement is approved; it is not part of any export.
 *
 * "Export with FIN Backend" ends in a distribution ZIP, not a plain project ZIP: the project ZIP made in the browser (exportProjectAsZip, unchanged) is handed to the dev
 * server, which runs scripts/build_distribution.py to add eko-llm/ and eko-python/ (several GB, more than a browser can hold) and saves the result in
 * <repo>/export-output/ (scripts/distributionEndpoint.ts). There is no fallback: if the packages are missing or invalid, or the Studio is not running from
 * `npm run dev`, the export stops with the reason and nothing is created.
 */

// the same two addresses as scripts/distributionEndpoint.ts (a test keeps them equal)
export const DISTRIBUTION_STATUS_URL = '/__eko/distribution-status'
export const DISTRIBUTION_BUILD_URL = '/__eko/build-distribution'
const EXPORT_HEADERS = { 'X-Eko-Export': '1' }

export interface DistributionResult { path: string, size: number, seconds: number }

const NOT_AVAILABLE = 'The distribution build is only available while the Studio runs from `npm run dev` on this PC (open http://localhost:<port>). Nothing was exported.'

async function readJson(res: Response): Promise<Record<string, any>> {
  if (!(res.headers.get('content-type') || '').includes('json')) throw new Error(NOT_AVAILABLE)
  try { return await res.json() } catch { throw new Error(NOT_AVAILABLE) }
}

/** Stops the export, before any work is done, when a package is missing; throws the reason. */
export async function requireDistributionPackages(fetchFn: typeof fetch = fetch): Promise<void> {
  let res: Response
  try { res = await fetchFn(DISTRIBUTION_STATUS_URL, { cache: 'no-store', headers: EXPORT_HEADERS }) } catch { throw new Error(NOT_AVAILABLE) }
  const body = await readJson(res)
  if (!res.ok || body.ok !== true) throw new Error(String(body.error || (Array.isArray(body.problems) ? body.problems.join(' ') : 'The offline packages are not ready.')))
}

/** Hands the project ZIP to the dev server and waits for the finished distribution; throws the server's reason when it was not built. */
export async function buildDistribution(zip: Blob, projectName: string, fetchFn: typeof fetch = fetch): Promise<DistributionResult> {
  let res: Response
  try {
    res = await fetchFn(DISTRIBUTION_BUILD_URL, { method: 'POST', body: zip, headers: { ...EXPORT_HEADERS, 'Content-Type': 'application/zip', 'X-Eko-Project': encodeURIComponent(projectName) } })
  } catch { throw new Error(NOT_AVAILABLE) }
  const body = await readJson(res)
  if (!res.ok || body.ok !== true || typeof body.path !== 'string') throw new Error(String(body.error || 'The distribution could not be built.'))
  return { path: body.path, size: Number(body.size) || 0, seconds: Number(body.seconds) || 0 }
}

export function distributionMessage(r: DistributionResult): string {
  return `Export finished.\n\nDistribution ZIP (project, backend, viewer, eko-llm and eko-python), ${(r.size / 1024 ** 3).toFixed(1)} GB:\n${r.path}\n\n`
    + 'Next: python scripts\\build_installer.py --distribution "<this file>" --out export-output\\installer'
}
