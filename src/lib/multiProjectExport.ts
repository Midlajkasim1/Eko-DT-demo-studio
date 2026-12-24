import { BACKEND_EXPORT_FILES, MULTI_PROJECT_BACKEND_FILES } from '@/lib/backendExport'
import { loadExportAssets } from '@/lib/exportAssets'
import { checkExportSize } from '@/lib/exportLimits'
import type { PointApprovalsForExport } from '@/lib/exportPointApprovals'
import { exportedSiteConfig } from '@/lib/finSettings'
import { buildingFile } from '@/lib/facadePins'
import { readMapGlb } from '@/lib/mapAssets'
import { hasMap } from '@/lib/mapConfig'
import { addBackendApp, addBackendProject, addStandaloneApp, addStandaloneProject, CITY_ASSET, measureExportFiles, shipsAsset } from '@/lib/projectDb'
import { readProjectJson } from '@/lib/projectFile'
import { projectPosition } from '@/lib/projectPosition'
import { EXPORT_BASE_CONFIG } from '@/lib/siteDefaults'
import { loadViewerAssets } from '@/lib/viewerAssets'
import { ZipStreamWriter, type WriteBytes } from '@/lib/zipStreamWriter'
import type { LngLat, MapFacade, MapLook, ProjectMeta } from '@/types'

const PROJECT_ID = /^[A-Za-z0-9_-]{1,100}$/

/** One project of projects.json, which the exported projects map and project_hub.py read */
export interface ExportedProject {
  id: string
  name: string
  position: LngLat
  modelCount: number
  hasMap: boolean
  building?: MapFacade
}

export interface CheckedProject {
  handle: FileSystemDirectoryHandle
  meta: ProjectMeta
  bytes: number
}

const inProject = (name: string, message: string) => new Error(`${name}: ${message} Nothing was exported.`)

/** Reads one ticked project's saved settings and sizes; throws, naming the project, when it cannot be exported. */
export async function checkProject(handle: FileSystemDirectoryHandle, name: string): Promise<CheckedProject> {
  const read = await readProjectJson<ProjectMeta>(handle)
  if (!('meta' in read)) {
    throw inProject(name, read.problem === 'missing' ? `project.json was not found in the folder "${handle.name}".` : `project.json could not be read (${read.errorName}).`)
  }
  const meta = read.meta
  if (!PROJECT_ID.test(meta.projectId ?? '')) throw inProject(meta.name, 'its project id cannot be used as a folder name.')
  const files = await measureExportFiles(handle, meta)
  if (meta.mapBuilding) {
    const building = await readMapGlb(handle, meta.mapBuilding.hash).catch(() => null)
    if (!building) throw inProject(meta.name, 'its building file is missing from the project folder. Import the building again, or remove it.')
    files.push({ name: 'the building on the map', size: building.size })
  }
  checkExportSize(files.map(f => ({ ...f, name: `${meta.name}: ${f.name}` })), Infinity)
  return { handle, meta, bytes: files.reduce((sum, f) => sum + f.size, 0) }
}

/** Every project needs a place on the map, and its own folder: Windows folders ignore case. */
export function checkTogether(projects: CheckedProject[]): void {
  const seen = new Map<string, string>()
  for (const { meta } of projects) {
    if (!projectPosition(meta)) throw inProject(meta.name, 'it has no position. Place it on the projects map first.')
    const id = meta.projectId.toLowerCase()
    const other = seen.get(id)
    if (other !== undefined) {
      throw new Error(`"${other}" and "${meta.name}" have the same project id, because one folder is a copy of the other. Untick one of them. Nothing was exported.`)
    }
    seen.set(id, meta.name)
  }
}

/** With the FIN backend, or the standalone viewer whose browsers read FIN themselves */
export type ProjectsExportTarget = 'backend' | 'standalone'

export interface ProjectsExportOptions {
  target: ProjectsExportTarget
  look: MapLook
  write: WriteBytes
  approvals: (meta: ProjectMeta) => Promise<PointApprovalsForExport>
  /** `project` is null while the parts every project shares are written */
  onProgress?: (written: number, project: string | null) => void
}

export interface ProjectsExportResult { size: number; approvals: { name: string; result: PointApprovalsForExport }[] }

/** Only the projects map's own view is shipped, unless a project's own map needs the other */
function shipsWith(look: MapLook, projects: CheckedProject[]) {
  return (path: string) => {
    if (CITY_ASSET.test(path)) return look.mode === '3d' || projects.some(p => shipsAsset(p.meta, path))
    return !path.startsWith('map/regions/') || look.mode === '2d' || projects.some(p => hasMap(p.meta))
  }
}

/** Several projects in one ZIP, written one file at a time. */
export async function exportProjects(projects: CheckedProject[], { target, look, write, approvals, onProgress }: ProjectsExportOptions): Promise<ProjectsExportResult> {
  checkTogether(projects)
  const viewerFiles = await loadViewerAssets()
  const assets = target === 'backend' ? await loadExportAssets() : null

  let writing: string | null = null
  const zip = new ZipStreamWriter(async bytes => {
    await write(bytes)
    onProgress?.(zip.size + bytes.length, writing)
  })

  const read: ProjectsExportResult['approvals'] = []
  for (const { handle, meta } of projects) {
    writing = meta.name
    if (!assets) {
      await addStandaloneProject(handle, meta, zip, `projects/${meta.projectId}/`)
      continue
    }
    const result = await approvals(meta)
    read.push({ name: meta.name, result })
    await addBackendProject(handle, meta, zip, `backend/projects/${meta.projectId}/`, 'included' in result ? result.included : null)
  }
  writing = null

  const listed: ExportedProject[] = projects.map(({ meta }) => ({
    id: meta.projectId, name: meta.name, position: projectPosition(meta)!, modelCount: meta.models.length, hasMap: hasMap(meta),
    building: look.mode === '3d' ? meta.mapBuilding : undefined,
  }))
  const exportedAt = new Date().toISOString()
  const ships = shipsWith(look, projects)
  await zip.file(`${assets ? 'backend/' : ''}projects.json`, JSON.stringify({ projects: listed, look, exportedAt }, null, 2))
  if (assets) {
    // The launchers' local AI setup stops without this file
    await zip.file('backend/config.json', JSON.stringify(exportedSiteConfig(EXPORT_BASE_CONFIG, undefined), null, 2))
    await addBackendApp(zip, viewerFiles, assets, ships, [...BACKEND_EXPORT_FILES, ...MULTI_PROJECT_BACKEND_FILES])
  }
  else {
    const marks = `data-eko-projects="files" data-eko-look="${look.mode} ${look.theme}" data-eko-exported="${exportedAt}"`
    await addStandaloneApp(zip, viewerFiles, ships, html => html.replace('<html', `<html ${marks}`))
  }
  if (look.mode === '3d') {
    const buildings = new Map(projects.flatMap(({ handle, meta }) => (meta.mapBuilding ? [[meta.mapBuilding.hash, handle] as const] : [])))
    for (const [hash, handle] of buildings) {
      const file = await readMapGlb(handle, hash)
      await zip.file(`${assets ? 'backend/static/' : ''}${buildingFile(hash)}`, await file.arrayBuffer(), { compression: 'STORE' })
    }
  }
  await zip.finish()
  return { size: zip.size, approvals: read }
}

export function projectApprovalsNote(read: ProjectsExportResult['approvals']): string {
  const included: string[] = []
  const reasons = new Map<string, string[]>()
  for (const { name, result } of read) {
    if ('included' in result) included.push(`${name} (${Object.keys(result.included.approvals).length})`)
    else reasons.set(result.missing, [...(reasons.get(result.missing) ?? []), name])
  }
  return [
    ...(included.length ? [`Point approvals included: ${included.join(', ')}.`] : []),
    ...[...reasons].map(([reason, names]) => `Point approvals not included for ${names.join(', ')}: ${reason.replace(/\.$/, '')}.`),
  ].join(' ')
}
