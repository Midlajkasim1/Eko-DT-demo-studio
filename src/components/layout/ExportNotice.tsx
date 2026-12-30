import { useEffect, useId, useState } from 'react'
import { showSavedExport } from '@/lib/installerJob'
import { exportSize } from '@/lib/lightDistribution'
import type { ExportOutcome } from '@/store/useProjectStore'

/** A finished export as the sidebar shows it: the outcome plus an id, so a repeated outcome is a new notice and never a stacked duplicate. */
export type ExportNoticeState = ExportOutcome & { id: number }

const SUCCESS_HIDE_MS = 12000

/** A non-blocking notice (bottom of the screen): the file's size and where it went, or the reason the export failed. Errors stay until closed, and so does a file the Studio saved
 *  itself: an export takes minutes, and the browser shows no download for it. */
export function ExportNotice({ notice, onClose, onShowInstructions }: {
  notice: ExportNoticeState | null
  onClose: () => void
  onShowInstructions: () => void
}) {
  const [notShown, setNotShown] = useState<number | null>(null)
  useEffect(() => {
    if (!notice || notice.kind !== 'success' || notice.folder) return
    const timer = window.setTimeout(onClose, SUCCESS_HIDE_MS)
    return () => window.clearTimeout(timer)
  }, [notice, onClose])

  if (!notice) return null
  const isError = notice.kind === 'error'
  return (
    <div className={`export-toast ${isError ? 'export-toast--error' : 'export-toast--success'}`} role={isError ? 'alert' : 'status'} aria-live={isError ? 'assertive' : 'polite'}>
      <div className="export-toast-body">
        <p className="export-toast-title">{isError ? 'Export failed' : 'Export completed successfully.'}</p>
        {notice.kind === 'success' ? (
          <p className="export-toast-msg">
            {notice.fileKind === 'installer' ? 'Windows installer' : 'ZIP'} {exportSize(notice.size)}. Saved as <strong>{notice.fileName}</strong> {notice.folder ? `in ${notice.folder}` : notice.chosenPlace ? 'where you chose' : "in your browser's download folder"}.
          </p>
        ) : (
          <p className="export-toast-msg">{notice.message.replace(/^Export failed: /, '')}</p>
        )}
        {notice.kind === 'success' && notice.note && <p className="export-toast-msg">{notice.note}</p>}
        {notice.kind === 'success' && notice.folder && (notShown === notice.id
          ? <p className="export-toast-msg">The folder could not be opened. The file may have been moved or deleted.</p>
          : <button type="button" className="export-toast-action" onClick={async () => { if (!await showSavedExport()) setNotShown(notice.id) }}>Show in folder</button>)}
        {notice.kind === 'success' && notice.instructions && (
          <button type="button" className="export-toast-action" onClick={onShowInstructions}>View export instructions</button>
        )}
      </div>
      <button type="button" className="export-toast-close" onClick={onClose} aria-label="Close notice">
        <i className="bx bx-x" aria-hidden="true"></i>
      </button>
    </div>
  )
}

/** The complete installation instructions of the ZIP with the FIN backend, exactly as the export writes them (nothing is cut). */
export function ExportInstructions({ text, onClose }: { text: string | null; onClose: () => void }) {
  const titleId = useId()
  useEffect(() => {
    if (!text) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [text, onClose])

  if (!text) return null
  return (
    <div className="export-instructions-overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="export-instructions" role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="export-instructions-head">
          <h2 id={titleId}>Export instructions</h2>
          <button type="button" className="export-toast-close" onClick={onClose} aria-label="Close instructions">
            <i className="bx bx-x" aria-hidden="true"></i>
          </button>
        </div>
        <pre className="export-instructions-text">{text}</pre>
      </div>
    </div>
  )
}
