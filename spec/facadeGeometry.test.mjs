import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { addGeometry, addTri, buildShell, createBuckets, dropSite, exteriorKeep, groundShadow, recenter, roleOf } from '../src/lib/facadeGeometry.mjs'

function box(mesh, x0, x1, y0, y1, z0, z1, owner) {
  const faces = [
    [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]],
    [[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]],
    [[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]],
    [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]],
    [[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]],
    [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]],
  ]
  for (const [a, b, c, d] of faces) {
    addTri(mesh, a, b, c, owner)
    addTri(mesh, a, c, d, owner)
  }
}

test('a site slab outside the walls is dropped and the roof over the walls stays', () => {
  const buckets = createBuckets()
  box(buckets.wall, -5, 5, 0, 8, -5, 5, 1)
  addTri(buckets.roof, [-2, 8, -2], [2, 8, -2], [0, 8, 2])
  addTri(buckets.roof, [30, 0, 30], [50, 0, 30], [40, 0, 50])
  dropSite(buckets)
  assert.equal(buckets.roof.indices.length / 3, 1)
})

test('a low boundary wall running away from the building is dropped whole', () => {
  const buckets = createBuckets()
  box(buckets.wall, -5, 5, 0, 12, -5, 5, 1)
  box(buckets.wall, 5, 80, 0, 2.5, -0.1, 0.1, 2)
  box(buckets.wall, -3, 3, 0, 2.5, 5, 7, 3)
  dropSite(buckets)
  const owners = new Set(buckets.wall.owners)
  assert.deepEqual([...owners].sort(), [1, 3])
})

test('a retaining wall taller than a storey is still site, being only a line', () => {
  const buckets = createBuckets()
  box(buckets.wall, -10, 10, 0, 12, -10, 10, 1)
  box(buckets.wall, -10, -80, 0, 4.2, 9.8, 10.1, 2)
  dropSite(buckets)
  assert.deepEqual([...new Set(buckets.wall.owners)], [1])
})

test('a building lower than the height test is left alone', () => {
  const buckets = createBuckets()
  box(buckets.wall, -5, 5, 0, 3, -5, 5, 1)
  box(buckets.wall, 5, 80, 0, 2.5, -0.1, 0.1, 2)
  dropSite(buckets)
  assert.equal(new Set(buckets.wall.owners).size, 2)
})

test('see-through plates and doors are glass, opaque ones are not', () => {
  const IFCPLATE = 3171933400
  const IFCDOOR = 395920057
  const IFCWALL = 2391406946
  assert.equal(roleOf(IFCPLATE, 0.8), 'glass')
  assert.equal(roleOf(IFCPLATE, 1), 'wall')
  assert.equal(roleOf(IFCDOOR, 0.2), 'glass')
  assert.equal(roleOf(IFCDOOR, 1), 'frame')
  assert.equal(roleOf(IFCWALL, 0.5), 'wall')
  assert.equal(roleOf(1095909175), 'wall')
})

test('the ground shadow falls away from the sun, with a soft edge', () => {
  const buckets = createBuckets()
  box(buckets.wall, -1, 1, 0, 10, -1, 1)
  const sun = [Math.SQRT1_2, Math.SQRT1_2, 0]
  const shadow = groundShadow([buckets.wall], sun)
  let minX = Infinity
  let partial = 0
  for (let j = 0; j < shadow.height; j++) {
    for (let i = 0; i < shadow.width; i++) {
      const a = shadow.alpha[j * shadow.width + i]
      if (a > 127) minX = Math.min(minX, shadow.minX + (i + 0.5) * shadow.step)
      if (a > 0 && a < 255) partial++
    }
  }
  assert.ok(minX < -9 && minX > -12)
  assert.ok(partial > 0)
})

test('a triangle inside a closed shell is not part of the outside', () => {
  const buckets = createBuckets()
  box(buckets.wall, -5, 5, 0, 10, -5, 5)
  addTri(buckets.wall, [-0.2, 5, -0.2], [0.2, 5, -0.2], [0, 5, 0.2])
  const before = buckets.wall.indices.length / 3
  exteriorKeep(buckets)
  assert.equal(buckets.wall.indices.length / 3, before - 1)
})

test('the shell sits on Y = 0 and its walls are centered', () => {
  const buckets = createBuckets()
  addTri(buckets.wall, [10, 4, 6], [14, 4, 6], [12, 8, 6])
  const { hx } = recenter(buckets)
  const ys = []
  const xs = []
  for (let i = 0; i < buckets.wall.positions.length; i += 3) {
    xs.push(buckets.wall.positions[i])
    ys.push(buckets.wall.positions[i + 1])
  }
  assert.equal(Math.min(...ys), 0)
  assert.ok(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2) < 1e-6)
  assert.equal(hx, 2)
})

test('an element keeps its IFC colour, and a part without one takes the role colour', async () => {
  const buckets = createBuckets()
  const verts = []
  const idx = []
  const quad = [[-4, 0, 3], [4, 0, 3], [4, 6, 3], [-4, 6, 3]]
  for (const [x, y, z] of quad) verts.push(x, y, z, 0, 0, 1)
  idx.push(0, 1, 2, 0, 2, 3)
  addGeometry(buckets.wall, verts, idx, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], 7, [0.8, 0.1, 0.1])
  addTri(buckets.glass, [-4, 3, 3.2], [4, 3, 3.2], [0, 5, 3.2])
  assert.deepEqual(buckets.wall.tints.slice(0, 3), [204, 26, 26])
  assert.deepEqual(buckets.glass.tints.slice(0, 3), [146, 186, 206])
})

test('a box becomes a compressed glb the map can load', async () => {
  const buckets = createBuckets()
  box(buckets.wall, -4, 4, 0, 6, -3, 3)
  const { glb, triangles } = await buildShell(buckets)
  assert.ok(triangles > 0)
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength)
  assert.equal(view.getUint32(0, true), 0x46546c67)
  const jsonLen = view.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLen)))
  assert.equal(json.scenes[0].extras.hx, 4)
  assert.ok(json.extensionsRequired.includes('EXT_meshopt_compression'))

  const bin = glb.subarray(20 + jsonLen + 8)
  await MeshoptDecoder.ready
  const [positionAccessor, , indexAccessor] = json.accessors
  const positionView = json.bufferViews[positionAccessor.bufferView].extensions.EXT_meshopt_compression
  const positions = new Uint8Array(positionAccessor.count * 8)
  MeshoptDecoder.decodeGltfBuffer(positions, positionAccessor.count, 8,
    bin.subarray(positionView.byteOffset, positionView.byteOffset + positionView.byteLength), 'ATTRIBUTES')
  const node = json.nodes[0]
  const quantised = new Uint16Array(positions.buffer)
  let maxY = -Infinity
  for (let i = 0; i < positionAccessor.count; i++) maxY = Math.max(maxY, node.translation[1] + quantised[i * 4 + 1] * node.scale[1])
  assert.ok(Math.abs(maxY - 6) < 0.01)
  assert.equal(indexAccessor.count, triangles * 3)
})
