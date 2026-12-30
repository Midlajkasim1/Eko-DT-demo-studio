/** config.json's point_control_approvals: the approvals an exported backend uses until its computer saves its own */
export type ExportedPointApprovals = {
  site: string
  project_id: string
  approvals: Record<string, Record<string, unknown>>
}

export type PointApprovalsForExport = { included: ExportedPointApprovals } | { missing: string }

type ApprovalRow = { id?: unknown } & Record<string, unknown>

export const readPointApprovalsForExport = (projectId: string) =>
  readApprovals('/api/fin/point-approvals', { 'X-Eko-Project': encodeURIComponent(projectId) })

/** The same for a project that is not open: only its own approvals, by project id and FIN project */
export const readSavedPointApprovals = (projectId: string, site: string) =>
  readApprovals(`/api/fin/point-approvals/saved?${new URLSearchParams({ project_id: projectId, site })}`)

async function readApprovals(url: string, headers?: Record<string, string>): Promise<PointApprovalsForExport> {
  let res: Response
  try {
    res = await fetch(url, { headers, credentials: 'same-origin', cache: 'no-store' })
  } catch {
    return { missing: 'the EKO backend could not be reached' }
  }
  if (res.status === 401) return { missing: 'not signed in to FIN' }
  if (res.status === 404) return { missing: 'the EKO backend needs updating' }
  const body = await res.json().catch(() => null)
  if (!res.ok) return { missing: body?.error?.message ?? (typeof body?.detail === 'string' ? body.detail : `the EKO backend answered ${res.status}`) }
  if (!body?.can_manage) return { missing: 'only a FIN Superuser or EKO Site Administrator can include them' }
  if (typeof body.site !== 'string' || typeof body.project_id !== 'string' || !Array.isArray(body.approvals)) {
    return { missing: 'the EKO backend needs updating' }
  }
  const approvals: ExportedPointApprovals['approvals'] = {}
  for (const { id, ...approval } of body.approvals as ApprovalRow[]) {
    if (typeof id === 'string') approvals[id] = approval
  }
  return { included: { site: body.site, project_id: body.project_id, approvals } }
}

export function pointApprovalsNote(result: PointApprovalsForExport): string {
  if ('missing' in result) return `Point approvals not included: ${result.missing.replace(/\.$/, '')}.`
  const count = Object.keys(result.included.approvals).length
  return `Included ${count} point approval${count === 1 ? '' : 's'} for ${result.included.site}.`
}
