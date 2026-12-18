import test from 'node:test'
import assert from 'node:assert/strict'
import { AUTO_USES_WEBGPU, FAILURE_EXPIRES_MS, classifyGpu, decideEngine, parseFailure } from '../src/lib/rendererChoice.ts'

test('graphics names sort into separate card, built-in, software or unknown', () => {
  const cases = {
    'ANGLE (NVIDIA, NVIDIA RTX 2000 Ada Generation Laptop GPU (0x000028B8) Direct3D11 vs_5_0 ps_5_0, D3D11)': 'separate',
    'ANGLE (NVIDIA, NVIDIA GeForce GTX 1650 Direct3D11 vs_5_0 ps_5_0, D3D11)': 'separate',
    'ANGLE (AMD, AMD Radeon(TM) Graphics (0x00001636) Direct3D11 vs_5_0 ps_5_0, D3D11)': 'built-in',
    'ANGLE (AMD, AMD Radeon 780M Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)': 'built-in',
    'ANGLE (AMD, AMD Radeon RX 6700 XT Direct3D11 vs_5_0 ps_5_0, D3D11)': 'separate',
    'ANGLE (Intel, Intel(R) UHD Graphics 620 Direct3D11 vs_5_0 ps_5_0, D3D11)': 'built-in',
    'ANGLE (Intel, Intel(R) Arc(TM) Graphics (0x00007D55) Direct3D11 vs_5_0 ps_5_0, D3D11)': 'built-in',
    'ANGLE (Intel, Intel(R) Arc(TM) A770 Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)': 'separate',
    'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)': 'software',
    'ANGLE (Microsoft, Microsoft Basic Render Driver Direct3D11 vs_5_0 ps_5_0, D3D11)': 'software',
    'Apple M2': 'built-in',
    '': 'unknown',
    'Some New GPU 9000': 'unknown',
  }
  for (const [name, want] of Object.entries(cases)) assert.equal(classifyGpu(name), want, name)
})

const base = { gpuClass: 'separate', hasWebgpu: true, failure: null }

test('automatic is WebGL for now, everywhere', () => {
  assert.equal(AUTO_USES_WEBGPU, false)
  for (const gpuClass of ['separate', 'built-in', 'software', 'unknown']) {
    assert.equal(decideEngine({ ...base, gpuClass }).engine, 'webgl', gpuClass)
  }
})

test('once switched on, automatic picks WebGPU on a separate graphics card only', () => {
  const on = { ...base, autoUsesWebgpu: true }
  assert.equal(decideEngine({ ...on, gpuClass: 'separate' }).engine, 'webgpu')
  for (const gpuClass of ['built-in', 'software', 'unknown']) assert.equal(decideEngine({ ...on, gpuClass }).engine, 'webgl', gpuClass)
  assert.equal(decideEngine({ ...on, hasWebgpu: false }).engine, 'webgl')
  assert.equal(decideEngine({ ...on, failure: { reason: 'x', at: 1 } }).engine, 'webgl')
})

test('the reason for WebGL is given', () => {
  assert.match(decideEngine({ ...base, hasWebgpu: false }).why, /no WebGPU/)
  assert.match(decideEngine({ ...base, failure: { reason: 'the graphics device stopped', at: 1 } }).why, /device stopped/)
  assert.match(decideEngine({ ...base, gpuClass: 'built-in' }).why, /built-in graphics/)
})

test('stored values are read safely', () => {
  assert.equal(parseFailure('{"reason":"r","at":5}', 10).reason, 'r')
  assert.equal(parseFailure(null), null)
  assert.equal(parseFailure('not json'), null)
  assert.equal(parseFailure('{"reason":3}'), null)
})

test('a WebGPU failure is forgotten after a week, so WebGPU is tried again', () => {
  const stored = JSON.stringify({ reason: 'r', at: 1000 })
  assert.ok(parseFailure(stored, 1000 + FAILURE_EXPIRES_MS - 1))
  assert.equal(parseFailure(stored, 1000 + FAILURE_EXPIRES_MS), null)
  assert.equal(FAILURE_EXPIRES_MS, 7 * 24 * 60 * 60 * 1000)
})
