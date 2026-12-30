/**
 * "Export with FIN Backend" is the lightweight, online-first distribution: ONE ZIP made entirely in the browser, with no dev server and no Python on the Studio's PC.
 *
 *   Start_Viewer_Windows.bat / Start_Viewer_Mac.command / Start_Viewer_Linux.sh   the launchers (launchers/)
 *   Start_Here.txt, Verify_Files.bat, Verify_Files.ps1, SHA256SUMS.txt             the guide and the file check
 *   backend/                                                                        the Python backend, local_ai/ (the automatic AI setup), requirements.txt + requirements.lock,
 *                                                                                   config.json, the project, its models and the built viewer (backend/static)
 *
 * It does NOT contain Ollama's Docker image, the Qwen model, a Python runtime or any offline archive: the first launch downloads and prepares those on the target PC
 * (backend/local_ai), and later launches reuse them. The old offline packaging (eko-llm/, eko-python/ and the scripts that built them, removed in the legacy cleanup) is not used by this export.
 */
import type JSZip from 'jszip'
import { sha256Hex } from '@/lib/checksums'
import { DISTRIBUTION_ROOT_FILES } from '@/lib/backendExport'
import type { ArchiveWriter } from '@/lib/zipStreamWriter'
import type { ExportAssets } from '@/lib/exportAssets'

export const CHECKSUMS_FILE = 'SHA256SUMS.txt'

/** The launchers, the guide and the file check go into the ZIP's root. The two POSIX launchers are marked executable (a double-click on a Mac needs it). */
export async function addDistributionRootFiles(zip: ArchiveWriter, assets: ExportAssets): Promise<void> {
  for (const name of DISTRIBUTION_ROOT_FILES) {
    const file = assets.root[name]
    await zip.file(name, file.text, file.executable ? { unixPermissions: 0o755 } : undefined)
  }
}

/** Writes SHA256SUMS.txt: "<sha256>  <path>" for every file already in the ZIP (not itself), sorted, the format `sha256sum -c` and Verify_Files.ps1 read. */
export async function addChecksums(zip: JSZip): Promise<number> {
  const names = Object.values(zip.files).filter(f => !f.dir && f.name !== CHECKSUMS_FILE).map(f => f.name).sort()
  const lines: string[] = []
  for (const name of names) lines.push(`${await sha256Hex(await zip.file(name)!.async('uint8array'))}  ${name}\n`)
  zip.file(CHECKSUMS_FILE, lines.join(''))
  return names.length
}

/** A ZIP's size for people: "30 MB", "2.5 GB". */
export function exportSize(sizeBytes: number): string {
  return sizeBytes >= 1024 ** 3 ? `${(sizeBytes / 1024 ** 3).toFixed(1)} GB` : `${Math.max(1, Math.round(sizeBytes / 1024 ** 2))} MB`
}

/** The instructions shown with the finished ZIP (the success notice's "View export instructions" action). */
export function exportMessage(sizeBytes: number): string {
  const size = exportSize(sizeBytes)
  return `Export finished (${size}).\n\nThe ZIP contains Eko-DT, the backend and its launchers; it does not contain the AI model or Docker. On the target PC:\n`
    + '1. Extract the whole ZIP to a folder on a local disk (do not run it from inside the ZIP).\n'
    + '2. Start_Viewer_Windows.bat (Windows 10/11), Start_Viewer_Mac.command (macOS) or Start_Viewer_Linux.sh (Ubuntu 22.04/24.04).\n'
    + 'The first start downloads and prepares what the AI assistant needs (internet required, several GB, one time). Start_Here.txt in the ZIP explains it.'
}
