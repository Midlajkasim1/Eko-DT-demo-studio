import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { MercatorCoordinate } from 'maplibre-gl'
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MaplibreMap } from 'maplibre-gl'
import type { Metres, ViewRay } from '@/lib/buildingDrag'
import { groundShadow } from '@/lib/facadeGeometry.mjs'
import { facadePin, type FacadePin } from '@/lib/facadePins'
import type { LngLat, MapFacade, MapTheme } from '@/types'

/** Written by scripts/buildCityMap.mjs. Positions are metres at the origin's latitude, Y up, Z south. */
export interface CityIndex {
  version: 1
  origin: LngLat
  tileSize: number
  groups: string[]
  bounds: [LngLat, LngLat]
  maxHeight: number
  overview: { file: string; triangles: number; bytes: number }
  tiles: { id: string; file: string; box: [number, number, number, number]; triangles: number; bytes: number }[]
}

export type CityStatus = 'loading' | 'ready' | 'error'

/** One building as the last frame drew it. Points are metres from its pin, pixels are from the map's corner. */
export interface BuildingView {
  /** Null behind the viewer */
  project(point: Metres): [x: number, y: number] | null
  ray(x: number, y: number): ViewRay
  /** The point of the building under a pixel */
  grab(x: number, y: number): Metres | null
  /** The pixel over the middle of the roof; null behind the viewer */
  roof(): [x: number, y: number] | null
  /** Until the next setFacades */
  move(facade: MapFacade): void
}

export interface CityLayer extends CustomLayerInterface {
  readonly status: CityStatus
  setTheme(theme: MapTheme): void
  setFacades(pins: FacadePin[], resolve: (hash: string) => Promise<string | null>): void
  pick(x: number, y: number, width: number, height: number): string | null
  /** Null while the building is not shown */
  building(id: string, width: number, height: number): BuildingView | null
  dispose(): void
}

export const CITY_LAYER_ID = 'city-3d'

/** Flat groups in paint order; they are drawn without depth, so this order is what shows */
const GROUND_ORDER = ['land', 'sand', 'green', 'airfield', 'water', 'path', 'road']
const LIT = new Set(['building', 'rail'])

const PALETTES: Record<MapTheme, Record<string, string>> = {
  dark: {
    land: '#19233a',
    sand: '#1f2538',
    green: '#16302f',
    airfield: '#212b40',
    water: '#0b1729',
    path: '#212c42',
    road: '#2e3b57',
    rail: '#3f4b69',
    building: '#c4cee0',
  },
  light: {
    land: '#d9d3bf',
    sand: '#e7d8b7',
    green: '#a8bc8b',
    airfield: '#cbc7bd',
    water: '#96c6d8',
    path: '#e9e4da',
    road: '#f5f1e6',
    rail: '#6e777c',
    building: '#e6e9eb',
  },
}

export const cityBackground = (theme: MapTheme) => PALETTES[theme].water

const DETAIL_MIN_ZOOM = 13
const MAX_PARALLEL_LOADS = 6
const TILE_CACHE_LIMIT = 160
const FOG_MIN_DISTANCE = 3500

const VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorld;
  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * world;
  }
`

const FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uLit;
  uniform float uClipOn;
  uniform int uClipCount;
  uniform vec4 uClipC[8];
  uniform vec4 uClipH[8];
  uniform vec3 uSun;
  uniform vec3 uEye;
  uniform vec3 uFog;
  uniform vec2 uFogRange;
  varying vec3 vWorld;
  void main() {
    if (uClipOn > 0.5) {
      for (int i = 0; i < 8; i++) {
        if (i >= uClipCount) break;
        vec2 d = vWorld.xy - uClipC[i].xy;
        vec2 local = vec2(uClipC[i].z * d.x - uClipC[i].w * d.y, uClipC[i].w * d.x + uClipC[i].z * d.y);
        if (abs(local.x) < uClipH[i].x && abs(local.y) < uClipH[i].y) discard;
      }
    }
    vec3 color = uColor;
    if (uLit > 0.5) {
      vec3 normal = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
      if (dot(normal, uEye - vWorld) < 0.0) normal = -normal;
      float sun = max(dot(normal, uSun), 0.0);
      float sky = 0.5 + 0.5 * normal.z;
      float grounded = mix(0.62, 1.0, clamp(vWorld.z / 40.0, 0.0, 1.0));
      color *= (0.28 + 0.36 * sky + 0.52 * sun) * grounded;
    }
    float fog = smoothstep(uFogRange.x, uFogRange.y, distance(uEye.xy, vWorld.xy));
    gl_FragColor = vec4(mix(color, uFog, fog), 1.0);
  }
`

const FACADE_VERTEX = /* glsl */ `
  varying vec3 vColor;
  varying vec3 vWorld;
  void main() {
    vColor = color.rgb;
    vec4 world = modelMatrix * vec4(position, 1.0);
    vWorld = world.xyz;
    gl_Position = projectionMatrix * world;
  }
`

const FACADE_FRAGMENT = /* glsl */ `
  uniform vec3 uEye;
  uniform vec3 uFog;
  uniform vec2 uFogRange;
  uniform vec3 uSun;
  uniform float uShade;
  varying vec3 vColor;
  varying vec3 vWorld;
  void main() {
    vec3 color = vColor;
    if (uShade > 0.5) {
      vec3 normal = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
      if (dot(normal, uEye - vWorld) < 0.0) normal = -normal;
      color *= 0.6 + 0.1 * (1.0 + normal.z) + 0.28 * max(dot(normal, uSun), 0.0);
    }
    float fog = smoothstep(uFogRange.x, uFogRange.y, distance(uEye.xy, vWorld.xy));
    gl_FragColor = vec4(mix(color, uFog, fog), 1.0);
  }
`

const rgb = (hex: string) => {
  const value = parseInt(hex.slice(1), 16)
  return new THREE.Vector3(((value >> 16) & 255) / 255, ((value >> 8) & 255) / 255, (value & 255) / 255)
}

const indexCache = new Map<string, Promise<CityIndex>>()

function loadIndex(url: string): Promise<CityIndex> {
  let pending = indexCache.get(url)
  if (!pending) {
    pending = fetch(url).then(response => {
      if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
      return response.json() as Promise<CityIndex>
    })
    pending.catch(() => indexCache.delete(url))
    indexCache.set(url, pending)
  }
  return pending
}

interface SourceMesh {
  geometry: THREE.BufferGeometry
  matrix: THREE.Matrix4
  group: string
  /** the detail tile an overview building chunk stands in for */
  tile?: string
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)

async function loadMeshes(url: string): Promise<SourceMesh[]> {
  const gltf = await loader.loadAsync(url)
  gltf.scene.updateMatrixWorld(true)
  const out: SourceMesh[] = []
  gltf.scene.traverse(object => {
    const mesh = object as THREE.Mesh
    if (!mesh.isMesh) return
    const material = mesh.material as THREE.Material
    const tile = (mesh.userData.tile ?? mesh.parent?.userData.tile) as string | undefined
    out.push({ geometry: mesh.geometry, matrix: mesh.matrixWorld.clone(), group: material.name, tile })
    material.dispose()
  })
  return out
}

/** Draws a city built by scripts/buildCityMap.mjs into MapLibre's own context. The whole city is
 *  one light overview; detail tiles replace it near the camera and are dropped behind it. */
export function createCityLayer(
  indexUrl: string,
  onStatus: (status: CityStatus) => void,
  theme: MapTheme = 'dark'
): CityLayer {
  const url = new URL(indexUrl, document.baseURI).href
  let map: MaplibreMap | null = null
  let renderer: THREE.WebGLRenderer | null = null
  let index: CityIndex | null = null
  let status: CityStatus = 'loading'
  let started = false
  let disposed = false

  const scene = new THREE.Scene()
  const camera = new THREE.Camera()
  const anchor = new THREE.Matrix4()

  // glTF Y-up (east, up, south) to the map's (east, south, up)
  const root = new THREE.Group()
  root.matrixAutoUpdate = false
  root.matrix.set(1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 1)
  root.matrixWorldNeedsUpdate = true
  scene.add(root)

  const shared = {
    uSun: { value: new THREE.Vector3(0.42, 0.55, 0.72).normalize() },
    uEye: { value: new THREE.Vector3() },
    uFog: { value: rgb(cityBackground(theme)) },
    uFogRange: { value: new THREE.Vector2(1e9, 2e9) },
  }
  const clipCount = { value: 0 }
  const clipC = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }
  const clipH = { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }
  const materials = new Map<string, THREE.ShaderMaterial>()
  for (const [group, color] of Object.entries(PALETTES[theme])) {
    const lit = LIT.has(group)
    materials.set(group, new THREE.ShaderMaterial({
      name: group,
      uniforms: {
        ...shared,
        uColor: { value: rgb(color) },
        uLit: { value: lit ? 1 : 0 },
        uClipOn: { value: group === 'building' ? 1 : 0 },
        uClipCount: clipCount,
        uClipC: clipC,
        uClipH: clipH,
      },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      side: THREE.DoubleSide,
      depthTest: lit,
      depthWrite: lit,
    }))
  }

  const facadeMaterials = [0, 1].map(shade => new THREE.ShaderMaterial({
    uniforms: { ...shared, uShade: { value: shade } },
    vertexShader: FACADE_VERTEX,
    fragmentShader: FACADE_FRAGMENT,
    vertexColors: true,
    side: THREE.DoubleSide,
  }))
  const shadowMaterial = (mask: THREE.Texture) => new THREE.ShaderMaterial({
    uniforms: { uMask: { value: mask } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMask;
      varying vec2 vUv;
      void main() { gl_FragColor = vec4(0.078, 0.086, 0.102, 0.42 * texture2D(uMask, vUv).r); }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  })

  const overviewChunks = new Map<string, THREE.Object3D>()
  const shown = new Map<string, THREE.Object3D>()
  const cache = new Map<string, Promise<SourceMesh[]>>()
  const loading = new Set<string>()
  const failed = new Set<string>()
  let wanted = new Set<string>()
  let overviewSources: SourceMesh[] = []

  const setStatus = (next: CityStatus) => {
    if (next === status) return
    status = next
    onStatus(next)
  }

  function instantiate(source: SourceMesh, detail: boolean) {
    const material = materials.get(source.group)
    if (!material) return null
    const mesh = new THREE.Mesh(source.geometry, material)
    mesh.matrixAutoUpdate = false
    mesh.matrix.copy(source.matrix)
    mesh.userData.group = source.group
    const ground = GROUND_ORDER.indexOf(source.group)
    mesh.renderOrder = ground < 0 ? 40 : ground + (detail ? 20 : 0)
    return mesh
  }

  const disposeSources = (sources: SourceMesh[]) => { for (const s of sources) s.geometry.dispose() }

  function trimCache() {
    for (const id of cache.keys()) {
      if (cache.size <= TILE_CACHE_LIMIT) return
      if (shown.has(id) || wanted.has(id) || loading.has(id)) continue
      const pending = cache.get(id)!
      cache.delete(id)
      pending.then(disposeSources, () => {})
    }
  }

  function tileSources(id: string, file: string) {
    let pending = cache.get(id)
    if (pending) {
      cache.delete(id)
    } else {
      pending = loadMeshes(new URL(file, url).href)
    }
    cache.set(id, pending)
    return pending
  }

  function load(id: string, file: string) {
    loading.add(id)
    tileSources(id, file)
      .then(sources => {
        loading.delete(id)
        if (disposed || !wanted.has(id) || shown.has(id)) return
        const group = new THREE.Group()
        for (const source of sources) {
          const mesh = instantiate(source, true)
          if (mesh) group.add(mesh)
        }
        root.add(group)
        shown.set(id, group)
        const chunk = overviewChunks.get(id)
        if (chunk) chunk.visible = false
      })
      .catch(error => {
        loading.delete(id)
        cache.delete(id)
        failed.add(id)
        console.warn(`[city] tile ${id} failed`, error)
      })
      .finally(() => {
        trimCache()
        map?.triggerRepaint()
      })
  }

  const frustum = new THREE.Frustum()
  const box = new THREE.Box3()
  const origin = { x: 0, y: 0, scale: 1 }

  function updateDetail(projection: THREE.Matrix4) {
    if (!index || !map) return
    const next = new Set<string>()
    const zoom = map.getZoom()

    if (zoom >= DETAIL_MIN_ZOOM) {
      const center = MercatorCoordinate.fromLngLat(map.getCenter())
      const cx = (center.x - origin.x) / origin.scale
      const cy = (center.y - origin.y) / origin.scale
      const canvas = map.getCanvas()
      const metresPerPixel = 78271.517 * Math.cos(map.getCenter().lat * Math.PI / 180) / 2 ** zoom
      const reach = Math.hypot(canvas.clientWidth, canvas.clientHeight) / 2 * metresPerPixel
      const radius = Math.min(reach * (1 + 3 * Math.sin(map.getPitch() * Math.PI / 180)), shared.uFogRange.value.y)
      frustum.setFromProjectionMatrix(projection)

      const candidates: { id: string; file: string; distance: number }[] = []
      for (const tile of index.tiles) {
        if (failed.has(tile.id)) continue
        const [minX, minY, maxX, maxY] = tile.box
        const distance = Math.hypot(Math.max(minX - cx, 0, cx - maxX), Math.max(minY - cy, 0, cy - maxY))
        if (distance > radius) continue
        box.min.set(minX, minY, 0)
        box.max.set(maxX, maxY, index.maxHeight)
        if (!frustum.intersectsBox(box)) continue
        candidates.push({ id: tile.id, file: tile.file, distance })
      }
      candidates.sort((a, b) => a.distance - b.distance)
      for (const candidate of candidates) next.add(candidate.id)

      wanted = next
      for (const candidate of candidates) {
        if (shown.has(candidate.id) || loading.has(candidate.id)) continue
        if (loading.size >= MAX_PARALLEL_LOADS) break
        load(candidate.id, candidate.file)
      }
    } else {
      wanted = next
    }

    for (const [id, object] of shown) {
      if (next.has(id)) continue
      root.remove(object)
      shown.delete(id)
      const chunk = overviewChunks.get(id)
      if (chunk) chunk.visible = true
    }
  }

  async function start() {
    try {
      index = await loadIndex(url)
      const anchorPoint = MercatorCoordinate.fromLngLat(index.origin)
      origin.x = anchorPoint.x
      origin.y = anchorPoint.y
      origin.scale = anchorPoint.meterInMercatorCoordinateUnits()
      anchor.makeTranslation(origin.x, origin.y, 0)
        .scale(new THREE.Vector3(origin.scale, origin.scale, origin.scale))

      overviewSources = await loadMeshes(new URL(index.overview.file, url).href)
      if (disposed) {
        disposeSources(overviewSources)
        return
      }
      for (const source of overviewSources) {
        const mesh = instantiate(source, false)
        if (!mesh) continue
        root.add(mesh)
        if (source.tile) overviewChunks.set(source.tile, mesh)
      }
      setStatus('ready')
      map?.triggerRepaint()
    } catch (error) {
      console.error('[city] failed to load', error)
      setStatus('error')
    }
  }

  const SHOW_ZOOM = 15
  const SHOW_REACH = 900
  const CLIP_PAD = 2
  const shellRoot = new THREE.Group()
  root.add(shellRoot)

  interface ShellPart {
    positions: Float32Array
    indices: ArrayLike<number>
  }

  interface ShellRecord {
    pin: FacadePin
    hash: string
    group: THREE.Group | null
    parts: ShellPart[]
    hx: number
    hz: number
    /** The middle of the top of the model, before it is moved */
    roof: THREE.Vector3
    ground: number
    groundAt: string
    shadow: THREE.Mesh | null
    shadowAt: string
  }

  const shells = new Map<string, ShellRecord>()
  const shellCache = new Map<string, Promise<{ template: THREE.Group; parts: ShellPart[]; hx: number; hz: number; roof: THREE.Vector3 }>>()
  const sunLocal = new THREE.Vector3()
  const shellQuatInverse = new THREE.Quaternion()
  const raycaster = new THREE.Raycaster()
  const rayOrigin = new THREE.Vector3()
  const rayDir = new THREE.Vector3()
  const shellPos = new THREE.Vector3()
  const roofPoint = new THREE.Vector3()
  const shellScale = new THREE.Vector3()
  const shellEuler = new THREE.Euler(0, 0, 0, 'XYZ')
  const shellQuat = new THREE.Quaternion()
  const ndc = new THREE.Vector4()

  function metresFrom(originLngLat: LngLat, position: LngLat) {
    const originPoint = MercatorCoordinate.fromLngLat(originLngLat)
    const point = MercatorCoordinate.fromLngLat(position)
    const metres = originPoint.meterInMercatorCoordinateUnits()
    return {
      east: (point.x - originPoint.x) / metres,
      south: (point.y - originPoint.y) / metres,
    }
  }

  function loadShell(url: string) {
    let pending = shellCache.get(url)
    if (!pending) {
      pending = loader.loadAsync(url).then(gltf => {
        const template = new THREE.Group()
        const parts: ShellPart[] = []
        gltf.scene.updateMatrixWorld(true)
        gltf.scene.traverse(object => {
          const mesh = object as THREE.Mesh
          if (!mesh.isMesh) return
          const material = mesh.material
          const name = (Array.isArray(material) ? material[0] : material).name
          if (Array.isArray(material)) material.forEach(item => item.dispose())
          else material.dispose()
          // A baked shadow in older shells ignores the city's sun
          if (name === 'shadow') {
            mesh.geometry.dispose()
            return
          }
          const view = new THREE.Mesh(mesh.geometry, facadeMaterials[gltf.scene.userData.shade ? 1 : 0])
          view.matrixAutoUpdate = false
          view.matrix.copy(mesh.matrixWorld)
          view.renderOrder = 60
          view.userData.facade = true
          template.add(view)
          const position = mesh.geometry.getAttribute('position')
          const positions = new Float32Array(position.count * 3)
          const point = new THREE.Vector3()
          for (let i = 0; i < position.count; i++) {
            point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).toArray(positions, i * 3)
          }
          const index = mesh.geometry.getIndex()
          parts.push({ positions, indices: index ? index.array : Array.from({ length: position.count }, (_, i) => i) })
        })
        const hx = Number(gltf.scene.userData.hx) || 0
        const hz = Number(gltf.scene.userData.hz) || 0
        const box = new THREE.Box3().setFromObject(template)
        const roof = box.getCenter(new THREE.Vector3()).setY(box.max.y)
        return { template, parts, hx, hz, roof }
      })
      shellCache.set(url, pending)
    }
    return pending
  }

  function sampleGround(east: number, south: number) {
    root.updateMatrixWorld(true)
    raycaster.set(rayOrigin.set(east, south, 4000), rayDir.set(0, 0, -1))
    raycaster.far = 8000
    const ground = root.children
      .flatMap(child => (child instanceof THREE.Mesh ? [child] : child === shellRoot ? [] : child.children))
      .filter(mesh => GROUND_ORDER.includes(mesh.userData.group))
    return raycaster.intersectObjects(ground, false)[0]?.point.z ?? 0
  }

  /** Changes when the ground under a point is drawn by other tiles, so it is sampled again */
  const tilesAt = (east: number, south: number) => index!.tiles
    .filter(({ id, box: [minX, minY, maxX, maxY] }) => shown.has(id) && east >= minX && east <= maxX && south >= minY && south <= maxY)
    .map(tile => tile.id).join()

  function placeShells() {
    if (!index || !map) return
    const { origin: from } = index
    const zoom = map.getZoom()
    let clips = 0
    const nearest = [...shells.values()].map(rec => {
      const { east, south } = metresFrom(from, rec.pin.position)
      return { rec, east, south, distance: Math.hypot(shared.uEye.value.x - east, shared.uEye.value.y - south) }
    }).sort((a, b) => a.distance - b.distance)
    for (const { rec, east, south, distance } of nearest) {
      const { group, pin: { showFrom } } = rec
      if (!group) continue
      group.visible = showFrom === undefined ? zoom >= SHOW_ZOOM && distance < SHOW_REACH : zoom >= showFrom
      if (!group.visible) continue
      const groundKey = `${east.toFixed(1)},${south.toFixed(1)},${tilesAt(east, south)}`
      if (rec.groundAt !== groundKey) {
        rec.ground = sampleGround(east, south)
        rec.groundAt = groundKey
      }
      const [ox, oy, oz] = rec.pin.offset
      const [rx, ry, rz] = rec.pin.rotation
      const [sx, sy, sz] = rec.pin.scale
      shellEuler.set(rx, ry, rz)
      group.matrix.compose(
        shellPos.set(east + ox, rec.ground + oy, south + oz),
        shellQuat.setFromEuler(shellEuler),
        shellScale.set(sx || 1, sy || 1, sz || 1),
      )
      group.matrixWorldNeedsUpdate = true
      placeShadow(rec)
      if (clips >= 8) continue
      const e = group.matrix.elements
      const len = Math.hypot(e[0], e[2]) || 1
      clipC.value[clips].set(east + ox, south + oz, e[0] / len, -e[2] / len)
      clipH.value[clips].set(Math.abs(rec.hx * (sx || 1)) + CLIP_PAD, Math.abs(rec.hz * (sz || 1)) + CLIP_PAD, 0, 0)
      clips++
    }
    clipCount.value = clips
  }

  /** Rebuilt when the heading changes so the shadow keeps falling away from the city's sun */
  function placeShadow(rec: ShellRecord) {
    const group = rec.group
    if (!group) return
    const key = shellQuat.toArray().map(n => n.toFixed(4)).join(',')
    if (rec.shadowAt === key) return
    rec.shadowAt = key
    const sun = shared.uSun.value
    shellQuatInverse.copy(shellQuat).invert()
    sunLocal.set(sun.x, sun.z, sun.y).applyQuaternion(shellQuatInverse)
    const built = groundShadow(rec.parts, sunLocal.toArray())
    if (rec.shadow) group.remove(rec.shadow)
    disposeShadow(rec)
    if (!built) return
    const mask = new THREE.DataTexture(built.alpha, built.width, built.height, THREE.RedFormat, THREE.UnsignedByteType)
    mask.minFilter = THREE.LinearFilter
    mask.magFilter = THREE.LinearFilter
    mask.generateMipmaps = false
    mask.unpackAlignment = 1
    mask.needsUpdate = true
    const x0 = built.minX
    const z0 = built.minZ
    const x1 = x0 + built.width * built.step
    const z1 = z0 + built.height * built.step
    const y = 0.04
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([x0, y, z0, x1, y, z0, x1, y, z1, x0, y, z1], 3))
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2))
    geometry.setIndex([0, 2, 1, 0, 3, 2])
    const shadow = new THREE.Mesh(geometry, shadowMaterial(mask))
    shadow.renderOrder = 30
    shadow.userData.facade = true
    group.add(shadow)
    rec.shadow = shadow
  }

  function disposeShadow(rec: ShellRecord) {
    const shadow = rec.shadow
    if (!shadow) return
    const material = shadow.material as THREE.ShaderMaterial
    ;(material.uniforms.uMask.value as THREE.Texture).dispose()
    material.dispose()
    shadow.geometry.dispose()
    rec.shadow = null
  }

  function dropShell(rec: ShellRecord) {
    if (rec.group) shellRoot.remove(rec.group)
    disposeShadow(rec)
  }

  function setFacades(pins: FacadePin[], resolve: (hash: string) => Promise<string | null>) {
    const seen = new Set<string>()
    for (const pin of pins) {
      seen.add(pin.id)
      let rec = shells.get(pin.id)
      if (!rec || rec.hash !== pin.hash) {
        if (rec) dropShell(rec)
        rec = { pin, hash: pin.hash, group: null, parts: [], hx: 0, hz: 0, roof: new THREE.Vector3(), ground: 0, groundAt: '', shadow: null, shadowAt: '' }
        shells.set(pin.id, rec)
        const record = rec
        const forget = () => { if (shells.get(pin.id) === record) shells.delete(pin.id) }
        void resolve(pin.hash).then(url => {
          if (!url || shells.get(pin.id) !== record) return null
          return loadShell(url)
        }).then(loaded => {
          if (!loaded) return forget()
          if (shells.get(pin.id) !== record) return
          const group = loaded.template.clone()
          group.matrixAutoUpdate = false
          group.userData.locationId = pin.id
          record.group = group
          record.parts = loaded.parts
          record.hx = loaded.hx
          record.hz = loaded.hz
          record.roof = loaded.roof
          shellRoot.add(group)
          map?.triggerRepaint()
        }).catch(error => {
          forget()
          console.warn('[city] shell failed', error)
        })
      }
      rec.pin = pin
    }
    for (const [id, rec] of shells) {
      if (seen.has(id)) continue
      dropShell(rec)
      shells.delete(id)
    }
    map?.triggerRepaint()
  }

  function aim(x: number, y: number, width: number, height: number) {
    ndc.set((x / width) * 2 - 1, -(y / height) * 2 + 1, 0.5, 1).applyMatrix4(camera.projectionMatrixInverse)
    if (ndc.w) ndc.multiplyScalar(1 / ndc.w)
    const eye = shared.uEye.value
    raycaster.set(eye, rayDir.set(ndc.x - eye.x, ndc.y - eye.y, ndc.z - eye.z).normalize())
    raycaster.far = Infinity
  }

  function building(id: string, width: number, height: number): BuildingView | null {
    const rec = shells.get(id)
    if (!index || !width || !height || !rec?.group?.visible) return null
    const { group } = rec
    const { east, south } = metresFrom(index.origin, rec.pin.position)
    const fromPin = ({ x, y, z }: THREE.Vector3): Metres => [x - east, z - rec.ground, y - south]
    const pixel = (e: number, s: number, up: number): [number, number] | null => {
      ndc.set(e, s, up, 1).applyMatrix4(camera.projectionMatrix)
      return ndc.w > 0 ? [((ndc.x / ndc.w + 1) / 2) * width, ((1 - ndc.y / ndc.w) / 2) * height] : null
    }
    return {
      project: ([e, up, s]) => pixel(east + e, south + s, rec.ground + up),
      roof() {
        const { x, y, z } = roofPoint.copy(rec.roof).applyMatrix4(group.matrix)
        return pixel(x, z, y)
      },
      ray(x, y) {
        aim(x, y, width, height)
        const { origin, direction } = raycaster.ray
        return { from: fromPin(origin), along: [direction.x, direction.z, direction.y] }
      },
      grab(x, y) {
        aim(x, y, width, height)
        shellRoot.updateMatrixWorld(true)
        const [hit] = raycaster.intersectObject(group, true).filter(({ object }) => object !== rec.shadow)
        return hit ? fromPin(hit.point) : null
      },
      move(facade) {
        rec.pin = facadePin(id, rec.pin.position, facade, rec.pin.showFrom)
        map?.triggerRepaint()
      },
    }
  }

  function pick(x: number, y: number, width: number, height: number) {
    if (!width || !height || !shells.size) return null
    aim(x, y, width, height)
    shellRoot.updateMatrixWorld(true)
    for (const hit of raycaster.intersectObjects(shellRoot.children.filter(shell => shell.visible), true)) {
      let node: THREE.Object3D | null = hit.object
      while (node) {
        const id = node.userData.locationId as string | undefined
        if (id) return id
        node = node.parent
      }
    }
    return null
  }

  const projection = new THREE.Matrix4()

  return {
    id: CITY_LAYER_ID,
    type: 'custom',
    renderingMode: '3d',

    get status() { return status },

    setTheme(next: MapTheme) {
      for (const [group, color] of Object.entries(PALETTES[next])) {
        materials.get(group)?.uniforms.uColor.value.copy(rgb(color))
      }
      shared.uFog.value.copy(rgb(cityBackground(next)))
      map?.triggerRepaint()
    },

    setFacades,
    pick,
    building,

    onAdd(next: MaplibreMap, gl: WebGL2RenderingContext) {
      map = next
      if (!renderer) {
        renderer = new THREE.WebGLRenderer({ canvas: next.getCanvas(), context: gl })
        renderer.autoClear = false
      }
      if (!started) {
        started = true
        void start()
      }
    },

    render(gl: WebGL2RenderingContext, args: CustomRenderMethodInput) {
      if (!renderer || !index || status !== 'ready') return

      projection.fromArray(args.defaultProjectionData.mainMatrix as unknown as number[]).multiply(anchor)
      camera.projectionMatrix.copy(projection)
      camera.projectionMatrixInverse.copy(projection).invert()

      // The eye is where the projection divides by zero: the inverse's third column
      const e = camera.projectionMatrixInverse.elements
      shared.uEye.value.set(e[8] / e[11], e[9] / e[11], e[10] / e[11])
      const fogNear = Math.max(FOG_MIN_DISTANCE, shared.uEye.value.z * 4)
      shared.uFogRange.value.set(fogNear, fogNear * 2.6)

      updateDetail(projection)
      placeShells()

      renderer.resetState()
      renderer.setViewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
      renderer.render(scene, camera)
    },

    dispose() {
      disposed = true
      for (const pending of cache.values()) pending.then(disposeSources, () => {})
      cache.clear()
      disposeSources(overviewSources)
      for (const material of materials.values()) material.dispose()
      for (const material of facadeMaterials) material.dispose()
      for (const rec of shells.values()) dropShell(rec)
      shells.clear()
      renderer?.dispose()
      renderer = null
      map = null
    },
  }
}
