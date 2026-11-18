/**
 * How large a project the browser export supports, and the check that runs BEFORE any file is read or any ZIP is built.
 *
 * The ZIP is made in the browser with JSZip, which writes the classic ZIP format: no ZIP64, so an archive cannot reach 4 GiB, and a file is read into one ArrayBuffer, which the
 * browser caps (a bit under 2 GiB). The project's data (models, textures, map images) is what grows; the viewer and the backend that are added are far below 100 MB. So:
 *   - the project's data may total EXPORT_MAX_BYTES (3 GiB), which leaves the archive more than 0.9 GiB of room under the format's limit;
 *   - one file may be EXPORT_MAX_FILE_BYTES (just under 2 GiB).
 * Past either, the export stops with a clear message; nothing is built, nothing is downloaded and the project is not touched. (The RAM of the PC can still be the real limit
 * below these numbers: that failure is reported the same way, see exportFailureMessage.)
 */
export const EXPORT_MAX_BYTES = 3 * 1024 ** 3
export const EXPORT_MAX_FILE_BYTES = 2 * 1024 ** 3 - 1

export interface ExportItem { name: string, size: number }

export class ExportTooLargeError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ExportTooLargeError'
  }
}

const gb = (bytes: number) => `${(bytes / 1024 ** 3).toFixed(bytes >= 10 * 1024 ** 3 ? 0 : 1)} GB`
const size = (bytes: number) => bytes >= 1024 ** 3 ? gb(bytes) : `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`

/** Throws ExportTooLargeError when the files would not fit one ZIP. */
export function checkExportSize(items: ExportItem[], maxBytes = EXPORT_MAX_BYTES, maxFileBytes = EXPORT_MAX_FILE_BYTES): void {
  const sorted = [...items].sort((a, b) => b.size - a.size)
  const largest = sorted[0]
  if (largest && largest.size > maxFileBytes) {
    throw new ExportTooLargeError(`${largest.name} is ${size(largest.size)}, and the browser export cannot read a single file larger than ${gb(maxFileBytes + 1)}. Nothing was exported and the project was not changed. `
      + 'Remove or replace that model, then export again.')
  }
  const total = items.reduce((sum, i) => sum + i.size, 0)
  if (total > maxBytes) {
    throw new ExportTooLargeError(`This project is too large for the browser export: its models, textures and map images total ${size(total)}, and one ZIP can hold at most ${gb(maxBytes)} of them. `
      + `Nothing was exported and the project was not changed. Remove the models you do not need to ship (the largest is ${largest.name}, ${size(largest.size)}), then export again.`)
  }
}

/** The message the person sees when an export fails: the browser running out of memory is explained, anything else is passed on. */
export function exportFailureMessage(err: unknown): string {
  const text = err instanceof Error ? err.message : String(err)
  if (err instanceof ExportTooLargeError) return text
  if (err instanceof RangeError || /out of memory|allocation|array buffer|quota/i.test(text)) {
    return 'The browser ran out of memory while building the ZIP, so nothing was exported and the project was not changed. Close other tabs and programs, or remove large models from the project, then export again.'
  }
  return text
}
