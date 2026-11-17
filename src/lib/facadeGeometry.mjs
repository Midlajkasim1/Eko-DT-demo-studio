import { MeshoptEncoder } from 'meshoptimizer/encoder'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'

/** IFC type id → shell role. MEP, spaces, and furniture are absent on purpose. */
const ROLE_OF = new Map([
  [2391406946, 'wall'],
  [3512223829, 'wall'],
  [1095909175, 'wall'],
  [3304561284, 'glass'],
  [3495092785, 'glass'],
  [3171933400, 'wall'],
  [1156407060, 'wall'],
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

/** Windows, curtain walls, plates, and doors: a see-through part is glass. */
const GLAZED = new Set([3304561284, 3495092785, 3171933400, 1156407060, 395920057, 3242481149])

export const SHELL_TYPES = [...ROLE_OF.keys()]

export const roleOf = (typeId, alpha = 1) => {
  const role = ROLE_OF.get(typeId) ?? null
  return role && GLAZED.has(typeId) && alpha < 0.99 ? 'glass' : role
}

const ROLES = ['wall', 'glass', 'roof', 'frame']
/** Used where the IFC gives a part no colour of its own */
const COLOR = {
  wall: [198, 196, 190],
  glass: [146, 186, 206],
  roof: [154, 148, 140],
  frame: [118, 124, 130],
}

/** Visibility grid in metres; finer than the gap between roof seams or sign letters on a small building */
const CELL = 0.05
const VIEW_CELLS = 1000
/** Simplification error in metres, scaled to the building so a small one keeps its detail */
const SIMPLIFY_MIN = 0.05
const SIMPLIFY_MAX = 0.22
const SIMPLIFY_PER_SPAN = 1 / 600
const SITE_CELL = 2
const SITE_TALL = 3.5
const SITE_PAD = 4
const MAX_SAMPLE_STEPS = 400
const SHADOW_TEXEL = 0.15
const SHADOW_TEXELS = 512
const SHADOW_MARGIN = 3

let looseOwner = -1

export function blankMesh(role = 'wall') {
  return { role, positions: [], indices: [], owners: [], tints: [] }
}

export function createBuckets() {
  return { wall: blankMesh('wall'), glass: blankMesh('glass'), roof: blankMesh('roof'), frame: blankMesh('frame') }
}

/** rgb in 0–1 from the IFC surface style; null falls back to the role's colour */
function tintOf(mesh, rgb) {
  if (!rgb) return COLOR[mesh.role] ?? COLOR.wall
  return [0, 1, 2].map(i => Math.round(Math.min(1, Math.max(0, rgb[i])) * 255))
}

/** Without an owner the triangle counts as an element of its own. */
export function addTri(mesh, a, b, c, owner = looseOwner--, rgb = null) {
  const n = mesh.positions.length / 3
  const tint = tintOf(mesh, rgb)
  mesh.positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2])
  mesh.indices.push(n, n + 1, n + 2)
  mesh.owners.push(owner)
  for (let i = 0; i < 3; i++) mesh.tints.push(tint[0], tint[1], tint[2])
}

/** verts is position+normal, 6 floats per vertex. matrix is column-major. owner is the element's express id. */
export function addGeometry(mesh, verts, indices, matrix, owner = looseOwner--, rgb = null) {
  const m = matrix
  const base = mesh.positions.length / 3
  const tint = tintOf(mesh, rgb)
  for (let i = 0; i < verts.length; i += 6) {
    mesh.tints.push(tint[0], tint[1], tint[2])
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
  for (let t = 0; t < indices.length / 3; t++) mesh.owners.push(owner)
}

function triCount(mesh) {
  return (mesh.indices.length / 3) | 0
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
  const owners = []
  for (let t = 0; t < keep.length; t++) {
    if (!keep[t]) continue
    next.push(mesh.indices[t * 3], mesh.indices[t * 3 + 1], mesh.indices[t * 3 + 2])
    if (mesh.owners) owners.push(mesh.owners[t])
  }
  mesh.indices = next
  if (mesh.owners) mesh.owners = owners
}

/** Points spread over a triangle about `step` apart, corners included */
function sampleTriangle(p, ia, ib, ic, step, visit) {
  const ax = p[ia], ay = p[ia + 1], az = p[ia + 2]
  const bx = p[ib], by = p[ib + 1], bz = p[ib + 2]
  const cx = p[ic], cy = p[ic + 1], cz = p[ic + 2]
  const edge = Math.max(
    Math.hypot(bx - ax, by - ay, bz - az),
    Math.hypot(cx - bx, cy - by, cz - bz),
    Math.hypot(ax - cx, ay - cy, az - cz),
  )
  const n = Math.min(MAX_SAMPLE_STEPS, Math.max(1, Math.ceil(edge / step)))
  for (let i = 0; i <= n; i++) {
    for (let j = 0; j <= n - i; j++) {
      const u = i / n
      const v = j / n
      const w = 1 - u - v
      visit(ax * w + bx * u + cx * v, ay * w + by * u + cy * v, az * w + bz * u + cz * v)
    }
  }
}

/** Drops elements mostly outside the roofed area at least SITE_TALL high: boundary walls, paving, fences. */
export function dropSite(buckets) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity
  for (const role of ROLES) {
    const mesh = buckets[role]
    if (!mesh.indices.length) continue
    const b = boundsOf(mesh)
    if (b.minX < minX) minX = b.minX
    if (b.minZ < minZ) minZ = b.minZ
    if (b.maxX > maxX) maxX = b.maxX
    if (b.maxZ > maxZ) maxZ = b.maxZ
  }
  if (!Number.isFinite(minX)) return

  const nx = Math.ceil((maxX - minX) / SITE_CELL) + 1
  const nz = Math.ceil((maxZ - minZ) / SITE_CELL) + 1
  const cellOf = (x, z) =>
    Math.min(nz - 1, Math.floor((z - minZ) / SITE_CELL)) * nx + Math.min(nx - 1, Math.floor((x - minX) / SITE_CELL))
  const forEachSample = visit => {
    for (const role of ROLES) {
      const mesh = buckets[role]
      const idx = mesh.indices
      for (let t = 0; t < triCount(mesh); t++) {
        sampleTriangle(mesh.positions, idx[t * 3] * 3, idx[t * 3 + 1] * 3, idx[t * 3 + 2] * 3, SITE_CELL,
          (x, y, z) => visit(mesh, t, x, y, z))
      }
    }
  }

  const low = new Float32Array(nx * nz).fill(Infinity)
  const high = new Float32Array(nx * nz).fill(-Infinity)
  forEachSample((_mesh, _t, x, y, z) => {
    const k = cellOf(x, z)
    if (y < low[k]) low[k] = y
    if (y > high[k]) high[k] = y
  })

  let base = Infinity
  for (let k = 0; k < low.length; k++) if (low[k] < base) base = low[k]
  const tall = new Uint8Array(nx * nz)
  for (let k = 0; k < tall.length; k++) tall[k] = high[k] - base >= SITE_TALL ? 1 : 0
  // A roof covers an area; a wall of any height is a line one or two cells wide
  const core = new Uint8Array(nx * nz)
  let anyCore = false
  for (let z = 1; z < nz - 1; z++) {
    for (let x = 1; x < nx - 1; x++) {
      let full = true
      for (let dz = -1; dz <= 1 && full; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (!tall[(z + dz) * nx + x + dx]) {
            full = false
            break
          }
        }
      }
      if (full) {
        core[z * nx + x] = 1
        anyCore = true
      }
    }
  }
  if (!anyCore) return

  const near = new Uint8Array(nx * nz)
  const reach = 1 + Math.ceil(SITE_PAD / SITE_CELL)
  for (let k = 0; k < core.length; k++) {
    if (!core[k]) continue
    const cx = k % nx
    const cz = (k / nx) | 0
    for (let z = Math.max(0, cz - reach); z <= Math.min(nz - 1, cz + reach); z++) {
      for (let x = Math.max(0, cx - reach); x <= Math.min(nx - 1, cx + reach); x++) near[z * nx + x] = 1
    }
  }

  const inside = new Map()
  const total = new Map()
  forEachSample((mesh, t, x, _y, z) => {
    const owner = mesh.owners[t]
    total.set(owner, (total.get(owner) ?? 0) + 1)
    if (near[cellOf(x, z)]) inside.set(owner, (inside.get(owner) ?? 0) + 1)
  })
  for (const role of ROLES) {
    const mesh = buckets[role]
    const keep = mesh.owners.map(owner => (inside.get(owner) ?? 0) * 2 >= total.get(owner))
    keepTriangles(mesh, keep)
  }
}

/** Slab and covering triangles that run past the walls are site paving, not building. */
export function dropSitePads(buckets) {
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity
  for (const role of ['wall', 'glass', 'frame']) {
    const mesh = buckets[role]
    if (!mesh.indices.length) continue
    const b = boundsOf(mesh)
    if (b.minX < minX) minX = b.minX
    if (b.minZ < minZ) minZ = b.minZ
    if (b.maxX > maxX) maxX = b.maxX
    if (b.maxZ > maxZ) maxZ = b.maxZ
  }
  if (!Number.isFinite(minX)) return
  const roof = buckets.roof
  const p = roof.positions
  const keep = []
  for (let t = 0; t < triCount(roof); t++) {
    let x = 0, z = 0
    for (let c = 0; c < 3; c++) {
      const o = roof.indices[t * 3 + c] * 3
      x += p[o] / 3
      z += p[o + 2] / 3
    }
    keep.push(x >= minX - SITE_PAD && x <= maxX + SITE_PAD && z >= minZ - SITE_PAD && z <= maxZ + SITE_PAD)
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
    const cell = Math.max(CELL, span / VIEW_CELLS)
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

/** Merges points that share a position and a colour, so a colour edge stays sharp */
function weld(mesh) {
  const map = new Map()
  const positions = []
  const tints = []
  const indices = []
  const src = mesh.positions
  const tint = mesh.tints
  const idx = mesh.indices
  for (let i = 0; i < idx.length; i++) {
    const o = idx[i] * 3
    const x = src[o], y = src[o + 1], z = src[o + 2]
    const r = tint[o], g = tint[o + 1], b = tint[o + 2]
    const key = `${Math.round(x * 1000)},${Math.round(y * 1000)},${Math.round(z * 1000)},${r},${g},${b}`
    let n = map.get(key)
    if (n === undefined) {
      n = positions.length / 3
      map.set(key, n)
      positions.push(x, y, z)
      tints.push(r, g, b)
    }
    indices.push(n)
  }
  mesh.positions = positions
  mesh.tints = tints
  mesh.indices = indices
  delete mesh.owners
}

async function simplify(mesh, error) {
  if (mesh.indices.length < 30) return
  await MeshoptSimplifier.ready
  const positions = Float32Array.from(mesh.positions)
  const indices = Uint32Array.from(mesh.indices)
  const [next] = MeshoptSimplifier.simplify(indices, positions, 3, 3, error, ['ErrorAbsolute', 'Prune'])
  const remap = new Int32Array(positions.length / 3).fill(-1)
  const packed = []
  const tints = []
  const out = []
  for (let i = 0; i < next.length; i++) {
    const v = next[i]
    let n = remap[v]
    if (n < 0) {
      n = remap[v] = packed.length / 3
      packed.push(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2])
      tints.push(mesh.tints[v * 3], mesh.tints[v * 3 + 1], mesh.tints[v * 3 + 2])
    }
    out.push(n)
  }
  mesh.positions = packed
  mesh.tints = tints
  mesh.indices = out
}

/** Darkens corners and the first metres above the base. Needs the base on Y = 0. */
function bakeAo(buckets) {
  const cell = 0.8
  const occupied = new Set()
  const keyOf = (x, y, z) => `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`
  for (const role of ROLES) {
    const p = buckets[role].positions
    const idx = buckets[role].indices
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
  }
  const rays = [
    [0, 1, 0],
    [0.55, 0.83, 0],
    [-0.55, 0.83, 0],
    [0, 0.83, 0.55],
    [0, 0.83, -0.55],
  ].map(normalize)
  for (const role of ROLES) {
    const mesh = buckets[role]
    const p = mesh.positions
    const count = p.length / 3
    const colors = new Uint8Array(count * 3)
    const tint = mesh.tints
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
      colors[v * 3] = Math.round(tint[v * 3] * ao)
      colors[v * 3 + 1] = Math.round(tint[v * 3 + 1] * ao)
      colors[v * 3 + 2] = Math.round(tint[v * 3 + 2] * ao)
    }
    mesh.colors = colors
  }
}

/** Soft ground-shadow mask of `parts` for a sun direction in the same frame; texel (i, j) sits at minX + i * step, minZ + j * step */
export function groundShadow(parts, sun) {
  if (sun[1] < 0.05) return null
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity
  const tris = []
  for (const { positions: p, indices: idx } of parts) {
    for (let t = 0; t + 2 < idx.length; t += 3) {
      const poly = []
      for (let c = 0; c < 3; c++) {
        const o = idx[t + c] * 3
        const x = p[o], y = Math.max(0, p[o + 1]), z = p[o + 2]
        const hitX = x - sun[0] * (y / sun[1])
        const hitZ = z - sun[2] * (y / sun[1])
        poly.push([hitX, hitZ])
        if (hitX < minX) minX = hitX
        if (hitZ < minZ) minZ = hitZ
        if (hitX > maxX) maxX = hitX
        if (hitZ > maxZ) maxZ = hitZ
      }
      tris.push(poly)
    }
  }
  if (!tris.length || !Number.isFinite(minX)) return null
  const span = Math.max(maxX - minX, maxZ - minZ)
  const step = Math.max(SHADOW_TEXEL, span / SHADOW_TEXELS)
  minX -= SHADOW_MARGIN * step
  minZ -= SHADOW_MARGIN * step
  const nu = Math.ceil((maxX - minX) / step) + SHADOW_MARGIN + 1
  const nv = Math.ceil((maxZ - minZ) / step) + SHADOW_MARGIN + 1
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
    const i0 = Math.max(0, Math.floor((Math.min(a[0], b[0], c[0]) - minX) / step))
    const i1 = Math.min(nu - 1, Math.floor((Math.max(a[0], b[0], c[0]) - minX) / step))
    const j0 = Math.max(0, Math.floor((Math.min(a[1], b[1], c[1]) - minZ) / step))
    const j1 = Math.min(nv - 1, Math.floor((Math.max(a[1], b[1], c[1]) - minZ) / step))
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

  // Close pinholes left between slats and thin members
  const spread = (from, fillWhen) => {
    const to = new Uint8Array(from.length)
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        let hit = !fillWhen
        for (let dj = -1; dj <= 1 && hit !== fillWhen; dj++) {
          for (let di = -1; di <= 1; di++) {
            const jj = j + dj
            const ii = i + di
            const on = jj >= 0 && ii >= 0 && jj < nv && ii < nu ? from[jj * nu + ii] === 1 : !fillWhen
            if (on === fillWhen) {
              hit = fillWhen
              break
            }
          }
        }
        to[j * nu + i] = hit ? 1 : 0
      }
    }
    return to
  }
  const solid = spread(spread(grid, true), false)

  // Two box blurs each way round the stair-steps off before the GPU filters between texels
  let soft = Float32Array.from(solid)
  const blur = (from, di, dj) => {
    const to = new Float32Array(from.length)
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        let sum = 0
        for (let k = -1; k <= 1; k++) {
          const ii = Math.min(nu - 1, Math.max(0, i + k * di))
          const jj = Math.min(nv - 1, Math.max(0, j + k * dj))
          sum += from[jj * nu + ii]
        }
        to[j * nu + i] = sum / 3
      }
    }
    return to
  }
  for (let pass = 0; pass < 2; pass++) soft = blur(blur(soft, 1, 0), 0, 1)
  const alpha = new Uint8Array(nu * nv)
  for (let k = 0; k < alpha.length; k++) alpha[k] = Math.round(soft[k] * 255)
  return { minX, minZ, step, width: nu, height: nv, alpha }
}

/** Base sits on Y = 0 and the walls are centered on XZ. The pin is the map location. */
export function recenter(buckets) {
  let minX = Infinity, minY = Infinity, minZ = Infinity
  let maxX = -Infinity, maxZ = -Infinity
  for (const role of ROLES) {
    const mesh = buckets[role]
    if (!mesh.indices.length) continue
    const b = boundsOf(mesh)
    if (b.minX < minX) minX = b.minX
    if (b.minY < minY) minY = b.minY
    if (b.minZ < minZ) minZ = b.minZ
    if (b.maxX > maxX) maxX = b.maxX
    if (b.maxZ > maxZ) maxZ = b.maxZ
  }
  if (!Number.isFinite(minX)) return { hx: 0, hz: 0 }
  const dx = -((minX + maxX) / 2)
  const dy = -minY
  const dz = -((minZ + maxZ) / 2)
  for (const role of ROLES) {
    const p = buckets[role].positions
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

/** Positions quantised to uint16 per mesh, then meshopt compressed, as scripts/buildCityMap.mjs does. */
function encodeGlb(buckets, footprint) {
  const json = {
    asset: { version: '2.0', generator: 'EKO map shell' },
    extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization'],
    extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'],
    scene: 0,
    scenes: [{ nodes: [], extras: footprint }],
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

  let triangles = 0
  for (const role of ROLES) {
    const mesh = buckets[role]
    if (!mesh.indices.length) continue
    const p = mesh.positions
    const min = [Infinity, Infinity, Infinity]
    const max = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < p.length; i += 3) {
      for (let a = 0; a < 3; a++) {
        if (p[i + a] < min[a]) min[a] = p[i + a]
        if (p[i + a] > max[a]) max[a] = p[i + a]
      }
    }
    const step = min.map((low, a) => Math.max(max[a] - low, 1e-3) / 65535)

    const indices = Uint32Array.from(mesh.indices)
    const [remap, unique] = MeshoptEncoder.reorderMesh(indices, true, true)
    const vertices = new Uint16Array(unique * 4)
    const colors = new Uint8Array(unique * 4)
    const qmin = [65535, 65535, 65535]
    const qmax = [0, 0, 0]
    for (let i = 0; i < p.length / 3; i++) {
      const r = remap[i]
      if (r === 0xffffffff) continue
      for (let a = 0; a < 3; a++) {
        const q = Math.min(65535, Math.max(0, Math.round((p[i * 3 + a] - min[a]) / step[a])))
        vertices[r * 4 + a] = q
        if (q < qmin[a]) qmin[a] = q
        if (q > qmax[a]) qmax[a] = q
        colors[r * 4 + a] = mesh.colors[i * 3 + a]
      }
      colors[r * 4 + 3] = 255
    }

    const vertexView = addView(
      MeshoptEncoder.encodeGltfBuffer(new Uint8Array(vertices.buffer), unique, 8, 'ATTRIBUTES'),
      vertices.byteLength, unique, 8, 'ATTRIBUTES', 34962,
    )
    json.accessors.push({ bufferView: vertexView, componentType: 5123, count: unique, type: 'VEC3', min: qmin, max: qmax })
    const colorView = addView(
      MeshoptEncoder.encodeGltfBuffer(colors, unique, 4, 'ATTRIBUTES'),
      colors.byteLength, unique, 4, 'ATTRIBUTES', 34962,
    )
    json.accessors.push({ bufferView: colorView, componentType: 5121, normalized: true, count: unique, type: 'VEC4' })
    const packed = unique <= 65536 ? Uint16Array.from(indices) : indices
    const indexView = addView(
      MeshoptEncoder.encodeGltfBuffer(new Uint8Array(packed.buffer, 0, packed.byteLength), packed.length, packed.BYTES_PER_ELEMENT, 'TRIANGLES'),
      packed.byteLength, packed.length, packed.BYTES_PER_ELEMENT, 'TRIANGLES', 34963,
    )
    json.accessors.push({
      bufferView: indexView, componentType: packed.BYTES_PER_ELEMENT === 2 ? 5123 : 5125, count: packed.length, type: 'SCALAR',
    })
    const base = json.accessors.length
    const material = json.materials.push({
      name: role,
      doubleSided: true,
      pbrMetallicRoughness: { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 1 },
    }) - 1
    json.meshes.push({
      primitives: [{ attributes: { POSITION: base - 3, COLOR_0: base - 2 }, indices: base - 1, material, mode: 4 }],
    })
    json.nodes.push({ name: role, mesh: json.meshes.length - 1, translation: min, scale: step })
    json.scenes[0].nodes.push(json.nodes.length - 1)
    triangles += packed.length / 3
  }

  json.buffers.push({ byteLength: binLength })
  json.buffers.push({ byteLength: fallbackLength, extensions: { EXT_meshopt_compression: { fallback: true } } })

  const bin = new Uint8Array(align4(binLength))
  for (const { offset, bytes } of chunks) bin.set(bytes, offset)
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

export async function buildShell(buckets) {
  dropSite(buckets)
  dropSitePads(buckets)
  exteriorKeep(buckets)
  let span = 0
  for (const role of ROLES) {
    if (!buckets[role].indices.length) continue
    const b = boundsOf(buckets[role])
    span = Math.max(span, b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ)
  }
  const error = Math.min(SIMPLIFY_MAX, Math.max(SIMPLIFY_MIN, span * SIMPLIFY_PER_SPAN))
  for (const role of ROLES) {
    const mesh = buckets[role]
    if (!mesh.indices.length) continue
    weld(mesh)
    await simplify(mesh, error)
  }
  if (!ROLES.some(role => buckets[role].indices.length)) {
    throw new Error('This file has no walls, windows, or roof.')
  }
  const footprint = recenter(buckets)
  bakeAo(buckets)
  await MeshoptEncoder.ready
  return encodeGlb(buckets, footprint)
}
