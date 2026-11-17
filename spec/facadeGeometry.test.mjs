import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addTri, buildShell, createBuckets, dropSitePads, exteriorKeep, recenter } from '../src/lib/facadeGeometry.mjs'

function box(mesh, x0, x1, y0, y1, z0, z1) {
  const faces = [
    [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]],
    [[x1, y0, z1], [x0, y0, z1], [x0, y1, z1], [x1, y1, z1]],
    [[x0, y0, z1], [x0, y0, z0], [x0, y1, z0], [x0, y1, z1]],
    [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]],
    [[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]],
    [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]],
  ]
  for (const [a, b, c, d] of faces) {
    addTri(mesh, a, b, c)
    addTri(mesh, a, c, d)
  }
}

test('a site slab outside the walls is dropped and the roof over the walls stays', () => {
  const buckets = createBuckets()
  box(buckets.wall, -5, 5, 0, 8, -5, 5)
  addTri(buckets.roof, [-2, 8, -2], [2, 8, -2], [0, 8, 2])
  addTri(buckets.roof, [30, 0, 30], [50, 0, 30], [40, 0, 50])
  dropSitePads(buckets)
  assert.equal(buckets.roof.indices.length / 3, 1)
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

test('a box becomes a glb the map can load', async () => {
  const buckets = createBuckets()
  box(buckets.wall, -4, 4, 0, 6, -3, 3)
  const { glb, triangles } = await buildShell(buckets)
  assert.ok(triangles > 0)
  assert.equal(glb[0], 0x67)
  assert.equal(glb[1], 0x6c)
  assert.equal(glb[2], 0x54)
  assert.equal(glb[3], 0x46)
  const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength)
  const jsonLen = view.getUint32(12, true)
  const json = JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + jsonLen)))
  assert.ok(json.meshes.length >= 1)
  assert.equal(json.scenes[0].extras.hx, 4)
})

