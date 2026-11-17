// Converts a city GLB into the 3D map's web format: one light overview for the whole city plus
// detail tiles the map loads near the camera. Output lands at public/map/regions/<region>/city/.
//   node scripts/buildCityMap.mjs [region]
import fs from 'node:fs'
import path from 'node:path'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'

const ROOT = path.resolve(import.meta.dirname, '..')
const OUT_ROOT = path.join(ROOT, 'public', 'map', 'regions')

// origin: [lng, lat] the source's transverse Mercator is centred on, with +X east and -Y north
const CITIES = {
  dubai: {
    source: path.join(ROOT, 'docs', 'Models', 'Map', 'dubai2020_materials.glb'),
    origin: [55.2469, 25.08483],
  },
}

const TILE_SIZE = 2000
const OVERVIEW_MIN_HEIGHT = 60
// Taller than Burj Khalifa means a planned tower OSM already carried, such as Dubai Creek Tower
const MAX_BUILDING_HEIGHT = 850
const OVERVIEW_GROUND_ERROR = 6
const DETAIL_GROUND_ERROR = 0.25

// Paint order for the flat groups; the runtime draws them in this order without depth
const GROUPS = {
  land: [0.80, 0.78, 0.72],
  sand: [0.86, 0.80, 0.68],
  green: [0.55, 0.66, 0.42],
  airfield: [0.70, 0.70, 0.68],
  water: [0.36, 0.60, 0.72],
  path: [0.88, 0.87, 0.84],
  road: [0.95, 0.95, 0.94],
  rail: [0.55, 0.55, 0.58],
  building: [0.92, 0.92, 0.94],
}

// [source material, group, in the overview]; numbered copies are folded, unlisted ones dropped
const CATEGORIES = [
  [/^buildings_/, 'building', true],
  [/^natural_water/, 'water', true],
  [/^natural_sand/, 'sand', true],
  [/^(natural_land|natural_ground|landuse_|pavement)/, 'land', true],
  [/^(vegetation_|sports_|natural_wetland)/, 'green', true],
  [/^airport_(apron|taxiway|runway)/, 'airfield', true],
  [/^roads$/, 'road', true],
  [/^roads_(service|parkings)/, 'road', false],
  [/^(roads_track|sidewalks)/, 'path', false],
  [/^railways/, 'rail', false],
]

const DEG = Math.PI / 180
const EARTH_CIRCUMFERENCE = 2 * Math.PI * 6371008.8
const mercatorX = lng => (180 + lng) / 360
const mercatorY = lat => (180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360))) / 360
const lngFromMercatorX = x => x * 360 - 180
const latFromMercatorY = y => (360 / Math.PI) * Math.atan(Math.exp((180 - y * 360) * DEG)) - 90
const meterInMercator = lat => 1 / (EARTH_CIRCUMFERENCE * Math.cos(lat * DEG))

/* ── Transverse Mercator inverse (Snyder, WGS84, k0 = 1) ── */

const A = 6378137
const F = 1 / 298.257223563
const E2 = F * (2 - F)
const EP2 = E2 / (1 - E2)

function meridianArc(phi) {
  const e4 = E2 * E2
  const e6 = e4 * E2
  return A * ((1 - E2 / 4 - 3 * e4 / 64 - 5 * e6 / 256) * phi
    - (3 * E2 / 8 + 3 * e4 / 32 + 45 * e6 / 1024) * Math.sin(2 * phi)
    + (15 * e4 / 256 + 45 * e6 / 1024) * Math.sin(4 * phi)
    - (35 * e6 / 3072) * Math.sin(6 * phi))
}

function inverseTransverseMercator([lon0, lat0]) {
  const m0 = meridianArc(lat0 * DEG)
  const e1 = (1 - Math.sqrt(1 - E2)) / (1 + Math.sqrt(1 - E2))
  const muScale = A * (1 - E2 / 4 - 3 * E2 ** 2 / 64 - 5 * E2 ** 3 / 256)
  return (easting, northing) => {
    const mu = (m0 + northing) / muScale
    const phi1 = mu
      + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu)
      + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu)
      + (151 * e1 ** 3 / 96) * Math.sin(6 * mu)
      + (1097 * e1 ** 4 / 512) * Math.sin(8 * mu)
    const sin1 = Math.sin(phi1)
    const cos1 = Math.cos(phi1)
    const tan1 = Math.tan(phi1)
    const c1 = EP2 * cos1 * cos1
    const t1 = tan1 * tan1
    const w = 1 - E2 * sin1 * sin1
    const n1 = A / Math.sqrt(w)
    const r1 = A * (1 - E2) / (w * Math.sqrt(w))
    const d = easting / n1
    const lat = phi1 - (n1 * tan1 / r1) * (
      d ** 2 / 2
      - (5 + 3 * t1 + 10 * c1 - 4 * c1 * c1 - 9 * EP2) * d ** 4 / 24
      + (61 + 90 * t1 + 298 * c1 + 45 * t1 * t1 - 252 * EP2 - 3 * c1 * c1) * d ** 6 / 720)
    const lon = lon0 * DEG + (
      d
      - (1 + 2 * t1 + c1) * d ** 3 / 6
      + (5 - 2 * c1 + 28 * t1 - 3 * c1 * c1 + 8 * EP2 + 24 * t1 * t1) * d ** 5 / 120) / cos1
    return [lon / DEG, lat / DEG]
  }
}

/* ── GLB in ── */

function readGlb(file) {
  const buffer = fs.readFileSync(file)
  if (buffer.readUInt32LE(0) !== 0x46546c67) throw new Error(`${file} is not a GLB`)
  let json = null
  let bin = null
  for (let offset = 12; offset < buffer.length;) {
    const length = buffer.readUInt32LE(offset)
    const type = buffer.readUInt32LE(offset + 4)
    const body = buffer.subarray(offset + 8, offset + 8 + length)
    if (type === 0x4e4f534a) json = JSON.parse(body.toString('utf8'))
    else if (type === 0x004e4942) bin = body
    offset += 8 + length
  }
  if (!json || !bin) throw new Error(`${file} has no JSON or BIN chunk`)
  return { json, bin }
}

const COMPONENTS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }
const TYPED = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }

function readAccessor({ json, bin }, index) {
  const accessor = json.accessors[index]
  const view = json.bufferViews[accessor.bufferView]
  const Typed = TYPED[accessor.componentType]
  const size = COMPONENTS[accessor.type]
  const itemBytes = size * Typed.BYTES_PER_ELEMENT
  const stride = view.byteStride ?? itemBytes
  const start = bin.byteOffset + (view.byteOffset ?? 0) + (accessor.byteOffset ?? 0)
  if (stride === itemBytes) {
    return new Typed(bin.buffer.slice(start, start + accessor.count * itemBytes))
  }
  const out = new Typed(accessor.count * size)
  const bytes = new Uint8Array(out.buffer)
  for (let i = 0; i < accessor.count; i++) {
    bytes.set(new Uint8Array(bin.buffer, start + i * stride, itemBytes), i * itemBytes)
  }
  return out
}

function multiply(a, b) {
  const out = new Array(16).fill(0)
  for (let c = 0; c < 4; c++)
    for (let r = 0; r < 4; r++)
      for (let k = 0; k < 4; k++) out[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]
  return out
}

function nodeMatrix(node) {
  if (node.matrix) return node.matrix
  const [x, y, z, w] = node.rotation ?? [0, 0, 0, 1]
  const [sx, sy, sz] = node.scale ?? [1, 1, 1]
  const [tx, ty, tz] = node.translation ?? [0, 0, 0]
  return [
    (1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
    2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
    2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0,
    tx, ty, tz, 1,
  ]
}

function meshInstances(json) {
  const out = []
  const visit = (index, parent) => {
    const node = json.nodes[index]
    const world = multiply(parent, nodeMatrix(node))
    if (node.mesh !== undefined) out.push({ mesh: json.meshes[node.mesh], matrix: world })
    for (const child of node.children ?? []) visit(child, world)
  }
  const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
  for (const root of json.scenes[json.scene ?? 0].nodes) visit(root, identity)
  return out
}

/* ── Buckets ── */

class Growable {
  constructor(Typed) {
    this.Typed = Typed
    this.data = new Typed(4096)
    this.length = 0
  }
  reserve(extra) {
    if (this.length + extra <= this.data.length) return
    const next = new this.Typed(Math.max(this.length + extra, this.data.length * 2))
    next.set(this.data.subarray(0, this.length))
    this.data = next
  }
  view() { return this.data.subarray(0, this.length) }
}

const newBucket = () => ({ positions: new Growable(Float32Array), indices: new Growable(Uint32Array), vertices: 0 })

function appendTriangles(bucket, positions, indices, triangles, remap) {
  const touched = []
  bucket.indices.reserve(triangles.length * 3)
  for (const t of triangles) {
    for (let c = 0; c < 3; c++) {
      const v = indices[t * 3 + c]
      let r = remap[v]
      if (r < 0) {
        r = remap[v] = bucket.vertices++
        bucket.positions.reserve(3)
        const p = bucket.positions
        p.data[p.length++] = positions[v * 3]
        p.data[p.length++] = positions[v * 3 + 1]
        p.data[p.length++] = positions[v * 3 + 2]
        touched.push(v)
      }
      bucket.indices.data[bucket.indices.length++] = r
    }
  }
  for (const v of touched) remap[v] = -1
}

function simplify(bucket, error) {
  const positions = bucket.positions.view()
  const [indices] = MeshoptSimplifier.simplify(bucket.indices.view(), positions, 3, 0, error, ['ErrorAbsolute'])
  return { positions, indices }
}

/* ── GLB out: positions quantised to uint16 per mesh, then meshopt compressed ── */

const align4 = n => (n + 3) & ~3

function writeGlb(file, meshes) {
  const json = {
    asset: { version: '2.0', generator: 'EKO buildCityMap' },
    extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization'],
    extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'],
    scene: 0,
    scenes: [{ nodes: [] }],
    nodes: [],
    meshes: [],
    materials: [],
    accessors: [],
    bufferViews: [],
    buffers: [],
  }
  const chunks = []
  let binLength = 0
  let fallbackLength = 0
  const materialIndex = new Map()
  let triangles = 0

  const addView = (encoded, rawLength, count, stride, mode, target) => {
    const view = {
      buffer: 1,
      byteOffset: fallbackLength,
      byteLength: rawLength,
      target,
      extensions: {
        EXT_meshopt_compression: { buffer: 0, byteOffset: binLength, byteLength: encoded.length, byteStride: stride, mode, count },
      },
    }
    if (mode === 'ATTRIBUTES') view.byteStride = stride
    json.bufferViews.push(view)
    chunks.push({ offset: binLength, bytes: encoded })
    binLength = align4(binLength + encoded.length)
    fallbackLength = align4(fallbackLength + rawLength)
    return json.bufferViews.length - 1
  }

  for (const mesh of meshes) {
    const parts = mesh.primitives.filter(p => p.indices.length >= 3)
    if (!parts.length) continue

    const min = [Infinity, Infinity, Infinity]
    const max = [-Infinity, -Infinity, -Infinity]
    for (const { positions } of parts) {
      for (let i = 0; i < positions.length; i += 3) {
        for (let a = 0; a < 3; a++) {
          const value = positions[i + a]
          if (value < min[a]) min[a] = value
          if (value > max[a]) max[a] = value
        }
      }
    }
    const step = min.map((low, a) => Math.max(max[a] - low, 1e-3) / 65535)

    const primitives = []
    for (const part of parts) {
      const indices = Uint32Array.from(part.indices)
      const sourceCount = part.positions.length / 3
      const [remap, unique] = MeshoptEncoder.reorderMesh(indices, true, true)
      const vertices = new Uint16Array(unique * 4)
      const qmin = [65535, 65535, 65535]
      const qmax = [0, 0, 0]
      for (let i = 0; i < sourceCount; i++) {
        const r = remap[i]
        if (r === 0xffffffff) continue
        for (let a = 0; a < 3; a++) {
          const q = Math.min(65535, Math.max(0, Math.round((part.positions[i * 3 + a] - min[a]) / step[a])))
          vertices[r * 4 + a] = q
          if (q < qmin[a]) qmin[a] = q
          if (q > qmax[a]) qmax[a] = q
        }
      }

      const vertexView = addView(
        MeshoptEncoder.encodeGltfBuffer(new Uint8Array(vertices.buffer), unique, 8, 'ATTRIBUTES'),
        vertices.byteLength, unique, 8, 'ATTRIBUTES', 34962
      )
      json.accessors.push({
        bufferView: vertexView, componentType: 5123, count: unique, type: 'VEC3', min: qmin, max: qmax,
      })
      const positionAccessor = json.accessors.length - 1

      const packed = unique <= 65536 ? Uint16Array.from(indices) : indices
      const indexView = addView(
        MeshoptEncoder.encodeGltfBuffer(new Uint8Array(packed.buffer, 0, packed.byteLength), packed.length, packed.BYTES_PER_ELEMENT, 'TRIANGLES'),
        packed.byteLength, packed.length, packed.BYTES_PER_ELEMENT, 'TRIANGLES', 34963
      )
      json.accessors.push({
        bufferView: indexView, componentType: packed.BYTES_PER_ELEMENT === 2 ? 5123 : 5125, count: packed.length, type: 'SCALAR',
      })

      if (!materialIndex.has(part.group)) {
        materialIndex.set(part.group, json.materials.length)
        json.materials.push({
          name: part.group,
          pbrMetallicRoughness: { baseColorFactor: [...GROUPS[part.group], 1], metallicFactor: 0, roughnessFactor: 1 },
          doubleSided: true,
        })
      }
      primitives.push({
        attributes: { POSITION: positionAccessor },
        indices: json.accessors.length - 1,
        material: materialIndex.get(part.group),
        mode: 4,
      })
      triangles += packed.length / 3
    }

    json.meshes.push({ name: mesh.name, primitives })
    json.nodes.push({
      name: mesh.name, mesh: json.meshes.length - 1, translation: min, scale: step,
      ...(mesh.extras ? { extras: mesh.extras } : {}),
    })
    json.scenes[0].nodes.push(json.nodes.length - 1)
  }

  json.buffers.push({ byteLength: binLength })
  json.buffers.push({ byteLength: fallbackLength, extensions: { EXT_meshopt_compression: { fallback: true } } })

  const bin = Buffer.alloc(align4(binLength))
  for (const { offset, bytes } of chunks) bin.set(bytes, offset)
  let jsonBytes = Buffer.from(JSON.stringify(json), 'utf8')
  jsonBytes = Buffer.concat([jsonBytes, Buffer.alloc(align4(jsonBytes.length) - jsonBytes.length, 0x20)])

  const header = Buffer.alloc(12)
  header.writeUInt32LE(0x46546c67, 0)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(12 + 8 + jsonBytes.length + 8 + bin.length, 8)
  const chunkHeader = (length, type) => {
    const out = Buffer.alloc(8)
    out.writeUInt32LE(length, 0)
    out.writeUInt32LE(type, 4)
    return out
  }
  const glb = Buffer.concat([
    header,
    chunkHeader(jsonBytes.length, 0x4e4f534a), jsonBytes,
    chunkHeader(bin.length, 0x004e4942), bin,
  ])
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, glb)
  return { bytes: glb.length, triangles }
}

function bounds(positions) {
  const box = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i]
    const z = positions[i + 2]
    if (x < box[0]) box[0] = x
    if (z < box[1]) box[1] = z
    if (x > box[2]) box[2] = x
    if (z > box[3]) box[3] = z
  }
  return box
}

/* ── Build ── */

async function buildCity(region, { source, origin }) {
  if (!fs.existsSync(source)) throw new Error(`missing source model: ${source}`)
  await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])

  const outDir = path.join(OUT_ROOT, region, 'city')
  fs.rmSync(outDir, { recursive: true, force: true })

  console.log(`reading ${path.relative(ROOT, source)}`)
  const gltf = readGlb(source)
  const toLngLat = inverseTransverseMercator(origin)
  const originX = mercatorX(origin[0])
  const originY = mercatorY(origin[1])
  const originScale = meterInMercator(origin[1])

  // glTF Y-up (east, up, south) -> map frame: metres at the origin's latitude, Y up, Z south
  const project = (m, x, y, z, out, at) => {
    const east = m[0] * x + m[4] * y + m[8] * z + m[12]
    const up = m[1] * x + m[5] * y + m[9] * z + m[13]
    const south = m[2] * x + m[6] * y + m[10] * z + m[14]
    const [lng, lat] = toLngLat(east, -south)
    out[at] = (mercatorX(lng) - originX) / originScale
    out[at + 1] = up * meterInMercator(lat) / originScale
    out[at + 2] = (mercatorY(lat) - originY) / originScale
  }

  const primitives = meshInstances(gltf.json).flatMap(({ mesh, matrix }) => mesh.primitives.map(primitive => {
    const material = gltf.json.materials[primitive.material]?.name ?? ''
    const category = material.replace(/\d+_$/, '')
    return { primitive, matrix, category, rule: CATEGORIES.find(([pattern]) => pattern.test(category)) }
  }))

  // Footprints of towers taller than MAX_BUILDING_HEIGHT; every building triangle inside one goes
  const unbuilt = []
  const point = new Float64Array(3)
  for (const { primitive, matrix: m, rule } of primitives) {
    if (rule?.[1] !== 'building') continue
    const source = readAccessor(gltf, primitive.attributes.POSITION)
    for (let i = 0; i < source.length; i += 3) {
      const up = m[1] * source[i] + m[5] * source[i + 1] + m[9] * source[i + 2] + m[13]
      if (up <= MAX_BUILDING_HEIGHT) continue
      project(m, source[i], source[i + 1], source[i + 2], point, 0)
      const [x, , z] = point
      const box = unbuilt.find(b => x > b[0] - 50 && x < b[2] + 50 && z > b[1] - 50 && z < b[3] + 50)
      if (box) {
        box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], z)
        box[2] = Math.max(box[2], x); box[3] = Math.max(box[3], z)
      } else {
        unbuilt.push([x, z, x, z])
      }
    }
  }
  const isUnbuilt = (x, z) => unbuilt.some(b => x > b[0] - 5 && x < b[2] + 5 && z > b[1] - 5 && z < b[3] + 5)

  const tiles = new Map()
  const overviewGround = new Map()
  const overviewBuildings = new Map()
  const dropped = new Map()
  let maxHeight = 0

  const tileBucket = (key, group) => {
    if (!tiles.has(key)) tiles.set(key, new Map())
    const groups = tiles.get(key)
    if (!groups.has(group)) groups.set(group, newBucket())
    return groups.get(group)
  }
  const bucketIn = (map, key) => {
    if (!map.has(key)) map.set(key, newBucket())
    return map.get(key)
  }

  for (const { primitive, matrix: m, category, rule } of primitives) {
    const source = readAccessor(gltf, primitive.attributes.POSITION)
    const vertexCount = source.length / 3
    const indices = primitive.indices !== undefined
      ? Uint32Array.from(readAccessor(gltf, primitive.indices))
      : Uint32Array.from({ length: vertexCount }, (_, i) => i)
    const triangleCount = indices.length / 3
    if (!rule) {
      dropped.set(category, (dropped.get(category) ?? 0) + triangleCount)
      continue
    }
    const [, group, inOverview] = rule
    const isBuilding = group === 'building'

    const positions = new Float32Array(vertexCount * 3)
    for (let i = 0; i < vertexCount; i++) {
      project(m, source[i * 3], source[i * 3 + 1], source[i * 3 + 2], positions, i * 3)
    }

    const byTile = new Map()
    for (let t = 0; t < triangleCount; t++) {
      const a = indices[t * 3] * 3
      const b = indices[t * 3 + 1] * 3
      const c = indices[t * 3 + 2] * 3
      const cx = (positions[a] + positions[b] + positions[c]) / 3
      const cz = (positions[a + 2] + positions[b + 2] + positions[c + 2]) / 3
      if (isBuilding) {
        if (unbuilt.length && isUnbuilt(cx, cz)) continue
        maxHeight = Math.max(maxHeight, positions[a + 1], positions[b + 1], positions[c + 1])
      }
      const key = `${Math.floor(cx / TILE_SIZE)}_${Math.floor(cz / TILE_SIZE)}`
      if (!byTile.has(key)) byTile.set(key, [])
      byTile.get(key).push(t)
    }

    const remap = new Int32Array(vertexCount).fill(-1)
    for (const [key, triangles] of byTile) {
      appendTriangles(tileBucket(key, group), positions, indices, triangles, remap)
      if (isBuilding && inOverview) {
        const tall = triangles.filter(t => Math.max(
          positions[indices[t * 3] * 3 + 1],
          positions[indices[t * 3 + 1] * 3 + 1],
          positions[indices[t * 3 + 2] * 3 + 1],
        ) >= OVERVIEW_MIN_HEIGHT)
        if (tall.length) appendTriangles(bucketIn(overviewBuildings, key), positions, indices, tall, remap)
      }
    }
    if (!isBuilding && inOverview) {
      const all = Array.from({ length: triangleCount }, (_, t) => t)
      appendTriangles(bucketIn(overviewGround, group), positions, indices, all, remap)
    }
  }
  gltf.bin = null

  console.log(`removed ${unbuilt.length} tower(s) above ${MAX_BUILDING_HEIGHT} m; tallest kept ${maxHeight.toFixed(0)} m`)
  if (dropped.size) console.log('dropped:', Object.fromEntries(dropped))

  const ordered = Object.keys(GROUPS)
  const index = {
    version: 1,
    origin,
    tileSize: TILE_SIZE,
    groups: ordered,
    bounds: null,
    maxHeight: Math.ceil(maxHeight),
    overview: null,
    tiles: [],
  }
  const extent = [Infinity, Infinity, -Infinity, -Infinity]
  let detailBytes = 0
  let detailTriangles = 0

  for (const [key, groups] of [...tiles].sort(([a], [b]) => a.localeCompare(b))) {
    const primitives = ordered.filter(g => groups.has(g)).map(group => {
      const bucket = groups.get(group)
      if (group === 'building' || group === 'rail') {
        return { group, positions: bucket.positions.view(), indices: bucket.indices.view() }
      }
      return { group, ...simplify(bucket, DETAIL_GROUND_ERROR) }
    })
    const box = [Infinity, Infinity, -Infinity, -Infinity]
    for (const { positions } of primitives) {
      const b = bounds(positions)
      box[0] = Math.min(box[0], b[0]); box[1] = Math.min(box[1], b[1])
      box[2] = Math.max(box[2], b[2]); box[3] = Math.max(box[3], b[3])
    }
    for (let i = 0; i < 4; i++) extent[i] = i < 2 ? Math.min(extent[i], box[i]) : Math.max(extent[i], box[i])

    const file = `tiles/${key}.glb`
    const { bytes, triangles } = writeGlb(path.join(outDir, file), [{ name: key, primitives }])
    groups.clear()
    detailBytes += bytes
    detailTriangles += triangles
    index.tiles.push({ id: key, file, box: box.map(v => Math.round(v)), triangles, bytes })
  }

  const overviewMeshes = [{
    name: 'ground',
    primitives: ordered.filter(g => overviewGround.has(g)).map(group => ({
      group, ...simplify(overviewGround.get(group), OVERVIEW_GROUND_ERROR),
    })),
  }]
  for (const [key, bucket] of [...overviewBuildings].sort(([a], [b]) => a.localeCompare(b))) {
    overviewMeshes.push({
      name: `buildings ${key}`,
      extras: { tile: key },
      primitives: [{ group: 'building', positions: bucket.positions.view(), indices: bucket.indices.view() }],
    })
  }
  const overview = writeGlb(path.join(outDir, 'overview.glb'), overviewMeshes)
  index.overview = { file: 'overview.glb', triangles: overview.triangles, bytes: overview.bytes }

  const toLngLatMap = (x, z) => [
    lngFromMercatorX(originX + x * originScale),
    latFromMercatorY(originY + z * originScale),
  ]
  const [west, north] = toLngLatMap(extent[0], extent[1])
  const [east, south] = toLngLatMap(extent[2], extent[3])
  index.bounds = [[+west.toFixed(5), +south.toFixed(5)], [+east.toFixed(5), +north.toFixed(5)]]

  fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(index, null, 1))

  const mb = n => (n / 1048576).toFixed(1)
  console.log(`overview: ${overview.triangles.toLocaleString()} triangles, ${mb(overview.bytes)} MB`)
  console.log(`detail: ${index.tiles.length} tiles, ${detailTriangles.toLocaleString()} triangles, ${mb(detailBytes)} MB`)
  console.log(`bounds: ${JSON.stringify(index.bounds)}`)
}

const requested = process.argv[2]
const regions = requested ? [requested] : Object.keys(CITIES)
for (const region of regions) {
  if (!CITIES[region]) throw new Error(`unknown region "${region}". Known: ${Object.keys(CITIES).join(', ')}`)
  await buildCity(region, CITIES[region])
}
