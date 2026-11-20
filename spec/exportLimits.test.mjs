import { test } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// The browser export (a JSZip archive: no ZIP64, files read whole into memory) refuses a project that cannot fit, BEFORE anything is read, built or downloaded, and without
// touching the project folder. These tests run the real exporters (esbuild bundle of projectDb.ts) over a recording fake of the project folder whose files only CLAIM to be
// gigabytes: no memory is allocated.

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const src = path.join(root, 'src')
globalThis.indexedDB = { open: () => ({}) }
const out = await build({
  stdin: {
    contents: "export { exportProjectAsZip, exportFinProjectAsZip, measureExportFiles } from '@/lib/projectDb'\nexport * from '@/lib/exportLimits'",
    resolveDir: root,
  },
  bundle: true, format: 'esm', platform: 'node', write: false, alias: { '@': src }, logLevel: 'silent',
})
const M = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'))

const GIB = 1024 ** 3
let fetched = 0
globalThis.fetch = async () => { fetched++; throw new Error('the export must not fetch anything before the size check') }

/** A project folder: files = { 'models/a.frag': bytes, 'textures/t.png': bytes, 'mapassets/x.png': bytes }. Everything that reads, creates or writes is recorded. */
function folder(files) {
  const log = { reads: [], created: [], writes: [] }
  const dirs = {}
  for (const [p, size] of Object.entries(files)) { const [d, f] = p.split('/'); (dirs[d] ||= {})[f] = size }
  const dir = (name, entries) => ({
    async getFileHandle(file, opts) {
      if (opts?.create) { log.created.push(`${name}/${file}`); throw new Error('create is not expected') }
      if (!(file in entries)) throw new Error('NotFound')
      return { async getFile() { return { size: entries[file], async arrayBuffer() { log.reads.push(`${name}/${file}`); return new ArrayBuffer(0) }, stream() { log.reads.push(`${name}/${file}`); throw new Error('read') } } }, async createWritable() { log.writes.push(file); throw new Error('write') } }
    },
  })
  const handle = {
    async getDirectoryHandle(name, opts) {
      if (opts?.create) log.created.push(name)
      if (!(name in dirs)) { if (opts?.create) { dirs[name] = {}; return dir(name, dirs[name]) } throw new Error('NotFound') }
      return dir(name, dirs[name])
    },
    async getFileHandle(file, opts) { if (opts?.create) log.created.push(file); throw new Error('NotFound') },
  }
  return { handle, log }
}
const model = (id, type = 'frag') => ({ modelId: id, originalFileName: id + '.ifc', originalFileSizeBytes: 1, convertedFileSizeBytes: 1, conversionTimeMs: 1, fragFile: `${id}.frag`, addedAt: 1, type })
const meta = (models, extra = {}) => ({ version: 1, projectId: 'p', name: 'P', createdAt: 1, updatedAt: 1, geolocation: null, models, apiSettings: {}, ...extra })

test('the limits are what the ZIP format and the browser allow, with room to spare', () => {
  assert.equal(M.EXPORT_MAX_BYTES, 3 * GIB)
  assert.ok(M.EXPORT_MAX_BYTES < 4 * GIB - 0.9 * GIB, 'more than 0.9 GiB of room under the classic ZIP format\'s 4 GiB')
  assert.ok(M.EXPORT_MAX_FILE_BYTES < 2 * GIB)
})

test('the check passes up to the limit and stops one byte past it, naming the largest file', () => {
  M.checkExportSize([{ name: 'models/a.frag', size: 1.5 * GIB }, { name: 'models/b.frag', size: 1.5 * GIB }])
  M.checkExportSize([])
  assert.throws(() => M.checkExportSize([{ name: 'models/a.frag', size: 1.5 * GIB }, { name: 'models/b.frag', size: 1.5 * GIB + 1 }]), err => {
    assert.equal(err.name, 'ExportTooLargeError')
    assert.match(err.message, /too large for the browser export/)
    assert.match(err.message, /total 3\.0 GB/)
    assert.match(err.message, /at most 3\.0 GB/)
    assert.match(err.message, /largest is models\/b\.frag/)
    assert.match(err.message, /Nothing was exported and the project was not changed/)
    return true
  })
})

test('one file the browser cannot read whole is refused by name, even when the total would fit', () => {
  assert.throws(() => M.checkExportSize([{ name: 'models/huge.frag', size: 2 * GIB }]), /models\/huge\.frag is 2\.0 GB, and the browser export cannot read a single file larger than 2\.0 GB/)
  M.checkExportSize([{ name: 'models/ok.frag', size: M.EXPORT_MAX_FILE_BYTES }])
})

test('the real exports refuse a too-large project before reading, creating, writing or fetching anything', async () => {
  const { handle, log } = folder({ 'models/a.frag': 2 * GIB - 5, 'models/b.frag': 1.2 * GIB })
  for (const exporter of [M.exportProjectAsZip, M.exportFinProjectAsZip]) {
    await assert.rejects(() => exporter(handle, meta([model('a'), model('b')])), err => err.name === 'ExportTooLargeError' && /models\/a\.frag/.test(err.message) && /3\.2 GB/.test(err.message))
  }
  assert.deepEqual(log, { reads: [], created: [], writes: [] }, 'no file was read, no folder or file created, nothing written')
  assert.equal(fetched, 0, 'the viewer and backend files were not even requested')
})

test('measuring counts models, textures, map images and inline textures, and creates nothing when a folder is missing', async () => {
  const { handle, log } = folder({ 'models/a.frag': 100, 'models/g.glb': 50, 'textures/t1.png': 30, 'mapassets/m1.png': 20 })
  const items = await M.measureExportFiles(handle, meta([model('a'), model('g', 'glb'), model('gone')], {
    textures: { h1: { hash: 'h1', src: 'textures/t1.png' }, h2: { hash: 'h2', src: 'textures/missing.png' } },
    materialOverrides: { o1: { id: 'o1', modelId: 'a', textureDataUrl: 'data:image/png;base64,' + 'A'.repeat(4000) }, o2: { id: 'o2', modelId: 'a', textureDataUrl: 'data:image/png;base64,' + 'A'.repeat(4000) } },
    mapConfig: { basemap: { kind: 'void' }, overlays: [] },
    mapAssets: { k: { hash: 'k', src: 'mapassets/m1.png', ext: 'png' } },
  }))
  const by = Object.fromEntries(items.map(i => [i.name, i.size]))
  assert.equal(by['models/a.frag'], 100)
  assert.equal(by['models/g.glb'], 50)
  assert.equal(by['textures/t1.png'], 30)
  assert.ok(!('models/gone.frag' in by) && !('textures/missing.png' in by), 'files that are not on disk are not counted')
  assert.equal(items.filter(i => i.name === 'an inline material texture').length, 1, 'one shared inline texture is counted once')
  const empty = folder({})
  assert.deepEqual(await M.measureExportFiles(empty.handle, meta([model('a')], { textures: { h: { hash: 'h', src: 'textures/t.png' } } })), [])
  assert.deepEqual([log, empty.log].map(l => [l.reads.length, l.created.length, l.writes.length]), [[0, 0, 0], [0, 0, 0]], 'measuring only looks at sizes')
})

test('the store shows the clear message for a failed export, and the browser running out of memory is explained', () => {
  assert.match(M.exportFailureMessage(new M.ExportTooLargeError('too big')), /^too big$/)
  assert.match(M.exportFailureMessage(new RangeError('Array buffer allocation failed')), /ran out of memory.*nothing was exported/i)
  assert.match(M.exportFailureMessage(new Error('QuotaExceededError: quota')), /ran out of memory/)
  assert.equal(M.exportFailureMessage(new Error('Viewer assets not bundled.')), 'Viewer assets not bundled.')
  assert.equal(M.exportFailureMessage('plain'), 'plain')
  const store = fs.readFileSync(path.join(src, 'store', 'useProjectStore.ts'), 'utf8')
  assert.equal((store.match(/exportFailureMessage\(err\)/g) || []).length, 2, 'both ZIP exports report through it')
  const db = fs.readFileSync(path.join(src, 'lib', 'projectDb.ts'), 'utf8')
  for (const fn of ['export async function exportProjectAsZip', 'export async function exportFinProjectAsZip']) {
    const body = db.slice(db.indexOf(fn), db.indexOf(fn) + 400)
    assert.ok(body.indexOf('checkExportSize(') > 0 && body.indexOf('checkExportSize(') < body.indexOf("import('jszip')"), `${fn}: the check comes first`)
  }
})
