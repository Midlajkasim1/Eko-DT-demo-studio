import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// "Export with FIN Backend" is the lightweight, online-first distribution (src/lib/lightDistribution.ts): one ZIP made in the browser from export-assets.json
// (scripts/exportAssets.ts), with the three launchers, the guide, the file check, SHA256SUMS.txt, and none of the old offline packages. These tests build the REAL
// projectDb.exportProjectAsZip (esbuild) against the repository's real backend and launcher files, write the ZIP to disk, extract it with Python's zipfile (and, on
// Windows, with Expand-Archive) into a clean folder and check it from there.

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = path.join(root, 'src')
const python = ['python', 'python3'].find(p => spawnSync(p, ['--version']).status === 0)

async function load(contents) {
  const out = await build({ stdin: { contents, resolveDir: root }, bundle: true, format: 'esm', platform: 'node', write: false, alias: { '@': src }, logLevel: 'silent' })
  return import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))
}

// idb-keyval opens its database when projectDb is imported; a stand-in is all this test needs
globalThis.indexedDB = { open: () => ({}) }
const A = await load("export { buildExportAssets, withLineEndings } from './scripts/exportAssets.ts'\nexport * from './src/lib/backendExport.ts'")
const L = await load("export { exportProjectAsZip, exportFinProjectAsZip } from '@/lib/projectDb'\nexport { default as JSZip } from 'jszip'\nexport { sha256Plain, sha256Hex } from '@/lib/checksums'\nexport { validateExportAssets, loadExportAssets } from '@/lib/exportAssets'\n"
  + "export { exportMessage, CHECKSUMS_FILE } from '@/lib/lightDistribution'\nexport { exportedSiteConfig, toBackendSettings } from '@/lib/finSettings'")

const assets = A.buildExportAssets(root)

// ── the assets ───────────────────────────────────────────────────────────────

test('every backend, config and launcher file the export ships is read from the repository, with the line endings its platform needs', () => {
  for (const name of [...A.BACKEND_EXPORT_FILES, A.BACKEND_CONFIG_FILE]) assert.equal(typeof assets.backend[name], 'string', `backend/${name}`)
  assert.deepEqual(Object.keys(assets.root).sort(), [...A.DISTRIBUTION_ROOT_FILES].sort())
  for (const [name, f] of Object.entries(assets.root)) {
    if (/\.(bat|ps1)$/.test(name)) assert.ok(/\r\n/.test(f.text) && !/[^\r]\n/.test(f.text), `${name} is CRLF`)
    else assert.ok(!f.text.includes('\r'), `${name} is LF`)
    assert.equal(f.executable, /\.(sh|command)$/.test(name), `${name} executable bit`)
  }
  // a CR in these breaks the Mac and Linux launchers whatever the checkout's core.autocrlf does
  for (const name of ['local_ai/bootstrap_uv.sh', 'local_ai/uv-pins.txt', 'local_ai/tool-pins.txt', 'requirements.lock']) assert.ok(!assets.backend[name].includes('\r'), `${name} is LF`)
  assert.ok(assets.root['Start_Viewer_Linux.sh'].text.startsWith('#!/bin/sh\n') && assets.root['Start_Viewer_Mac.command'].text.startsWith('#!/bin/sh\n'))
  assert.ok(JSON.stringify(assets).length < 4 * 1024 ** 2, 'the assets are small')
})

test('the shipped files never include the old offline setup, and the launchers name no offline package, Docker Desktop or other AI endpoint', () => {
  assert.ok(!Object.keys(assets.backend).some(n => /^(local_ai_setup|local_ai_docker)\.py$|eko-llm|eko-python/.test(n)))
  for (const [name, f] of Object.entries(assets.root)) {
    if (!/^Start_Viewer/.test(name)) continue
    assert.ok(!/eko-llm|eko-python|Docker Desktop|11434|ollama\s+(pull|serve|run)|local_ai_setup/i.test(f.text), `${name} names nothing legacy`)
    assert.match(f.text, /local_ai\.cli run/, `${name} runs the new setup`)
    assert.match(f.text, /EKO_DT_DATA/)
  }
  assert.match(assets.root['Start_Viewer_Windows.bat'].text, /bootstrap_uv\.ps1/)
  assert.match(assets.root['Start_Viewer_Mac.command'].text, /bootstrap_uv\.sh/)
  assert.match(assets.root['Start_Viewer_Linux.sh'].text, /bootstrap_uv\.sh/)
})

test('a listed file that is missing stops the build instead of shipping a partial export', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'eko-assets-'))
  try {
    fs.cpSync(path.join(root, 'backend'), path.join(tmp, 'backend'), { recursive: true, filter: s => !/__pycache__|[\\/](tests|doc_cache|models|static)([\\/]|$)/.test(s) })
    fs.cpSync(path.join(root, 'launchers'), path.join(tmp, 'launchers'), { recursive: true })
    assert.ok(Object.keys(A.buildExportAssets(tmp).backend).length > 40, 'a complete copy builds')
    fs.rmSync(path.join(tmp, 'backend', 'local_ai', 'windows_setup.py'))
    assert.throws(() => A.buildExportAssets(tmp), /backend\/local_ai\/windows_setup\.py is missing/)
    fs.rmSync(path.join(tmp, 'launchers', 'Start_Viewer_Mac.command'))
    fs.cpSync(path.join(root, 'backend', 'local_ai', 'windows_setup.py'), path.join(tmp, 'backend', 'local_ai', 'windows_setup.py'))
    assert.throws(() => A.buildExportAssets(tmp), /launchers\/Start_Viewer_Mac\.command is missing/)
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
})

test('the client refuses assets that are absent, of another format or incomplete, and says how to get them', async () => {
  const ok = (body, status = 200) => async () => ({ ok: status === 200, status, json: async () => body })
  await assert.rejects(() => L.loadExportAssets(async () => { throw new TypeError('offline') }), /npm run build/)
  await assert.rejects(() => L.loadExportAssets(ok({}, 404)), /npm run build/)
  await assert.rejects(() => L.loadExportAssets(ok({ format: 99, backend: {}, root: {} })), /npm run build/)
  const partial = JSON.parse(JSON.stringify(assets))
  delete partial.backend['local_ai/cli.py']
  await assert.rejects(() => L.loadExportAssets(ok(partial)), /backend\/local_ai\/cli\.py is missing/)
  const noLauncher = JSON.parse(JSON.stringify(assets))
  delete noLauncher.root['Start_Viewer_Linux.sh']
  await assert.rejects(() => L.loadExportAssets(ok(noLauncher)), /Start_Viewer_Linux\.sh is missing/)
  const full = await L.loadExportAssets(ok(JSON.parse(JSON.stringify(assets))))
  assert.equal(full.format, A.EXPORT_ASSETS_FORMAT)
})

// ── checksums ────────────────────────────────────────────────────────────────

test('the plain SHA-256 (used where the browser has no crypto.subtle) equals Node\'s for every padding case', async () => {
  const sizes = [0, 1, 3, 54, 55, 56, 57, 63, 64, 65, 119, 120, 127, 128, 129, 1000, 65536, 100003]
  for (const n of sizes) {
    const data = crypto.randomBytes(n)
    const want = crypto.createHash('sha256').update(data).digest('hex')
    assert.equal(L.sha256Plain(new Uint8Array(data)), want, `plain, ${n} bytes`)
    assert.equal(await L.sha256Hex(new Uint8Array(data)), want, `hex, ${n} bytes`)
  }
  const view = Buffer.concat([Buffer.alloc(7), crypto.randomBytes(300)]).subarray(7)       // a view with a byte offset, as JSZip returns
  assert.equal(L.sha256Plain(new Uint8Array(view)), crypto.createHash('sha256').update(view).digest('hex'))
  assert.equal(L.sha256Plain(new Uint8Array(0)), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
})

// ── the export itself ────────────────────────────────────────────────────────

const MODEL = crypto.randomBytes(40_000)
const touched = []          // anything an export creates in the project folder: must stay empty
const handle = {
  async getDirectoryHandle(name, opts) { if (opts?.create) touched.push(name); return { getFileHandle: async name => { if (name !== 'm1.frag') throw new Error('NotFound'); return { getFile: async () => ({ arrayBuffer: async () => MODEL.buffer.slice(MODEL.byteOffset, MODEL.byteOffset + MODEL.length) }) } } } },
  async getFileHandle(name, opts) { if (opts?.create) touched.push(name); throw new Error('NotFound') },
}
const meta = { projectId: 'p1', name: 'Test Project', models: [{ modelId: 'm1', type: 'frag', name: 'm1.frag' }], apiSettings: { finBaseUrl: 'https://fin.example', finProjectName: 'ekoHospital' }, renderSettings: {} }
const viewer = [
  { path: 'index.html', content: Buffer.from('<studio>').toString('base64') },
  { path: 'viewer.html', content: Buffer.from('<viewer>').toString('base64') },
  { path: 'assets/viewer-1.js', content: Buffer.from('console.log(1)').toString('base64') },
]
globalThis.fetch = async url => {
  const u = String(url).split('?')[0]
  if (u === '/viewer-assets.json') return { ok: true, status: 200, json: async () => viewer }
  if (u === '/export-assets.json') return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(assets)) }
  return { ok: false, status: 404, json: async () => ({}), text: async () => '' }
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'eko-light-'))
process.on('exit', () => fs.rmSync(work, { recursive: true, force: true }))
const blob = await L.exportProjectAsZip(handle, meta)
const zipPath = path.join(work, 'export.zip')
fs.writeFileSync(zipPath, Buffer.from(await blob.arrayBuffer()))

const PY_LIST = `
import json, sys, zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    print(json.dumps([[i.filename, i.file_size, i.compress_size, (i.external_attr >> 16) & 0o777, i.is_dir()] for i in z.infolist()]))
`
const listing = JSON.parse(spawnSync(python, ['-I', '-c', PY_LIST, zipPath], { encoding: 'utf8' }).stdout || '[]')
const names = listing.filter(e => !e[4]).map(e => e[0])

test('the ZIP holds the project, the backend, the viewer, the three launchers, the guide and the checksums', () => {
  assert.ok(python, 'python is needed for these checks')
  for (const need of ['Start_Viewer_Windows.bat', 'Start_Viewer_Mac.command', 'Start_Viewer_Linux.sh', 'Start_Here.txt', 'Verify_Files.bat', 'Verify_Files.ps1', 'SHA256SUMS.txt',
    'backend/main.py', 'backend/config.json', 'backend/requirements.txt', 'backend/requirements.lock', 'backend/project.json', 'backend/models/m1.frag', 'backend/static/viewer.html',
    'backend/static/assets/viewer-1.js', 'backend/local_ai/cli.py', 'backend/local_ai/windows_setup.py', 'backend/local_ai/macos_setup.py', 'backend/local_ai/linux_setup.py',
    'backend/local_ai/bootstrap_uv.ps1', 'backend/local_ai/bootstrap_uv.sh', 'backend/local_ai/tool-pins.txt', 'backend/local_ai/uv-pins.txt']) {
    assert.ok(names.includes(need), `${need} is in the ZIP`)
  }
  assert.ok(!names.includes('backend/static/index.html'), 'the Studio\'s own entry page is not shipped')
})

test('the ZIP contains no Ollama image, model file, Python runtime, offline archive, Docker Desktop or old offline setup', () => {
  const banned = /^(eko-llm|eko-python)\/|\.(tar|tar\.gz|tgz|gguf|safetensors|whl|exe|msi|dmg|pkg|wsl)$|(^|\/)python(\.exe)?$|local_ai_setup\.py|local_ai_docker\.py|DockerDesktopInstaller|models\.tar|ollama-image/i
  assert.deepEqual(names.filter(n => banned.test(n)), [])
  const total = listing.reduce((s, e) => s + e[1], 0)
  assert.ok(total < MODEL.length + 6 * 1024 ** 2, `the ZIP holds only the application and the project (${total} bytes uncompressed)`)
  assert.ok(blob.size < MODEL.length + 3 * 1024 ** 2, `the ZIP itself is small (${blob.size} bytes)`)
})

test('the launchers are executable in the ZIP, the others are not', () => {
  const mode = n => listing.find(e => e[0] === n)[3]
  assert.equal(mode('Start_Viewer_Mac.command') & 0o111, 0o111)
  assert.equal(mode('Start_Viewer_Linux.sh') & 0o111, 0o111)
  assert.equal(mode('Start_Viewer_Windows.bat') & 0o111, 0)
  assert.equal(mode('backend/main.py') & 0o111, 0)
})

test('SHA256SUMS.txt lists exactly the other files: one fewer line than the ZIP has files, itself excluded, none missing, no duplicates', () => {
  const ex = path.join(work, 'sums')
  spawnSync(python, ['-I', '-c', 'import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', zipPath, ex])
  const lines = fs.readFileSync(path.join(ex, 'SHA256SUMS.txt'), 'utf8').split('\n').filter(Boolean)
  const listed = lines.map(l => l.split('  ').slice(1).join('  '))
  assert.equal(new Set(listed).size, listed.length, 'no file is listed twice')
  assert.ok(!listed.includes('SHA256SUMS.txt'), 'the list does not contain itself')
  assert.equal(names.length, listed.length + 1, 'the ZIP holds the listed files plus SHA256SUMS.txt')
  assert.deepEqual(names.filter(n => n !== 'SHA256SUMS.txt').sort(), [...listed].sort(), 'every other file of the ZIP is listed, and nothing else is')
  assert.ok(lines.every(l => /^[0-9a-f]{64}  \S/.test(l)), 'the format sha256sum -c and Verify_Files.ps1 read')
})

test('config.json follows the project like before and never carries the operator\'s local settings', () => {
  const ex = path.join(work, 'cfg')
  spawnSync(python, ['-I', '-c', 'import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', zipPath, ex])
  const cfg = JSON.parse(fs.readFileSync(path.join(ex, 'backend', 'config.json'), 'utf8'))
  assert.equal(cfg.chat.local_ai, 'auto')
  assert.equal(cfg.chat.base_url, 'http://127.0.0.1:11435/v1', 'the shipped AI endpoint is the managed one')
  assert.ok(!JSON.stringify(cfg.chat).includes('11434'), 'the native Ollama port is nowhere in the shipped chat settings')
  assert.ok(!names.some(n => /config\.local/.test(n)))
  const project = JSON.parse(fs.readFileSync(path.join(ex, 'backend', 'project.json'), 'utf8'))
  assert.equal(project.apiSettings.finDirectMode, false)
  assert.equal(project.apiSettings.finBaseUrl, 'https://fin.example')
  // the installed backend serves what the Studio sends at sign-in (main.py _bundled_project), not the raw apiSettings
  assert.deepEqual(project.backendSettings, JSON.parse(JSON.stringify(L.toBackendSettings(project.apiSettings))))
  assert.equal(project.backendSettings.finBaseUrl, 'https://fin.example')
})

const CHECK = `
import hashlib, os, sys
root = sys.argv[1]
listed = {}
for line in open(os.path.join(root, 'SHA256SUMS.txt'), encoding='utf-8'):
    h, p = line.rstrip('\\n').split('  ', 1)
    listed[p] = h
actual = set()
for d, _, fs_ in os.walk(root):
    for f in fs_:
        actual.add(os.path.relpath(os.path.join(d, f), root).replace(os.sep, '/'))
assert 'SHA256SUMS.txt' in actual
missing = sorted(set(listed) - actual)
extra = sorted(actual - set(listed) - {'SHA256SUMS.txt'})
bad = [p for p in listed if p in actual and hashlib.sha256(open(os.path.join(root, p), 'rb').read()).hexdigest() != listed[p]]
print(len(listed), missing, extra, bad)
sys.exit(1 if missing or extra or bad else 0)
`

test('a clean extraction checks out against SHA256SUMS.txt (every file listed, none missing, none damaged), and a damaged file is caught', () => {
  assert.ok(python)
  const ex = path.join(work, 'clean')
  assert.equal(spawnSync(python, ['-I', '-c', 'import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', zipPath, ex]).status, 0)
  const ok = spawnSync(python, ['-I', '-c', CHECK, ex], { encoding: 'utf8' })
  assert.equal(ok.status, 0, ok.stdout + ok.stderr)
  assert.ok(Number(ok.stdout.split(' ')[0]) >= 50, 'many files are listed')
  fs.appendFileSync(path.join(ex, 'backend', 'main.py'), '#')
  const damaged = spawnSync(python, ['-I', '-c', CHECK, ex], { encoding: 'utf8' })
  assert.equal(damaged.status, 1)
  assert.match(damaged.stdout, /backend\/main\.py/)
})

test('the extracted backend compiles and its setup package imports on this platform', () => {
  assert.ok(python)
  const ex = path.join(work, 'compile')
  spawnSync(python, ['-I', '-c', 'import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', zipPath, ex])
  const code = `
import compileall, sys
backend = sys.argv[1]
assert compileall.compile_dir(backend, quiet=2, force=True, workers=1), 'a backend file does not compile'
sys.path.insert(0, backend)
import local_ai.cli, local_ai.windows_setup, local_ai.macos_setup, local_ai.linux_setup, local_ai.python_env, local_ai.setup_manager, config_overlay
from local_ai import constants as C
assert C.BASE_URL == 'http://127.0.0.1:11435' and C.HOST_PORT == 11435
print('ok')
`
  const got = spawnSync(python, ['-I', '-c', code, path.join(ex, 'backend')], { encoding: 'utf8', cwd: work })
  assert.equal(got.status, 0, got.stderr)
  assert.match(got.stdout, /ok/)
  // every backend module the exported files import is in the export: a fresh interpreter starts the backend's own modules
  const mods = spawnSync(python, ['-I', '-c', 'import sys; sys.path.insert(0, sys.argv[1]); import eko_chat, eko_chat_llm, eko_chat_planner, notifications, workorders, point_control, fin_client; print("ok")', path.join(ex, 'backend')],
    { encoding: 'utf8', cwd: work })
  assert.equal(mods.status, 0, mods.stderr)
})

test('Windows\' own Expand-Archive extracts the ZIP and the result passes the file check', { skip: process.platform !== 'win32' }, () => {
  const ex = path.join(work, 'expand')
  const got = spawnSync('powershell', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${zipPath}' -DestinationPath '${ex}'`], { encoding: 'utf8' })
  assert.equal(got.status, 0, got.stderr)
  const check = spawnSync(python, ['-I', '-c', CHECK, ex], { encoding: 'utf8' })
  assert.equal(check.status, 0, check.stdout + check.stderr)
  const ps = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(ex, 'Verify_Files.ps1')], { encoding: 'utf8' })
  assert.equal(ps.status, 0, ps.stdout + ps.stderr)
  assert.match(ps.stdout, /All \d+ files are intact\. \(SHA256SUMS\.txt is the list itself/)
})

test('the export message says what is, and is not, inside and what the first start does', () => {
  const m = L.exportMessage(15 * 1024 ** 2)
  assert.match(m, /15 MB/)
  assert.match(m, /does not contain the AI model or Docker/)
  assert.match(m, /Start_Viewer_Windows\.bat/)
  assert.match(m, /first start downloads/)
  assert.match(L.exportMessage(2.5 * 1024 ** 3), /2\.5 GB/)
})

test('an export only READS the project folder: it creates no folder or file there, even when textures and map images are listed but their folders are missing', async () => {
  assert.deepEqual(touched, [], 'the export above created nothing in the project folder')
  const created = []
  const thin = {
    async getDirectoryHandle(name, opts) {
      if (opts?.create) created.push(name)
      if (name !== 'models') throw new DOMException('not found', 'NotFoundError')
      return handle.getDirectoryHandle(name)
    },
    async getFileHandle(name, opts) { if (opts?.create) created.push(name); throw new Error('NotFound') },
  }
  const withAssets = { ...meta, textures: { h1: { hash: 'h1', src: 'textures/h1.png' } }, mapConfig: { basemap: { kind: 'void' }, overlays: [] }, mapAssets: { k: { hash: 'k', src: 'mapassets/k.png', ext: 'png' } } }
  const again = await L.exportProjectAsZip(thin, withAssets)
  assert.ok(again.size > 1000, 'the export still works')
  assert.deepEqual(created, [], 'nothing was created in the project folder')
})

// ── the built viewer: without dist/ the dev server still serves viewer-assets.json, holding only templates/, static/ and map/ (the client's broken ZIP) ──

test('the FIN standalone ZIP holds the built viewer as its index.html with its assets, and not the Studio\'s entry page', async () => {
  const zip = await L.JSZip.loadAsync(await (await L.exportFinProjectAsZip(handle, meta)).arrayBuffer())
  assert.equal(await zip.file('index.html').async('string'), '<viewer>', 'index.html is the viewer, not the Studio')
  assert.ok(zip.file('assets/viewer-1.js'), 'the viewer\'s script is shipped')
  assert.ok(!zip.file('viewer.html'))
})

test('both exports refuse a missing viewer build with a clear message, before reading the project', async () => {
  const devWithoutDist = [
    { path: 'templates/index.html', content: Buffer.from('<dashboard>').toString('base64') },
    { path: 'static/css/overlay.css', content: Buffer.from('a{}').toString('base64') },
    { path: 'map/regions/x.png', content: '' },
  ]
  const broken = {
    'no dist/ (the dev server without a build)': { ok: true, status: 200, json: async () => devWithoutDist },
    'no viewer.html': { ok: true, status: 200, json: async () => viewer.filter(f => f.path !== 'viewer.html') },
    'no assets/': { ok: true, status: 200, json: async () => viewer.filter(f => !f.path.startsWith('assets/')) },
    'viewer-assets.json not found': { ok: false, status: 404, json: async () => ({}) },
    'viewer-assets.json not JSON': { ok: true, status: 200, json: async () => { throw new SyntaxError('Unexpected token <') } },
  }
  const real = globalThis.fetch
  try {
    for (const [why, response] of Object.entries(broken)) {
      globalThis.fetch = async url => String(url).startsWith('/viewer-assets.json') ? response : real(url)
      for (const exporter of [L.exportProjectAsZip, L.exportFinProjectAsZip]) {
        const reads = []
        const watched = { ...handle, getDirectoryHandle: async (name, opts) => { const d = await handle.getDirectoryHandle(name, opts); return { getFileHandle: async f => { const fh = await d.getFileHandle(f); return { getFile: async () => { const file = await fh.getFile(); return { size: MODEL.length, arrayBuffer: async () => { reads.push(f); return file.arrayBuffer() } } } } } } } }
        await assert.rejects(() => exporter(watched, meta), /The viewer is not built: viewer\.html or its assets\/ files are missing\. Run `npm run build`/, `${exporter.name}: ${why}`)
        assert.deepEqual(reads, [], `${exporter.name}: ${why}: no model was read`)
      }
    }
  } finally { globalThis.fetch = real }
})

// ── moved from the removed legacy specs (startViewerBat.test.mjs, distributionEndpoint.test.mjs): what is still true of the export ──

test('every file of the setup package is exported, and config.json opts in to the setup without overriding an administrator', () => {
  for (const f of fs.readdirSync(path.join(root, 'backend', 'local_ai')).filter(n => /\.(py|txt|sh|ps1)$/.test(n))) assert.ok(A.BACKEND_EXPORT_FILES.includes('local_ai/' + f), `local_ai/${f} is exported`)
  assert.ok(A.BACKEND_EXPORT_FILES.includes('requirements.lock'))
  const base = { project_name: 'x', chat: { enabled: false, provider: 'rules', model: 'qwen3:4b', allowed_projects: ['a'] } }
  const cfg = L.exportedSiteConfig(base, {})
  assert.equal(cfg.chat.local_ai, 'auto')
  assert.deepEqual({ ...cfg.chat, local_ai: undefined }, { ...base.chat, local_ai: undefined }, 'the other chat settings are the repo file\'s')
  assert.equal(L.exportedSiteConfig({ ...base, chat: { ...base.chat, local_ai: 'off' } }, {}).chat.local_ai, 'off')
  assert.equal(L.exportedSiteConfig({ ...base, chat: { ...base.chat, local_ai: 'auto' } }, {}).chat.local_ai, 'auto')
  assert.deepEqual(L.exportedSiteConfig({ project_name: 'x' }, {}).chat, { local_ai: 'auto' })
  assert.equal(base.chat.local_ai, undefined, 'the input is not modified')
})

test('no part of an export can write config.local.json: not the file list, not the zip code, not the launchers', () => {
  assert.ok(A.BACKEND_EXPORT_FILES.includes('config_overlay.py'), 'the overlay the backend needs is exported')
  assert.ok(!A.BACKEND_EXPORT_FILES.some(f => /config\.local/.test(f)))
  const source = fs.readFileSync(path.join(root, 'src', 'lib', 'projectDb.ts'), 'utf8')
  const writes = [...source.matchAll(/zip\.(?:file|folder)\(([^)]*)\)/g)].map(m => m[1])
  assert.ok(writes.length > 5, 'the export\'s writes were found')
  assert.ok(!writes.some(w => /config\.local/.test(w)), 'projectDb.ts never adds config.local.json to the zip')
  for (const [name, file] of Object.entries(assets.root)) {
    if (/^Start_Viewer/.test(name)) assert.ok(!/config\.local/.test(file.text), `${name} never writes, copies or deletes it`)
  }
  assert.match(fs.readFileSync(path.join(root, '.gitignore'), 'utf8'), /backend\/config\.local\.json/, 'and a developer\'s own copy is never committed')
})

test('the Export with FIN Backend store action downloads the lightweight ZIP, and nothing in the export code uses the dev endpoint, the offline packages or the old batch generator', () => {
  const store = fs.readFileSync(path.join(root, 'src', 'store', 'useProjectStore.ts'), 'utf8')
  const start = store.indexOf('exportAsZip: async () => {')
  const end = store.indexOf('exportFinProjectAsZip: async () => {')
  const body = store.slice(start, end)
  assert.ok(!/buildDistribution|requireDistributionPackages|distributionExport/.test(store), 'the store does not call the dev-server distribution build')
  assert.match(body, /exportProjectAsZip\(/)
  assert.match(body, /createObjectURL/, 'the ZIP is downloaded from the browser')
  assert.match(body, /exportMessage\(/)
  assert.match(body, /Export failed: /)
  const fin = store.slice(end, store.indexOf('addModelEntry', end))
  assert.match(fin, /createObjectURL/, 'the standalone export downloads as before')
  const db = fs.readFileSync(path.join(root, 'src', 'lib', 'projectDb.ts'), 'utf8')
  const project = db.slice(db.indexOf('export async function exportProjectAsZip'), db.indexOf('export async function exportFinProjectAsZip'))
  assert.ok(!/eko-llm|eko-python|startViewerBat|\/backend\//.test(project), 'the project ZIP names no offline package, no old batch generator and no dev-only /backend/ fetch')
  for (const file of ['src/lib/projectDb.ts', 'src/lib/lightDistribution.ts', 'src/lib/exportAssets.ts', 'src/lib/exportLimits.ts', 'src/store/useProjectStore.ts', 'scripts/exportAssets.ts']) {
    const text = fs.readFileSync(path.join(root, file), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')      // comments may explain what is not used
    assert.ok(!/from ['"][^'"]*(distributionExport|startViewerBat|distributionEndpoint)['"]/.test(text), `${file} imports none of the legacy export modules`)
  }
})

test('the old dev-only distribution endpoint, its client, the old generated BAT, the Docker Desktop based setup modules and the offline packaging scripts are gone: no file, no plugin, no route, no package script', () => {
  for (const gone of ['scripts/distributionEndpoint.ts', 'src/lib/distributionExport.ts', 'spec/distributionEndpoint.test.mjs', 'src/lib/startViewerBat.ts', 'spec/startViewerBat.test.mjs',
    'backend/local_ai_docker.py', 'backend/local_ai_setup.py', 'scripts/build_llm_package.py', 'scripts/build_python_runtime.py', 'scripts/build_distribution.py']) {
    assert.ok(!fs.existsSync(path.join(root, gone)), `${gone} is removed`)
  }
  const vite = fs.readFileSync(path.join(root, 'vite.config.ts'), 'utf8')
  assert.ok(!/distributionEndpoint|__eko/.test(vite), 'vite.config.ts registers no distribution endpoint')
  assert.match(vite, /exportAssetsPlugin\(\)/, 'while the plugin that publishes export-assets.json is still registered')
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
  assert.ok(!/distributionEndpoint|startViewerBat/.test(JSON.stringify(pkg.scripts)), 'no package script runs a removed spec')
  assert.match(pkg.scripts['test:export-distribution'], /lightDistribution\.test\.mjs/)
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'node_modules' || e.name === '__pycache__' ? [] : walk(path.join(dir, e.name))) : [path.join(dir, e.name)])
  const offenders = [...walk(path.join(root, 'src')), ...walk(path.join(root, 'scripts')), path.join(root, 'vite.config.ts')]
    .filter(f => /\.(ts|tsx|mjs|js|py)$/.test(f)).filter(f => /\/__eko\/|build-distribution|distribution-status/.test(fs.readFileSync(f, 'utf8')))
  assert.deepEqual(offenders.map(f => path.relative(root, f)), [], 'no source names the removed routes')
})

test('the old BAT generator left no trace in the source, and the three current launchers are what the export ships', () => {
  const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => e.isDirectory() ? (e.name === 'node_modules' || e.name === '__pycache__' ? [] : walk(path.join(dir, e.name))) : [path.join(dir, e.name)])
  const offenders = [...walk(path.join(root, 'src')), ...walk(path.join(root, 'scripts')), path.join(root, 'vite.config.ts')]
    .filter(f => /\.(ts|tsx|mjs|js)$/.test(f)).filter(f => /startViewerWindowsBat|LOCAL_AI_HELPER/.test(fs.readFileSync(f, 'utf8')))
  assert.deepEqual(offenders.map(f => path.relative(root, f)), [], 'nothing refers to the generator\'s exports')
  for (const launcher of ['Start_Viewer_Windows.bat', 'Start_Viewer_Mac.command', 'Start_Viewer_Linux.sh']) {
    assert.ok(fs.existsSync(path.join(root, 'launchers', launcher)), `launchers/${launcher} exists`)
    assert.ok(A.DISTRIBUTION_ROOT_FILES.includes(launcher), `${launcher} is in the export list`)
    assert.ok(typeof assets.root[launcher]?.text === 'string' && assets.root[launcher].text.length > 200, `${launcher} is in the published assets`)
  }
})

test('the frozen installer stays in the repository, marked deprecated, with its builder (Option C); it is not part of the lightweight export', () => {
  for (const kept of ['installer/EkoDT.iss', 'installer/precheck.ps1', 'installer/Setup_Local_AI.bat', 'installer/README.md', 'scripts/build_installer.py', 'scripts/vm_acceptance_runbook.txt', 'scripts/vm_collect_evidence.ps1']) {
    assert.ok(fs.existsSync(path.join(root, kept)), `${kept} is kept until a replacement installer exists`)
  }
  assert.match(fs.readFileSync(path.join(root, 'installer', 'README.md'), 'utf8'), /DEPRECATED \/ LEGACY/)
  assert.match(fs.readFileSync(path.join(root, 'scripts', 'build_installer.py'), 'utf8'), /DEPRECATED \/ LEGACY/)
  assert.ok(![...Object.keys(assets.backend), ...Object.keys(assets.root)].some(n => /installer|EkoDT\.iss|build_installer/i.test(n)), 'nothing of the installer is exported')
})
