import { projectFileUrl } from '@/lib/projectFileUrl'
import { encodeCapped, sha256Prefix } from '@/lib/textureAssets'
import { BUILTIN_PREFIX, BUILTIN_RENDERS_DIR } from '@/data/regions'
import type { MapAsset, MapConfig, ProjectMeta } from '@/types'

export const MAP_ASSETS_DIR = 'mapassets'
/** Image sources are one untiled, un-mipmapped GPU texture each — add pyramid levels, not pixels */
export const MAX_MAP_IMAGE_SIZE = 4096
const MAP_WEBP_QUALITY = 0.9

const EXTENSIONS: Record<string, string> = {
  'image/webp': 'webp',
  'image/jpeg': 'jpg',
  'image/png': 'png',
}

export async function buildMapImageAsset(source: Blob): Promise<{ asset: MapAsset; blob: Blob }> {
  const { blob, width, height, sourceWidth, sourceHeight } =
    await encodeCapped(source, MAX_MAP_IMAGE_SIZE, MAP_WEBP_QUALITY)
  const bytes = await blob.arrayBuffer()
  const hash = await sha256Prefix(bytes)
  const mime = blob.type || 'image/webp'

  return {
    blob,
    asset: {
      kind: 'image',
      hash,
      src: `${MAP_ASSETS_DIR}/${hash}.${EXTENSIONS[mime] ?? 'bin'}`,
      mime,
      bytes: bytes.byteLength,
      width,
      height,
      sourceWidth,
      sourceHeight,
    },
  }
}

const assetsDir = (handle: FileSystemDirectoryHandle, create: boolean) =>
  handle.getDirectoryHandle(MAP_ASSETS_DIR, { create })

export const assetFileName = (asset: MapAsset) => asset.src.slice(MAP_ASSETS_DIR.length + 1)

export async function storeMapImage(handle: FileSystemDirectoryHandle, source: Blob): Promise<MapAsset> {
  const { asset, blob } = await buildMapImageAsset(source)
  const dir = await assetsDir(handle, true)
  const file = await dir.getFileHandle(assetFileName(asset), { create: true })
  const writable = await file.createWritable()
  await writable.write(blob)
  await writable.close()
  return asset
}

/** Map renders are megabytes each, so an orphan is worth deleting rather than leaving for export GC */
export async function deleteMapAsset(handle: FileSystemDirectoryHandle, asset: MapAsset) {
  try {
    const dir = await assetsDir(handle, false)
    await dir.removeEntry(assetFileName(asset))
  } catch { /* already gone */ }
}

export async function storeMapGlb(handle: FileSystemDirectoryHandle, bytes: ArrayBuffer): Promise<MapAsset> {
  const hash = await sha256Prefix(bytes)
  const asset: MapAsset = {
    kind: 'glb',
    hash,
    src: `${MAP_ASSETS_DIR}/${hash}.glb`,
    mime: 'model/gltf-binary',
    bytes: bytes.byteLength,
  }
  const dir = await assetsDir(handle, true)
  const file = await dir.getFileHandle(assetFileName(asset), { create: true })
  const writable = await file.createWritable()
  await writable.write(new Blob([bytes]))
  await writable.close()
  return asset
}

function referencedHashes(config: MapConfig | undefined, referenced: Set<string>) {
  for (const overlay of config?.overlays ?? []) referenced.add(overlay.hash)
  for (const location of config?.locations ?? []) {
    if (location.facade?.hash) referenced.add(location.facade.hash)
  }
  const basemap = config?.basemap
  if (basemap && (basemap.kind === 'image' || basemap.kind === 'pack')) referenced.add(basemap.hash)
}

/** Overlays, basemap packs, and building shells. Anything else is deleted on save. */
export function collectMapGarbage(meta: ProjectMeta): Record<string, MapAsset> {
  const referenced = new Set<string>()
  referencedHashes(meta.mapConfig, referenced)
  if (meta.mapBuilding) referenced.add(meta.mapBuilding.hash)

  return Object.fromEntries(
    Object.entries(meta.mapAssets ?? {}).filter(([hash]) => referenced.has(hash))
  )
}

export type AssetHandle =
  | { url: string }
  | { image: ImageBitmap; release: () => void }

export type AssetResolver = (hash: string) => Promise<AssetHandle | null>
export type FacadeResolver = (hash: string) => Promise<string | null>

const facadeUrls = new Map<string, string>()

export async function readMapGlb(handle: FileSystemDirectoryHandle, hash: string): Promise<File> {
  const dir = await assetsDir(handle, false)
  return (await dir.getFileHandle(`${hash}.glb`)).getFile()
}

export async function savedGlbUrl(handle: FileSystemDirectoryHandle, hash: string): Promise<string> {
  const url = facadeUrls.get(hash) ?? URL.createObjectURL(await readMapGlb(handle, hash))
  facadeUrls.set(hash, url)
  return url
}

/** A shell is a GLB, so it must not go through createImageBitmap. */
export function createFacadeResolver(
  meta: ProjectMeta,
  handle: FileSystemDirectoryHandle | null,
  base = './',
): FacadeResolver {
  return async (hash: string) => {
    const cached = facadeUrls.get(hash)
    if (cached) return cached
    const asset = meta.mapAssets?.[hash]
    if (!asset || asset.kind !== 'glb') return null
    if (!handle) {
      const url = base + projectFileUrl(asset.src)
      facadeUrls.set(hash, url)
      return url
    }
    return savedGlbUrl(handle, hash)
  }
}

/** The exported viewer reads over HTTP; the studio owns the folder and has no server.
 *  Both go through here so the two paths cannot drift. */
export function createAssetResolver(
  meta: Pick<ProjectMeta, 'mapAssets'>,
  handle: FileSystemDirectoryHandle | null,
  base = './'
): AssetResolver {
  return async (hash: string) => {
    // Built-in renders ship with the app, so they resolve over HTTP even in the studio
    if (hash.startsWith(BUILTIN_PREFIX)) {
      const name = hash.slice(BUILTIN_PREFIX.length)
      return { url: `${base}${BUILTIN_RENDERS_DIR}/${name}.webp` }
    }
    const asset = meta.mapAssets?.[hash]
    if (!asset) return null
    if (!handle) return { url: base + projectFileUrl(asset.src) }
    const dir = await assetsDir(handle, false)
    const file = await (await dir.getFileHandle(assetFileName(asset))).getFile()
    const image = await createImageBitmap(file)
    return { image, release: () => image.close() }
  }
}
