import test from 'node:test'
import assert from 'node:assert/strict'
import { createFrameMeter, loadBreakdown, reportLines } from '../src/lib/perfReadout.ts'

test('fps comes from continuous drawing only, with the slowest frame', () => {
  const meter = createFrameMeter()
  for (let t = 0; t <= 1000; t += 20) meter.frame(t)
  assert.equal(Math.round(meter.read().average), 50)
  meter.frame(1100) // one 100 ms frame
  assert.equal(Math.round(meter.read().slowest), 10)
  const before = meter.read()
  meter.frame(9000) // after a pause a new run starts, the old result stays
  meter.frame(9020)
  assert.deepEqual(meter.read(), before)
})

test('the report names software rendering and models that were not loaded', () => {
  const text = reportLines({
    graphics: { api: 'WebGL 2', gpu: 'SwiftShader', software: true },
    load: { startedAt: 0, totalMs: 4200, models: [
      { name: 'ARCH', sizeBytes: 1048576, readMs: 500, parseMs: 1500, phase: 'done' },
      { name: 'MEP', sizeBytes: 1048576, phase: 'deferred' },
    ] },
    fps: null,
    heapBytes: null,
    screen: '1920 × 1080',
  }).join('\n')
  assert.match(text, /WARNING: software rendering/)
  assert.match(text, /Load: 4\.2 s · 2 models · 2 MB/)
  assert.match(text, /ARCH: read 0\.5 s, open 1\.5 s/)
  assert.match(text, /MEP: hidden, not loaded/)
})

test('the load time is split into four parts that add up to the total', () => {
  const parts = loadBreakdown({ startedAt: 1000, totalMs: 10000, models: [
    { name: 'A', sizeBytes: 1, phase: 'done', openStartedAt: 4000, finishedAt: 6000, parseMs: 1500 },
    { name: 'B', sizeBytes: 1, phase: 'done', openStartedAt: 7000, finishedAt: 9000, parseMs: 500 },
    { name: 'C', sizeBytes: 1, phase: 'deferred' },
  ] })
  assert.deepEqual(parts, { before: 3000, opening: 2000, after: 2000, between: 3000 })
})
