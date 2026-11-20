import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

// The dashboard's own LLM adapter (static/dashboard/js/llm/adapter-ollama.js) is dormant (the shipped sites use "mock"), but a site that selects it would make the BROWSER call the
// Ollama it is told to. It must never be the native Ollama of this PC (loopback, port 11434), and it has no default endpoint. Another host stays configurable.

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const source = fs.readFileSync(path.join(root, 'static', 'dashboard', 'js', 'llm', 'adapter-ollama.js'), 'utf8')

function adapter(fetchImpl) {
  const sandbox = { window: {}, fetch: fetchImpl || (async () => { throw new Error('no network in this test') }), URL, setTimeout, clearTimeout, Date, Promise, Object, Error, JSON, String }
  vm.runInNewContext(source, sandbox)
  return sandbox.window.EKO_LLM_OLLAMA
}
const init = (a, baseUrl) => { a.init({ data: { llm: { ollama: baseUrl === undefined ? {} : { baseUrl } } } }); return a.config().baseUrl }

test('the native Ollama of this PC is never used, in any loopback spelling, and there is no default endpoint', () => {
  const a = adapter()
  for (const url of ['http://localhost:11434', 'http://127.0.0.1:11434/', 'http://127.1.2.3:11434', 'http://[::1]:11434', 'http://0.0.0.0:11434', 'HTTP://LOCALHOST:11434']) assert.equal(init(a, url), '', url)
  assert.equal(init(a, undefined), '', 'no endpoint unless a site configures one')
})

test('another host, or Eko-DT\'s own port, stays configurable', () => {
  const a = adapter()
  for (const url of ['http://ollama.internal:11434', 'http://10.0.0.5:11434', 'http://127.0.0.1:11435', 'https://llm.corp']) assert.equal(init(a, url), url, url)
})

test('without a usable endpoint the adapter is unavailable and calls nothing', async () => {
  let calls = 0
  const a = adapter(async () => { calls++; return { ok: true, json: async () => ({}) } })
  init(a, 'http://localhost:11434')
  assert.equal(await a.available(), false)
  await assert.rejects(() => a.generate('hi', {}), /no endpoint is configured/)
  assert.equal(calls, 0, 'nothing was fetched')
  init(a, 'http://ollama.internal:11434')
  assert.equal(await a.available(), true)
  assert.equal(calls, 1)
})
