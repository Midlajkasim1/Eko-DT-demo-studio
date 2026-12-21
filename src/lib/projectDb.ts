import { get, set, del, keys, createStore } from 'idb-keyval'
import type JSZip from 'jszip'
import { ASSETS_VERSION, buildTextureAsset, collectGarbage, TEXTURES_DIR } from '@/lib/textureAssets'
import { assetFileName, collectMapGarbage, MAP_ASSETS_DIR } from '@/lib/mapAssets'
import { hasMap, offersCity, pruneMapConfig } from '@/lib/mapConfig'
import { documentCatalogText, projectDocuments } from '@/lib/finDocuments'
import { exportedSiteConfig, finExportMappings, toBackendSettings, withVerifiedFinMappings } from '@/lib/finSettings'
import { BACKEND_CONFIG_FILE, BACKEND_EXPORT_FILES } from '@/lib/backendExport'
import { loadExportAssets } from '@/lib/exportAssets'
import { addChecksums, addDistributionRootFiles } from '@/lib/lightDistribution'
import { checkExportSize, type ExportItem } from '@/lib/exportLimits'
import type { ExportedPointApprovals } from '@/lib/exportPointApprovals'
import { isArchivePath, loadViewerAssets } from '@/lib/viewerAssets'
import { defaultDashboardSetup, resolveDashboardSetup } from '@/lib/dashboard/setup'
import { readProjectJson, type ProjectFileRead } from '@/lib/projectFile'
import type { DashboardCanvasDefaults, DashboardCanvasLayout, DashboardCanvasPage, DashboardCanvasRole, MapAsset, ProjectMeta, ProjectModel, RecentProjectCard, TextureAsset } from '@/types'

// Only used to CACHE folder handles for "recent projects" — no actual data stored here
const handleStore = createStore('ifcviewer-handles', 'folder-handles')

// ─── Types ────────────────────────────────────────────────────────────────────

export interface FolderProject {
  meta: ProjectMeta
  handle: FileSystemDirectoryHandle
}

// ─── Handle Cache (recent projects) ──────────────────────────────────────────

export function cardFromMeta(meta: ProjectMeta, thumbnail?: string): RecentProjectCard {
  return {
    projectId: meta.projectId,
    name: meta.name,
    modelCount: meta.models.length,
    updatedAt: meta.updatedAt,
    isFinProject: meta.isFinProject,
    hasMap: hasMap(meta),
    thumbnail: thumbnail ?? meta.thumbnail,
  }
}

export async function cacheHandle(projectId: string, handle: FileSystemDirectoryHandle, meta: ProjectMeta, thumbnail?: string) {
  await set(projectId, { handle, card: cardFromMeta(meta, thumbnail) }, handleStore)
}

export async function getCachedHandles(): Promise<{ projectId: string; handle: FileSystemDirectoryHandle; card?: RecentProjectCard }[]> {
  const allKeys = await keys(handleStore)
  const results: { projectId: string; handle: FileSystemDirectoryHandle; card?: RecentProjectCard }[] = []
  for (const key of allKeys) {
    const val = await get<any>(key, handleStore)
    if (!val) continue
    if (val.kind === 'directory') {
      // legacy format: just the handle
      results.push({ projectId: String(key), handle: val })
    } else if (val.card) {
      results.push({ projectId: String(key), handle: val.handle, card: val.card })
    } else if (val.handle && val.meta) {
      // legacy format: the whole meta, which is what made this store enormous
      const card = cardFromMeta(val.meta, val.thumbnail)
      await set(key, { handle: val.handle, card }, handleStore)
      results.push({ projectId: String(key), handle: val.handle, card })
    } else if (val.handle) {
      results.push({ projectId: String(key), handle: val.handle })
    }
  }
  return results
}

export async function removeCachedHandle(projectId: string) {
  await del(projectId, handleStore)
}

export async function verifyHandlePermission(handle: FileSystemDirectoryHandle): Promise<boolean> {
  try {
    const state = await (handle as any).queryPermission({ mode: 'readwrite' })
    if (state === 'granted') return true
    const requested = await (handle as any).requestPermission({ mode: 'readwrite' })
    return requested === 'granted'
  } catch {
    return false
  }
}

// ─── File System Operations ───────────────────────────────────────────────────

export async function writeJson(dir: FileSystemDirectoryHandle, filename: string, data: object) {
  let lastErr;
  for (let i = 0; i < 3; i++) {
    try {
      const fh = await dir.getFileHandle(filename, { create: true })
      const writable = await fh.createWritable()
      await writable.write(JSON.stringify(data, null, 2))
      await writable.close()
      return;
    } catch (err: any) {
      lastErr = err;
      if (err?.message?.includes('state cached in an interface object')) {
        await new Promise(r => setTimeout(r, 250));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

export async function readJson<T>(dir: FileSystemDirectoryHandle, filename: string): Promise<T | null> {
  try {
    const fh = await dir.getFileHandle(filename)
    const file = await fh.getFile()
    return JSON.parse(await file.text()) as T
  } catch {
    return null
  }
}

export async function writeBinary(dir: FileSystemDirectoryHandle, filename: string, data: ArrayBuffer | Uint8Array) {
  let lastErr;
  for (let i = 0; i < 3; i++) {
    try {
      const fh = await dir.getFileHandle(filename, { create: true })
      const writable = await fh.createWritable()
      await writable.write(new Blob([data as unknown as BlobPart]))
      await writable.close()
      return;
    } catch (err: any) {
      lastErr = err;
      if (err?.message?.includes('state cached in an interface object')) {
        await new Promise(r => setTimeout(r, 250));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

export async function readBinary(dir: FileSystemDirectoryHandle, filename: string): Promise<ArrayBuffer | null> {
  try {
    const fh = await dir.getFileHandle(filename)
    const file = await fh.getFile()
    return await file.arrayBuffer()
  } catch {
    return null
  }
}

export async function readBinaryStreaming(
  dir: FileSystemDirectoryHandle,
  filename: string,
  onBytes?: (bytesRead: number, totalBytes: number) => void
): Promise<ArrayBuffer | null> {
  try {
    const fh = await dir.getFileHandle(filename)
    const file = await fh.getFile()
    const reader = file.stream().getReader()
    const buf = new Uint8Array(file.size)
    let offset = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      buf.set(value, offset)
      offset += value.length
      onBytes?.(offset, file.size)
    }
    return buf.buffer
  } catch {
    return null
  }
}

export async function deleteFile(dir: FileSystemDirectoryHandle, filename: string) {
  try {
    await dir.removeEntry(filename)
  } catch { /* ignore */ }
}

// ─── Project Operations ───────────────────────────────────────────────────────

/** Pick a parent folder and create a new project subfolder inside it */
async function hasFile(dir: FileSystemDirectoryHandle, name: string): Promise<boolean> {
  try {
    await dir.getFileHandle(name)
    return true
  } catch {
    return false
  }
}

/** `name`, or `name (2)`, `name (3)`…: never a folder that already holds a project */
async function freeProjectFolder(parent: FileSystemDirectoryHandle, name: string): Promise<FileSystemDirectoryHandle> {
  for (let n = 1; n <= 100; n++) {
    const folder = await parent.getDirectoryHandle(n === 1 ? name : `${name} (${n})`, { create: true })
    if (!(await hasFile(folder, 'project.json'))) return folder
  }
  throw new Error(`Every folder from "${name}" to "${name} (100)" already holds a project`)
}

export async function createProjectInFolder(name: string, isFinProject?: boolean): Promise<FolderProject | null> {
  try {
    // 1. User picks a workspace/parent folder
    const parentHandle = await (window as any).showDirectoryPicker({ 
      mode: 'readwrite',
      id: 'eko-projects'
    })
    
    // 2. Create a subfolder for this specific project
    const safeName = name.replace(/[^a-z0-9 _-]/gi, '_').trim() || 'Untitled_Project'
    const handle = await freeProjectFolder(parentHandle, safeName)

    // 3. Create the models directory inside the new project folder
    await handle.getDirectoryHandle('models', { create: true })

    const projectId = `proj-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 9)}`
    const meta: ProjectMeta = {
      version: 1,
      projectId,
      name,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      models: [],
      geolocation: null,
      isFinProject,
      apiSettings: { dashboard: defaultDashboardSetup() },
    }

    await writeJson(handle, 'project.json', meta)
    await cacheHandle(projectId, handle, meta)

    return { meta, handle }
  } catch (e: any) {
    if (e?.name === 'AbortError') return null // user cancelled
    throw e
  }
}

/** Pick an existing project folder */
export async function openProjectFolder(): Promise<FolderProject | null> {
  try {
    const handle = await (window as any).showDirectoryPicker({ mode: 'readwrite' })
    const meta = await readJson<ProjectMeta>(handle, 'project.json')
    if (!meta) throw new Error('No project.json found in this folder')

    // Read thumbnail if available to cache it
    let thumbnail: string | undefined
    try {
      const fh = await handle.getFileHandle('thumbnail.webp')
      const file = await fh.getFile()
      const buf = await file.arrayBuffer()
      const b64 = btoa(new Uint8Array(buf).reduce((data, byte) => data + String.fromCharCode(byte), ''))
      thumbnail = `data:image/webp;base64,${b64}`
      ;(meta as any).thumbnail = thumbnail
    } catch { /* missing thumbnail, ok */ }

    await cacheHandle(meta.projectId, handle, meta, thumbnail)
    return { meta, handle }
  } catch (e: any) {
    if (e?.name === 'AbortError') return null
    throw e
  }
}

/** Load project from a cached handle, including thumbnail */
export async function loadProjectFromHandle(handle: FileSystemDirectoryHandle): Promise<ProjectMeta | null> {
  const read = await loadProjectDetailed(handle)
  return 'meta' in read ? read.meta : null
}

/** As loadProjectFromHandle, saying why project.json could not be read (missing, invalid, unreadable). Never writes. */
export async function loadProjectDetailed(handle: FileSystemDirectoryHandle, options: { thumbnail?: boolean } = {}): Promise<ProjectFileRead<ProjectMeta>> {
  const read = await readProjectJson<ProjectMeta>(handle)
  if (!('meta' in read)) return read
  // Opening a recent project already has a cached preview. A slow/offline thumbnail must not
  // hold up the project itself: only its project.json is needed before the viewer can open.
  if (options.thumbnail === false) return read
  const meta = read.meta

  // Read thumbnail.webp from disk and attach as data URL
  try {
    const fh = await handle.getFileHandle('thumbnail.webp')
    const file = await fh.getFile()
    if (file.size > 0) {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(reader.result as string)
        reader.onerror = reject
        reader.readAsDataURL(file)
      });
      (meta as any).thumbnail = dataUrl
    }
  } catch {
    // No thumbnail yet, that's fine
  }

  return { meta }
}

/** Save updated project.json */
export async function saveProjectMeta(handle: FileSystemDirectoryHandle, meta: ProjectMeta) {
  await writeJson(handle, 'project.json', { ...meta, updatedAt: Date.now() })
}

// Studio writes layouts independently of project settings and models. Exports embed
// them in project.json, which the deployed viewer already loads.
const DASHBOARD_LAYOUTS_FILE = 'dashboard-layouts.json'
const dashboardLayoutsLock = (projectId: string) => 'eko:dashboard-layouts:' + projectId

async function readDashboardLayoutsFile(handle: FileSystemDirectoryHandle): Promise<DashboardCanvasDefaults | undefined> {
  let file: FileSystemFileHandle
  try {
    file = await handle.getFileHandle(DASHBOARD_LAYOUTS_FILE)
  } catch (err) {
    if ((err as { name?: string })?.name === 'NotFoundError') return undefined
    throw err
  }
  const contents = await (await file.getFile()).text()
  if (!contents.trim()) return undefined
  const layouts = JSON.parse(contents)
  if (!layouts || typeof layouts !== 'object' || Array.isArray(layouts)) throw new Error('Invalid dashboard layouts file.')
  return layouts
}

export function readDashboardLayouts(handle: FileSystemDirectoryHandle, projectId: string) {
  return navigator.locks.request(dashboardLayoutsLock(projectId), { mode: 'shared' },
    () => readDashboardLayoutsFile(handle))
}

export function saveDashboardLayout(
  handle: FileSystemDirectoryHandle, project: ProjectMeta,
  page: DashboardCanvasPage, role: DashboardCanvasRole, layout: DashboardCanvasLayout,
) {
  return navigator.locks.request(dashboardLayoutsLock(project.projectId), async () => {
    const existing = await readDashboardLayoutsFile(handle) ?? project.dashboardLayouts
    const layouts = { ...existing, [page]: { ...existing?.[page], [role]: layout } }
    await writeJson(handle, DASHBOARD_LAYOUTS_FILE, layouts)
    return layouts
  })
}

async function withDashboardLayouts(handle: FileSystemDirectoryHandle, meta: ProjectMeta): Promise<ProjectMeta> {
  const dashboardLayouts = await readDashboardLayouts(handle, meta.projectId)
  return dashboardLayouts ? { ...meta, dashboardLayouts } : meta
}

/** Save a .frag model binary to project/models/ */
export async function saveModelToProject(
  handle: FileSystemDirectoryHandle,
  model: ProjectModel
): Promise<string> {
  const modelsDir = await handle.getDirectoryHandle('models', { create: true })
  const ext = model.type === 'glb' ? 'glb' : 'frag'
  const fileName = `${model.modelId}.${ext}`
  await writeBinary(modelsDir, fileName, model.fragBytes)
  return `models/${fileName}`
}

/** Load all model binaries listed in project.json */
export async function loadModelsFromProject(
  handle: FileSystemDirectoryHandle,
  meta: ProjectMeta,
  onModel?: (model: ProjectModel, readMs: number) => void,
  onBytes?: (modelId: string, bytesRead: number, totalBytes: number) => void,
  onMissing?: (modelId: string) => void
): Promise<ProjectModel[]> {
  const modelsDir = await handle.getDirectoryHandle('models', { create: true })
  const results: ProjectModel[] = []

  for (const entry of meta.models) {
    const ext = entry.type === 'glb' ? 'glb' : 'frag'
    const fileName = `${entry.modelId}.${ext}`
    const readStart = performance.now()
    const bytes = await readBinaryStreaming(modelsDir, fileName, (read, total) => onBytes?.(entry.modelId, read, total))
    if (bytes) {
      const model = { ...entry, fragBytes: bytes }
      results.push(model)
      // Hand each model over as soon as its bytes land so callers can show it
      // immediately instead of waiting for the whole (potentially GB-sized) set
      onModel?.(model, performance.now() - readStart)
    } else {
      onMissing?.(entry.modelId)
    }
  }

  return results
}

/** Delete a model's .frag from disk */
async function modelsFolder(handle: FileSystemDirectoryHandle): Promise<FileSystemDirectoryHandle | null> {
  try {
    return await handle.getDirectoryHandle('models')
  } catch {
    return null
  }
}

/** Throws when a model file is there but could not be deleted */
export async function deleteModelFromProject(
  handle: FileSystemDirectoryHandle,
  modelId: string
) {
  const modelsDir = await modelsFolder(handle)
  if (!modelsDir) return
  for (const name of [`${modelId}.frag`, `${modelId}.glb`]) {
    try {
      await modelsDir.removeEntry(name)
    } catch (err) {
      if ((err as DOMException)?.name !== 'NotFoundError') throw err
    }
  }
}

export interface UnusedModelFile {
  name: string
  size: number
}

const MODEL_FILE = /^(.+)\.(frag|glb)$/i

/** Model files in models/ that project.json does not list: left by a failed delete or import, or by an older project in the same folder */
export async function findUnusedModelFiles(handle: FileSystemDirectoryHandle, meta: ProjectMeta): Promise<UnusedModelFile[]> {
  const modelsDir = await modelsFolder(handle)
  if (!modelsDir) return []
  const listed = new Set(meta.models.map(m => m.modelId))
  const unused: UnusedModelFile[] = []
  for await (const entry of modelsDir.values()) {
    const match = entry.kind === 'file' ? MODEL_FILE.exec(entry.name) : null
    if (!match || listed.has(match[1])) continue
    const file = await (entry as FileSystemFileHandle).getFile()
    unused.push({ name: entry.name, size: file.size })
  }
  return unused.sort((a, b) => a.name.localeCompare(b.name))
}

/** Deletes the named files that are still unused under `meta`; returns the names that could not be deleted */
export async function deleteUnusedModelFiles(handle: FileSystemDirectoryHandle, meta: ProjectMeta, names: string[]): Promise<string[]> {
  const modelsDir = await modelsFolder(handle)
  if (!modelsDir) return []
  const wanted = new Set(names)
  const failed: string[] = []
  for (const file of await findUnusedModelFiles(handle, meta)) {
    if (!wanted.has(file.name)) continue
    try {
      await modelsDir.removeEntry(file.name)
    } catch (err) {
      if ((err as DOMException)?.name !== 'NotFoundError') failed.push(file.name)
    }
  }
  return failed
}

/** Save canvas thumbnail as webp */
export async function saveThumbnailToProject(handle: FileSystemDirectoryHandle, dataUrl: string) {
  const res = await fetch(dataUrl)
  const blob = await res.blob()
  const buf = await blob.arrayBuffer()
  await writeBinary(handle, 'thumbnail.webp', buf)
}

// .frag, .glb and .webp are already compressed; deflating them again is seconds of pako for ~9%
const STORED = { compression: 'STORE' } as const

/** Read every model listed in `meta` that still has a file on disk */
/** A project folder for an export to READ: the folder when the project has it, else an empty stand-in. An export never creates a folder in the project. */
const NO_FILES = { getFileHandle: async () => { throw new DOMException('not found', 'NotFoundError') } } as unknown as FileSystemDirectoryHandle
async function existingDir(handle: FileSystemDirectoryHandle, name: string): Promise<FileSystemDirectoryHandle> {
  try { return await handle.getDirectoryHandle(name) } catch { return NO_FILES }
}

/** Project sidecars each live immediately inside their own directory. */
function projectAssetName(src: string, directory: string): string {
  const relative = src.slice(directory.length + 1)
  if (!src.startsWith(directory + '/') || relative.includes('/') || !isArchivePath(relative)) {
    throw new Error(`Invalid ${directory} asset path: ${src}. Nothing was exported.`)
  }
  return relative
}

async function readBundledModels(handle: FileSystemDirectoryHandle, meta: ProjectMeta) {
  const modelsDir = await existingDir(handle, 'models')
  const bundled: { modelId: string; fileName: string; bytes: ArrayBuffer }[] = []
  for (const entry of meta.models) {
    const ext = entry.type === 'glb' ? 'glb' : 'frag'
    const fileName = `${entry.modelId}.${ext}`
    if (!entry.modelId || fileName.includes('/') || !isArchivePath(fileName)) {
      throw new Error(`Invalid model file name: ${fileName}. Nothing was exported.`)
    }
    const bytes = await readBinary(modelsDir, fileName)
    if (bytes) bundled.push({ modelId: entry.modelId, fileName, bytes })
  }
  return bundled
}

/** Narrow a meta to the models that were actually bundled, so the export never
 *  declares a model it does not ship or carries a texture for one */
function metaForBundledModels(meta: ProjectMeta, bundled: Set<string>): ProjectMeta {
  const droppedModels = meta.models.filter(m => !bundled.has(m.modelId)).map(m => m.modelId)
  if (droppedModels.length) {
    console.warn(`[export] omitting ${droppedModels.length} model(s) with no file on disk: ${droppedModels.join(', ')}`)
  }

  const narrowed: ProjectMeta = { ...meta, models: meta.models.filter(m => bundled.has(m.modelId)) }

  if (meta.materialOverrides) {
    const kept = Object.entries(meta.materialOverrides)
      .filter(([, o]) => bundled.has(o.modelId) && !o.orphanedAt)
    const droppedCount = Object.keys(meta.materialOverrides).length - kept.length
    if (droppedCount) {
      console.warn(`[export] omitting ${droppedCount} material override(s) that are orphaned or target omitted models`)
    }
    narrowed.materialOverrides = Object.fromEntries(kept)
  }

  if (meta.mapConfig) {
    narrowed.mapConfig = pruneMapConfig(meta.mapConfig, bundled)
    narrowed.mapAssets = collectMapGarbage(narrowed)
  }

  if (meta.textures) narrowed.textures = collectGarbage(narrowed)

  return narrowed
}

/** Ship every map image the pruned config still references. A missing file also disables
 *  the overlay that wanted it, so the export never declares imagery it does not carry. */
async function addMapAssetsToZip(
  handle: FileSystemDirectoryHandle,
  meta: ProjectMeta,
  zip: JSZip,
  prefix: string
): Promise<ProjectMeta> {
  if (!meta.mapConfig || !meta.mapAssets || !Object.keys(meta.mapAssets).length) return meta

  const dir = await existingDir(handle, MAP_ASSETS_DIR)
  const shipped: Record<string, MapAsset> = {}
  const missing: string[] = []

  for (const asset of Object.values(meta.mapAssets)) {
    const bytes = await readBinary(dir, projectAssetName(asset.src, MAP_ASSETS_DIR))
    if (bytes) {
      zip.file(`${prefix}${asset.src}`, bytes, STORED)
      shipped[asset.hash] = asset
    } else {
      missing.push(asset.src)
    }
  }
  if (missing.length) {
    console.warn(`[export] omitting ${missing.length} map asset(s) missing from disk: ${missing.join(', ')}`)
  }

  const basemap = meta.mapConfig.basemap
  const mapConfig = {
    ...meta.mapConfig,
    overlays: (meta.mapConfig.overlays ?? []).filter(o => shipped[o.hash]),
    basemap:
      (basemap.kind === 'image' || basemap.kind === 'pack') && !shipped[basemap.hash]
        ? ({ kind: 'void' } as const)
        : basemap,
  }

  return { ...meta, mapConfig, mapAssets: shipped }
}

/** Ship every referenced texture as a sidecar file, converting any that the project
 *  still stores inline. The project on disk is not touched — only the bundle. */
async function addTexturesToZip(
  handle: FileSystemDirectoryHandle,
  meta: ProjectMeta,
  zip: JSZip,
  prefix: string
): Promise<ProjectMeta> {
  const textures = { ...(meta.textures || {}) }
  const overrides = { ...(meta.materialOverrides || {}) }

  // Overrides commonly share one image, and re-encoding is by far the slowest part
  // of an export, so each distinct data URL is converted once
  const encoded = new Map<string, TextureAsset>()
  for (const [id, override] of Object.entries(overrides)) {
    if (!override.textureDataUrl) continue
    let asset = encoded.get(override.textureDataUrl)
    if (!asset) {
      const source = await (await fetch(override.textureDataUrl)).blob()
      const built = await buildTextureAsset(source)
      asset = built.asset
      encoded.set(override.textureDataUrl, asset)
      if (!textures[asset.hash]) {
        textures[asset.hash] = asset
        zip.file(`${prefix}${asset.src}`, await built.blob.arrayBuffer(), STORED)
      }
    }
    const hashed = { ...override, textureHash: asset.hash }
    delete hashed.textureDataUrl
    overrides[id] = hashed
  }
  if (encoded.size) {
    console.info(`[export] encoded ${encoded.size} distinct texture(s) into ${TEXTURES_DIR}/`)
  }

  // Textures the project already keeps as sidecars are copied straight across
  const dir = await existingDir(handle, TEXTURES_DIR)
  for (const asset of Object.values(textures)) {
    const name = projectAssetName(asset.src, TEXTURES_DIR)
    if (zip.file(`${prefix}${asset.src}`)) continue
    const bytes = await readBinary(dir, name)
    if (bytes) zip.file(`${prefix}${asset.src}`, bytes, STORED)
    else console.warn(`[export] texture ${asset.src} is missing from disk`)
  }

  return { ...meta, assetsVersion: ASSETS_VERSION, textures, materialOverrides: overrides }
}

/** What an export would put in a ZIP from the project folder, measured from the files' sizes: nothing is read into memory and nothing is created or written (a directory
 *  that is not there is simply not counted). The model, texture and map files are the ones the exporters below read. */
export async function measureExportFiles(handle: FileSystemDirectoryHandle, meta: ProjectMeta): Promise<ExportItem[]> {
  const items: ExportItem[] = []
  const folder = async (name: string) => { try { return await handle.getDirectoryHandle(name) } catch { return null } }
  const add = async (dir: FileSystemDirectoryHandle | null, file: string, label: string) => {
    if (!dir) return
    try { items.push({ name: label, size: (await (await dir.getFileHandle(file)).getFile()).size }) } catch { /* not on disk: the export skips it too */ }
  }
  const models = await folder('models')
  for (const entry of meta.models || []) {
    const file = `${entry.modelId}.${entry.type === 'glb' ? 'glb' : 'frag'}`
    await add(models, file, `models/${file}`)
  }
  const textures = await folder(TEXTURES_DIR)
  for (const asset of Object.values(meta.textures || {})) await add(textures, asset.src.slice(TEXTURES_DIR.length + 1), asset.src)
  const inline = new Set<string>()
  for (const o of Object.values(meta.materialOverrides || {})) {
    if (o.textureDataUrl && !inline.has(o.textureDataUrl)) {            // a texture still stored inline is encoded into the ZIP: about its decoded size
      inline.add(o.textureDataUrl)
      items.push({ name: 'an inline material texture', size: Math.ceil(o.textureDataUrl.length * 0.75) })
    }
  }
  if (meta.mapConfig && meta.mapAssets && Object.keys(meta.mapAssets).length) {
    const maps = await folder(MAP_ASSETS_DIR)
    for (const asset of Object.values(meta.mapAssets)) await add(maps, assetFileName(asset), asset.src)
  }
  return items
}

/** The 3D city is tens of megabytes, so only a map that offers it carries it */
const CITY_ASSET = /^map\/regions\/[^/]+\/city\//
const shipsAsset = (meta: ProjectMeta, path: string) =>
  !CITY_ASSET.test(path) || (!!meta.mapConfig && offersCity(meta.mapConfig))

// The exported viewer runs alongside FIN. Studio's host is only used to verify the mappings before export.
const EXPORTED_FIN_BASE_URL = 'https://localhost'

const DOCUMENTS_FILE = 'om-warranty.json'

/** The built-in document list, only as far as it belongs to the exported FIN project */
const bundledCatalogText = (text: string, finProject: string) =>
  documentCatalogText(projectDocuments(JSON.parse(text).families, finProject.trim())) ?? ''

/** Export entire project as a ZIP blob. A project too large for one browser ZIP is refused first (exportLimits.ts), before anything is read or built. */
export async function exportProjectAsZip(handle: FileSystemDirectoryHandle, meta: ProjectMeta, pointApprovals: ExportedPointApprovals | null = null): Promise<Blob> {
  checkExportSize(await measureExportFiles(handle, meta))
  meta = await withVerifiedFinMappings(await withDashboardLayouts(handle, meta))
  const JSZip = (await import('jszip')).default
  const zip = new JSZip()
  const viewerFiles = await loadViewerAssets()

  // Models — placed inside backend/models/ so FastAPI /models/{filename} route serves them
  const models = await readBundledModels(handle, meta)
  const bundledMeta = metaForBundledModels(meta, new Set(models.map(m => m.modelId)))

  const texturedMeta = await addTexturesToZip(handle, bundledMeta, zip, 'backend/')
  const exportedMeta = await addMapAssetsToZip(handle, texturedMeta, zip, 'backend/')

  // Project metadata and models go inside backend/ so FastAPI can serve them.
  // Force finDirectMode off — this bundle ships the FastAPI backend, so the viewer
  // must proxy through it instead of calling FIN straight from the browser.
  const apiSettings = { ...exportedMeta.apiSettings, finBaseUrl: EXPORTED_FIN_BASE_URL, finDirectMode: false }
  const backendSettings = toBackendSettings(apiSettings)
  // The shipped config supplies the default, so config.local.json can still set the installation's endpoint.
  delete backendSettings.finBaseUrl
  // The installed backend polls exactly what the Studio sends it at sign-in (toBackendSettings: the hourly energy history, ADNOC's Carbon,
  // water and Cost histories). The exported viewer never re-sends settings, so without this it served the raw apiSettings and lacked those.
  zip.file('backend/project.json', JSON.stringify({ ...exportedMeta, apiSettings, backendSettings }, null, 2))

  // Thumbnail
  try {
    const thumbFh = await handle.getFileHandle('thumbnail.webp')
    const thumbFile = await thumbFh.getFile()
    zip.file('backend/thumbnail.webp', await thumbFile.arrayBuffer(), STORED)
  } catch { /* no thumbnail yet */ }

  const backendModelsFolder = zip.folder('backend/models')!
  for (const model of models) {
    backendModelsFolder.file(model.fileName, model.bytes, STORED)
  }


  // Include Built Viewer App + Backend
  for (const f of viewerFiles) {
    if (f.path === 'index.html') continue // Skip the studio app entry
    if (!shipsAsset(meta, f.path)) continue
    // Place all viewer static assets inside backend/static/ so FastAPI can serve them
    zip.file(`backend/static/${f.path}`, f.content, { base64: true })
  }

  // The backend, its configuration and the launchers come from export-assets.json: served by the dev server and written into dist/ by `vite build`, so a Studio that
  // runs from a production build exports exactly the same files (scripts/exportAssets.ts). It stops here when they are not there: never a partial export.
  const assets = await loadExportAssets()
  for (const name of BACKEND_EXPORT_FILES) {
    zip.file(`backend/${name}`, assets.backend[name])
  }

  // NOTE: backend/config.json is replaced when a newer ZIP is extracted over an installation. The operator's own settings live in backend/config.local.json, which an export
  // must never contain (config_overlay.py lays it over this file at startup; the local AI setup writes only there).
  // config.json — start from the repo file and overlay only the connection fields
  // the settings modal owns. Point maps are deliberately left alone: config.json
  // holds equipment_classes / meter_profile / realtime_endpoints and an audited
  // live_point_ids set that the modal does not model, so overwriting them from
  // apiSettings would drop backend-only mappings and revive retired point IDs.
  const siteConfig = exportedSiteConfig(JSON.parse(assets.backend[BACKEND_CONFIG_FILE]), apiSettings)
  if (pointApprovals) siteConfig.point_control_approvals = pointApprovals
  zip.file('backend/config.json', JSON.stringify(siteConfig, null, 2))
  zip.file(`backend/${DOCUMENTS_FILE}`, documentCatalogText(meta.apiSettings?.finDocuments)
    ?? bundledCatalogText(assets.backend[DOCUMENTS_FILE], String(siteConfig.project_name ?? '')))

  // The lightweight distribution: the three launchers (Windows, macOS, Ubuntu; they prepare Python, Docker, Ollama and the model on the first start), the guide and the
  // file check, then SHA256SUMS.txt over everything above (src/lib/lightDistribution.ts). No Ollama image, model or Python runtime is packaged.
  addDistributionRootFiles(zip, assets)
  await addChecksums(zip)

  // platform UNIX keeps the launchers' executable bit (the Mac and Linux launchers need it); Windows' Explorer and 7-Zip ignore it
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 3 }, platform: 'UNIX' })
}

/** Export FIN Project as a lightweight static viewer ZIP */
export async function exportFinProjectAsZip(handle: FileSystemDirectoryHandle, meta: ProjectMeta): Promise<Blob> {
  checkExportSize(await measureExportFiles(handle, meta))
  meta = await withVerifiedFinMappings(await withDashboardLayouts(handle, meta))
  const JSZip = (await import('jszip')).default
  const zip = new JSZip()
  const viewerFiles = await loadViewerAssets()

  // 1. Add project config and models at the root
  const models = await readBundledModels(handle, meta)
  const bundledMeta = metaForBundledModels(meta, new Set(models.map(m => m.modelId)))

  const texturedMeta = await addTexturesToZip(handle, bundledMeta, zip, '')
  const exportedMeta = await addMapAssetsToZip(handle, texturedMeta, zip, '')

  // The audited point maps live in backend/config.json. The settings modal's
  // copies are older and still contain retired ekoMedical ids.
  let siteCfg: Record<string, any> = {}
  let assets: Awaited<ReturnType<typeof loadExportAssets>> | null = null
  try {
    assets = await loadExportAssets()
    siteCfg = JSON.parse(assets.backend[BACKEND_CONFIG_FILE])
  } catch { /* the export files are not available: the maps stay at the settings modal's copies */ }

  const apiSettings = meta.apiSettings || {}
  // An unnamed project is not config.json's site: it never takes that site's name or maps
  const configured = resolveDashboardSetup(apiSettings)
  const projectName = apiSettings.finProjectName || (configured ? '' : meta.name)
  const mapped = finExportMappings(siteCfg, apiSettings)

  // Force finDirectMode to true for the FIN standalone viewer since there is no backend
  const finMeta = {
    ...exportedMeta,
    backendSettings: undefined, // A project reopened from a backend export may carry this block.
    apiSettings: {
      ...(exportedMeta.apiSettings || {}),
      finBaseUrl: EXPORTED_FIN_BASE_URL,
      finProjectName: projectName,
      finDirectMode: true,
      ...mapped,
      finRealtimeMs: (configured ? apiSettings.finRealtimeMs : siteCfg.polling?.realtime_ms) || 30000,
    },
  }
  zip.file('project.json', JSON.stringify(finMeta, null, 2))

  const catalog = documentCatalogText(apiSettings.finDocuments)
  if (catalog != null) zip.file(DOCUMENTS_FILE, catalog)
  else if (assets) zip.file(DOCUMENTS_FILE, bundledCatalogText(assets.backend[DOCUMENTS_FILE], projectName))

  // Also include api-config.json for standalone FIN dashboard (direct API mode)
  const apiConfig = {
    project_name: projectName,
    fin_server_url: finMeta.apiSettings.finBaseUrl,
    display_name: apiSettings.finDisplayName,
    direct_mode: true, // Always true for FIN standalone viewer
    polling_interval: apiSettings.finInterval || 5000,
    polling: (!configured && siteCfg.polling) || {
      live_ms: apiSettings.finInterval || 5000, realtime_ms: apiSettings.finRealtimeMs || 30000,
    },
    live_point_ids: mapped.finLivePoints,
    power_endpoints: mapped.finEndpoints,
    workorder_expr: mapped.finWorkorderExpr,
    meter_profile: mapped.finMeterProfile,
    severity_bands: mapped.finSeverityBands,
    equipment_classes: mapped.finEquipmentClasses,
    ...(Array.isArray(apiSettings.finDocuments) ? { documents: apiSettings.finDocuments } : {}),
    realtime_endpoints: finMeta.apiSettings.finRealtimeEndpoints,
    // Only a key the user entered for this project; no shared key is ever written into a project
    weather: {
      lat: apiSettings.weatherLat ?? 24.469,
      lon: apiSettings.weatherLon ?? 54.358,
      ...(apiSettings.weatherApiKey ? { apiKey: apiSettings.weatherApiKey } : {}),
    },
    navButtons: apiSettings.navButtons,
    leftCards: apiSettings.leftCards,
    rightCards: apiSettings.rightCards,
    sideButtons: apiSettings.sideButtons,
  }
  zip.file('api-config.json', JSON.stringify(apiConfig, null, 2))

  const zipModelsFolder = zip.folder('models')!
  for (const model of models) {
    zipModelsFolder.file(model.fileName, model.bytes, STORED)
  }


  try {
    const thumbFh = await handle.getFileHandle('thumbnail.webp')
    const thumbFile = await thumbFh.getFile()
    zip.file('thumbnail.webp', await thumbFile.arrayBuffer(), STORED)
  } catch { /* no thumbnail yet */ }

  // 2. Add static Viewer App directly to root structure (No backend)
  for (const f of viewerFiles) {
    if (f.path === 'index.html') continue // Skip main studio app
    if (!shipsAsset(meta, f.path)) continue

    if (f.path === 'viewer.html') {
      // Rename viewer.html to index.html and fix paths to be relative for static serving
      let htmlContent = atob(f.content)
      htmlContent = htmlContent.replace(/(href|src)="\/assets\//g, '$1="assets/')
      htmlContent = htmlContent.replace(/(href|src)="\/vite\.svg"/g, '$1="vite.svg"')
      zip.file('index.html', htmlContent)
    } else {
      // e.g. assets/viewer-123.js
      zip.file(f.path, f.content, { base64: true })
    }
  }

  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 3 } })
}

