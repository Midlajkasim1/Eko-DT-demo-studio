import { MeshoptSimplifier } from 'meshoptimizer/simplifier'

/** IFC type id → shell role. MEP, spaces, and furniture are absent on purpose. */
const ROLE_OF = new Map([
  [2391406946, 'wall'],
  [3512223829, 'wall'],
  [3304561284, 'glass'],
  [3495092785, 'glass'],
  [3171933400, 'glass'],
  [1156407060, 'glass'],
  [2016517767, 'roof'],
  [1529196076, 'roof'],
  [1973544240, 'roof'],
  [1073191201, 'frame'],
  [1911478936, 'frame'],
  [843113511, 'frame'],
  [905975707, 'frame'],
  [753842376, 'frame'],
  [2906023776, 'frame'],
  [2262370178, 'frame'],
  [395920057, 'frame'],
  [3242481149, 'frame'],
])

export const SHELL_TYPES = [...ROLE_OF.keys()]

export const roleOf = typeId => ROLE_OF.get(typeId) ?? null

const ROLES = ['wall', 'glass', 'roof', 'frame']
const BODY = ['wall', 'glass', 'frame']
const COLOR = {
  wall: [198, 196, 190],
  glass: [146, 186, 206],
  roof: [154, 148, 140],
  frame: [118, 124, 130],
  shadow: [20, 22, 26],
}

const SUN = normalize([0.42, 0.72, 0.55])
const SITE_PAD = 4
const CELL = 0.5
const SIMPLIFY_ERROR = 0.22

export function blankMesh() {
  return { positions: [], indices: [] }
}

export function createBuckets() {
  return { wall: blankMesh(), glass: blankMesh(), roof: blankMesh(), frame: blankMesh() }
}

export function addTri(mesh, a, b, c) {
  const n = mesh.positions.length / 3
  mesh.positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2])
  mesh.indices.push(n, n + 1, n + 2)
}

/** verts is position+normal, 6 floats per vertex. matrix is column-major. */
export function addGeometry(mesh, verts, indices, matrix) {
  const m = matrix
  const base = mesh.positions.length / 3
  for (let i = 0; i < verts.length; i += 6) {
    const x = verts[i]
    const y = verts[i + 1]
    const z = verts[i + 2]
    mesh.positions.push(
      m[0] * x + m[4] * y + m[8] * z + m[12],
      m[1] * x + m[5] * y + m[9] * z + m[13],
      m[2] * x + m[6] * y + m[10] * z + m[14],
    )
  }
  for (let i = 0; i < indices.length; i++) mesh.indices.push(base + indices[i])
}

function triCount(mesh) {
  return (mesh.indices.length / 3) | 0
}

function centroid(mesh, t) {
  const p = mesh.positions
  const i = mesh.indices
  const a = i[t * 3] * 3
  const b = i[t * 3 + 1] * 3
  const c = i[t * 3 + 2] * 3
  return [
    (p[a] + p[b] + p[c]) / 3,
    (p[a + 1] + p[b + 1] + p[c + 1]) / 3,
    (p[a + 2] + p[b + 2] + p[c + 2]) / 3,
  ]
}

function boundsOf(mesh) {
  let minX = Infinity, minY = Infinity, minZ = Infinity
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity
  const p = mesh.positions
  const idx = mesh.indices
  for (let i = 0; i < idx.length; i++) {
    const o = idx[i] * 3
    const x = p[o], y = p[o + 1], z = p[o + 2]
    if (x < minX) minX = x
    if (y < minY) minY = y
    if (z < minZ) minZ = z
    if (x > maxX) maxX = x
    if (y > maxY) maxY = y
    if (z > maxZ) maxZ = z
  }
  return { minX, minY, minZ, maxX, maxY, maxZ }
}

function keepTriangles(mesh, keep) {
  const next = []
  for (let t = 0; t < keep.length; t++) {
    if (!keep[t]) continue
    next.push(mesh.indices[t * 3], mesh.indices[t * 3 + 1], mesh.indices[t * 3 + 2])
  }
  mesh.indices = next
}

/** Slabs and coverings that run far past the walls are the site, not the building. */
export function dropSitePads(buckets) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity
  let any = false
  for (const role of BODY) {
    const mesh = buckets[role]
    for (let i = 0; i < mesh.indices.length; i++) {
      const o = mesh.indices[i] * 3
      const x = mesh.positions[o]
      const z = mesh.positions[o + 2]
      if (x < minX) minX = x
      if (z < minZ) minZ = z
      if (x > maxX) maxX = x
      if (z > maxZ) maxZ = z
      any = true
    }
  }
  if (!any) return
  const roof = buckets.roof
  const keep = []
  for (let t = 0; t < triCount(roof); t++) {
    const c = centroid(roof, t)
    keep.push(c[0] >= minX - SITE_PAD && c[0] <= maxX + SITE_PAD && c[2] >= minZ - SITE_PAD && c[2] <= maxZ + SITE_PAD)
  }
  keepTriangles(roof, keep)
}

function normalize(v) {
  const n = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / n, v[1] / n, v[2] / n]
}

function cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ]
}

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

function lookViews() {
  const views = []
  for (let h = 0; h < 8; h++) {
    const a = (h / 8) * Math.PI * 2
    for (const elev of [14, 42]) {
      const e = elev * Math.PI / 180
      const horiz = Math.cos(e)
      views.push(normalize([Math.cos(a) * horiz, -Math.sin(e), Math.sin(a) * horiz]))
    }
  }
  views.push([0, -1, 0])
  return views
}

function viewBasis(dir) {
  const hint = Math.abs(dir[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]
  const right = normalize(cross(hint, dir))
  const up = normalize(cross(dir, right))
  return { right, up }
}

/**
 * Keeps triangles that win a depth buffer from outside the building.
 * A triangle inside a closed shell loses every view.
 */
export function exteriorKeep(buckets) {
  const tagged = []
  for (const role of ROLES) {
    const mesh = buckets[role]
    for (let t = 0; t < triCount(mesh); t++) tagged.push({ role, t })
  }
  if (!tagged.length) return

  let minX = Infinity, minY = Infinity, minZ = Infinity
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity
  for (const role of ROLES) {
    const mesh = buckets[role]
    if (!mesh.indices.length) continue
    const b = boundsOf(mesh)
    if (b.minX < minX) minX = b.minX
    if (b.minY < minY) minY = b.minY
    if (b.minZ < minZ) minZ = b.minZ
    if (b.maxX > maxX) maxX = b.maxX
    if (b.maxY > maxY) maxY = b.maxY
    if (b.maxZ > maxZ) maxZ = b.maxZ
  }
  const corners = []
  for (const x of [minX, maxX]) {
    for (const y of [minY, maxY]) {
      for (const z of [minZ, maxZ]) corners.push([x, y, z])
    }
  }

  const alive = new Uint8Array(tagged.length)
  const meshes = Object.fromEntries(ROLES.map(role => [role, buckets[role]]))

  for (const dir of lookViews()) {
    const { right, up } = viewBasis(dir)
    let u0 = Infinity, v0 = Infinity, u1 = -Infinity, v1 = -Infinity
    for (const c of corners) {
      const u = dot(c, right)
      const v = dot(c, up)
      if (u < u0) u0 = u
      if (v < v0) v0 = v
      if (u > u1) u1 = u
      if (v > v1) v1 = v
    }
    const span = Math.max(u1 - u0, v1 - v0, CELL)
    const cell = Math.max(CELL, span / 480)
    const nu = Math.max(1, Math.ceil((u1 - u0) / cell) + 1)
    const nv = Math.max(1, Math.ceil((v1 - v0) / cell) + 1)
    const depth = new Float32Array(nu * nv)
    depth.fill(Infinity)
    const owner = new Int32Array(nu * nv)
    owner.fill(-1)

    const consider = (u, v, z, id) => {
      const ix = Math.floor((u - u0) / cell)
      const iy = Math.floor((v - v0) / cell)
      if (ix < 0 || iy < 0 || ix >= nu || iy >= nv) return
      const k = iy * nu + ix
      if (z < depth[k]) {
        depth[k] = z
        owner[k] = id
      }
    }

    for (let id = 0; id < tagged.length; id++) {
      const { role, t } = tagged[id]
      const mesh = meshes[role]
      const p = mesh.positions
      const ix = mesh.indices
      const proj = []
      for (let c = 0; c < 3; c++) {
        const o = ix[t * 3 + c] * 3
        const point = [p[o], p[o + 1], p[o + 2]]
        proj.push([dot(point, right), dot(point, up), dot(point, dir)])
      }
      const [a, b, c] = proj
      consider(a[0], a[1], a[2], id)
      consider(b[0], b[1], b[2], id)
      consider(c[0], c[1], c[2], id)
      consider((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3, (a[2] + b[2] + c[2]) / 3, id)
      const minU = Math.min(a[0], b[0], c[0])
      const maxU = Math.max(a[0], b[0], c[0])
      const minV = Math.min(a[1], b[1], c[1])
      const maxV = Math.max(a[1], b[1], c[1])
      const i0 = Math.max(0, Math.floor((minU - u0) / cell))
      const i1 = Math.min(nu - 1, Math.floor((maxU - u0) / cell))
      const j0 = Math.max(0, Math.floor((minV - v0) / cell))
      const j1 = Math.min(nv - 1, Math.floor((maxV - v0) / cell))
      const denom = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
      if (Math.abs(denom) < 1e-8) continue
      for (let j = j0; j <= j1; j++) {
        for (let i = i0; i <= i1; i++) {
          const u = u0 + (i + 0.5) * cell
          const v = v0 + (j + 0.5) * cell
          const w0 = ((b[1] - c[1]) * (u - c[0]) + (c[0] - b[0]) * (v - c[1])) / denom
          const w1 = ((c[1] - a[1]) * (u - c[0]) + (a[0] - c[0]) * (v - c[1])) / denom
          const w2 = 1 - w0 - w1
          if (w0 < -0.001 || w1 < -0.001 || w2 < -0.001) continue
          consider(u, v, w0 * a[2] + w1 * b[2] + w2 * c[2], id)
        }
      }
    }

    for (let k = 0; k < owner.length; k++) {
      if (owner[k] >= 0) alive[owner[k]] = 1
    }
  }

  for (const role of ROLES) {
    const mesh = buckets[role]
    const keep = []
    for (let t = 0; t < triCount(mesh); t++) keep.push(false)
    mesh._keep = keep
  }
  for (let id = 0; id < tagged.length; id++) {
    if (alive[id]) buckets[tagged[id].role]._keep[tagged[id].t] = true
  }
  for (const role of ROLES) {
    keepTriangles(buckets[role], buckets[role]._keep)
    delete buckets[role]._keep
  }
}

function weld(mesh) {
  const map = new Map()
  const positions = []
  const indices = []
  const src = mesh.positions
  const idx = mesh.indices
  for (let i = 0; i < idx.length; i++) {
    const o = idx[i] * 3
    const x = src[o], y = src[o + 1], z = src[o + 2]
    const key = `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)}`
    let n = map.get(key)
    if (n === undefined) {
      n = positions.length / 3
      map.set(key, n)
      positions.push(x, y, z)
    }
    indices.push(n)
  }
  mesh.positions = positions
  mesh.indices = indices
}

async function simplify(mesh) {
  if (mesh.indices.length < 30) return
  await MeshoptSimplifier.ready
  const positions = Float32Array.from(mesh.positions)
  const indices = Uint32Array.from(mesh.indices)
  const [next] = MeshoptSimplifier.simplify(indices, positions, 3, 3, SIMPLIFY_ERROR, ['ErrorAbsolute', 'Prune'])
  const remap = new Int32Array(positions.length / 3).fill(-1)
  const packed = []
  const out = []
  for (let i = 0; i < next.length; i++) {
    const v = next[i]
    let n = remap[v]
    if (n < 0) {
      n = remap[v] = packed.length / 3
      packed.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2])
    }
    out.push(n)
  }
  mesh.positions = packed
  mesh.indices = out
}

function bakeAo(mesh) {
  const p = mesh.positions
  const idx = mesh.indices
  const count = p.length / 3
  if (!count) {
    mesh.colors = new Uint8Array(0)
    return
  }
  const cell = 0.8
  const occupied = new Set()
  const keyOf = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`
  for (let t = 0; t < idx.length; t += 3) {
    let x = 0, y = 0, z = 0
    for (let c = 0; c < 3; c++) {
      const o = idx[t + c] * 3
      x += p[o]
      y += p[o + 1]
      z += p[o + 2]
    }
    occupied.add(keyOf(x / 3, y / 3, z / 3))
  }
  const rays = [
    [0, 1, 0],
    [0.55, 0.83, 0],
    [-0.55, 0.83, 0],
    [0, 0.83, 0.55],
    [0, 0.83, -0.55],
  ].map(normalize)
  const colors = new Uint8Array(count * 3)
  const base = COLOR[mesh.role] ?? COLOR.wall
  for (let v = 0; v < count; v++) {
    const x = p[v * 3], y = p[v * 3 + 1], z = p[v * 3 + 2]
    let hits = 0
    for (const dir of rays) {
      for (let s = 2; s <= 8; s++) {
        if (occupied.has(keyOf(x + dir[0] * cell * s, y + dir[1] * cell * s, z + dir[2] * cell * s))) {
          hits++
          break
        }
      }
    }
    const contact = Math.min(1, Math.max(0, y / 2.5))
    const ao = (1 - hits / rays.length) * (0.55 + 0.45 * contact)
    colors[v * 3] = Math.round(base[0] * ao)
    colors[v * 3 + 1] = Math.round(base[1] * ao)
    colors[v * 3 + 2] = Math.round(base[2] * ao)
  }
  mesh.colors = colors
}

function groundShadow(buckets) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity
  const tris = []
  for (const role of ROLES) {
    const mesh = buckets[role]
    const p = mesh.positions
    const idx = mesh.indices
    for (let t = 0; t < idx.length; t += 3) {
      const poly = []
      for (let c = 0; c < 3; c++) {
        const o = idx[t + c] * 3
        const x = p[o], y = p[o + 1], z = p[o + 2]
        const hitX = x - SUN[0] * (y / SUN[1])
        const hitZ = z - SUN[2] * (y / SUN[1])
        poly.push([hitX, hitZ])
        if (hitX < minX) minX = hitX
        if (hitZ < minZ) minZ = hitZ
        if (hitX > maxX) maxX = hitX
        if (hitZ > maxZ) maxZ = hitZ
      }
      tris.push(poly)
    }
  }
  if (!tris.length || !Number.isFinite(minX)) return blankMesh()
  const cell = 0.75
  const span = Math.max(maxX - minX, maxZ - minZ, cell)
  const step = Math.max(cell, span / 400)
  const nu = Math.max(1, Math.ceil((maxX - minX) / step) + 1)
  const nv = Math.max(1, Math.ceil((maxZ - minZ) / step) + 1)
  const grid = new Uint8Array(nu * nv)
  const stamp = (x, z) => {
    const ix = Math.floor((x - minX) / step)
    const iz = Math.floor((z - minZ) / step)
    if (ix < 0 || iz < 0 || ix >= nu || iz >= nv) return
    grid[iz * nu + ix] = 1
  }
  for (const poly of tris) {
    for (const [x, z] of poly) stamp(x, z)
    const [a, b, c] = poly
    const minU = Math.min(a[0], b[0], c[0])
    const maxU = Math.max(a[0], b[0], c[0])
    const minV = Math.min(a[1], b[1], c[1])
    const maxV = Math.max(a[1], b[1], c[1])
    const i0 = Math.max(0, Math.floor((minU - minX) / step))
    const i1 = Math.min(nu - 1, Math.floor((maxU - minX) / step))
    const j0 = Math.max(0, Math.floor((minV - minZ) / step))
    const j1 = Math.min(nv - 1, Math.floor((maxV - minZ) / step))
    const denom = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
    if (Math.abs(denom) < 1e-8) continue
    for (let j = j0; j <= j1; j++) {
      for (let i = i0; i <= i1; i++) {
        const u = minX + (i + 0.5) * step
        const v = minZ + (j + 0.5) * step
        const w0 = ((b[1] - c[1]) * (u - c[0]) + (c[0] - b[0]) * (v - c[1])) / denom
        const w1 = ((c[1] - a[1]) * (u - c[0]) + (a[0] - c[0]) * (v - c[1])) / denom
        const w2 = 1 - w0 - w1
        if (w0 >= -0.001 && w1 >= -0.001 && w2 >= -0.001) grid[j * nu + i] = 1
      }
    }
  }

  const shadow = blankMesh()
  const y = 0.04
  for (let j = 0; j < nv; j++) {
    let i = 0
    while (i < nu) {
      if (!grid[j * nu + i]) {
        i++
        continue
      }
      let i1 = i
      while (i1 < nu && grid[j * nu + i1]) i1++
      let j1 = j + 1
      while (j1 < nv) {
        let full = true
        for (let k = i; k < i1; k++) {
          if (!grid[j1 * nu + k]) {
            full = false
            break
          }
        }
        if (!full) break
        j1++
      }
      for (let r = j; r < j1; r++) {
        for (let k = i; k < i1; k++) grid[r * nu + k] = 0
      }
      const x0 = minX + i * step
      const x1 = minX + i1 * step
      const z0 = minZ + j * step
      const z1 = minZ + j1 * step
      addTri(shadow, [x0, y, z0], [x1, y, z0], [x1, y, z1])
      addTri(shadow, [x0, y, z0], [x1, y, z1], [x0, y, z1])
      i = i1
    }
  }
  shadow.role = 'shadow'
  return shadow
}

/** Base sits on Y = 0 and the walls are centered on XZ. The pin is the map location. */
export function recenter(buckets) {
  let minX = Infinity, minY = Infinity, minZ = Infinity
  let maxX = -Infinity, maxZ = -Infinity
  let any = false
  for (const role of ROLES) {
    const p = buckets[role].positions
    for (let i = 0; i < p.length; i += 3) {
      if (p[i] < minX) minX = p[i]
      if (p[i + 1] < minY) minY = p[i + 1]
      if (p[i + 2] < minZ) minZ = p[i + 2]
      if (p[i] > maxX) maxX = p[i]
      if (p[i + 2] > maxZ) maxZ = p[i + 2]
      any = true
    }
  }
  if (!any) return { hx: 0, hz: 0 }
  const dx = -((minX + maxX) / 2)
  const dy = -minY
  const dz = -((minZ + maxZ) / 2)
  for (const mesh of Object.values(buckets)) {
    const p = mesh.positions
    for (let i = 0; i < p.length; i += 3) {
      p[i] += dx
      p[i + 1] += dy
      p[i + 2] += dz
    }
  }
  return { hx: (maxX - minX) / 2, hz: (maxZ - minZ) / 2 }
}

const align4 = n => (n + 3) & ~3

function u32(value) {
  const out = new Uint8Array(4)
  new DataView(out.buffer).setUint32(0, value, true)
  return out
}

function concatBytes(parts) {
  let n = 0
  for (const part of parts) n += part.length
  const out = new Uint8Array(n)
  let o = 0
  for (const part of parts) {
    out.set(part, o)
    o += part.length
  }
  return out
}

function encodeGlb(buckets, footprint) {
  const json = {
    asset: { version: '2.0', generator: 'EKO map shell' },
    scene: 0,
    scenes: [{ nodes: [], extras: footprint }],
    nodes: [],
    meshes: [],
    materials: [],
    accessors: [],
    bufferViews: [],
    buffers: [{ byteLength: 0 }],
  }
  const bins = []
  let offset = 0
  const push = (bytes, target) => {
    const view = json.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.byteLength, target }) - 1
    bins.push(bytes)
    offset = align4(offset + bytes.byteLength)
    return view
  }

  let triangles = 0
  for (const [role, mesh] of Object.entries(buckets)) {
    if (!mesh.indices?.length) continue
    const positions = Float32Array.from(mesh.positions)
    const indices = Uint32Array.from(mesh.indices)
    const colors = mesh.colors ?? solidColor(mesh.role || role, positions.length / 3)
    let min = [Infinity, Infinity, Infinity]
    let max = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < positions.length; i += 3) {
      for (let a = 0; a < 3; a++) {
        if (positions[i + a] < min[a]) min[a] = positions[i + a]
        if (positions[i + a] > max[a]) max[a] = positions[i + a]
      }
    }
    const pv = push(new Uint8Array(positions.buffer), 34962)
    json.accessors.push({ bufferView: pv, componentType: 5126, count: positions.length / 3, type: 'VEC3', min, max })
    const cv = push(colors, 34962)
    json.accessors.push({ bufferView: cv, componentType: 5121, count: colors.length / 3, type: 'VEC3', normalized: true })
    const iv = push(new Uint8Array(indices.buffer), 34963)
    json.accessors.push({ bufferView: iv, componentType: 5125, count: indices.length, type: 'SCALAR' })
    const base = json.accessors.length
    const mat = json.materials.push({
      name: mesh.role || role,
      doubleSided: true,
      pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, mesh.role === 'shadow' || role === 'shadow' ? 0.45 : 1], metallicFactor: 0, roughnessFactor: 1 },
      alphaMode: mesh.role === 'shadow' || role === 'shadow' ? 'BLEND' : 'OPAQUE',
    }) - 1
    json.meshes.push({
      primitives: [{
        attributes: { POSITION: base - 3, COLOR_0: base - 2 },
        indices: base - 1,
        material: mat,
        mode: 4,
      }],
    })
    json.nodes.push({ name: mesh.role || role, mesh: json.meshes.length - 1 })
    json.scenes[0].nodes.push(json.nodes.length - 1)
    triangles += indices.length / 3
  }
  json.buffers[0].byteLength = offset

  const bin = new Uint8Array(align4(offset))
  let cursor = 0
  for (const bytes of bins) {
    bin.set(bytes, cursor)
    cursor = align4(cursor + bytes.byteLength)
  }
  const jsonRaw = new TextEncoder().encode(JSON.stringify(json))
  const jsonBytes = new Uint8Array(align4(jsonRaw.length))
  jsonBytes.set(jsonRaw)
  jsonBytes.fill(0x20, jsonRaw.length)
  const total = 12 + 8 + jsonBytes.length + 8 + bin.length
  const glb = concatBytes([
    u32(0x46546c67), u32(2), u32(total),
    u32(jsonBytes.length), u32(0x4e4f534a), jsonBytes,
    u32(bin.length), u32(0x004e4942), bin,
  ])
  return { glb, triangles }
}

function solidColor(role, count) {
  const base = COLOR[role] ?? COLOR.wall
  const colors = new Uint8Array(count * 3)
  for (let i = 0; i < count; i++) {
    colors[i * 3] = base[0]
    colors[i * 3 + 1] = base[1]
    colors[i * 3 + 2] = base[2]
  }
  return colors
}

export async function buildShell(buckets) {
  dropSitePads(buckets)
  exteriorKeep(buckets)
  for (const role of ROLES) {
    const mesh = buckets[role]
    if (!mesh.indices.length) continue
    weld(mesh)
    await simplify(mesh)
    mesh.role = role
    bakeAo(mesh)
  }
  const bodyTris = ROLES.reduce((n, role) => n + meshTri(buckets[role]), 0)
  if (!bodyTris) throw new Error('This IFC has no walls, windows, roof, or frame to put on the map.')
  const footprint = recenter(buckets)
  buckets.shadow = groundShadow(buckets)
  return encodeGlb(buckets, footprint)
}

function meshTri(mesh) {
  return (mesh.indices.length / 3) | 0
}
