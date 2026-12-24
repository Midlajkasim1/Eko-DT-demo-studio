import '@/lib/projectFileUrl'
import type { ExportedProject } from '@/lib/multiProjectExport'

/** An export of several projects: this page is the projects map, or one of the projects */
export interface ProjectsExport {
  /** `hub`: served by backend/project_hub.py. `files`: a standalone export, with no backend and no sign-in of its own */
  kind: 'hub' | 'files'
  /** The project of this page; null on the projects map */
  current: string | null
  list: ExportedProject[]
  open: (id: string | null) => void
}

declare global {
  interface Window {
    EKO_PROJECTS?: ProjectsExport
    /** '' or '/p/<id>': what an /api/ address needs in front to reach this page's project */
    EKO_PROJECT_BASE?: string
  }
}

function sendApiTo(base: string) {
  const plain = window.fetch.bind(window)
  window.fetch = (input, init) => {
    if (typeof input === 'string' && input.startsWith('/api/')) return plain(base + input, init)
    const address = input instanceof URL ? input : null
    if (address?.origin === location.origin && address.pathname.startsWith('/api/')) {
      return plain(new URL(base + address.pathname + address.search, address), init)
    }
    return plain(input, init)
  }
}

function readProjectsExport(): ProjectsExport | undefined {
  const kind = document.documentElement.dataset.ekoProjects
  if (kind === 'files') {
    const asked = new URLSearchParams(location.search).get('project')
    const current = asked && /^[A-Za-z0-9_-]+$/.test(asked) ? asked : null
    if (current) window.EKO_PROJECT_FILES = `projects/${current}/`
    return { kind, current, list: [], open: id => location.assign(location.pathname + (id ? `?project=${id}` : '')) }
  }
  if (kind !== 'hub') return undefined
  const current = /^\/p\/([^/]+)\//.exec(location.pathname)?.[1] ?? null
  if (current) {
    window.EKO_PROJECT_BASE = `/p/${current}`
    sendApiTo(window.EKO_PROJECT_BASE)
  }
  return { kind, current, list: [], open: id => location.assign(id ? `/p/${id}/` : '/') }
}

export const projectsExport = readProjectsExport()
window.EKO_PROJECTS = projectsExport

export const projectsListed: Promise<ExportedProject[]> = projectsExport
  ? fetch(projectsExport.kind === 'hub' ? '/projects.json' : 'projects.json', { cache: 'no-store' })
    .then(res => (res.ok ? res.json() : Promise.reject(new Error(`projects.json answered ${res.status}`))))
    .then(body => (projectsExport.list = body.projects))
  : Promise.resolve([])
projectsListed.catch(err => console.warn('[projects] the project list could not be read:', err))
