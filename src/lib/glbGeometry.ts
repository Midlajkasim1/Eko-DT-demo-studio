import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { createBuckets, type ShellMesh } from '@/lib/facadeGeometry.mjs'

const MAX_TRIANGLES = 4_000_000
const SWATCH = 256
const GLASS = [146, 186, 206]
const UNREADABLE: Record<string, string> = {
  KHR_draco_mesh_compression: 'Draco compression',
  KHR_texture_basisu: 'KTX2 textures',
}

type Level = { width: number; height: number; data: Uint8ClampedArray }

function checkHeader(bytes: ArrayBuffer) {
  const view = new DataView(bytes)
  if (bytes.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) throw new Error('This is not a GLB file.')
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 20, view.getUint32(12, true))))
  for (const extension of json.extensionsRequired ?? []) {
    if (UNREADABLE[extension]) throw new Error(`This GLB uses ${UNREADABLE[extension]}, which the map cannot read. Export it again without it.`)
  }
}

/** The image halved down to one pixel, so a face takes the average colour of the area it covers */
function levelsOf(texture: THREE.Texture | null): Level[] {
  const image = texture?.image as ImageBitmap | undefined
  if (!image?.width) return []
  const levels: Level[] = []
  let source: CanvasImageSource = image
  let width = Math.min(SWATCH, image.width)
  let height = Math.min(SWATCH, image.height)
  for (;;) {
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d', { willReadFrequently: true })!
    context.imageSmoothingQuality = 'high'
    context.drawImage(source, 0, 0, width, height)
    levels.push({ width, height, data: context.getImageData(0, 0, width, height).data })
    if (width === 1 && height === 1) return levels
    source = canvas
    width = Math.max(1, width >> 1)
    height = Math.max(1, height >> 1)
  }
}

const TO_LINEAR = Float32Array.from({ length: 256 }, (_, i) => {
  const c = i / 255
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
})
const toByte = (linear: number) => {
  const c = Math.min(1, Math.max(0, linear))
  return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055))
}
/** Steps of 8 let neighbouring points of a textured wall merge */
const stepped = (byte: number) => Math.min(255, Math.round(byte / 8) * 8)

const trianglesOf = (mesh: THREE.Mesh) =>
  (mesh.geometry.index?.count ?? mesh.geometry.getAttribute('position')?.count ?? 0) / 3 *
  ((mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh).count : 1)

function addMesh(buckets: Record<string, ShellMesh>, mesh: THREE.Mesh, owner: number, swatches: Map<THREE.Texture, Level[]>) {
  const position = mesh.geometry.getAttribute('position')
  if (!position) return
  const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshPhysicalMaterial
  const index = mesh.geometry.index
  const corners = index ? index.count : position.count
  const cornerAt = (i: number) => (index ? index.getX(i) : i)

  const map = material.map ?? null
  if (map && !swatches.has(map)) swatches.set(map, levelsOf(map))
  const levels = map ? swatches.get(map)! : []
  const uv = levels.length ? mesh.geometry.getAttribute(map!.channel ? `uv${map!.channel}` : 'uv') : undefined
  const spans = uv && new Float32Array(position.count)
  if (uv && spans) {
    for (let i = 0; i + 2 < corners; i += 3) {
      const at = [cornerAt(i), cornerAt(i + 1), cornerAt(i + 2)]
      const us = at.map(v => uv.getX(v) * map!.repeat.x)
      const vs = at.map(v => uv.getY(v) * map!.repeat.y)
      const span = Math.max(Math.max(...us) - Math.min(...us), Math.max(...vs) - Math.min(...vs))
      for (const v of at) spans[v] = Math.max(spans[v], span)
    }
  }

  const painted = mesh.geometry.getAttribute('color')
  const base = material.color ?? new THREE.Color(1, 1, 1)
  const clear = material.transparent || material.transmission > 0 ? material.opacity * (1 - 0.8 * (material.transmission ?? 0)) : 1
  const cutOut = material.transparent || material.alphaTest > 0
  const rgb = new Uint8Array(position.count * 3)
  const alpha = new Float32Array(position.count).fill(clear)
  const point = new THREE.Vector2()
  for (let v = 0; v < position.count; v++) {
    let r = base.r, g = base.g, b = base.b
    if (painted) {
      r *= painted.getX(v)
      g *= painted.getY(v)
      b *= painted.getZ(v)
    }
    if (uv && spans) {
      const level = levels[Math.min(levels.length - 1, Math.max(0, Math.round(Math.log2(Math.max(1, spans[v] * SWATCH)))))]
      map!.transformUv(point.set(uv.getX(v), uv.getY(v)))
      const x = Math.min(level.width - 1, Math.max(0, Math.floor(point.x * level.width)))
      const y = Math.min(level.height - 1, Math.max(0, Math.floor(point.y * level.height)))
      const o = (y * level.width + x) * 4
      r *= TO_LINEAR[level.data[o]]
      g *= TO_LINEAR[level.data[o + 1]]
      b *= TO_LINEAR[level.data[o + 2]]
      if (cutOut) alpha[v] *= level.data[o + 3] / 255
    }
    const seen = cutOut && uv ? 1 : alpha[v]
    ;[r, g, b].forEach((c, i) => {
      const byte = uv ? stepped(toByte(c)) : toByte(c)
      rgb[v * 3 + i] = Math.round(byte * seen + GLASS[i] * (1 - seen))
    })
  }

  const target = buckets[clear < 0.95 ? 'glass' : 'wall']
  const instanced = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh) : null
  const matrix = new THREE.Matrix4()
  const place = new THREE.Vector3()
  for (let copy = 0; copy < (instanced?.count ?? 1); copy++) {
    if (instanced) {
      instanced.getMatrixAt(copy, matrix)
      matrix.premultiply(mesh.matrixWorld)
    } else matrix.copy(mesh.matrixWorld)
    const first = target.positions.length / 3
    for (let v = 0; v < position.count; v++) {
      place.fromBufferAttribute(position, v).applyMatrix4(matrix)
      target.positions.push(place.x, place.y, place.z)
      target.tints.push(rgb[v * 3], rgb[v * 3 + 1], rgb[v * 3 + 2])
    }
    for (let i = 0; i + 2 < corners; i += 3) {
      const a = cornerAt(i), b = cornerAt(i + 1), c = cornerAt(i + 2)
      if (cutOut && uv && alpha[a] + alpha[b] + alpha[c] < 1) continue
      target.indices.push(first + a, first + b, first + c)
      target.owners.push(owner)
    }
  }
}

/** Every visible surface of a GLB in one flat colour per point, in metres, Y up */
export async function readGlb(bytes: ArrayBuffer): Promise<{ buckets: Record<string, ShellMesh>; triangles: number }> {
  checkHeader(bytes)
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(bytes, '')
  scene.updateMatrixWorld(true)
  const meshes: THREE.Mesh[] = []
  scene.traverseVisible(object => { if ((object as THREE.Mesh).isMesh) meshes.push(object as THREE.Mesh) })

  const triangles = Math.round(meshes.reduce((sum, mesh) => sum + trianglesOf(mesh), 0))
  if (triangles > MAX_TRIANGLES) {
    throw new Error(`This model has ${(triangles / 1e6).toFixed(1)} million triangles. The map takes up to ${MAX_TRIANGLES / 1e6} million. Export a simpler one.`)
  }
  const buckets = createBuckets()
  const swatches = new Map<THREE.Texture, Level[]>()
  meshes.forEach((mesh, owner) => addMesh(buckets, mesh, owner, swatches))
  return { buckets, triangles }
}
