/**
 * The files "Export with FIN Backend" ships besides the viewer and the project: the Python backend, its configuration, the three launchers and the user guide. They are read
 * from the repository ONCE, here, and published to the Studio as one JSON file, `export-assets.json`:
 *   - `npm run dev`   served at /export-assets.json by the Vite plugin (vite.config.ts)
 *   - `npm run build` written into dist/ at the end of the build, so a Studio that runs from dist/ (vite preview, any static host) exports exactly the same files
 * This replaces the old /backend/<file> dev-server middleware, which a production build did not have.
 *
 * The line endings are fixed here, not left to the checkout (core.autocrlf turns tracked files into CRLF on Windows, and a CR in bootstrap_uv.sh or uv-pins.txt breaks the Mac and
 * Linux launchers): the Windows launchers (.bat, .ps1) are CRLF, everything else LF.
 *
 * A listed file that is missing is an error (the build stops): an export must never be silently incomplete.
 */
import fs from 'node:fs'
import path from 'node:path'
import { BACKEND_EXPORT_FILES, DISTRIBUTION_ROOT_FILES, EXPORT_ASSETS_FORMAT, MULTI_PROJECT_BACKEND_FILES } from '../src/lib/backendExport.ts'

export const EXPORT_ASSETS_FILE = 'export-assets.json'

export interface RootAsset { text: string, executable: boolean }
export interface ExportAssets { format: number, backend: Record<string, string>, root: Record<string, RootAsset> }

const CRLF_EXTENSIONS = new Set(['.bat', '.ps1'])
const EXECUTABLE_EXTENSIONS = new Set(['.command', '.sh'])

/** The text with the line ending its file type needs. */
export function withLineEndings(name: string, text: string): string {
  const lf = (text.charCodeAt(0) === 0xfeff ? text.slice(1) : text).replace(/\r\n?/g, '\n')
  return CRLF_EXTENSIONS.has(path.extname(name).toLowerCase()) ? lf.replace(/\n/g, '\r\n') : lf
}

function readText(file: string, what: string): string {
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    throw new Error(`Export assets: ${what} is missing (${file}). Every file the export ships must exist in the repository.`)
  }
}

/** Reads every shipped file under `root` (the repository). */
export function buildExportAssets(root: string): ExportAssets {
  const backend: Record<string, string> = {}
  for (const name of [...BACKEND_EXPORT_FILES, ...MULTI_PROJECT_BACKEND_FILES]) {
    backend[name] = withLineEndings(name, readText(path.join(root, 'backend', name), `backend/${name}`))
  }
  const rootFiles: Record<string, RootAsset> = {}
  for (const name of DISTRIBUTION_ROOT_FILES) {
    rootFiles[name] = {
      text: withLineEndings(name, readText(path.join(root, 'launchers', name), `launchers/${name}`)),
      executable: EXECUTABLE_EXTENSIONS.has(path.extname(name).toLowerCase()),
    }
  }
  return { format: EXPORT_ASSETS_FORMAT, backend, root: rootFiles }
}

export function exportAssetsJson(root: string): string {
  return JSON.stringify(buildExportAssets(root))
}
