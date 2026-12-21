import { useState, useCallback, useEffect } from 'react'
import { useFinStore } from '@/store/useFinStore'
import { useProjectStore } from '@/store/useProjectStore'
import type { FinStatusResponse } from '@/types/fin'

function projectProblem(status: FinStatusResponse, user?: string): string {
  const name = status.project_name || 'this project'
  const where = 'Dashboard Settings → FIN Config'
  switch (status.project_problem) {
    case 'no_answer': return `FIN did not answer, so ${name} could not be checked.`
    case 'refused': return `FIN did not let ${user || 'this user'} open ${name}. Sign in with a user who has access to it.`
    case 'not_found': return `FIN could not open a project named ${name}. Check the FIN Project Name in ${where}.`
    default: return `${name} could not be checked. Disconnect and sign in again. If this message comes back, check the FIN Project Name in ${where}.`
  }
}

export function FinLoginPanel() {
  const isConnected = useFinStore(s => s.isConnected)
  const isAuthenticating = useFinStore(s => s.isAuthenticating)
  const connectionError = useFinStore(s => s.connectionError)
  const status = useFinStore(s => s.status)
  const login = useFinStore(s => s.login)
  const logout = useFinStore(s => s.logout)
  const fetchStatus = useFinStore(s => s.fetchStatus)
  const session = useFinStore(s => s.session)
  const sessionCheck = useFinStore(s => s.sessionCheck)

  const finEnded = sessionCheck === 'signed_in' && status?.connected === false
  const [typedServer, setServerUrl] = useState<string | null>(null)
  const [typedUser, setUsername] = useState<string | null>(null)
  const serverUrl = typedServer ?? (finEnded && status?.server_url || 'https://localhost')
  const username = typedUser ?? (finEnded && session?.user_id || '')
  const [password, setPassword] = useState('')
  const [projectName, setProjectName] = useState('')
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [checking, setChecking] = useState(false)

  const syncProjectSettings = useFinStore(s => s.syncProjectSettings)
  const recheckProject = useFinStore(s => s.recheckProject)
  const projectId = useProjectStore(s => s.currentProject?.projectId)
  const apiSettings = useProjectStore(s => s.currentProject?.apiSettings)

  // On mount, and whenever this browser signs in or out elsewhere (the dashboard's Sign out): the
  // server says whether THIS browser is signed in. FIN being connected by someone else is not enough.
  useEffect(() => {
    fetchStatus()
    const recheck = () => { void fetchStatus() }
    window.addEventListener('eko-auth-changed', recheck)
    return () => window.removeEventListener('eko-auth-changed', recheck)
  }, [fetchStatus])

  // A connected session follows the open project: switching projects or saving
  // Dashboard Settings points the backend at that project's FIN configuration
  useEffect(() => {
    if (isConnected) syncProjectSettings()
  }, [isConnected, projectId, apiSettings, syncProjectSettings])

  const handleRecheck = useCallback(async () => {
    setChecking(true)
    await recheckProject()
    setChecking(false)
  }, [recheckProject])

  const handleLogin = useCallback(async (e: React.FormEvent) => {
    e.preventDefault()
    await login({
      username,
      password,
      server_url: serverUrl || undefined,
      project_name: projectName || undefined,
    })
  }, [login, username, password, serverUrl, projectName])

  const handleLogout = useCallback(async () => {
    await logout()
  }, [logout])

  if (isConnected) {
    // false = signed in, but the project name did not resolve on this FIN server.
    // null/undefined = not checked (e.g. an older backend): shown as before.
    const notValidated = status?.project_validated === false
    // The session is signed in, but the open project names no FIN project: nothing is read for it
    const unset = status?.project_source === 'unset'
    return (
      <div className="fin-login-panel fin-connected">
        <div className="fin-status-badge">
          <span className="fin-status-dot connected" style={notValidated || unset ? { background: '#d9a400' } : undefined} />
          <span className="fin-status-label" style={notValidated || unset ? { color: '#8a6500' } : undefined}>{unset ? 'No FIN project set' : notValidated ? 'Not validated' : 'FIN Connected'}</span>
        </div>
        {status?.project_validated === true && (
          <div className="fin-validated" style={{ fontSize: '12px', opacity: 0.85 }}>✓ Project validated</div>
        )}
        {unset && (
          <div className="fin-error" role="alert">
            Signed in to FIN, but this project has no FIN Project Name. Set it in Dashboard Settings → FIN Config.
          </div>
        )}
        {status && notValidated && (
          <div className="fin-error" role="alert">
            <span>
              {projectProblem(status, session?.user_id)}
              {status.project_problem === 'no_answer' && (
                <button type="button" className="fin-advanced-toggle fin-check-again" disabled={checking} onClick={() => { void handleRecheck() }}>
                  {checking ? 'Checking…' : 'Check again'}
                </button>
              )}
            </span>
          </div>
        )}
        <div className="fin-connected-info">
          {session && <span className="fin-server-url" data-testid="fin-signed-in-as">Signed in as {session.user_id}</span>}
          <span className="fin-project-name">{status?.display_name || status?.project_name || 'FIN'}</span>
          <span className="fin-server-url">{status?.server_url || serverUrl}</span>
          {status?.project_source === 'default' && (
            <span className="fin-server-url" title="This project sets no FIN Project Name, so the backend default is used">
              Project: {status.project_name} (backend default)
            </span>
          )}
        </div>
        <button className="fin-btn fin-btn-disconnect" onClick={handleLogout}>
          Disconnect
        </button>
      </div>
    )
  }

  return (
    <div className="fin-login-panel">
      <div className="fin-login-header">
        <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18" className="fin-icon">
          <path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm0 10.99h7c-.53 4.12-3.28 7.79-7 8.94V12H5V6.3l7-3.11v8.8z"/>
        </svg>
        <h3>FIN Connect</h3>
      </div>

      {status?.connected && sessionCheck === 'signed_out' && (
        <div className="fin-validated" data-testid="fin-shared-hint" style={{ fontSize: '12px', opacity: 0.85 }}>
          FIN is already connected from another browser. Sign in to use it in this one.
        </div>
      )}
      {finEnded && !connectionError && (
        <div className="fin-error" role="alert" data-testid="fin-session-ended">
          Your FIN session ended. Sign in again.
        </div>
      )}
      {sessionCheck === 'error' && (
        <div className="fin-error" role="alert" data-testid="fin-session-error">
          Your sign-in could not be checked (server or network error).
          <button type="button" className="fin-advanced-toggle" onClick={() => { void fetchStatus() }}>Retry</button>
        </div>
      )}

      <form className="fin-login-form" onSubmit={handleLogin}>
        <div className="fin-field">
          <label htmlFor="fin-server">Server URL</label>
          <input
            id="fin-server"
            type="text"
            value={serverUrl}
            onChange={e => setServerUrl(e.target.value)}
            placeholder="https://localhost"
          />
        </div>

        <div className="fin-field">
          <label htmlFor="fin-username">Username</label>
          <input
            id="fin-username"
            type="text"
            value={username}
            onChange={e => setUsername(e.target.value)}
            placeholder="su"
            autoComplete="username"
            required
          />
        </div>

        <div className="fin-field">
          <label htmlFor="fin-password">Password</label>
          <input
            id="fin-password"
            type="password"
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder="••••••••"
            autoComplete="current-password"
            required
          />
        </div>

        <button
          type="button"
          className="fin-advanced-toggle"
          onClick={() => setShowAdvanced(!showAdvanced)}
        >
          {showAdvanced ? '▾ Advanced' : '▸ Advanced'}
        </button>

        {showAdvanced && (
          <div className="fin-field">
            <label htmlFor="fin-project">Project Name</label>
            <input
              id="fin-project"
              type="text"
              value={projectName}
              onChange={e => setProjectName(e.target.value)}
              placeholder="Blank = this project's FIN Project Name"
            />
          </div>
        )}

        {connectionError && (
          <div className="fin-error">
            <svg viewBox="0 0 24 24" fill="currentColor" width="14" height="14">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/>
            </svg>
            {connectionError}
          </div>
        )}

        <button
          type="submit"
          className="fin-btn fin-btn-login"
          disabled={isAuthenticating || !username || !password}
        >
          {isAuthenticating ? (
            <>
              <span className="fin-spinner" />
              Authenticating...
            </>
          ) : (
            'Connect'
          )}
        </button>
      </form>
    </div>
  )
}
