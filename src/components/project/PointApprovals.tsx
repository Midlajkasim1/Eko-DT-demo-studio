import { useEffect, useState } from 'react'
import { holdFinWatch } from '@/lib/finWatch'
import { useFinStore } from '@/store/useFinStore'

const CONTROL_ROLES = {
  technician: 'Technician',
  engineer: 'Engineer',
  facility_manager: 'Facility Manager',
  fin_superuser: 'FIN Superuser',
} as const

type ControlRole = keyof typeof CONTROL_ROLES
type Risk = 'low' | 'medium'
type Candidate = { id: string; equipment: string; name: string; unit: string }
type Approval = { id: string; risk: Risk; roles: ControlRole[] }
type Catalog = { can_manage: false } | {
  can_manage: true
  scope: string
  points_ready: boolean
  candidates: Candidate[]
  approvals: Approval[]
}

async function approvalsRequest(projectId: string, suffix = '', init?: RequestInit) {
  const headers = new Headers(init?.headers)
  headers.set('X-Eko-Project', encodeURIComponent(projectId))
  const res = await fetch('/api/fin/point-approvals' + suffix, {
    ...init, headers, credentials: 'same-origin', cache: 'no-store',
  })
  if (res.status === 404 && !init?.method) throw new Error('Point approvals require an updated EKO backend.')
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(body?.error?.message ?? (typeof body?.detail === 'string' ? body.detail : 'Could not access point approvals.'))
  }
  return res
}

async function readApprovals(projectId: string, signal?: AbortSignal): Promise<Catalog> {
  const response = await approvalsRequest(projectId, '', { signal })
  return response.json()
}

export function PointApprovals({ projectId, finProject, directMode }: {
  projectId: string
  finProject: string
  directMode: boolean
}) {
  const connected = useFinStore(s => s.isConnected)
  const status = useFinStore(s => s.status)
  const user = useFinStore(s => s.session?.user_id)
  const role = useFinStore(s => s.session?.role)
  const signIn = connected && status?.project_id === projectId && status.project_validated &&
    (!finProject || status.project_name === finProject)
  const message = directMode ? 'Connect to FIN through the EKO backend to manage approvals.'
    : !signIn ? 'Connect to FIN with this project open to manage approvals.' : ''

  return (
    <section>
      <h3 className="ds-section-title">Point approvals</h3>
      {message ? <p className="ds-hint">{message}</p> : (
        <ApprovalEditor key={JSON.stringify([projectId, status?.server_url, status?.project_name, user, role])}
          projectId={projectId} user={user} site={status?.project_name || finProject} />
      )}
    </section>
  )
}

function ApprovalEditor({ projectId, user, site }: { projectId: string; user?: string; site: string }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null)
  const [equipment, setEquipment] = useState('')
  const [pointId, setPointId] = useState('')
  const [risk, setRisk] = useState<Risk | ''>('')
  const [roles, setRoles] = useState<ControlRole[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    const abort = new AbortController()
    const release = holdFinWatch()
    readApprovals(projectId, abort.signal)
      .then(data => { if (!abort.signal.aborted) setCatalog(data) })
      .catch(error => { if (!abort.signal.aborted) setError(error.message) })
    return () => { abort.abort(); release() }
  }, [projectId])

  const managed = catalog?.can_manage ? catalog : null
  const candidates = managed?.candidates ?? []
  const equipmentNames = [...new Set(candidates.map(candidate => candidate.equipment))].sort((a, b) =>
    a.localeCompare(b, undefined, { numeric: true }))
  const eligible = candidates.some(candidate => candidate.id === pointId)
  const existing = managed?.approvals.some(approval => approval.id === pointId)

  function selectPoint(id: string) {
    const approval = managed?.approvals.find(item => item.id === id)
    setPointId(id)
    setRisk(approval?.risk ?? '')
    setRoles(approval?.roles ?? [])
  }

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await action()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not access point approvals.')
    } finally {
      setBusy(false)
    }
  }

  const refresh = () => void run(async () => setCatalog(await readApprovals(projectId)))

  async function saveApproval(id: string, revoke = false) {
    if (!managed) return
    await run(async () => {
      const headers = { 'X-Eko-Control-Scope': managed.scope, 'Content-Type': 'application/json' }
      await approvalsRequest(projectId, revoke ? `?point_id=${encodeURIComponent(id)}` : '', {
        method: revoke ? 'DELETE' : 'PUT', headers,
        body: revoke ? undefined : JSON.stringify({ point_id: id, risk, roles }),
      })
      setMessage(revoke ? 'Approval revoked.' : 'Point approval saved.')
      setCatalog(await readApprovals(projectId))
      if (revoke && id === pointId) selectPoint('')
    })
  }

  return (
    <>
      {error && <p className="ds-hint ds-setup-note" style={{ color: 'var(--red)' }} role="alert">{error}</p>}
      {message && <p className="ds-hint ds-setup-note" role="status">{message}</p>}
      {catalog?.can_manage === false ? (
        <div className="ds-control-access">
          <div role="status">
            <strong>Approval access required</strong>
            <p>{user && <>Signed in as <b>{user}</b>. </>}Approvals require a FIN Superuser or EKO Site Administrator{site && <> for <b>{site}</b></>}.</p>
          </div>
          <button className="ds-btn ds-btn-secondary" type="button" disabled={busy} onClick={refresh}>Check access</button>
        </div>
      )
        : !catalog && !error ? <p className="ds-hint" role="status">Loading point approvals…</p>
        : <>
          <div className="ds-control-approval-tools">
            {managed && <p>Approvals take effect immediately.</p>}
            <button className="ds-btn ds-btn-secondary" type="button" disabled={busy} onClick={refresh}>Refresh points</button>
          </div>
          {managed && (
            <>
              {equipmentNames.length ? (
                <>
                  <div className="ds-setup-fields ds-control-point-fields">
                    <div className="ds-setup-field">
                      <label htmlFor="ds-approval-equipment">Equipment</label>
                      <select id="ds-approval-equipment" value={equipment} disabled={busy}
                        onChange={e => { setEquipment(e.target.value); selectPoint('') }}>
                        <option value="">Choose equipment</option>
                        {equipmentNames.map(name => <option key={name}>{name}</option>)}
                      </select>
                    </div>
                    <div className="ds-setup-field">
                      <label htmlFor="ds-approval-point">Writable FIN point</label>
                      <select id="ds-approval-point" value={pointId} disabled={busy || !equipment}
                        onChange={e => selectPoint(e.target.value)}>
                        <option value="">Choose a point</option>
                        {candidates.filter(candidate => candidate.equipment === equipment).map(candidate => (
                          <option key={candidate.id} value={candidate.id}>
                            {candidate.name}{candidate.unit && ` (${candidate.unit})`} · {candidate.id}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="ds-setup-field">
                      <label htmlFor="ds-approval-risk">Risk level</label>
                      <select id="ds-approval-risk" value={risk} disabled={busy || !eligible}
                        onChange={e => setRisk(e.target.value as Risk | '')}>
                        <option value="">Choose risk</option>
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                      </select>
                    </div>
                  </div>
                  <fieldset className="ds-setup-kpis ds-control-roles" disabled={busy || !eligible}>
                    <legend>Roles with control access</legend>
                    {Object.entries(CONTROL_ROLES).map(([id, label]) => {
                      const role = id as ControlRole
                      return <label key={id} style={{ display: 'inline-flex', gap: 6, marginInlineEnd: 14 }}>
                        <input type="checkbox" checked={roles.includes(role)} onChange={e => {
                          setRoles(e.target.checked ? [...roles, role] : roles.filter(item => item !== role))
                        }} />
                        {label}
                      </label>
                    })}
                  </fieldset>
                  <button type="button" className="ds-btn ds-btn-primary" style={{ marginTop: 12 }}
                    disabled={busy || !eligible || !risk || !roles.length}
                    onClick={() => void saveApproval(pointId)}>{existing ? 'Update approval' : 'Approve point'}</button>
                </>
              ) : <p className="ds-hint ds-setup-note">{managed.points_ready ? 'No writable points match the saved policy.' : 'Waiting for live equipment points.'}</p>}

              <h4 className="ds-section-title" style={{ marginTop: 20 }}>Approved points</h4>
              {managed.approvals.length ? (
                <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                  {managed.approvals.map(approval => {
                    const candidate = candidates.find(point => point.id === approval.id)
                    return <li key={approval.id} className="ds-setup-choice" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>{candidate ? `${candidate.equipment} · ${candidate.name}` : approval.id}
                        <small>{approval.risk} risk · {approval.roles.map(role => CONTROL_ROLES[role]).join(', ')}</small>
                      </span>
                      <button type="button" className="ds-btn ds-btn-danger" disabled={busy}
                        onClick={() => void saveApproval(approval.id, true)}>Revoke</button>
                    </li>
                  })}
                </ul>
              ) : <p className="ds-hint">No points approved.</p>}
            </>
          )}
        </>}
    </>
  )
}
