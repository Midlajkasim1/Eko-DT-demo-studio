export const SYSTEMS_VIEWS = [
  { id: 'hvac', label: 'HVAC & Mechanical' },
  { id: 'electrical', label: 'Electrical' },
  { id: 'life', label: 'Life Safety' },
  { id: 'security', label: 'Security' },
] as const

export type SystemsViewId = typeof SYSTEMS_VIEWS[number]['id']
export type ModelSystemsViews = Record<string, SystemsViewId[]>

const viewIds = SYSTEMS_VIEWS.map(view => view.id)

/** Models shared by the old checkbox also appeared in Life Safety and Security by default. */
export function readModelSystemsViews(views?: ModelSystemsViews, legacyShared?: string[]): ModelSystemsViews {
  const assignments = new Map<string, SystemsViewId[]>()
  if (Array.isArray(legacyShared)) {
    for (const id of legacyShared) {
      if (typeof id === 'string' && id) assignments.set(id, viewIds.slice())
    }
  }
  for (const [id, selected] of Object.entries(views ?? {})) {
    if (!id || !Array.isArray(selected)) continue
    const known = viewIds.filter(view => selected.includes(view))
    if (!selected.length || known.length) assignments.set(id, known)
  }
  return Object.fromEntries(assignments)
}
