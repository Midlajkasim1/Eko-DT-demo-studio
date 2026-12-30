import type { WriteBytes } from '@/lib/zipStreamWriter'

type SavePicker = (options: object) => Promise<FileSystemFileHandle>

export class ExportWriteError extends Error {}

export class ExportCancelledError extends Error {}

/** Asks where to save the ZIP; null when the person closes the dialog. Needs a recent click. */
export async function pickExportFile(name: string): Promise<FileSystemFileHandle | null> {
  try {
    return await (window as unknown as { showSaveFilePicker: SavePicker }).showSaveFilePicker({
      id: 'eko-export',
      suggestedName: name,
      types: [{ description: 'ZIP archive', accept: { 'application/zip': ['.zip'] } }],
    })
  } catch (err) {
    if ((err as { name?: string })?.name === 'AbortError') return null
    throw err
  }
}

function writeFailure(err: unknown): ExportWriteError {
  const name = (err as { name?: string })?.name
  return new ExportWriteError(name === 'QuotaExceededError'
    ? 'The disk has no room left for the ZIP. Free some space or choose another disk, then export again. Nothing was exported.'
    : `The ZIP could not be written (${name ?? 'unknown error'}). Check that the disk is still connected, then export again. Nothing was exported.`)
}

/** Writes the ZIP as `build` makes it. The browser puts it in place only when all of it is written; anything else leaves no file. */
export async function writeExportFile<T>(file: FileSystemFileHandle, build: (write: WriteBytes) => Promise<T>, signal?: AbortSignal): Promise<T> {
  let out: FileSystemWritableFileStream | null = null
  try {
    out = await file.createWritable().catch(err => { throw writeFailure(err) })
    const target = out
    const result = await build(async bytes => {
      if (signal?.aborted) throw new ExportCancelledError()
      await target.write(bytes as BufferSource).catch(err => { throw writeFailure(err) })
    })
    if (signal?.aborted) throw new ExportCancelledError()
    await out.close().catch(err => { throw writeFailure(err) })
    return result
  } catch (err) {
    await out?.abort().catch(() => { /* already closed by the failure */ })
    try {
      if ((await file.getFile()).size === 0) await (file as FileSystemFileHandle & { remove?: () => Promise<void> }).remove?.()
    } catch { /* the empty file stays; it is not a ZIP */ }
    throw err
  }
}
