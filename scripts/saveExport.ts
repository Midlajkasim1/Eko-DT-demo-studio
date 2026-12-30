/**
 * Saves a finished export into the Downloads folder of this Windows user. The Studio's server builds it on the same PC the browser runs on (vite.config.ts lets only this PC in), so
 * nothing has to be downloaded: Edge holds back every new installer until someone clicks Keep, because the file is new to it and unsigned.
 */
import { execFile, spawn } from 'node:child_process'
import fs from 'node:fs'
import { homedir } from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
import type { SavedExport } from '../src/lib/installerStatus.ts'

const run = promisify(execFile)
let lastSaved = ''

/** EKO_EXPORT_DIR, or the Downloads folder: Windows is asked where it is, since people move it to another drive */
async function exportFolder(): Promise<string> {
  const chosen = process.env.EKO_EXPORT_DIR
  if (chosen) return path.resolve(chosen)
  const script = "[Console]::OutputEncoding = [Text.Encoding]::UTF8; (New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path"
  const asked = await run('powershell', ['-NoProfile', '-Command', script], { windowsHide: true, timeout: 20000 }).then(r => r.stdout.trim(), () => '')
  return asked && fs.existsSync(asked) ? asked : path.join(homedir(), 'Downloads')
}

/** A name nothing has yet, taken at once with an empty file: "ADNOC_Eko-DT_Setup (1).exe" when the first is there, as browsers do */
function takeFreeName(folder: string, fileName: string): string {
  const { name, ext } = path.parse(fileName)
  for (let n = 0; ; n++) {
    const target = path.join(folder, n ? `${name} (${n})${ext}` : fileName)
    try {
      fs.closeSync(fs.openSync(target, 'wx'))
      return target
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err
    }
  }
}

/** Moves a finished export into the folder. Throws when it cannot be saved there; `file` is still in its place then. */
export async function saveExport(file: string): Promise<SavedExport> {
  const folder = await exportFolder()
  const target = takeFreeName(folder, path.basename(file))
  try {
    // Another drive, or a virus scanner still reading the new file: copied instead
    await fs.promises.rename(file, target).catch(() => fs.promises.copyFile(file, target))
  } catch (err) {
    fs.rmSync(target, { force: true })
    throw err
  }
  lastSaved = target
  return { fileName: path.basename(target), folder }
}

/** Opens File Explorer with the last saved export selected. False when there is none (any more). */
export function showSavedExport(): boolean {
  if (!lastSaved || !fs.existsSync(lastSaved)) return false
  // Explorer splits its arguments at commas and wants the path in quotes of its own
  spawn('explorer.exe', [`/select,"${lastSaved}"`], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true }).on('error', () => { /* no Explorer: the notice names the folder */ }).unref()
  return true
}
