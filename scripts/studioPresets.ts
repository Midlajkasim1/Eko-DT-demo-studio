import fs from 'node:fs'
import path from 'node:path'
import { homedir } from 'node:os'
import { randomUUID } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import {
  editPresetLibrary, presetLayoutFields, STUDIO_PRESETS_ENDPOINT,
  type DashboardPreset, type PresetChange, type PresetLayout,
} from '../src/lib/dashboard/presetLibrary'

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)
const isId = (value: unknown): value is string => typeof value === 'string' && /^[\w-]{1,80}$/.test(value)
const isLoopback = (address: string | undefined) => address === '::1' || /^(?:::ffff:)?127\.\d+\.\d+\.\d+$/.test(address || '')

function presetLayout(value: unknown): PresetLayout {
  if (!isRecord(value) || value.version !== 1 || typeof value.template !== 'string') {
    throw new Error('Choose a valid dashboard layout.')
  }
  const layout = Object.fromEntries(presetLayoutFields.flatMap(key => {
    const item = value[key]
    if (item === undefined) return []
    const valid = ['modules', 'subpages', 'kpis'].includes(key) ? isRecord(item) && Object.values(item).every(v => typeof v === 'boolean')
      : ['pageNames', 'kpiNames'].includes(key) ? isRecord(item) && Object.values(item).every(v => typeof v === 'string')
      : ['lockedPages', 'pageOrder', 'kpiOrder'].includes(key) ? Array.isArray(item) && item.every(v => typeof v === 'string')
      : key === 'version' || typeof item === 'string'
    if (!valid) throw new Error('Choose a valid dashboard layout.')
    return [[key, item]]
  }))
  return layout as PresetLayout
}

function parseChange(value: unknown): PresetChange {
  if (isRecord(value)) {
    if (value.action === 'add' && isRecord(value.preset)) {
      const { id, name, layout } = value.preset
      if (isId(id) && typeof name === 'string' && name.trim() && name.trim().length <= 64) {
        return { action: 'add', preset: { id, name: name.trim(), layout: presetLayout(layout) } }
      }
    }
    if (value.action === 'update' && isId(value.id)) {
      return { action: 'update', id: value.id, layout: presetLayout(value.layout) }
    }
    if (value.action === 'delete' && isId(value.id)) return { action: 'delete', id: value.id }
  }
  throw new Error('Choose a valid preset.')
}

function readPresets(file: string): DashboardPreset[] {
  const contents = fs.readFileSync(file, { encoding: 'utf8', flag: 'r' })
  const presets: unknown = JSON.parse(contents)
  if (!Array.isArray(presets)) throw new Error('Invalid Studio preset library.')
  return presets.map(preset => {
    const change = parseChange({ action: 'add', preset })
    if (change.action !== 'add') throw new Error('Invalid saved preset.')
    return change.preset
  })
}

function listPresets(file: string) {
  try {
    return readPresets(file)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

function savePresets(file: string, change: PresetChange) {
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 })
  const lock = `${file}.lock`
  const temporary = `${file}.${randomUUID()}.tmp`
  const writer = fs.openSync(lock, 'wx', 0o600)
  try {
    const presets = editPresetLibrary(listPresets(file), change)
    fs.writeFileSync(temporary, JSON.stringify(presets, null, 2), { mode: 0o600, flag: 'wx' })
    fs.renameSync(temporary, file)
    return presets
  } finally {
    fs.closeSync(writer)
    fs.rmSync(lock, { force: true })
    fs.rmSync(temporary, { force: true })
  }
}

function respond(res: ServerResponse, status: number, body: object) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(body))
}

function studioPresetsHandler(file: string) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    const host = req.headers.host || ''
    const localHost = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])(:\d+)?$/i.test(host)
    const sameOrigin = ['http://', 'https://'].some(scheme => req.headers.origin === scheme + host)
    if (!isLoopback(req.socket.remoteAddress) || !localHost || (req.headers.origin && !sameOrigin)) {
      return respond(res, 403, { error: 'Studio presets are available on this computer.' })
    }
    if (req.method === 'GET') {
      try {
        return respond(res, 200, { presets: listPresets(file) })
      } catch {
        return respond(res, 500, { error: 'Could not open the Studio preset library.' })
      }
    }
    if (req.method !== 'POST') return respond(res, 405, { error: 'Unsupported preset request.' })
    if (!sameOrigin || !req.headers['content-type']?.startsWith('application/json')) {
      return respond(res, 403, { error: 'Open the Studio to save presets.' })
    }
    let change: PresetChange
    try {
      const chunks: Buffer[] = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 256 * 1024) return respond(res, 413, { error: 'The preset is too large.' })
        chunks.push(chunk)
      }
      change = parseChange(JSON.parse(Buffer.concat(chunks).toString('utf8')))
    } catch {
      return respond(res, 400, { error: 'Choose a valid dashboard preset.' })
    }
    try {
      return respond(res, 200, { presets: savePresets(file, change) })
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
        return respond(res, 409, { error: 'Another window is saving a preset. Try again.' })
      }
      return respond(res, 409, { error: error instanceof Error && !(error as NodeJS.ErrnoException).code
        ? error.message : 'Could not save the Studio preset library.' })
    }
  }
}

export function studioPresetsPlugin(): Plugin {
  const file = process.env.EKO_STUDIO_PRESET_FILE || path.join(homedir(), '.eko-dt', 'dashboard-presets.json')
  const handler = studioPresetsHandler(file)
  return {
    name: 'studio-presets',
    configureServer(server) { server.middlewares.use(STUDIO_PRESETS_ENDPOINT, handler) },
    configurePreviewServer(server) { server.middlewares.use(STUDIO_PRESETS_ENDPOINT, handler) },
  }
}
