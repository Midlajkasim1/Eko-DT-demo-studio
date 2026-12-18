import { useState } from 'react'
import { fallbackNotice } from '@/lib/rendererSwitch'

/** Says once why Studio opened with WebGL after WebGPU failed on this PC. Stays until closed. */
export function EngineNotice() {
  const [message, setMessage] = useState(fallbackNotice)
  if (!message) return null
  return (
    <div className="export-toast export-toast--error" role="status" aria-live="polite">
      <div className="export-toast-body">
        <p className="export-toast-title">Using WebGL</p>
        <p className="export-toast-msg">{message}</p>
      </div>
      <button type="button" className="export-toast-close" onClick={() => setMessage(null)} aria-label="Close notice">
        <i className="bx bx-x" aria-hidden="true"></i>
      </button>
    </div>
  )
}
