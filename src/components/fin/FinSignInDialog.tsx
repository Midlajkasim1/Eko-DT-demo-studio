import { useEffect, useState } from 'react'
import { useFinStore } from '@/store/useFinStore'
import { checkSession, signInHere } from '@/viewer/finSession'

export type FinSignInReason = 'signedOut' | 'lost'

interface FinSignInDialogProps {
  reason: FinSignInReason
  /** The Studio signs in through the FIN store, so the open project's FIN settings go with it */
  studio: boolean
  onClose: () => void
}

const COPY: Record<FinSignInReason, { title: string; text: string }> = {
  signedOut: { title: 'Sign in again', text: 'You signed out of FIN. Sign in to continue.' },
  lost: { title: 'Session ended', text: 'The FIN session ended or the connection was lost. Sign in again to continue.' },
}

export function FinSignInDialog({ reason, studio, onClose }: FinSignInDialogProps) {
  const [server, setServer] = useState('https://localhost')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')

  useEffect(() => {
    let live = true
    void checkSession().then(s => { if (live && s.serverUrl) setServer(s.serverUrl) })
    return () => { live = false }
  }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setMessage('')
    setBusy(true)
    let error: string | null
    if (studio) {
      const fin = useFinStore.getState()
      const ok = await fin.login({ username, password, server_url: server.trim().replace(/\/+$/, '') || undefined })
      error = ok ? null : (useFinStore.getState().connectionError || 'Sign-in failed.')
    } else {
      error = await signInHere(username, password, server)
    }
    if (error === null) {
      onClose()
      return
    }
    setMessage(error)
    setBusy(false)
  }

  return (
    <div className="signin-overlay signin-relogin" role="dialog" aria-modal="true" aria-labelledby="relogin-title"
      onKeyDown={e => { if (e.key === 'Escape' && !busy) onClose() }}>
      <div className="signin-card">
        <h2 id="relogin-title" className="signin-relogin-title">{COPY[reason].title}</h2>
        <p className="signin-relogin-text">{COPY[reason].text}</p>
        <form onSubmit={submit}>
          <div className="signin-group">
            <label className="signin-label" htmlFor="relogin-server">Server URL</label>
            <input id="relogin-server" className="signin-input" type="text" value={server}
              onChange={e => setServer(e.target.value)} placeholder="https://localhost" required />
          </div>
          <div className="signin-group">
            <label className="signin-label" htmlFor="relogin-username">Username</label>
            <input id="relogin-username" className="signin-input" type="text" value={username}
              onChange={e => setUsername(e.target.value)} autoComplete="username" autoFocus required />
          </div>
          <div className="signin-group">
            <label className="signin-label" htmlFor="relogin-password">Password</label>
            <input id="relogin-password" className="signin-input" type="password" value={password}
              onChange={e => setPassword(e.target.value)} autoComplete="current-password" required />
          </div>
          <div className="signin-relogin-actions">
            <button className="signin-btn signin-btn-quiet" type="button" onClick={onClose} disabled={busy}>Not now</button>
            <button className="signin-btn" type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          </div>
        </form>
        {message && <div className="signin-message" role="alert">{message}</div>}
      </div>
    </div>
  )
}
