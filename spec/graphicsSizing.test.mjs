import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

// Ticket A10 (Ref 1.0 Graphics, core sizing): every equipment graphic at small, typical and large sizes and odd proportions,
// on plain boxes (no model, no FIN). A graphic is drawn inside its casing or not at all: the plain highlight then shows.
// The real-unit check (52 drawn units of ADNOC, the Hospital and Marsa unchanged) ran on local geometry dumps, not in this spec.
const src = fileURLToPath(new URL('../src', import.meta.url))
const out = await build({
  stdin: { contents: [
    "export * as THREE from 'three'", "export * as H from '@/lib/hvacGeometry'",
    "export { createFcuSchematic } from '@/lib/fcuSchematic'", "export { createAhuSchematic } from '@/lib/ahuSchematic'",
    "export { createEkoAhuSchematic } from '@/lib/ekoAhuSchematic'", "export { createEkoFahuSchematic } from '@/lib/ekoFahuSchematic'",
    "export { createEkoVavSchematic } from '@/lib/ekoVavSchematic'", "export { createMauSchematic } from '@/lib/mauSchematic'",
    "export { createEcoSchematic } from '@/lib/ecoSchematic'", "export { createEruSchematic } from '@/lib/eruSchematic'",
  ].join('\n'), resolveDir: src, loader: 'ts' },
  bundle: true, format: 'esm', platform: 'node', write: false, alias: { '@': src }, logLevel: 'silent',
})
const L = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
const { THREE, H } = L

const TYPES = {
  FCU: (b, m) => L.createFcuSchematic(b, m, undefined, {}), AHU: L.createAhuSchematic, 'Hospital AHU': L.createEkoAhuSchematic,
  'Hospital FAHU': L.createEkoFahuSchematic, 'Hospital VAV': L.createEkoVavSchematic, MAHU: L.createMauSchematic, ECO: L.createEcoSchematic, ERU: L.createEruSchematic,
}
const box = ([x, y, z]) => new THREE.Box3(new THREE.Vector3(-x / 2, -y / 2, -z / 2), new THREE.Vector3(x / 2, y / 2, z / 2))
const frameOf = d => H.resolveFrame(box(d), new THREE.Matrix4())
const draw = (make, d) => make(box(d), new THREE.Matrix4(), undefined)

test('every type is drawn at a typical and a large size, inside its casing on all three axes', () => {
  for (const [type, make] of Object.entries(TYPES)) {
    for (const d of [[1.6, 0.4, 0.8], [6, 1.2, 1.6], [14, 3, 4]]) {
      const s = draw(make, d)
      assert.ok(s, `${type} at ${d.join('x')} is drawn`)
      const fit = H.fitOf(s.group, frameOf(d))
      assert.ok(fit.every(r => r <= H.MAX_FIT), `${type} at ${d.join('x')} reaches ${fit.map(r => r.toFixed(2))}`)
      s.dispose()
    }
  }
})

test('a casing too small to see anything in gets the plain highlight for every type', () => {
  for (const [type, make] of Object.entries(TYPES)) {
    assert.equal(draw(make, [0.08, 0.05, 0.05]), null, `${type}: 8 cm`)
    assert.equal(draw(make, [1.2, 0.03, 0.6]), null, `${type}: 3 cm tall`)
  }
})

// client, 3 Dec: the same equipment on another project's smaller model is the same graphic, smaller; it never drops to the
// plain highlight just for being small, and never sticks out of its casing
test('small, thin and tall units: every type is drawn, shrunk to fit inside its casing', () => {
  for (const [type, make] of Object.entries(TYPES)) {
    for (const d of [[0.2, 0.1, 0.15], [0.5, 0.2, 0.3], [5, 0.15, 0.15], [0.6, 2.5, 0.6], [3, 0.3, 3], [1.2, 0.1, 0.6]]) {
      const s = draw(make, d)
      assert.ok(s, `${type} at ${d.join('x')} is drawn`)
      const fit = H.fitOf(s.group, frameOf(d))
      assert.ok(fit.every(r => r <= H.MAX_FIT), `${type} at ${d.join('x')} sticks out: ${fit.map(r => r.toFixed(2))}`)
      s.dispose()
    }
  }
})

test('the same FCU at half the size is the same drawing at half the size', () => {
  const big = draw(TYPES.FCU, [1.6, 0.4, 0.8]), small = draw(TYPES.FCU, [0.8, 0.2, 0.4])
  const count = s => { let n = 0; s.group.traverse(o => { if (o.isMesh) n++ }); return n }
  assert.equal(count(small), count(big), 'the same parts')
  const fb = H.fitOf(big.group, frameOf([1.6, 0.4, 0.8])), fs = H.fitOf(small.group, frameOf([0.8, 0.2, 0.4]))
  fs.forEach((r, i) => assert.ok(r <= H.MAX_FIT && Math.abs(r - fb[i]) < 0.15, `axis ${i}: ${r.toFixed(2)} vs ${fb[i].toFixed(2)}`))
  big.dispose(); small.dispose()
})

test('the real units\' sizes stay well inside the limits; fitToCasing shrinks what would stick out and disposes only the too small', () => {
  // smallest real casings measured: Hospital VAV and FCU 1.62 x 0.20 x 0.30, ADNOC FCU 0.78 long
  for (const d of [[1.62, 0.2, 0.3], [0.78, 0.88, 0.64]]) assert.equal(H.casingTooSmall(frameOf(d)), false, d.join('x'))
  let disposed = 0
  const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.BoxGeometry(4, 1, 1)))
  const shrunk = H.fitToCasing(frameOf([2, 1, 1]), { group: g, dispose: () => disposed++ })
  assert.ok(shrunk, 'a drawing twice its casing is kept, shrunk')
  assert.ok(Math.max(...H.fitOf(g, frameOf([2, 1, 1]))) <= 1, 'and now fits')
  assert.equal(disposed, 0)
  const ok = { group: new THREE.Group(), dispose: () => disposed++ }; ok.group.add(new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 0.9)))
  assert.equal(H.fitToCasing(frameOf([2, 1, 1]), ok), ok)
  assert.equal(ok.group.scale.x, 1, 'a drawing that fits is left as drawn')
  const tiny = { group: new THREE.Group(), dispose: () => disposed++ }; tiny.group.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.02, 0.02)))
  assert.equal(H.fitToCasing(frameOf([0.08, 0.05, 0.05]), tiny), null)
  assert.equal(disposed, 1)
})
