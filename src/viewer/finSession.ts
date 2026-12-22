import type { FinLoginResult } from '@/types/fin'

// Current routes first, legacy second — matches backend/login.html behavior
const STATUS_URLS = ['/api/auth/status', '/api/fin/status']
const LOGIN_URLS = ['/api/auth/login', '/api/fin/login']
// Who THIS browser is signed in as (its session cookie). The status above says only whether the
// backend is connected to FIN, which another browser's sign-in also makes true.
const ME_URLS = ['/api/auth/me', '/api/fin/me']

// The backend's answers when the account is right but the site cannot be opened
const SITE_RESULTS: Record<number, FinLoginResult> = { 403: 'no_access', 409: 'no_site', 503: 'no_answer' }

async function requestFirst(urls: string[], options?: RequestInit): Promise<Response | null> {
  let lastErr: unknown = null
  for (const url of urls) {
    try {
      const res = await fetch(url, options)
      if (res.status !== 404) return res
    } catch (err) {
      lastErr = err
    }
  }
  if (lastErr) throw lastErr
  return null
}

export interface SessionStatus {
  reachable: boolean
  /** This browser has a session (from /api/auth/me), not "the backend is connected to FIN" */
  authenticated: boolean
  /** The session could not be checked (server or network error): retry, never assume */
  error?: boolean
  /** This browser has a session, but the server's connection behind it has ended */
  ended?: boolean
  displayName?: string
  serverUrl?: string
}

/** 'signed_in' | 'signed_out' (401, or a backend without /me) | 'error' */
async function sessionHere(): Promise<'signed_in' | 'signed_out' | 'error'> {
  try {
    const res = await requestFirst(ME_URLS, { cache: 'no-store', credentials: 'same-origin' })
    if (!res || res.status === 401) return 'signed_out'
    return res.ok ? 'signed_in' : 'error'
  } catch {
    return 'error'
  }
}

export async function checkSession(): Promise<SessionStatus> {
  try {
    const res = await requestFirst(STATUS_URLS, { cache: 'no-store' })
    if (!res || !res.ok) return { reachable: false, authenticated: false }
    const data = await res.json()
    const here = await sessionHere()
    const ended = here === 'signed_in' && (data.authenticated ?? data.connected) === false
    return {
      reachable: true,
      authenticated: here === 'signed_in' && !ended,
      ended,
      error: here === 'error',
      displayName: data.display_name,
      serverUrl: data.server_url,
    }
  } catch {
    return { reachable: false, authenticated: false }
  }
}

/** Signs this browser in with the bundled project's configuration; message is what the start screen shows on failure */
export async function signInHere(username: string, password: string, serverUrl: string): Promise<{ result: FinLoginResult; message: string }> {
  const failed = (message: string) => ({ result: 'failed' as const, message })
  try {
    const res = await requestFirst(LOGIN_URLS, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, server_url: serverUrl.trim().replace(/\/+$/, '') }),
    })
    if (!res) return failed('Login endpoint not found. Restart the server and try again.')
    const data = await res.json().catch(() => ({}))
    if (!res.ok || data.status !== 'success') {
      if (res.status === 401) return { result: 'denied', message: `Access Denied: ${data.detail || 'Invalid Credentials'}` }
      return { result: SITE_RESULTS[res.status] ?? 'failed', message: data.detail || 'Could not sign in. Try again.' }
    }
    // FIN accepted the sign-in; carry on once the server confirms this browser's session
    const here = await sessionHere()
    if (here === 'signed_in') {
      window.dispatchEvent(new Event('eko-auth-changed'))   // the dashboard bell asks the server again
      return { result: 'ok', message: '' }
    }
    return failed(here === 'signed_out'
      ? 'Signed in, but this browser did not keep the session. Allow cookies for this site and try again.'
      : 'Signed in, but the session could not be confirmed. Try again.')
  } catch {
    return failed('Connection Error: Server Unreachable')
  }
}
