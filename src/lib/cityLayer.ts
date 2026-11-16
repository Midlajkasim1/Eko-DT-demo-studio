import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { MercatorCoordinate } from 'maplibre-gl'
import type { CustomLayerInterface, CustomRenderMethodInput, Map as MaplibreMap } from 'maplibre-gl'
import type { LngLat, MapTheme } from '@/types'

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

export interface CityLayer extends CustomLayerInterface {
  readonly status: CityStatus
  setTheme(theme: MapTheme): void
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
const MAX_DETAIL_TILES = 24
const MAX_PARALLEL_LOADS = 4
const TILE_CACHE_LIMIT = 48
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
  uniform vec3 uSun;
  uniform vec3 uEye;
  uniform vec3 uFog;
  uniform vec2 uFogRange;
  varying vec3 vWorld;
  void main() {
    vec3 color = uColor;
    if (uLit > 0.5) {
      vec3 normal = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
      if (dot(normal, uEye - vWorld) < 0.0) normal = -normal;
      float sun = max(dot(normal, uSun), 0.0);
      float sky = 0.5 + 0.5 * normal.z;
      float grounded = mix(0.72, 1.0, clamp(vWorld.z / 80.0, 0.0, 1.0));
      color *= (0.34 + 0.30 * sky + 0.46 * sun) * grounded;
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
  const materials = new Map<string, THREE.ShaderMaterial>()
  for (const [group, color] of Object.entries(PALETTES[theme])) {
    const lit = LIT.has(group)
    materials.set(group, new THREE.ShaderMaterial({
      name: group,
      uniforms: { ...shared, uColor: { value: rgb(color) }, uLit: { value: lit ? 1 : 0 } },
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      side: THREE.DoubleSide,
      depthTest: lit,
      depthWrite: lit,
    }))
  }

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
      for (const candidate of candidates.slice(0, MAX_DETAIL_TILES)) next.add(candidate.id)

      wanted = next
      for (const candidate of candidates) {
        if (!next.has(candidate.id) || shown.has(candidate.id) || loading.has(candidate.id)) continue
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
      renderer?.dispose()
      renderer = null
      map = null
    },
  }
}
