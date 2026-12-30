import '@/lib/projectFileUrl'
import type { ExportedProject } from '@/lib/multiProjectExport'
import type { MapLook, MapTheme } from '@/types'

/** An export of several projects: this page is the projects map, or one of the projects */
export interface ProjectsExport {
  /** `hub`: served by backend/project_hub.py. `files`: a standalone export, with no backend and no sign-in of its own */
  kind: 'hub' | 'files'
  /** The project of this page; null on the projects map */
  current: string | null
  list: ExportedProject[]
  mode: MapLook['mode']
  readonly theme: MapTheme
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

const THEME_KEY = 'eko-theme-mode'
const EXPORTED_KEY = 'ekoProjectsExportedAt'

/** A new export starts everyone in its own theme; after that the dashboard's theme switch decides, for the map too */
function startTheme(theme: MapTheme, exportedAt: string) {
  try {
    if (localStorage.getItem(EXPORTED_KEY) === exportedAt) return
    localStorage.setItem(THEME_KEY, theme)
    localStorage.setItem(EXPORTED_KEY, exportedAt)
  } catch { /* storage is blocked */ }
}

function themeNow(exported: MapTheme): MapTheme {
  let chosen: string | null = null
  try { chosen = localStorage.getItem(THEME_KEY) } catch { /* storage is blocked */ }
  if (chosen === 'auto') return matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
  return chosen === 'light' || chosen === 'dark' ? chosen : exported
}

function readProjectsExport(): ProjectsExport | undefined {
  const { ekoProjects: kind, ekoLook = '', ekoExported = '' } = document.documentElement.dataset
  if (kind !== 'files' && kind !== 'hub') return undefined
  const exported: MapTheme = ekoLook.endsWith('light') ? 'light' : 'dark'
  startTheme(exported, ekoExported)
  const page: ProjectsExport = {
    kind, current: null, list: [], mode: ekoLook.startsWith('3d') ? '3d' : '2d', get theme() { return themeNow(exported) },
    open: id => location.assign(id ? `/p/${id}/` : '/'),
  }
  if (kind === 'files') {
    const asked = new URLSearchParams(location.search).get('project')
    page.current = asked && /^[A-Za-z0-9_-]+$/.test(asked) ? asked : null
    if (page.current) window.EKO_PROJECT_FILES = `projects/${page.current}/`
    page.open = id => location.assign(location.pathname + (id ? `?project=${id}` : ''))
    return page
  }
  page.current = /^\/p\/([^/]+)\//.exec(location.pathname)?.[1] ?? null
  if (page.current) {
    window.EKO_PROJECT_BASE = `/p/${page.current}`
    sendApiTo(window.EKO_PROJECT_BASE)
  }
  return page
}

export const projectsExport = readProjectsExport()
window.EKO_PROJECTS = projectsExport

export const projectsListed: Promise<ExportedProject[]> = projectsExport
  ? fetch(projectsExport.kind === 'hub' ? '/projects.json' : 'projects.json', { cache: 'no-store' })
    .then(res => (res.ok ? res.json() : Promise.reject(new Error(`projects.json answered ${res.status}`))))
    .then(body => (projectsExport.list = body.projects))
  : Promise.resolve([])
projectsListed.catch(err => console.warn('[projects] the project list could not be read:', err))
