import { useEffect, useState, type FormEvent } from 'react'
import { ConfirmButton } from '@/components/ui/ConfirmButton'
import { holdFinWatch } from '@/lib/finWatch'
import { useFinStore } from '@/store/useFinStore'
import { useOpenKeys } from '@/hooks/useOpenKeys'
import { ExpandAllButton } from '@/components/project/ExpandAllButton'

const CONTROL_ROLES = {
  technician: 'Technician',
  engineer: 'Engineer',
  facility_manager: 'Facility Manager',
  fin_superuser: 'FIN Superuser',
} as const

type ControlRole = keyof typeof CONTROL_ROLES
type Risk = 'low' | 'medium'
type Equipment = { id: string; name: string; floor: string }
type Candidate = { id: string; equipment_id: string; name: string; unit: string; reporting?: boolean }
type Approval = {
  id: string
  risk: Risk
  roles: ControlRole[]
  equipment_id?: string
  equipment?: string
  name?: string
  floor?: string
  unit?: string
}
type Catalog = { can_manage: false } | {
  can_manage: true
  scope: string
  points_ready: boolean
  equipment: Equipment[]
  candidates: Candidate[]
  approvals: Approval[]
}
type EquipmentGroup = Equipment & { points: Candidate[] }
type Selection = Map<string, string[]>

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { numeric: true })
const pointCount = (count: number) => count === 1 ? '1 point' : `${count} points`
const pointLabel = (point: { name?: string; unit?: string; id: string }) =>
  `${point.name || point.id}${point.unit ? ` (${point.unit})` : ''}`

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
  const catalog: Catalog = await response.json()
  if (catalog.can_manage && !Array.isArray(catalog.equipment)) {
    throw new Error('Update the EKO backend to select multiple points.')
  }
  return catalog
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
  const [search, setSearch] = useState('')
  const [selection, setSelection] = useState<Selection>(new Map())
  const [risk, setRisk] = useState<Risk | ''>('')
  const [roles, setRoles] = useState<ControlRole[]>([])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [validation, setValidation] = useState('')

  useEffect(() => {
    const abort = new AbortController()
    const release = holdFinWatch()
    readApprovals(projectId, abort.signal)
      .then(data => { if (!abort.signal.aborted) setCatalog(data) })
      .catch(error => { if (!abort.signal.aborted) setError(error.message) })
    return () => { abort.abort(); release() }
  }, [projectId])

  const managed = catalog?.can_manage ? catalog : null
  const equipment = new Map<string, EquipmentGroup>(managed?.equipment.map(item => [item.id, { ...item, points: [] }]))
  const candidates = new Map(managed?.candidates.map(point => [point.id, point]))
  for (const point of candidates.values()) equipment.get(point.equipment_id)?.points.push(point)
  const equipmentList = [...equipment.values()].filter(item => item.points.length).sort(byName)
  const selectedIds = [...new Set([...selection.values()].flat())]
  const approvedIds = new Set(managed?.approvals.map(approval => approval.id))
  const isUpdate = selectedIds.some(id => approvedIds.has(id))

  function selectEquipment(ids: string[], checked: boolean) {
    setSelection(previous => {
      const next = new Map(previous)
      for (const id of ids) {
        if (checked) next.set(id, next.get(id) ?? [])
        else next.delete(id)
      }
      return next
    })
    setValidation('')
  }

  function selectPoints(changes: [string, string[]][]) {
    setSelection(previous => new Map([...previous, ...changes]))
    setValidation('')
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

  function refresh() {
    void run(async () => {
      const next = await readApprovals(projectId)
      setCatalog(next)
      if (!next.can_manage) {
        setSelection(new Map())
        return
      }
      const eligible = new Map(next.candidates.map(point => [point.id, point.equipment_id]))
      const available = new Set(eligible.values())
      const retained: Selection = new Map()
      for (const [id, pointIds] of selection) {
        if (available.has(id)) retained.set(id, pointIds.filter(pointId => eligible.get(pointId) === id))
      }
      if (retained.size !== selection.size || [...retained.values()].flat().length !== selectedIds.length) {
        setMessage('Unavailable points were cleared from your selection.')
      }
      setSelection(retained)
      setValidation('')
    })
  }

  function editApproval(approval: Approval) {
    const point = candidates.get(approval.id)
    if (!point) return
    setSearch('')
    setSelection(new Map([[point.equipment_id, [point.id]]]))
    setRisk(approval.risk)
    setRoles(approval.roles)
    setValidation('')
    setMessage('')
    document.getElementById('ds-approval-risk')?.focus()
  }

  function validateSelection(): string {
    if (!selection.size) return 'Select at least one equipment item.'
    const missing = [...selection].find(([, points]) => !points.length)
    if (missing) return `Select at least one writable point for ${equipment.get(missing[0])?.name || 'each selected equipment item'}.`
    if (selectedIds.some(id => !candidates.has(id))) return 'Refresh points and review your selection.'
    if (!risk) return 'Choose a risk level.'
    if (!roles.length) return 'Select at least one role with control access.'
    return ''
  }

  function approve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!managed || busy) return
    const problem = validateSelection()
    setValidation(problem)
    if (problem) {
      setMessage('')
      return
    }
    void run(async () => {
      await approvalsRequest(projectId, '', {
        method: 'PUT',
        headers: { 'X-Eko-Control-Scope': managed.scope, 'Content-Type': 'application/json' },
        body: JSON.stringify({ point_ids: selectedIds, risk, roles }),
      })
      setSelection(new Map())
      setRisk('')
      setRoles([])
      setMessage(`Approvals saved for ${pointCount(selectedIds.length)}.`)
      setCatalog(await readApprovals(projectId))
    })
  }

  function revoke(pointId: string) {
    if (!managed || busy) return
    void run(async () => {
      await approvalsRequest(projectId, `?point_id=${encodeURIComponent(pointId)}`, {
        method: 'DELETE',
        headers: { 'X-Eko-Control-Scope': managed.scope },
      })
      setMessage('Approval revoked.')
      setCatalog(await readApprovals(projectId))
    })
  }

  return (
    <>
      {error && <p className="ds-control-error" role="alert">{error}</p>}
      {message && <p className="ds-control-description" role="status">{message}</p>}
      {catalog?.can_manage === false ? (
        <div className="ds-control-access">
          <div role="status">
            <strong>Approval access required</strong>
            <p>{user && <>Signed in as <b>{user}</b>. </>}Approvals require a FIN Superuser or EKO Site Administrator{site && <> for <b>{site}</b></>}.</p>
          </div>
          <button className="ds-btn ds-btn-secondary" type="button" disabled={busy} onClick={refresh}>Check access</button>
        </div>
      ) : !catalog && !error ? <p className="ds-hint" role="status">Loading point approvals…</p>
        : <>
          <div className="ds-control-approval-tools">
            {managed && <p>Approvals take effect immediately.</p>}
            <button className="ds-btn ds-btn-secondary" type="button" disabled={busy} onClick={refresh}>Refresh points</button>
          </div>
          {managed && (
            <>
              <form onSubmit={approve}>
                <fieldset className="ds-control-policy-options" disabled={busy}>
                  <EquipmentPicker equipment={equipmentList} pointsReady={managed.points_ready} selection={selection}
                    approvedIds={approvedIds} search={search} setSearch={setSearch}
                    selectEquipment={selectEquipment} selectPoints={selectPoints} />
                  <div className="ds-control-approval-fields">
                    <div className="ds-setup-field">
                      <label htmlFor="ds-approval-risk">Risk level</label>
                      <select id="ds-approval-risk" value={risk}
                        onChange={e => { setRisk(e.target.value as Risk | ''); setValidation('') }}>
                        <option value="">Choose risk</option>
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                      </select>
                    </div>
                    <fieldset className="ds-setup-kpis ds-control-roles">
                      <legend>Roles with control access</legend>
                      {Object.entries(CONTROL_ROLES).map(([id, label]) => {
                        const role = id as ControlRole
                        return <label key={id}>
                          <input type="checkbox" checked={roles.includes(role)} onChange={e => {
                            setRoles(e.target.checked ? [...roles, role] : roles.filter(item => item !== role))
                            setValidation('')
                          }} />
                          {label}
                        </label>
                      })}
                    </fieldset>
                  </div>
                  <p className="ds-control-description">Risk level and roles apply to all selected points.</p>
                  <div className="ds-control-submit">
                    <button type="submit" className="ds-btn ds-btn-primary">
                      {isUpdate && selectedIds.length === 1 ? 'Update approval' : 'Approve selected points'}
                    </button>
                    <span>{pointCount(selectedIds.length)} selected</span>
                    {selection.size > 0 && <button type="button" className="ds-btn ds-btn-secondary"
                      onClick={() => { setSelection(new Map()); setValidation('') }}>Clear selection</button>}
                  </div>
                  {validation && <p className="ds-control-error" role="alert">{validation}</p>}
                </fieldset>
              </form>
              <ApprovedGroups approvals={managed.approvals} candidates={candidates} disabled={busy}
                edit={editApproval} revoke={revoke} />
            </>
          )}
        </>}
    </>
  )
}

function EquipmentPicker({ equipment, pointsReady, selection, approvedIds, search, setSearch, selectEquipment, selectPoints }: {
  equipment: EquipmentGroup[]
  pointsReady: boolean
  selection: Selection
  approvedIds: Set<string>
  search: string
  setSearch: (value: string) => void
  selectEquipment: (ids: string[], checked: boolean) => void
  selectPoints: (changes: [string, string[]][]) => void
}) {
  const query = search.trim().toLowerCase()
  const visible = equipment.filter(item => `${item.name} ${item.floor}`.toLowerCase().includes(query))
  const picked = equipment.filter(item => selection.has(item.id))
  const allEquipment = visible.every(item => selection.has(item.id))
  const allPoints = picked.every(item => selection.get(item.id)?.length === item.points.length)
  const equipmentAction = query ? (allEquipment ? 'Clear shown' : 'Select all shown')
    : (allEquipment ? 'Clear equipment' : 'Select all equipment')
  return (
    <div className="ds-control-picker">
      <section className="ds-control-picker-pane" aria-labelledby="ds-control-equipment-title">
        <header>
          <h4 id="ds-control-equipment-title">Equipment <small>{query ? `${visible.length} of ${equipment.length}` : equipment.length}</small></h4>
          {visible.length > 0 && <button type="button" className="ds-btn ds-btn-secondary ds-control-select-all"
            onClick={() => selectEquipment(visible.map(item => item.id), !allEquipment)}>{equipmentAction}</button>}
        </header>
        <input className="ds-control-search" type="search" placeholder="Search equipment" aria-label="Search equipment"
          value={search} onChange={e => setSearch(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') e.preventDefault() }} />
        <div className="ds-control-picker-list">
          {visible.map(item => (
            <label className="ds-control-picker-row" key={item.id}>
              <input type="checkbox" checked={selection.has(item.id)}
                onChange={e => selectEquipment([item.id], e.target.checked)} />
              <span>{item.name}{item.floor && <small>{item.floor}</small>}</span>
              <small>{pointCount(item.points.length)}</small>
            </label>
          ))}
          {!visible.length && <p className="ds-control-empty">{query ? 'No matching equipment.' : pointsReady ? 'No equipment with writable points.' : 'Loading live equipment…'}</p>}
        </div>
      </section>
      <section className="ds-control-picker-pane" aria-labelledby="ds-control-points-title">
        <header>
          <h4 id="ds-control-points-title">Writable FIN points</h4>
          {picked.length > 0 && <button type="button" className="ds-btn ds-btn-secondary ds-control-select-all"
            onClick={() => selectPoints(picked.map(item => [item.id, allPoints ? [] : item.points.map(point => point.id)]))}>
            {allPoints ? 'Clear all points' : 'Select all points'}
          </button>}
        </header>
        <div className="ds-control-picker-list">
          {!picked.length && <p className="ds-control-empty">Select equipment to see its writable points.</p>}
          {picked.map(item => {
            const checked = selection.get(item.id) || []
            const all = checked.length === item.points.length
            return (
              <fieldset className="ds-control-point-group" key={item.id}>
                <legend>{item.name}{item.floor && <small>{item.floor}</small>}</legend>
                <button type="button" className="ds-btn ds-btn-secondary ds-control-select-all"
                  onClick={() => selectPoints([[item.id, all ? [] : item.points.map(point => point.id)]])}>
                  {all ? 'Clear' : 'Select all'}
                </button>
                {[...item.points].sort(byName).map(point => (
                  <label className="ds-control-picker-row" key={point.id}>
                    <input type="checkbox" checked={checked.includes(point.id)}
                      onChange={e => selectPoints([[item.id, e.target.checked ? [...checked, point.id] : checked.filter(id => id !== point.id)]])} />
                    <span title={point.id}>{pointLabel(point)}{point.reporting === false && <small>No live value</small>}</span>
                    {approvedIds.has(point.id) && <small>Approved</small>}
                  </label>
                ))}
              </fieldset>
            )
          })}
        </div>
      </section>
    </div>
  )
}

function ApprovedGroups({ approvals, candidates, disabled, edit, revoke }: {
  approvals: Approval[]
  candidates: Map<string, Candidate>
  disabled: boolean
  edit: (approval: Approval) => void
  revoke: (pointId: string) => void
}) {
  const { keys: open, toggle, openOnly } = useOpenKeys<string | undefined>()
  const groups = new Map<string | undefined, { name: string; floor: string; points: Approval[] }>()
  for (const approval of approvals) {
    const id = approval.equipment_id
    const group = groups.get(id) || { name: approval.equipment || 'Equipment unavailable', floor: approval.floor || '', points: [] }
    group.points.push(approval)
    groups.set(id, group)
  }

  return (
    <section className="ds-control-approved">
      <div className="ds-setting-heading">
        <h4 className="ds-section-title">Approved points</h4>
        <ExpandAllButton rows={[...groups.keys()]} open={open} openOnly={openOnly} />
      </div>
      {!groups.size && <p className="ds-control-description">No points approved.</p>}
      {[...groups.entries()].sort(([, a], [, b]) => byName(a, b)).map(([id, group]) => (
        <details className="ds-control-approved-group" key={id} open={open.has(id)} onToggle={e => toggle(id, e.currentTarget.open)}>
          <summary>
            <strong>{group.name}</strong>{group.floor && <small>{group.floor}</small>}
            <small className="ds-control-group-count">{pointCount(group.points.length)}</small>
          </summary>
          <ul>
            {group.points.map(approval => (
              <li className="ds-control-approved-row" key={approval.id}>
                <span title={approval.id}>{pointLabel(approval)}
                  <small>{approval.risk} risk · {approval.roles.map(role => CONTROL_ROLES[role]).join(', ')}</small>
                </span>
                <button type="button" className="ds-btn ds-btn-secondary" disabled={disabled || !candidates.has(approval.id)}
                  onClick={() => edit(approval)}>Edit</button>
                <ConfirmButton className="ds-btn ds-btn-danger" disabled={disabled}
                  question="Revoke this approval?" confirmLabel="Revoke"
                  onConfirm={() => revoke(approval.id)}>Revoke</ConfirmButton>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </section>
  )
}
