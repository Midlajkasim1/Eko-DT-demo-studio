/**
 * Standalone command to build the Windows installer from a lightweight export, for testing and for building outside the Studio. The Studio's "Export with FIN Backend"
 * button does the same thing through the Vite endpoint (vite.config.ts); both call scripts/installer.ts. Windows only (it runs Inno Setup's ISCC).
 *
 *   node scripts/buildInstaller.mjs --zip <Project_Eko-DT.zip> --name "ADNOC" [--out <dir>] [--seed <id>] [--version 1.0.0] [--sign <SignToolName>]
 *   node scripts/buildInstaller.mjs --stage <extracted-folder> --name "ADNOC" [...]
 *
 * --zip   an "Export with FIN Backend" ZIP; it is extracted to a temp folder first.
 * --stage an already-extracted export folder (contains Start_Viewer_Windows.bat and backend\).
 * --name  the project name shown in the wizard and Add/Remove Programs.
 * --seed  a stable per-project id for the upgrade GUID (default: --name).
 * --out   where the .exe is written (default: next to the ZIP, or the stage's parent).
 * --bundle no   install the export's Python backend as it is, instead of the compiled eko-backend.exe (scripts/buildBackend.ts; built or reused by default).
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { buildInstaller, extractZip } from './installer.ts'
import { ensureBackendBundle } from './buildBackend.ts'

function parseArgs(argv) {
  const out = {}
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i]
    if (!key?.startsWith('--')) throw new Error(`Unexpected argument: ${key}`)
    out[key.slice(2)] = argv[i + 1]
  }
  return out
}

async function main() {
  const a = parseArgs(process.argv.slice(2))
  if (!a.name) throw new Error('--name is required.')
  if (!a.zip && !a.stage) throw new Error('Pass --zip <file> or --stage <folder>.')

  let stageDir = a.stage ? path.resolve(a.stage) : ''
  if (a.zip) {
    const zip = path.resolve(a.zip)
    stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eko-installer-'))
    console.log(`Extracting ${zip} ...`)
    await extractZip(zip, stageDir)
  }
  const outDir = path.resolve(a.out || (a.zip ? path.dirname(path.resolve(a.zip)) : path.join(stageDir, '..')))

  let backendBundle
  if (a.bundle !== 'no') {
    backendBundle = (await ensureBackendBundle(path.resolve(import.meta.dirname, '..'))).dir
    if (a.stage) {
      // The bundle replaces the stage's Python code: work on a copy so the folder given is left as it was.
      const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'eko-installer-'))
      fs.cpSync(stageDir, copy, { recursive: true })
      stageDir = copy
    }
  }

  const result = await buildInstaller({
    stageDir,
    outDir,
    projectName: a.name,
    projectSeed: a.seed || a.name,
    version: a.version,
    signTool: a.sign,
    backendBundle,
  })
  console.log(`\nBuilt: ${result.exePath}`)
}

main().catch((err) => { console.error(err.message); process.exit(1) })
