// "Export with FIN Backend" -> distribution ZIP in export-output/: the dev-server endpoint (scripts/distributionEndpoint.ts), the browser side
// (src/lib/distributionExport.ts) and the store wiring. The endpoint is run for real over HTTP and runs the REAL scripts/build_distribution.py, on small fixture
// packages in a throwaway repository folder (Python must be on PATH). Run: node --test spec/distributionEndpoint.test.mjs
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { test, after } from 'node:test'
import JSZip from 'jszip'
import { distributionEndpoint, distributionHandler, packageProblems, refusal, safeName, BUILD_URL, STATUS_URL, OUTPUT_DIR } from '../scripts/distributionEndpoint.ts'
import * as client from '../src/lib/distributionExport.ts'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const sha = buf => crypto.createHash('sha256').update(buf).digest('hex')
const temps = []
after(() => { for (const t of temps) fs.rmSync(t, { recursive: true, force: true }) })

/** A throwaway "repository": the real build_distribution.py and the backend modules it imports, plus small valid packages (and options to break them). */
function makeRepo({ llm = true, python = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'eko-dist-'))
  temps.push(root)
  fs.mkdirSync(path.join(root, 'scripts'))
  fs.mkdirSync(path.join(root, 'backend'))
  fs.copyFileSync(path.join(REPO, 'scripts', 'build_distribution.py'), path.join(root, 'scripts', 'build_distribution.py'))
  for (const f of ['local_ai_docker.py', 'local_ai_setup.py', 'config_overlay.py']) fs.copyFileSync(path.join(REPO, 'backend', f), path.join(root, 'backend', f))
  fs.cpSync(path.join(REPO, 'backend', 'local_ai'), path.join(root, 'backend', 'local_ai'), { recursive: true, filter: p => !p.includes('__pycache__') })   // local_ai_setup.py imports it
  if (llm) {
    const dir = path.join(root, 'eko-llm')
    fs.mkdirSync(dir)
    const files = { 'models.tar': Buffer.from('model store tar'.repeat(50)), 'ollama-image.tar': Buffer.from('image tar') }
    for (const [n, b] of Object.entries(files)) fs.writeFileSync(path.join(dir, n), b)
    const manifest = { format: 1, model: 'qwen3:4b', image: 'ollama/ollama:0.40.16', image_tar: 'ollama-image.tar', model_tar: 'models.tar',
      files: Object.fromEntries(Object.entries(files).map(([n, b]) => [n, sha(b)])) }
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify(manifest))
  }
  if (python) {
    const dir = path.join(root, 'eko-python')
    fs.mkdirSync(path.join(dir, 'site-packages'), { recursive: true })
    fs.mkdirSync(path.join(dir, 'wheels'))
    fs.writeFileSync(path.join(dir, 'python.exe'), 'MZ python')
    fs.writeFileSync(path.join(dir, 'site-packages', 'mod.py'), 'x = 1\n')
    const wheel = Buffer.from('wheel bytes')
    fs.writeFileSync(path.join(dir, 'wheels', 'a-1.0-py3-none-any.whl'), wheel)
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ format: 1, python: '3.12.10', wheels: { 'a-1.0-py3-none-any.whl': sha(wheel) } }))
  }
  return root
}

const EXPORT_FILES = {
  'Start_Viewer_Windows.bat': '@echo off\r\n', 'backend/main.py': 'print(1)\n', 'backend/local_ai_setup.py': '# setup\n', 'backend/local_ai_docker.py': '# docker\n',
  'backend/requirements.txt': 'fastapi\n', 'backend/project.json': JSON.stringify({ name: 'P', apiSettings: { finProjectName: 'x', finLivePoints: { a: 'b' } } }),
  'backend/config.json': '{"chat": {"local_ai": "auto"}}', 'backend/static/viewer.js': 'console.log(1)\n',
}

async function exportZip(files = EXPORT_FILES) {
  const zip = new JSZip()
  for (const [n, c] of Object.entries(files)) zip.file(n, c)
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' })
}

/** A real HTTP server around the endpoint; call() is a real request (so the loopback address and the Host header are real). */
async function serve(root, run) {
  const handler = distributionHandler({ root, run })
  const server = http.createServer((req, res) => handler(req, res, () => { res.statusCode = 404; res.end('not ours') }))
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  after(() => server.close())
  const port = server.address().port
  const call = (method, url, { body, headers = {} } = {}) => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: url, headers: { 'X-Eko-Export': '1', ...headers } }, res => {
      const chunks = []
      res.on('data', c => chunks.push(c))
      res.on('end', () => { const text = Buffer.concat(chunks).toString('utf8'); let json = null; try { json = JSON.parse(text) } catch { /* not JSON */ } resolve({ status: res.statusCode, json, text }) })
    })
    req.on('error', reject)
    req.end(body)
  })
  const build = (zip, headers = {}, url = BUILD_URL) => call('POST', url, { body: zip, headers: { 'Content-Type': 'application/zip', 'X-Eko-Project': 'My Project', ...headers } })
  return { call, build, port }
}

const outputFiles = root => (fs.existsSync(path.join(root, OUTPUT_DIR)) ? fs.readdirSync(path.join(root, OUTPUT_DIR)) : [])

// ── success and output ──
test('a valid export becomes a distribution ZIP in export-output/ with both packages and every export file unchanged', async () => {
  const root = makeRepo()
  const { call, build } = await serve(root)
  assert.deepEqual((await call('GET', STATUS_URL)).json.problems, [])
  const res = await build(await exportZip(), { 'X-Eko-Project': encodeURIComponent('My Project/../x') })
  assert.equal(res.status, 200, res.text)
  assert.equal(res.json.ok, true)
  assert.equal(path.dirname(res.json.path), path.join(root, OUTPUT_DIR), 'the output is in <repo>/export-output/')
  assert.match(path.basename(res.json.path), /^My_Project_x_distribution_\d{8}-\d{6}-[0-9a-f]{4}\.zip$/)
  assert.deepEqual(outputFiles(root), [path.basename(res.json.path)], 'only the finished ZIP: the upload was removed')
  assert.equal(res.json.size, fs.statSync(res.json.path).size)

  const zip = await JSZip.loadAsync(fs.readFileSync(res.json.path))
  const names = Object.keys(zip.files).filter(n => !zip.files[n].dir)
  for (const [n, c] of Object.entries(EXPORT_FILES)) assert.equal(await zip.file(n).async('string'), c, `${n} is the export's own`)
  for (const n of ['eko-llm/manifest.json', 'eko-llm/models.tar', 'eko-llm/ollama-image.tar', 'eko-python/python.exe', 'eko-python/manifest.json', 'eko-python/wheels/a-1.0-py3-none-any.whl',
    'eko-python/site-packages/mod.py', 'SHA256SUMS.txt', 'Verify_Files.bat', 'Start_Here.txt']) {
    assert.ok(names.includes(n), `${n} is in the distribution`)
  }
  assert.deepEqual(await zip.file('eko-llm/models.tar').async('nodebuffer'), fs.readFileSync(path.join(root, 'eko-llm', 'models.tar')), 'the package files are copied as they are')
  // what scripts/build_installer.py needs from a distribution
  const listed = new Set((await zip.file('SHA256SUMS.txt').async('string')).split('\n').filter(Boolean).map(l => l.split('  ')[1]))
  for (const need of ['Start_Viewer_Windows.bat', 'backend/local_ai_setup.py', 'eko-python/python.exe', 'eko-llm/manifest.json']) assert.ok(listed.has(need), `${need} is checksummed`)
  assert.ok(![...listed].some(n => n.endsWith('config.local.json')))
})

test('the arguments are fixed: nothing in the request chooses a path, a package folder or a command', async () => {
  const root = makeRepo()
  const seen = []
  const { build } = await serve(root, async (args, cwd) => { seen.push({ args, cwd }); fs.writeFileSync(args[args.indexOf('--out') + 1], 'zip'); return { code: 0, output: '' } })
  const evil = path.join(os.tmpdir(), 'evil.zip')
  const res = await build(await exportZip(), { 'X-Eko-Project': encodeURIComponent('..\\..\\evil'), 'X-Eko-Out': evil, 'X-Eko-Llm': 'C:\\x', 'X-Eko-Command': 'calc' }, `${BUILD_URL}?out=${encodeURIComponent(evil)}&llm=C:%5Cx&python=C:%5Cy&cmd=calc`)
  assert.equal(res.status, 200, res.text)
  const [{ args, cwd }] = seen
  assert.equal(cwd, root)
  assert.deepEqual(args.filter(a => a.startsWith('--')), ['--export', '--llm', '--python', '--out'], 'exactly these four arguments')
  assert.equal(args[0], path.join(root, 'scripts', 'build_distribution.py'))
  assert.equal(args[args.indexOf('--llm') + 1], path.join(root, 'eko-llm'))
  assert.equal(args[args.indexOf('--python') + 1], path.join(root, 'eko-python'))
  const out = args[args.indexOf('--out') + 1]
  assert.equal(path.dirname(out), path.join(root, OUTPUT_DIR))
  assert.match(path.basename(out), /^evil_distribution_/, 'the project name was reduced to a safe file name')
  assert.equal(path.dirname(args[args.indexOf('--export') + 1]), path.join(root, OUTPUT_DIR))
  assert.ok(!fs.existsSync(evil))
})

test('safeName keeps letters, digits, underscore and dash only', () => {
  assert.equal(safeName(encodeURIComponent('Marsa Al Arab (v2)')), 'Marsa_Al_Arab_v2')
  assert.equal(safeName('../../x'), 'x')
  assert.equal(safeName(''), 'project')
  assert.equal(safeName('%E0%A4%A'), 'E0_A4_A')
  assert.equal(safeName('a'.repeat(200)).length, 60)
})

// ── missing, incomplete and invalid packages ──
for (const [label, opts, expect] of [['eko-llm', { llm: false }, /Docker AI package is missing/], ['eko-python', { python: false }, /Python runtime is missing/]]) {
  test(`${label} missing: the status says so, the export is refused (412) and nothing is created`, async () => {
    const root = makeRepo(opts)
    const { call, build } = await serve(root)
    const status = await call('GET', STATUS_URL)
    assert.equal(status.json.ok, false)
    assert.match(status.json.problems.join(' '), expect)
    const res = await build(await exportZip())
    assert.equal(res.status, 412)
    assert.match(res.json.error, expect)
    assert.deepEqual(outputFiles(root), [])
  })
}

test('both packages missing: both are named, with how to prepare each', async () => {
  const root = makeRepo({ llm: false, python: false })
  const problems = packageProblems(root)
  assert.equal(problems.length, 2)
  assert.match(problems[0], /build_llm_package\.py --out eko-llm/)
  assert.match(problems[1], /build_python_runtime\.py --out eko-python/)
  assert.equal((await (await serve(root)).build(await exportZip())).status, 412)
})

test('an eko-llm folder without its image or model file, or with an unreadable manifest, is refused', async () => {
  for (const [label, damage, expect] of [['no model file', r => fs.rmSync(path.join(r, 'eko-llm', 'models.tar')), /incomplete/], ['no image file', r => fs.rmSync(path.join(r, 'eko-llm', 'ollama-image.tar')), /incomplete/],
    ['no manifest', r => fs.rmSync(path.join(r, 'eko-llm', 'manifest.json')), /missing/], ['bad manifest', r => fs.writeFileSync(path.join(r, 'eko-llm', 'manifest.json'), '{not json'), /invalid/],
    ['manifest names a path', r => fs.writeFileSync(path.join(r, 'eko-llm', 'manifest.json'), JSON.stringify({ image_tar: '../x', model_tar: 'models.tar' })), /incomplete/],
    ['no python.exe', r => fs.rmSync(path.join(r, 'eko-python', 'python.exe')), /Python runtime/], ['no site-packages', r => fs.rmSync(path.join(r, 'eko-python', 'site-packages'), { recursive: true }), /Python runtime/]]) {
    const root = makeRepo()
    damage(root)
    const res = await (await serve(root)).build(await exportZip())
    assert.equal(res.status, 412, label)
    assert.match(res.json.error, expect, label)
    assert.deepEqual(outputFiles(root), [], label)
  }
})

test('a checksum mismatch in either package stops the export (422) with the script\'s message, and leaves no ZIP and no upload', async () => {
  for (const [label, file] of [['eko-llm', ['eko-llm', 'models.tar']], ['eko-llm image', ['eko-llm', 'ollama-image.tar']], ['eko-python wheel', ['eko-python', 'wheels', 'a-1.0-py3-none-any.whl']]]) {
    const root = makeRepo()
    fs.appendFileSync(path.join(root, ...file), 'x')                       // damaged after its manifest was written
    const res = await (await serve(root)).build(await exportZip())
    assert.equal(res.status, 422, `${label}: ${res.text}`)
    assert.equal(res.json.ok, false)
    assert.match(res.json.error, /checksum/, label)
    assert.deepEqual(outputFiles(root), [], `${label}: nothing is left behind`)
  }
})

test('a package file not listed in its manifest stops the export too', async () => {
  const root = makeRepo()
  fs.writeFileSync(path.join(root, 'eko-llm', 'stray.bin'), 'x')
  const res = await (await serve(root)).build(await exportZip())
  assert.equal(res.status, 422)
  assert.match(res.json.error, /does not list/)
  assert.deepEqual(outputFiles(root), [])
})

test('an upload that is not a usable project ZIP is refused and cleaned up', async () => {
  const root = makeRepo()
  const { build } = await serve(root)
  let res = await build(Buffer.from('not a zip at all'))
  assert.equal(res.status, 400)
  const { 'backend/main.py': _gone, ...incomplete } = EXPORT_FILES
  res = await build(await exportZip(incomplete))
  assert.equal(res.status, 422)
  assert.match(res.json.error, /not a current Eko-DT export: backend\/main\.py is missing/)
  res = await build(await exportZip({ ...EXPORT_FILES, 'eko-llm/manifest.json': '{}' }))
  assert.equal(res.status, 422)
  assert.match(res.json.error, /already contains eko-llm/)
  assert.deepEqual(outputFiles(root), [])
})

test('a script that cannot run (no Python) or crashes is an error with the reason, never a success', async () => {
  const root = makeRepo()
  let run = async () => ({ code: null, output: '', error: 'spawn python ENOENT' })
  const { build } = await serve(root, (a, c) => run(a, c))
  let res = await build(await exportZip())
  assert.equal(res.status, 422)
  assert.match(res.json.error, /Python was not found/)
  run = async args => { fs.writeFileSync(args[args.indexOf('--out') + 1], 'half'); return { code: 1, output: 'Traceback (most recent call last):\n  File "x", line 1\nOSError: disk full' } }
  res = await build(await exportZip())
  assert.equal(res.status, 422)
  assert.match(res.json.error, /failed unexpectedly: OSError: disk full/)
  run = async () => ({ code: 0, output: '' })                              // "succeeds" but wrote nothing
  assert.equal((await build(await exportZip())).status, 422)
  assert.deepEqual(outputFiles(root), [], 'a half-written ZIP is removed')
})

test('only one distribution is built at a time, and the next one works afterwards', async () => {
  const root = makeRepo()
  let release
  const gate = new Promise(r => { release = r })
  const { build } = await serve(root, async args => { await gate; fs.writeFileSync(args[args.indexOf('--out') + 1], 'zip'); return { code: 0, output: '' } })
  const first = build(await exportZip())
  await new Promise(r => setTimeout(r, 300))
  const second = await build(await exportZip())
  assert.equal(second.status, 409)
  release()
  assert.equal((await first).status, 200)
  assert.equal((await build(await exportZip())).status, 200)
})

// ── who may call it ──
const fakeReq = (headers = {}, remote = '127.0.0.1', method = 'POST', url = BUILD_URL) =>
  ({ method, url, socket: { remoteAddress: remote }, headers: { host: 'localhost:5173', 'x-eko-export': '1', 'content-type': 'application/zip', ...headers } })

test('only local, same-origin requests from the Studio are accepted', () => {
  assert.equal(refusal(fakeReq()), null)
  assert.equal(refusal(fakeReq({ origin: 'http://localhost:5173', 'sec-fetch-site': 'same-origin' })), null)
  assert.equal(refusal(fakeReq({ host: '127.0.0.1:5199' }, '::1')), null)
  assert.equal(refusal(fakeReq({ host: '[::1]:5173' }, '::ffff:127.0.0.1')), null)
  assert.match(refusal(fakeReq({}, '192.168.1.20')), /this machine only/, 'a PC on the network (vite --host listens on it)')
  assert.match(refusal(fakeReq({}, '10.0.0.5')), /this machine only/)
  assert.match(refusal(fakeReq({ host: '192.168.1.5:5173' })), /localhost/, 'the Studio opened by a LAN address')
  assert.match(refusal(fakeReq({ host: 'evil.example' })), /localhost/, 'DNS rebinding')
  assert.match(refusal(fakeReq({ origin: 'https://evil.example' })), /Cross-site/)
  assert.match(refusal(fakeReq({ origin: 'http://localhost:9999' })), /Cross-site/, 'another local site')
  assert.match(refusal(fakeReq({ 'sec-fetch-site': 'cross-site' })), /Cross-site/)
  assert.match(refusal(fakeReq({ 'x-eko-export': undefined })), /Studio export/)
  assert.match(refusal(fakeReq({ 'x-eko-export': '0' })), /Studio export/)
})

test('a refused request never reaches the build: 403, no body read, nothing created', async () => {
  const root = makeRepo()
  let ran = false
  const handler = distributionHandler({ root, run: async () => { ran = true; return { code: 0, output: '' } } })
  for (const req of [fakeReq({}, '192.168.1.20'), fakeReq({ origin: 'https://evil.example' }), fakeReq({ 'x-eko-export': undefined }), fakeReq({}, '192.168.1.20', 'GET', STATUS_URL)]) {
    const res = { statusCode: 0, headersSent: false, headers: {}, setHeader(k, v) { this.headers[k] = v }, end(b) { this.body = b } }
    let nextCalled = false
    handler(req, res, () => { nextCalled = true })
    assert.equal(res.statusCode, 403)
    assert.equal(JSON.parse(res.body).ok, false)
    assert.equal(nextCalled, false)
  }
  assert.equal(ran, false)
  assert.deepEqual(outputFiles(root), [])
})

test('over real HTTP: a wrong Host header, a missing header, a wrong method and a wrong content type are refused', async () => {
  const root = makeRepo()
  const { call, build } = await serve(root)
  assert.equal((await build(await exportZip(), { Host: 'evil.example' })).status, 403)
  assert.equal((await build(await exportZip(), { Origin: 'https://evil.example' })).status, 403)
  assert.equal((await call('POST', BUILD_URL, { body: await exportZip(), headers: { 'Content-Type': 'application/zip', 'X-Eko-Export': '0' } })).status, 403)
  assert.equal((await call('GET', STATUS_URL, { headers: { 'X-Eko-Export': '' } })).status, 403)
  assert.equal((await call('GET', BUILD_URL)).status, 405)
  assert.equal((await call('POST', BUILD_URL, { body: 'x', headers: { 'Content-Type': 'text/plain' } })).status, 415)
  assert.equal((await call('GET', '/something-else')).status, 404, 'other addresses are not ours')
  assert.deepEqual(outputFiles(root), [])
})

// ── development only ──
test('the endpoint is a dev-server plugin only: it is left out of `vite build` and has no preview-server hook', () => {
  const plugin = distributionEndpoint({ root: REPO })
  assert.equal(plugin.apply, 'serve')
  assert.equal(typeof plugin.configureServer, 'function')
  assert.equal('configurePreviewServer' in plugin, false)
  assert.equal('closeBundle' in plugin || 'generateBundle' in plugin, false)
  const config = fs.readFileSync(path.join(REPO, 'vite.config.ts'), 'utf8')
  assert.match(config, /distributionEndpoint\(\{ root: __dirname \}\)/)
  let mounted = 0
  plugin.configureServer({ middlewares: { use: () => { mounted += 1 } } })
  assert.equal(mounted, 1)
})

test('the repository ignores the output, the packages and nothing else new', () => {
  const ignore = fs.readFileSync(path.join(REPO, '.gitignore'), 'utf8').split(/\r?\n/)
  for (const line of ['/export-output/', '/eko-llm/', '/eko-python/']) assert.ok(ignore.includes(line), line)
})

// ── the browser side ──
const respond = (status, body, type = 'application/json') => ({ ok: status >= 200 && status < 300, status, headers: { get: () => type }, json: async () => body })

test('the browser side uses the same two addresses and header as the endpoint', () => {
  assert.equal(client.DISTRIBUTION_STATUS_URL, STATUS_URL)
  assert.equal(client.DISTRIBUTION_BUILD_URL, BUILD_URL)
})

test('before any work the browser side stops with the reason when a package is missing, and never continues without the endpoint', async () => {
  await assert.rejects(() => client.requireDistributionPackages(async () => respond(200, { ok: false, problems: ['The Docker AI package is missing: X.', 'Python missing.'] })), /Docker AI package is missing: X\. Python missing\./)
  await assert.rejects(() => client.requireDistributionPackages(async () => respond(403, { ok: false, error: 'This endpoint answers requests from this machine only.' })), /this machine only/)
  await assert.rejects(() => client.requireDistributionPackages(async () => respond(404, '<html>', 'text/html')), /only available while the Studio runs from `npm run dev`/)
  await assert.rejects(() => client.requireDistributionPackages(async () => { throw new TypeError('network') }), /npm run dev/)
  await client.requireDistributionPackages(async () => respond(200, { ok: true, problems: [] }))
})

test('the browser side posts the ZIP with the Studio header and reports the finished file, or the server\'s reason', async () => {
  const calls = []
  const ok = async (url, init) => { calls.push({ url, init }); return respond(200, { ok: true, path: 'D:\\repo\\export-output\\P_distribution_1.zip', size: 6 * 1024 ** 3, seconds: 200 }) }
  const blob = new Blob(['zip'])
  const got = await client.buildDistribution(blob, 'My Project/x', ok)
  assert.deepEqual(got, { path: 'D:\\repo\\export-output\\P_distribution_1.zip', size: 6 * 1024 ** 3, seconds: 200 })
  assert.equal(calls[0].url, BUILD_URL)
  assert.equal(calls[0].init.method, 'POST')
  assert.equal(calls[0].init.body, blob)
  assert.equal(calls[0].init.headers['X-Eko-Export'], '1')
  assert.equal(calls[0].init.headers['Content-Type'], 'application/zip')
  assert.equal(decodeURIComponent(calls[0].init.headers['X-Eko-Project']), 'My Project/x')
  assert.match(client.distributionMessage(got), /D:\\repo\\export-output\\P_distribution_1\.zip/)
  assert.match(client.distributionMessage(got), /eko-llm and eko-python/)
  await assert.rejects(() => client.buildDistribution(blob, 'P', async () => respond(422, { ok: false, error: 'eko-llm/models.tar does not match its checksum.' })), /does not match its checksum/)
  await assert.rejects(() => client.buildDistribution(blob, 'P', async () => respond(200, { ok: true })), /could not be built/, 'a success without a file is not a success')
  await assert.rejects(() => client.buildDistribution(blob, 'P', async () => respond(404, '<html>', 'text/html')), /npm run dev/)
})

test('the Export with FIN Backend store action now downloads the lightweight ZIP and no longer uses the dev endpoint or the offline packages (the legacy modules stay in the repository)', () => {
  const store = fs.readFileSync(path.join(REPO, 'src', 'store', 'useProjectStore.ts'), 'utf8')
  const start = store.indexOf('exportAsZip: async () => {')
  const end = store.indexOf('exportFinProjectAsZip: async () => {')
  const body = store.slice(start, end)
  assert.ok(!/buildDistribution|requireDistributionPackages|distributionExport/.test(store), 'the store no longer calls the dev-server distribution build')
  assert.match(body, /exportProjectAsZip\(/)
  assert.match(body, /createObjectURL/, 'the ZIP is downloaded from the browser')
  assert.match(body, /exportMessage\(/)
  assert.match(body, /Export failed: /)
  const fin = store.slice(end, store.indexOf('addModelEntry', end))
  assert.match(fin, /createObjectURL/, 'the standalone export still downloads as before')
  const projectDb = fs.readFileSync(path.join(REPO, 'src', 'lib', 'projectDb.ts'), 'utf8')
  const project = projectDb.slice(projectDb.indexOf('export async function exportProjectAsZip'), projectDb.indexOf('export async function exportFinProjectAsZip'))
  assert.ok(!/eko-llm|eko-python|startViewerBat|\/backend\//.test(project), 'the project ZIP names no offline package, no old batch generator and no dev-only /backend/ fetch')
  for (const legacy of ['scripts/build_distribution.py', 'scripts/build_llm_package.py', 'scripts/build_python_runtime.py', 'scripts/build_installer.py', 'src/lib/distributionExport.ts', 'scripts/distributionEndpoint.ts', 'src/lib/startViewerBat.ts', 'installer/EkoDT.iss', 'backend/local_ai_setup.py', 'backend/local_ai_docker.py']) {
    assert.ok(fs.existsSync(path.join(REPO, legacy)), `${legacy} is kept until the retirement is approved`)
  }
})
