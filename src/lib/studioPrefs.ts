import type { MapLook } from '@/types'

const OPEN_ON_MAP_KEY = 'ifcviewer.studioOpenOnMap'
const PROJECTS_MAP_LOOK_KEY = 'ifcviewer.projectsMapLook'

export function getStudioOpenOnMap(): boolean {
  try {
    return localStorage.getItem(OPEN_ON_MAP_KEY) === '1'
  } catch {
    return false
  }
}

export function setStudioOpenOnMap(value: boolean) {
  try {
    localStorage.setItem(OPEN_ON_MAP_KEY, value ? '1' : '0')
  } catch { /* private mode */ }
}

export function getProjectsMapLook(): MapLook {
  let saved = ''
  try { saved = localStorage.getItem(PROJECTS_MAP_LOOK_KEY) ?? '' } catch { /* private mode */ }
  return { mode: saved.startsWith('3d') ? '3d' : '2d', theme: saved.endsWith('light') ? 'light' : 'dark' }
}

export function setProjectsMapLook({ mode, theme }: MapLook) {
  try { localStorage.setItem(PROJECTS_MAP_LOOK_KEY, `${mode} ${theme}`) } catch { /* private mode */ }
}
