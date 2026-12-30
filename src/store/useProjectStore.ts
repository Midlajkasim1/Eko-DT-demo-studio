import { create } from 'zustand'
import type { LngLat, MapAsset, MapFacade, ProjectMeta, ProjectModelEntry, LoadedModel, RecentProjectCard } from '@/types'
import {
  createProjectInFolder,
  openProjectFolder,
  loadProjectFromHandle,
  loadProjectDetailed,
  loadModelsFromProject,
  saveProjectMeta,
  saveModelToProject,
  deleteModelFromProject,
  saveThumbnailToProject,
  exportProjectAsZip,
  getCachedHandles,
  verifyHandlePermission,
  removeCachedHandle,
  cacheHandle,
  cardFromMeta,
  writeJson,
} from '@/lib/projectDb'
import { exportMessage } from '@/lib/lightDistribution'
import { pointApprovalsNote, readPointApprovalsForExport, readSavedPointApprovals } from '@/lib/exportPointApprovals'
import { ExportCancelledError, ExportWriteError, pickExportFile, writeExportFile } from '@/lib/exportFile'
import { INSTALLER_MAX_BYTES, startInstallerJob, type InstallerJob } from '@/lib/installerJob'
import type { InstallerStep, SavedExport } from '@/lib/installerStatus'
import { exportProjects, projectApprovalsNote, type CheckedProject, type ProjectsExportOptions } from '@/lib/multiProjectExport'
import { readProjectJson } from '@/lib/projectFile'
import { withProjectPosition } from '@/lib/projectPosition'
import { exportFailureMessage } from '@/lib/exportLimits'
import { apiConfigFor } from '@/lib/finSettings'
import { ASSETS_VERSION } from '@/lib/textureAssets'
import { collectMapGarbage, deleteMapAsset, storeMapGlb, storeMapImage } from '@/lib/mapAssets'
import { pickRenderSettings } from '@/constants/renderSettings'
import { useAppStore } from '@/store/useAppStore'

/** How a ZIP export ended: shown by the sidebar as a notice (never a blocking alert). `instructions` only for the ZIP with the FIN backend. */
export type ExportOutcome =
  | { kind: 'success'; fileName: string; size: number; instructions?: string; note?: string; chosenPlace?: boolean; folder?: string; fileKind?: 'installer' | 'zip' }
  | { kind: 'error'; message: string }

/** Saves a blob to the browser's download folder under the given name. */
function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  URL.revokeObjectURL(url)
}

const savedApprovals: ProjectsExportOptions['approvals'] = async ({ projectId, apiSettings }) => (apiSettings?.finProjectName
  ? readSavedPointApprovals(projectId, apiSettings.finProjectName)
  : { missing: 'no FIN project is set' })

// One export at a time: a second call while one runs is ignored (no second download, no second notice)
let exportInFlight = false

export interface RecentProject {
  card: RecentProjectCard
  handle: FileSystemDirectoryHandle
}

const refreshCard = (recent: RecentProject[], meta: ProjectMeta): RecentProject[] =>
  recent.map(r => (r.card.projectId === meta.projectId ? { ...r, card: cardFromMeta(meta) } : r))

type SavedChange = (meta: ProjectMeta, handle: FileSystemDirectoryHandle) => ProjectMeta | Promise<ProjectMeta>

/** Changes to a project that is not open, one after the other: each reads project.json and writes it back */
let savedChanges: Promise<unknown> = Promise.resolve()
function changeSaved({ card, handle }: RecentProject, change: SavedChange): Promise<void> {
  const next = savedChanges.catch(() => {}).then(async () => {
    const read = await readProjectJson<ProjectMeta>(handle)
    if (!('meta' in read)) throw new Error(`project.json could not be read (${read.errorName}).`)
    const updated = { ...await change(read.meta, handle), updatedAt: Date.now() }
    await saveProjectMeta(handle, updated)
    await cacheHandle(updated.projectId, handle, updated, card.thumbnail)
    const saved = cardFromMeta(updated, card.thumbnail)
    useProjectStore.setState(({ recentProjects }) => ({
      recentProjects: recentProjects.map(r => (r.card.projectId === updated.projectId ? { ...r, card: saved } : r)),
    }))
  })
  savedChanges = next
  return next
}

const PROJECT_COUNT_KEY = 'eko:recent-project-count'
/** Never counted before (fresh install / cleared storage) — assume none rather than
 *  inventing placeholder cards that flash before the "No recent projects" empty state. */
const FALLBACK_PROJECT_COUNT = 0

function readKnownProjectCount(): number {
  try {
    const n = parseInt(localStorage.getItem(PROJECT_COUNT_KEY) ?? '', 10)
    return Number.isFinite(n) && n >= 0 ? Math.min(n, 24) : FALLBACK_PROJECT_COUNT
  } catch {
    return FALLBACK_PROJECT_COUNT
  }
}

function writeKnownProjectCount(n: number) {
  try {
    localStorage.setItem(PROJECT_COUNT_KEY, String(n))
  } catch { /* private mode / quota — the fallback covers it */ }
}

interface ProjectState {
  currentProject: ProjectMeta | null
  folderHandle: FileSystemDirectoryHandle | null
  recentProjects: RecentProject[]
  isDirty: boolean
  isLoading: boolean
  /** How many projects we expect — drives the loading skeleton's card count */
  knownProjectCount: number

  // Actions
  loadRecentProjects: () => Promise<void>
  createProject: (name: string, isFinProject?: boolean) => Promise<ProjectMeta | null>
  openProject: () => Promise<ProjectMeta | null>
  openRecentProject: (handle: FileSystemDirectoryHandle) => Promise<ProjectMeta | null>
  closeProject: () => void
  saveProject: () => Promise<void>
  deleteRecentProject: (projectId: string) => Promise<void>
  exportAsZip: () => Promise<ExportOutcome | undefined>
  exportAsInstaller: () => Promise<ExportOutcome | undefined>
  exportFinProjectAsZip: () => Promise<ExportOutcome | undefined>
  /** Projects map → Export selected: asks where to save, then writes every project into one ZIP. Undefined when cancelled. */
  exportProjectsAsZip: (projects: CheckedProject[], options: Pick<ProjectsExportOptions, 'target' | 'look' | 'onProgress'> & { signal: AbortSignal }) => Promise<ExportOutcome | undefined>
  /** The same as one Setup.exe, built by the Studio's own server and downloaded; the ZIP when it cannot be built */
  exportProjectsAsInstaller: (projects: CheckedProject[], options: Pick<ProjectsExportOptions, 'look' | 'onProgress'> & { signal: AbortSignal; onBuilding: (step: InstallerStep) => void }) => Promise<ExportOutcome | undefined>
  /** Projects map: writes the position into that project's project.json; throws when it is not written */
  saveProjectPosition: (project: RecentProject, position: LngLat) => Promise<void>
  /** Projects map: the same for its building, given as a new GLB or as changed settings; null removes it */
  saveProjectBuilding: (project: RecentProject, building: ArrayBuffer | MapFacade | null) => Promise<void>

  // Model management within project
  addModelEntry: (model: LoadedModel) => Promise<ProjectModelEntry | null>
  removeModelEntry: (modelId: string) => Promise<void>
  updateModelTransform: (modelId: string, transform: { position?: [number, number, number], rotation?: [number, number, number], scale?: [number, number, number] }) => Promise<void>
  updateThumbnail: (dataUrl: string) => Promise<void>
  saveViewAndSettings: (camera: import('@/types').ProjectCamera, renderSettings: import('@/types').ProjectRenderSettings) => Promise<void>
  saveMapConfig: (mapConfig: import('@/types').MapConfig) => Promise<void>
  addMapImage: (file: Blob) => Promise<import('@/types').MapAsset | null>
  addMapGlb: (bytes: ArrayBuffer) => Promise<import('@/types').MapAsset | null>
  addTextureAsset: (asset: import('@/types').TextureAsset) => Promise<void>
  /** Dashboard Settings → Save Settings. Writes project.json (and api-config.json for a FIN
   *  project) into this project's folder, then makes it the open project's configuration.
   *  Throws when anything is not written, so the caller never reports a save that did not happen.
   *  navigation (Dashboard Settings → Navigation) goes into the same project.json write: undefined leaves it as it is, null removes it. */
  saveApiSettings: (apiSettings: import('@/types').ProjectApiSettings, navigation?: import('@/types').ProjectNavigation | null) => Promise<ProjectMeta>
  /** Model Links → Save. Writes project.json, then makes the links the open project's; throws when not written */
  saveAssetLinks: (assetLinks: import('@/types').AssetLink[]) => Promise<void>
  setMaterialOverride: (modelId: string, override: import('@/types').MaterialOverride) => Promise<void>
  removeMaterialOverride: (modelId: string, overrideId: string) => Promise<void>
  setDirty: (dirty: boolean) => void
}

export const useProjectStore = create<ProjectState>((set, get) => ({
  currentProject: null,
  folderHandle: null,
  recentProjects: [],
  isDirty: false,
  isLoading: false,
  knownProjectCount: readKnownProjectCount(),

  loadRecentProjects: async () => {
    set({ isLoading: true })
    const cached = await getCachedHandles()
    const valid: RecentProject[] = []
    const seenIds = new Set<string>()

    for (const { projectId, handle, card: cachedCard } of cached) {
      // The oldest cache shape stored a bare handle, so its card has to be
      // recovered from disk once before the list can render it
      let card = cachedCard
      if (!card) {
        const meta = await loadProjectFromHandle(handle)
        if (!meta) {
          await removeCachedHandle(projectId)
          continue
        }
        card = cardFromMeta(meta)
        await cacheHandle(meta.projectId, handle, meta, meta.thumbnail)
      }

      if (seenIds.has(card.projectId) || card.projectId !== projectId) {
        await removeCachedHandle(projectId)
      }
      if (!seenIds.has(card.projectId)) {
        seenIds.add(card.projectId)
        valid.push({ card, handle })
      }
    }
    valid.sort((a, b) => b.card.updatedAt - a.card.updatedAt)
    writeKnownProjectCount(valid.length)
    set({ recentProjects: valid, isLoading: false, knownProjectCount: valid.length })
  },

  createProject: async (name: string, isFinProject?: boolean) => {
    const result = await createProjectInFolder(name, isFinProject)
    if (!result) return null
    const { meta, handle } = result

    // Refresh recent list
    const recent = [{ card: cardFromMeta(meta), handle }, ...get().recentProjects]
    writeKnownProjectCount(recent.length)
    set({
      currentProject: meta,
      folderHandle: handle,
      isDirty: false,
      recentProjects: recent,
      knownProjectCount: recent.length,
    })
    return meta
  },

  openProject: async () => {
    const result = await openProjectFolder()
    if (!result) return null
    const { meta, handle } = result

    const recent = [
      { card: cardFromMeta(meta), handle },
      ...get().recentProjects.filter(r => r.card.projectId !== meta.projectId),
    ]
    writeKnownProjectCount(recent.length)
    set({
      currentProject: meta,
      folderHandle: handle,
      isDirty: false,
      recentProjects: recent,
      knownProjectCount: recent.length,
    })
    return meta
  },

  openRecentProject: async (handle: FileSystemDirectoryHandle) => {
    const ok = await verifyHandlePermission(handle)
    if (!ok) {
      alert(`Access to the folder "${handle.name}" was not granted. Click the project again and choose Allow to re-authorize it.`)
      return null
    }
    const read = await loadProjectDetailed(handle, { thumbnail: false })
    if (!('meta' in read)) {
      // the error kind only: never the file's content or settings
      console.warn('[project] could not open a recent project:', read.problem, read.errorName)
      if (read.problem === 'missing') {
        // the folder was moved, renamed or deleted: let the person point at it again. Open Folder only reads an existing project.json
        const relink = confirm(`project.json was not found in the folder "${handle.name}". The folder may have been moved, renamed or deleted.\n\n`
          + 'Choose the project folder\'s current location now? Nothing will be created or changed.')
        if (!relink) return null
        try {
          return await get().openProject()
        } catch (err) {
          console.warn('[project] relink failed:', (err as { name?: string })?.name)
          alert('The chosen folder has no readable project.json. Nothing was changed. Choose the folder that contains the project\'s project.json.')
          return null
        }
      }
      alert(read.problem === 'invalid'
        ? `project.json in the folder "${handle.name}" is not a valid project file (${read.errorName}). Nothing was changed. Restore project.json from a backup or an earlier project export, then open it again.`
        : `project.json in the folder "${handle.name}" could not be read (${read.errorName}). Make sure the folder is available (not on a disconnected drive or an offline cloud folder), then try again.`)
      return null
    }
    const meta = read.meta

    const recent = get().recentProjects.filter(r => r.card.projectId !== meta.projectId)
    const thumbnail = meta.thumbnail ?? get().recentProjects.find(r => r.card.projectId === meta.projectId)?.card.thumbnail
    set({
      currentProject: meta,
      folderHandle: handle,
      isDirty: false,
      recentProjects: [{ card: cardFromMeta(meta, thumbnail), handle }, ...recent],
    })
    // This cache only maintains the recent-project card. A stalled IndexedDB write must not
    // prevent a readable project folder from opening and streaming its models.
    void cacheHandle(meta.projectId, handle, meta, thumbnail).catch(err => {
      console.warn('[project] recent-project cache could not be refreshed:', (err as { name?: string })?.name)
    })
    return meta
  },

  closeProject: () => {
    set({ currentProject: null, folderHandle: null, isDirty: false })
  },

  saveProject: async () => {
    const { currentProject, folderHandle } = get()
    if (!currentProject || !folderHandle) return
    const updated = { ...currentProject, updatedAt: Date.now() }
    
    try {
      await saveProjectMeta(folderHandle, updated)
      await cacheHandle(updated.projectId, folderHandle, updated, updated.thumbnail)
    } catch (err: any) {
      console.error("Save Error Details:", err);
      if (err?.message?.includes('state cached in an interface object')) {
        alert("The project files were modified externally. Please close and re-open the project folder.");
      } else {
        alert("Failed to save changes: " + err?.message);
      }
      return;
    }

    const recent = refreshCard(get().recentProjects, updated)
    set({ currentProject: updated, isDirty: false, recentProjects: recent })
  },

  deleteRecentProject: async (projectId: string) => {
    await removeCachedHandle(projectId)
    const recent = get().recentProjects.filter(r => r.card.projectId !== projectId)
    writeKnownProjectCount(recent.length)
    set({ recentProjects: recent, knownProjectCount: recent.length })
  },

  exportAsZip: async () => {
    const { currentProject, folderHandle } = get()
    if (!currentProject || !folderHandle || exportInFlight) return
    exportInFlight = true
    try {
      // Always bake the current live render settings into the export so the
      // viewer renders exactly as it looks on screen — no need to save first.
      const liveRenderSettings = pickRenderSettings(useAppStore.getState())
      const metaToExport: ProjectMeta = { ...currentProject, renderSettings: liveRenderSettings }

      const approvals = await readPointApprovalsForExport(currentProject.projectId)

      // The lightweight, online-first distribution (src/lib/lightDistribution.ts): the whole ZIP is made here in the browser, from `npm run dev` or a production build alike,
      // and downloaded. It holds no AI model, Docker image or Python runtime; the launchers prepare those on the first start.
      let blob: Blob
      try {
        blob = await exportProjectAsZip(folderHandle, metaToExport, 'included' in approvals ? approvals.included : null)
      } catch (err) {
        return { kind: 'error', message: 'Export failed: ' + exportFailureMessage(err) }
      }
      const fileName = `${currentProject.name.replace(/[^a-z0-9]/gi, '_')}_Eko-DT.zip`
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      a.click()
      URL.revokeObjectURL(url)
      return { kind: 'success', fileName, size: blob.size, instructions: exportMessage(blob.size), note: pointApprovalsNote(approvals) }
    } finally {
      exportInFlight = false
    }
  },

  exportProjectsAsZip: async (projects, { target, look, onProgress, signal }) => {
    if (exportInFlight) return
    exportInFlight = true
    try {
      const file = await pickExportFile(`EKO_${projects.length}_projects${target === 'standalone' ? '_FIN_viewer' : ''}.zip`)
      if (!file) return
      onProgress?.(0, null)
      const done = await writeExportFile(file, write => exportProjects(projects, {
        target,
        look,
        write,
        onProgress,
        approvals: savedApprovals,
      }), signal)
      return {
        kind: 'success', fileName: file.name, size: done.size, chosenPlace: true,
        ...(target === 'backend' ? { instructions: exportMessage(done.size), note: projectApprovalsNote(done.approvals) } : {}),
      }
    } catch (err) {
      if (err instanceof ExportCancelledError) return
      return { kind: 'error', message: err instanceof ExportWriteError ? err.message : exportFailureMessage(err) }
    } finally {
      exportInFlight = false
    }
  },

  exportProjectsAsInstaller: async (projects, { look, onProgress, onBuilding, signal }) => {
    if (exportInFlight) return
    if (projects.reduce((sum, p) => sum + p.bytes, 0) > INSTALLER_MAX_BYTES) {
      return { kind: 'error', message: 'These projects are too large for one Setup.exe: Windows cannot run one past 4 GB. Use Export selected as ZIP.' }
    }
    exportInFlight = true
    let job: InstallerJob | null = null
    try {
      const started = job = await startInstallerJob()
      onProgress?.(0, null)
      const { approvals } = await exportProjects(projects, {
        target: 'backend',
        look,
        onProgress,
        approvals: savedApprovals,
        write: async bytes => {
          if (signal.aborted) throw new ExportCancelledError()
          await started.write(bytes)
        },
      })
      const built = await started.build({ projectName: `EKO_${projects.length}_projects`, projectSeed: 'eko-projects', appName: 'Eko-DT Projects' }, onBuilding, signal)
      const saved = await started.save(built.fileName)
      return {
        kind: 'success', fileName: built.fileName, ...saved, size: built.size, fileKind: built.kind,
        ...(built.kind === 'zip' ? { instructions: exportMessage(built.size) } : {}),
        note: [built.note, projectApprovalsNote(approvals)].filter(Boolean).join(' '),
      }
    } catch (err) {
      await job?.cancel()
      if (err instanceof ExportCancelledError) return
      return { kind: 'error', message: exportFailureMessage(err) }
    } finally {
      exportInFlight = false
    }
  },

  exportAsInstaller: async () => {
    const { currentProject, folderHandle } = get()
    if (!currentProject || !folderHandle || exportInFlight) return
    exportInFlight = true
    try {
      const liveRenderSettings = pickRenderSettings(useAppStore.getState())
      const metaToExport: ProjectMeta = { ...currentProject, renderSettings: liveRenderSettings }
      const approvals = await readPointApprovalsForExport(currentProject.projectId)

      // The installer is built FROM the same lightweight ZIP (src/lib/lightDistribution.ts): the browser makes the ZIP, then the Studio's local helper turns it into one
      // Windows .exe. So the ZIP is always the fallback — nothing is lost when the installer cannot be built.
      let blob: Blob
      try {
        blob = await exportProjectAsZip(folderHandle, metaToExport, 'included' in approvals ? approvals.included : null)
      } catch (err) {
        return { kind: 'error', message: 'Export failed: ' + exportFailureMessage(err) }
      }
      const safe = currentProject.name.replace(/[^a-z0-9]/gi, '_')
      const zipName = `${safe}_Eko-DT.zip`

      // The build helper (the /__eko/installer endpoint, vite.config.ts) exists only when the Studio runs from its own server (npm run dev / vite preview), and only builds on
      // Windows with Inno Setup installed. Anywhere else the fetch fails or returns something other than the .exe, and we hand over the portable ZIP with the reason shown.
      try {
        const res = await fetch('/__eko/installer', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/zip',
            'X-Eko-Project': encodeURIComponent(currentProject.name),
            'X-Eko-Seed': encodeURIComponent(currentProject.projectId),
          },
          body: blob,
        })
        const type = res.headers.get('Content-Type') || ''
        // Set when the backend could not be compiled into eko-backend.exe (vite.config.ts): the installer works, but downloads Python on first start.
        const warning = decodeURIComponent(res.headers.get('X-Eko-Warning') || '')
        const note = [pointApprovalsNote(approvals), warning].filter(Boolean).join(' ') || undefined
        // Already saved into the Downloads folder by the Studio's server
        if (res.ok && type.includes('application/json')) {
          const { fileName, folder, size } = await res.json() as SavedExport & { size: number }
          return { kind: 'success', fileName, folder, size, fileKind: 'installer', note }
        }
        if (res.ok && type.includes('application/octet-stream')) {
          const exe = await res.blob()
          const fileName = decodeURIComponent(res.headers.get('X-Eko-Filename') || `${safe}_Eko-DT_Setup.exe`)
          downloadBlob(exe, fileName)
          return { kind: 'success', fileName, size: exe.size, fileKind: 'installer', note }
        }
        let reason = ''
        try { reason = ((await res.json()) as { error?: string }).error || '' } catch { /* not JSON: the endpoint is not there */ }
        reason = reason.split('\n')[0].trim().slice(0, 160)  // the first line only: server errors (ISCC, PowerShell) can be very long
        downloadBlob(blob, zipName)
        return {
          kind: 'success', fileName: zipName, size: blob.size, fileKind: 'zip', instructions: exportMessage(blob.size),
          note: (reason ? `The Windows installer could not be built (${reason}). ` : 'The installer build helper did not respond. ') + 'The portable ZIP was downloaded instead.',
        }
      } catch {
        downloadBlob(blob, zipName)
        return {
          kind: 'success', fileName: zipName, size: blob.size, fileKind: 'zip', instructions: exportMessage(blob.size),
          note: 'The installer can only be built from the running Studio on Windows. The portable ZIP was downloaded instead.',
        }
      }
    } finally {
      exportInFlight = false
    }
  },

  saveProjectPosition: (project, position) => changeSaved(project, meta => withProjectPosition(meta, position)),

  saveProjectBuilding: async (project, building) => {
    let dropped: MapAsset[] = []
    await changeSaved(project, async (meta, handle) => {
      const updated = { ...meta }
      if (building instanceof ArrayBuffer) {
        const asset = await storeMapGlb(handle, building)
        updated.mapAssets = { ...meta.mapAssets, [asset.hash]: asset }
        updated.mapBuilding = { ...meta.mapBuilding, hash: asset.hash }
      } else updated.mapBuilding = building ?? undefined
      const kept = updated.mapAssets = collectMapGarbage(updated)
      dropped = Object.values(meta.mapAssets ?? {}).filter(asset => !kept[asset.hash])
      return updated
    })
    for (const asset of dropped) await deleteMapAsset(project.handle, asset)
  },

  exportFinProjectAsZip: async () => {
    const { currentProject, folderHandle } = get()
    if (!currentProject || !folderHandle || exportInFlight) return
    exportInFlight = true
    try {
      // Always bake the current live render settings into the export
      const liveRenderSettings = pickRenderSettings(useAppStore.getState())
      const metaToExport: ProjectMeta = { ...currentProject, renderSettings: liveRenderSettings }

      const { exportFinProjectAsZip } = await import('@/lib/projectDb')
      let blob: Blob
      try {
        blob = await exportFinProjectAsZip(folderHandle, metaToExport)
      } catch (err) {
        return { kind: 'error', message: 'Export failed: ' + exportFailureMessage(err) }
      }
      const fileName = `${currentProject.name.replace(/[^a-z0-9]/gi, '_')}_FIN_viewer.zip`
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      a.click()
      URL.revokeObjectURL(url)
      return { kind: 'success', fileName, size: blob.size }
    } finally {
      exportInFlight = false
    }
  },

  addModelEntry: async (model: LoadedModel) => {
    const { currentProject, folderHandle } = get()
    if (!currentProject || !folderHandle) return null

    const bytesCopy = new ArrayBuffer(model.fragBytes.byteLength)
    new Uint8Array(bytesCopy).set(new Uint8Array(model.fragBytes))

    const entry: import('@/types').ProjectModelEntry = {
      modelId: model.modelId,
      originalFileName: model.originalFileName,
      originalFileSizeBytes: model.originalFileSizeBytes,
      convertedFileSizeBytes: model.convertedFileSizeBytes,
      conversionTimeMs: model.conversionTimeMs,
      fragFile: `models/${model.modelId}.${model.type === 'glb' ? 'glb' : 'frag'}`,
      addedAt: Date.now(),
      type: model.type,
      ...(model.conversionReport ? { conversionReport: model.conversionReport } : {}),
    }

    const updated: ProjectMeta = {
      ...currentProject,
      models: [...currentProject.models, entry],
      updatedAt: Date.now(),
    }
    
    try {
      await saveModelToProject(folderHandle, { ...entry, fragBytes: bytesCopy })
      await saveProjectMeta(folderHandle, updated)
      await cacheHandle(updated.projectId, folderHandle, updated, updated.thumbnail)
    } catch (err: any) {
      console.error("Save Error Details:", err);
      if (err?.message?.includes('state cached in an interface object')) {
        alert("The project files were modified externally. Please close and re-open the project folder.");
      } else {
        alert("Failed to save changes: " + err?.message);
      }
      throw err; // rethrow so the caller (like useIfcConverter) knows it failed
    }

    const recent = refreshCard(get().recentProjects, updated)
    set({ currentProject: updated, isDirty: false, recentProjects: recent })

    return entry
  },

  removeModelEntry: async (modelId: string) => {
    const { currentProject, folderHandle } = get()
    if (!currentProject || !folderHandle) return

    // Overrides for the removed model are quarantined rather than dropped, so
    // re-adding the model restores its materials
    const orphanedAt = Date.now()
    const overrides = Object.fromEntries(
      Object.entries(currentProject.materialOverrides || {}).map(([id, o]) =>
        o.modelId === modelId && !o.orphanedAt ? [id, { ...o, orphanedAt }] : [id, o]
      )
    )

    const updated: ProjectMeta = {
      ...currentProject,
      models: currentProject.models.filter(m => m.modelId !== modelId),
      ...(currentProject.materialOverrides ? { materialOverrides: overrides } : {}),
      updatedAt: Date.now(),
    }

    const removed = currentProject.models.find(m => m.modelId === modelId)
    const fileError = await deleteModelFromProject(folderHandle, modelId).then(() => null, (err: unknown) => err)
    try {
      await saveProjectMeta(folderHandle, updated)
      await cacheHandle(updated.projectId, folderHandle, updated, updated.thumbnail)
    } catch (err: any) {
      console.error("Save Error Details:", err);
      if (err?.message?.includes('state cached in an interface object')) {
        alert("The project files were modified externally. Please close and re-open the project folder.");
      } else {
        alert("Failed to save changes: " + err?.message);
      }
      return;
    }

    const recent = refreshCard(get().recentProjects, updated)
    set({ currentProject: updated, isDirty: false, recentProjects: recent })
    if (fileError) {
      const reason = fileError instanceof Error ? fileError.message : String(fileError)
      alert(`${removed?.originalFileName ?? 'The model'} was removed from the project, but its file could not be deleted (${reason}). It is listed under unused model files in Loaded Models.`)
    }
  },

  updateThumbnail: async (dataUrl: string) => {
    const { folderHandle, currentProject, recentProjects } = get()
    if (!folderHandle || !currentProject) return
    await saveThumbnailToProject(folderHandle, dataUrl)
    const updated = { ...currentProject, thumbnail: dataUrl }
    
    const updatedRecent = refreshCard(recentProjects, updated)
    
    set({ currentProject: updated, recentProjects: updatedRecent })
  },

  saveMapConfig: async (mapConfig) => {
    const { folderHandle, currentProject, recentProjects } = get()
    if (!folderHandle || !currentProject) return
    const updated: ProjectMeta = { ...currentProject, mapConfig, updatedAt: Date.now() }
    updated.mapAssets = collectMapGarbage(updated)

    try {
      await saveProjectMeta(folderHandle, updated)
      await cacheHandle(updated.projectId, folderHandle, updated, updated.thumbnail)
    } catch (err: any) {
      console.error("Save Error Details:", err);
      if (err?.message?.includes('state cached in an interface object')) {
        alert("The project files were modified externally. Please close and re-open the project folder.");
      } else {
        alert("Failed to save changes: " + err?.message);
      }
      return;
    }

    // Renders are megabytes each, so dropped ones are deleted rather than left for export GC
    for (const [hash, asset] of Object.entries(currentProject.mapAssets ?? {})) {
      if (!updated.mapAssets?.[hash]) await deleteMapAsset(folderHandle, asset)
    }

    set({ currentProject: updated, isDirty: false, recentProjects: refreshCard(recentProjects, updated) })
  },

  addMapImage: async (file) => {
    const { folderHandle, currentProject } = get()
    if (!folderHandle || !currentProject) return null

    const asset = await storeMapImage(folderHandle, file)
    const updated: ProjectMeta = {
      ...currentProject,
      mapAssets: { ...(currentProject.mapAssets ?? {}), [asset.hash]: asset },
    }
    // Written to disk immediately; project.json catches up when the map is saved
    set({ currentProject: updated })
    return asset
  },

  addMapGlb: async (bytes) => {
    const { folderHandle, currentProject } = get()
    if (!folderHandle || !currentProject) return null

    const asset = await storeMapGlb(folderHandle, bytes)
    const updated: ProjectMeta = {
      ...currentProject,
      mapAssets: { ...(currentProject.mapAssets ?? {}), [asset.hash]: asset },
    }
    set({ currentProject: updated })
    return asset
  },

  saveViewAndSettings: async (camera, renderSettings) => {
    const { folderHandle, currentProject, recentProjects } = get()
    if (!folderHandle || !currentProject) return
    const updated = { ...currentProject, camera, renderSettings }
    
    try {
      await saveProjectMeta(folderHandle, updated)
      await cacheHandle(updated.projectId, folderHandle, updated, updated.thumbnail)
    } catch (err: any) {
      console.error("Save Error Details:", err);
      if (err?.message?.includes('state cached in an interface object')) {
        alert("The project files were modified externally. Please close and re-open the project folder.");
      } else {
        alert("Failed to save changes: " + err?.message);
      }
      return;
    }
    
    const updatedRecent = refreshCard(recentProjects, updated)
    
    set({ currentProject: updated, recentProjects: updatedRecent })
  },

  updateModelTransform: async (modelId: string, transform: { position?: [number, number, number], rotation?: [number, number, number], scale?: [number, number, number] }) => {
    const { currentProject, folderHandle } = get()
    if (!currentProject || !folderHandle) return

    const updated: ProjectMeta = {
      ...currentProject,
      models: currentProject.models.map(m =>
        m.modelId === modelId ? { ...m, ...transform } : m
      ),
      updatedAt: Date.now(),
    }
    
    try {
      await saveProjectMeta(folderHandle, updated)
      await cacheHandle(updated.projectId, folderHandle, updated, updated.thumbnail)
    } catch (err: any) {
      console.error("Save Error Details:", err);
      if (err?.message?.includes('state cached in an interface object')) {
        alert("The project files were modified externally. Please close and re-open the project folder.");
      } else {
        alert("Failed to save changes: " + err?.message);
      }
      return;
    }

    const recent = refreshCard(get().recentProjects, updated)
    set({ currentProject: updated, isDirty: false, recentProjects: recent })
  },

  addTextureAsset: async (asset: import('@/types').TextureAsset) => {
    const { currentProject, folderHandle } = get()
    if (!currentProject || !folderHandle) return
    if (currentProject.textures?.[asset.hash]) return

    const updated: ProjectMeta = {
      ...currentProject,
      assetsVersion: ASSETS_VERSION,
      textures: { ...(currentProject.textures || {}), [asset.hash]: asset },
      updatedAt: Date.now(),
    }
    await saveProjectMeta(folderHandle, updated)
    await cacheHandle(updated.projectId, folderHandle, updated, updated.thumbnail)
    set({ currentProject: updated, recentProjects: refreshCard(get().recentProjects, updated) })
  },

  saveApiSettings: async (apiSettings, navigation) => {
    const { currentProject, folderHandle } = get()
    if (!currentProject || !folderHandle) throw new Error('No project is open.')
    const projectId = currentProject.projectId
    const updated: ProjectMeta = { ...currentProject, apiSettings, updatedAt: Date.now() }
    if (navigation === null) delete updated.navigation
    else if (navigation) updated.navigation = navigation

    // project.json is the source of truth: nothing changes in the app unless it was written
    await writeJson(folderHandle, 'project.json', updated)
    // Written to the folder that was open when Save was pressed. If another project was opened
    // meanwhile, that one stays on screen: this project's settings must not replace it.
    const stillOpen = () => get().currentProject?.projectId === projectId && get().folderHandle === folderHandle
    if (stillOpen()) {
      set({ currentProject: { ...get().currentProject!, apiSettings, navigation: updated.navigation, updatedAt: updated.updatedAt } })
    }
    try { await cacheHandle(projectId, folderHandle, updated, updated.thumbnail) } catch { /* recent-list card only */ }
    set({ recentProjects: refreshCard(get().recentProjects, updated) })

    // The standalone FIN viewer reads this copy; a failure is reported, project.json already holds the save
    if (updated.isFinProject) {
      const failed = await writeJson(folderHandle, 'api-config.json', apiConfigFor(apiSettings, updated.name))
        .then(() => null, (err: unknown) => (err instanceof Error ? err.message : String(err)))
      if (failed) throw new Error(`Settings were saved to project.json, but api-config.json could not be written: ${failed}`)
    }
    return updated
  },

  saveAssetLinks: async (assetLinks) => {
    const { currentProject, folderHandle } = get()
    if (!currentProject || !folderHandle) throw new Error('No project is open.')
    const projectId = currentProject.projectId
    const updated: ProjectMeta = { ...currentProject, assetLinks, updatedAt: Date.now() }
    await writeJson(folderHandle, 'project.json', updated)
    if (get().currentProject?.projectId === projectId && get().folderHandle === folderHandle) {
      set({ currentProject: { ...get().currentProject!, assetLinks, updatedAt: updated.updatedAt } })
    }
    try { await cacheHandle(projectId, folderHandle, updated, updated.thumbnail) } catch { /* recent-list card only */ }
    set({ recentProjects: refreshCard(get().recentProjects, updated) })
  },

  setMaterialOverride: async (modelId: string, override: import('@/types').MaterialOverride) => {
    const { currentProject, folderHandle } = get()
    if (!currentProject || !folderHandle) return

    const materialOverrides = { ...(currentProject.materialOverrides || {}) }
    materialOverrides[override.id] = override

    const updated: ProjectMeta = {
      ...currentProject,
      materialOverrides,
      updatedAt: Date.now(),
    }
    
    try {
      await saveProjectMeta(folderHandle, updated)
      await cacheHandle(updated.projectId, folderHandle, updated, updated.thumbnail)
    } catch (err: any) {
      console.error("Save Error Details:", err);
      if (err?.message?.includes('state cached in an interface object')) {
        alert("The project files were modified by another program (e.g., Unreal Engine). Please close and re-open the project folder to save your changes.");
      } else {
        alert("Failed to save changes: " + err?.message);
      }
      return;
    }

    const recent = refreshCard(get().recentProjects, updated)
    set({ currentProject: updated, isDirty: false, recentProjects: recent })
  },

  removeMaterialOverride: async (modelId: string, overrideId: string) => {
    const { currentProject, folderHandle } = get()
    if (!currentProject || !folderHandle) return

    const materialOverrides = { ...(currentProject.materialOverrides || {}) }
    delete materialOverrides[overrideId]

    const updated: ProjectMeta = {
      ...currentProject,
      materialOverrides,
      updatedAt: Date.now(),
    }
    
    try {
      await saveProjectMeta(folderHandle, updated)
      await cacheHandle(updated.projectId, folderHandle, updated, updated.thumbnail)
    } catch (err: any) {
      console.error("Save Error Details:", err);
      if (err?.message?.includes('state cached in an interface object')) {
        alert("The project files were modified by another program (e.g., Unreal Engine). Please close and re-open the project folder to save your changes.");
      } else {
        alert("Failed to save changes: " + err?.message);
      }
      return;
    }

    const recent = refreshCard(get().recentProjects, updated)
    set({ currentProject: updated, isDirty: false, recentProjects: recent })
  },

  setDirty: (dirty) => set({ isDirty: dirty }),
}))
