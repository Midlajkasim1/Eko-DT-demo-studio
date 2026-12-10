import type { AssetLink, RoomHeatReading, RoomHeatSources } from '@/types'

/** IFC GlobalIds are 22 chars of [0-9A-Za-z_$]. FIN Zinc writes the dollar as \$. */
export function finGuid(id: unknown): string | undefined {
  if (typeof id !== 'string') return undefined
  const text = id.trim().replace(/\\\$/g, '$')
  return /^[0-9A-Za-z_$]{22}$/.test(text) ? text : undefined
}

export const isGuid = (id: unknown): id is string => typeof id === 'string' && /^[0-9A-Za-z_$]{22}$/.test(id)

/** FIN names differ from the dashboard's asset ids by the ast- prefix, spaces and dashes ("FCU ANC09 GF 02") */
export const foldName = (id: string) => (id.startsWith('ast-') ? id.substring(4) : id).toUpperCase().replace(/[^A-Z0-9]/g, '')
export const finRecordRef = (value?: string) => String(value ?? '').trim().split(/\s+/)[0].replace(/^@/, '')

export interface LinkIndex {
  list: AssetLink[]
  byFold: Map<string, AssetLink>
}

/** Equipment and CCTV links. A room name must not take a machine's guid. */
export function indexLinks(links: AssetLink[] | undefined): LinkIndex {
  const list = (links ?? []).filter(l => l.kind !== 'space' && l.equip && isGuid(l.guid))
  return { list, byFold: new Map(list.map(l => [foldName(l.equip), l])) }
}

export interface SpacePin {
  name: string
  guid: string
  element?: string
  /** Storey saved on the space link. Empty until a scan has read it. */
  level?: string
  heatSources?: RoomHeatSources
}

/** Heatmap rooms. Two rooms may share a display name; the GlobalId is the identity. */
export function indexSpaceLinks(links: AssetLink[] | undefined): SpacePin[] {
  return (links ?? [])
    .filter(l => l.kind === 'space' && l.equip && isGuid(l.guid))
    .map(l => ({
      name: l.equip, guid: l.guid, element: l.element,
      ...(l.level ? { level: l.level } : {}),
      ...(l.heatSources ? { heatSources: l.heatSources } : {}),
    }))
}

/** Room label from the model: "EXAM ROOM 12" when the long name and the name differ. */
export function spaceLabel(el: { name?: string; longName?: string; objectType?: string; guid?: string }): string {
  const long = (el.longName || '').trim()
  const name = (el.name || '').trim()
  if (long && name && foldName(long) !== foldName(name)) return `${long} ${name}`
  return long || name || (el.objectType || '').trim() || el.guid || ''
}

/** Words that name each equipment type in a model element's name, type or class */
const TYPE_WORDS: Record<string, string[]> = {
  FCU: ['FCU', 'FAN COIL'],
  AHU: ['AHU', 'AIR HANDLING'],
  FAHU: ['FAHU', 'FRESH AIR'],
  MAHU: ['MAHU', 'MAU', 'MAKE UP AIR', 'MAKEUP AIR'],
  ECO: ['ECO', 'ECOLOGY'],
  VAV: ['VAV'],
  EF: ['EF', 'EXHAUST'],
  PUMP: ['PUMP'],
  HWRP: ['PUMP'],
  LIFT: ['LIFT', 'ELEVATOR', 'IFCTRANSPORTELEMENT'],
  METER: ['METER', 'PMU', 'IFCFLOWMETER'],
  SMDB: ['SMDB', 'DISTRIBUTION BOARD', 'IFCELECTRICDISTRIBUTIONBOARD'],
  MCC: ['MCC', 'MOTOR CONTROL'],
  EMCC: ['EMCC', 'MCC'],
  ATS: ['ATS', 'TRANSFER SWITCH'],
  FACP: ['FACP', 'FIRE ALARM'],
  FM200: ['FM200', 'FM 200'],
  CCTV: ['CCTV', 'CAMERA', 'IFCAUDIOVISUALAPPLIANCE', 'IFCCOMMUNICATIONSAPPLIANCE'],
}

export const KNOWN_TYPES = Object.keys(TYPE_WORDS)

export interface ModelElement {
  guid: string
  name: string
  longName?: string
  objectType: string
  tag: string
  category: string
  modelName: string
  level?: string
  elevation?: number
}

const ORDINALS = ['GROUND', 'FIRST', 'SECOND', 'THIRD', 'FOURTH', 'FIFTH', 'SIXTH', 'SEVENTH', 'EIGHTH', 'NINTH', 'TENTH']

/** Floor number from a level name: basements below 0, roof 1000, NaN if none */
export function levelRank(name: string): number {
  const words = name.toUpperCase()
    .replace(/([A-Z])(\d)/g, '$1 $2')
    .replace(/(\d)([A-Z])/g, '$1 $2')
    .split(/[^A-Z0-9]+/)
    .filter(Boolean)
  const has = (...w: string[]) => w.some(x => words.includes(x))
  const num = words.find(w => /^\d+$/.test(w))
  const n = num === undefined ? undefined : parseInt(num, 10)
  const mezz = has('MEZZANINE', 'MEZZ') ? 0.5 : 0
  if (has('ROOF', 'RF', 'TERRACE', 'PENTHOUSE')) return 1000
  if (has('BASEMENT', 'CELLAR', 'BSMT', 'B')) return -(n || 1) + mezz
  if (has('LG', 'LGF') || (has('LOWER') && has('GROUND'))) return -0.5
  if (has('UG', 'UGF') || (has('UPPER') && has('GROUND'))) return 0.5
  if (has('GROUND', 'GF', 'G')) return mezz
  const ordinal = ORDINALS.findIndex(o => words.includes(o))
  if (ordinal >= 0) return ordinal + mezz
  if (n === undefined) return mezz || NaN
  return n + mezz
}

/** Bottom to top: by elevation when every level has one, else by name */
export function sortLevels<T extends { key: string; elevation?: number }>(levels: T[]): T[] {
  const named = levels.filter(l => l.key)
  const byElevation = named.length > 0 && named.every(l => l.elevation !== undefined)
  const rank = (l: T) => {
    const r = levelRank(l.key)
    return Number.isNaN(r) ? Infinity : r
  }
  const out = [...named].sort((a, b) =>
    (byElevation ? (a.elevation as number) - (b.elevation as number) : rank(a) - rank(b))
    || a.key.localeCompare(b.key, undefined, { numeric: true }))
  return [...out, ...levels.filter(l => !l.key)]
}

/** The FIN equipment fields the linking screen reads */
export interface LinkEquipment {
  name: string
  floor?: string
  type?: string
  bimId?: string
  finId?: string
  cctv?: boolean
}

export function isCctv(eq: { name: string; category?: string; tags?: string[]; type?: string }): boolean {
  return eq.category === 'cctv' || !!eq.tags?.includes('cctv') || (eq.type || '').toLowerCase() === 'cctv' || /cctv/i.test(eq.name)
}

export interface Suggestion {
  guid: string
  score: number
  reason: string
}

/** The type a new link starts with: a known name prefix (FCU-…), else FIN's own type */
export function defaultType(eq: LinkEquipment, nameWords = false): string {
  const prefix = eq.name.toUpperCase().match(/^[A-Z]+[0-9]*/)?.[0] ?? ''
  if (TYPE_WORDS[prefix]) return prefix
  const letters = prefix.replace(/[0-9]+$/, '')
  if (TYPE_WORDS[letters]) return letters
  const fin = (eq.type || '').toUpperCase()
  if (fin && fin !== 'OTHER') return fin
  // Only a project with Hospital HVAC graphics on (nameWords); every other project keeps the first letters, as before.
  if (!nameWords) return letters
  // "HOSPITAL_AHU_01": the type is a whole word inside the name, not its first letters. Only when FIN gave no type of its own.
  // A meter named after what it feeds (PMU03_MAHU_…) is still a meter.
  const words = tokens(eq.name)
  return (/^PMU\d*$/.test(words[0] ?? '') ? undefined : words.find(t => TYPE_WORDS[t])) ?? letters
}

const tokens = (s: string) => s.toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean)
// Only whole numbers count: the 1 in "SSO1" is not unit 01
const numbers = (toks: string[]) => toks.filter(t => /^\d+$/.test(t)).map(t => String(parseInt(t, 10)))

export interface PreparedElement {
  el: ModelElement
  folds: string[]
  hay: string
  tokens: Set<string>
  numbers: Set<string>
}

/** Done once per model scan, not once per equipment */
export function prepareElements(elements: ModelElement[]): PreparedElement[] {
  return elements.map(el => {
    const text = `${el.name} ${el.objectType} ${el.tag}`
    // Revit names are "Family:Type:Id"; the type part is usually the equipment's own name
    const parts = [el.name, el.objectType, el.tag, ...el.name.split(':'), ...el.objectType.split(':')]
    const toks = tokens(text)
    return {
      el,
      folds: [...new Set(parts.map(foldName).filter(Boolean))],
      hay: ` ${tokens(`${text} ${el.category}`).join(' ')} `,
      tokens: new Set(toks),
      numbers: new Set(numbers(toks)),
    }
  })
}

function scoreOne(eq: LinkEquipment, eqFold: string, eqTokens: string[], eqLastNumber: string | undefined, words: string[], p: PreparedElement): Suggestion | null {
  if (p.folds.includes(eqFold)) return { guid: p.el.guid, score: 0.99, reason: 'Same name' }
  const shared = eqTokens.filter(t => p.tokens.has(t)).length
  const contains = eqFold.length >= 4 && p.folds.some(f => f.includes(eqFold))
  if (!shared && !contains) return null
  const typeHit = words.length ? (words.some(w => p.hay.includes(` ${w} `)) ? 1 : 0) : 0.5
  const numberHit = eqLastNumber === undefined ? 0.5 : p.numbers.has(eqLastNumber) ? 1 : 0
  let score = 0.45 * (shared / eqTokens.length) + 0.3 * typeHit + 0.25 * numberHit
  if (contains) score = Math.max(score, 0.9)
  else if (words.length && !typeHit) score *= 0.7
  // A different unit number is a different unit, however close the rest of the name is
  if (eqLastNumber !== undefined && !numberHit) score = Math.min(score, 0.4)
  const why = contains ? [`Name contains ${eq.name}`] : [`${shared}/${eqTokens.length} name parts`]
  if (typeHit === 1) why.push('type')
  if (numberHit === 1) why.push('number')
  return { guid: p.el.guid, score: Math.round(score * 100) / 100, reason: why.join(', ') }
}

/** The likeliest model elements for one FIN equipment, best first */
export function suggest(eq: LinkEquipment, elements: PreparedElement[], limit = 3, min = 0.5, nameWords = false): Suggestion[] {
  const bimId = finGuid(eq.bimId)
  if (bimId && elements.some(p => p.el.guid === bimId)) {
    return [{ guid: bimId, score: 1, reason: 'FIN bimId tag' }]
  }
  const eqFold = foldName(eq.name)
  const eqTokens = tokens(eq.name)
  if (!eqFold || !eqTokens.length) return []
  const nums = numbers(eqTokens)
  const words = TYPE_WORDS[defaultType(eq, nameWords)] ?? []
  const out: Suggestion[] = []
  for (const p of elements) {
    const s = scoreOne(eq, eqFold, eqTokens, nums[nums.length - 1], words, p)
    if (s && s.score >= min) out.push(s)
  }
  return out.sort((a, b) => b.score - a.score).slice(0, limit)
}

/** Per FIN equipment: its own bimId, then name likeness */
export function suggestAll(finList: LinkEquipment[], prepared: PreparedElement[], present: Set<string> | null, nameWords = false): Map<string, Suggestion[]> {
  const out = new Map<string, Suggestion[]>()
  const known = new Set(prepared.map(p => p.el.guid))
  for (const eq of finList) {
    const key = foldName(eq.name)
    const bimId = finGuid(eq.bimId)
    if (bimId && !known.has(bimId) && present?.has(bimId)) out.set(key, [{ guid: bimId, score: 1, reason: 'FIN bimId tag' }])
    else out.set(key, prepared.length ? suggest(eq, prepared, 3, 0.5, nameWords) : [])
  }
  return out
}

/** "CCTV Camera_C_mbii · Fixed · 2541507" from a Revit "Family:Type:Id" name */
export function elementLabel(el: { name?: string; objectType?: string; category?: string; guid?: string }): string {
  const parts = (el.name || '').split(':').map(p => p.trim()).filter(Boolean)
  return parts.join(' · ') || el.objectType || el.category || el.guid || ''
}

export const typeWords = (type: string): string[] => TYPE_WORDS[type.toUpperCase()] ?? []

/** Links for every unlinked equipment whose best suggestion clears the bar, one element per equipment, best scores first */
export function bestMatches(
  unlinked: LinkEquipment[],
  suggestions: Map<string, Suggestion[]>,
  taken: Set<string>,
  min = 0.8,
): { eq: LinkEquipment; s: Suggestion }[] {
  const pairs = unlinked.flatMap(eq => (suggestions.get(foldName(eq.name)) ?? []).filter(s => s.score >= min).map(s => ({ eq, s })))
  pairs.sort((a, b) => b.s.score - a.s.score)
  const used = new Set(taken)
  const done = new Set<string>()
  const out: { eq: LinkEquipment; s: Suggestion }[] = []
  for (const pair of pairs) {
    const key = foldName(pair.eq.name)
    if (done.has(key) || used.has(pair.s.guid)) continue
    done.add(key)
    used.add(pair.s.guid)
    out.push(pair)
  }
  return out
}

function csvCells(line: string): string[] {
  const cells: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quoted) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++ }
      else if (c === '"') quoted = false
      else cur += c
    } else if (c === '"') quoted = true
    else if (c === ',') { cells.push(cur); cur = '' }
    else cur += c
  }
  cells.push(cur)
  return cells.map(c => c.trim())
}

const HEAT_SOURCE_COLUMNS = {
  temperatureSource: 'temp',
  humiditySource: 'hum',
  co2Source: 'comfort',
  energySource: 'energy',
} as const satisfies Record<string, RoomHeatReading>
type HeatSourceColumn = keyof typeof HEAT_SOURCE_COLUMNS
const heatSourceColumns = Object.keys(HEAT_SOURCE_COLUMNS) as HeatSourceColumn[]
const LINK_COLUMNS = ['equip', 'guid', 'type', 'finId', 'element', 'kind', 'room', 'level', 'clip', 'view', 'servedRoomGuids'] as const
const CSV_COLUMNS = [...LINK_COLUMNS, ...heatSourceColumns] as const

/** Six numbers: camera position, then the point it looks at. */
export function poseOf(text: string): { position: [number, number, number]; target: [number, number, number] } | undefined {
  const n = String(text || '').trim().split(/[\s,;/]+/).map(Number)
  if (n.length !== 6 || n.some(v => !Number.isFinite(v))) return undefined
  return { position: [n[0], n[1], n[2]], target: [n[3], n[4], n[5]] }
}

export function poseText(view?: { position?: number[]; target?: number[] }): string {
  const p = view?.position
  const t = view?.target
  if (!p || !t || p.length !== 3 || t.length !== 3) return ''
  return [...p, ...t].map(n => String(Math.round(n * 1000) / 1000)).join(' ')
}

function linkFrom(rec: Record<string, unknown>, nameWords: boolean): AssetLink | string {
  const kindText = String(rec.kind ?? '').trim().toLowerCase()
  const kind = kindText === 'space' ? 'space' as const : kindText === 'cctv' ? 'cctv' as const : undefined
  const guid = finGuid(rec.guid ?? rec.bimId)
  const heatSources: RoomHeatSources = {}
  if (kind === 'space') {
    const saved = rec.heatSources as Record<string, unknown> | undefined
    for (const column of heatSourceColumns) {
      const reading = HEAT_SOURCE_COLUMNS[column]
      const text = rec[column] ?? saved?.[reading]
      if (typeof text === 'string' && text.trim()) heatSources[reading] = text.trim()
    }
  }
  const hasReadings = Object.keys(heatSources).length > 0
  const equip = String(rec.equip ?? rec.name ?? rec.id ?? '').trim() ||
    (hasReadings ? String(rec.element ?? '').trim() || guid || '' : '')
  if (!equip) return kind === 'space' ? 'a space link has no heatmap name' : 'a link has no equipment name'
  if (!guid) return `"${equip}" has no valid IFC GlobalId`
  const link: AssetLink = {
    equip,
    guid,
    type: kind === 'space' ? 'SPACE' : (String(rec.type ?? '').trim() || (kind === 'cctv' ? 'CCTV' : defaultType({ name: equip }, nameWords))),
    ...(kind ? { kind } : {}),
  }
  if (rec.finId) link.finId = String(rec.finId).trim()
  if (rec.element) link.element = String(rec.element).trim()
  if (kind === 'cctv' && isGuid(String(rec.room ?? '').trim())) link.room = String(rec.room).trim()
  if (kind === 'space' && rec.level) link.level = String(rec.level).trim()
  if (hasReadings) link.heatSources = heatSources
  if (!kind && rec.servedRoomGuids != null) {
    const input = rec.servedRoomGuids
    const items = typeof input === 'string' ? input.trim().split(/\s+/).filter(Boolean) : input
    if (!Array.isArray(items)) return `"${equip}" has an invalid served rooms list`
    const guids = items.map(finGuid)
    if (!guids.every(isGuid)) return `"${equip}" has an invalid served room GlobalId`
    link.servedRoomGuids = [...new Set(guids)]
  }
  const clip = String(rec.clip ?? '').trim()
  if (kind === 'cctv' && isClipName(clip)) link.clip = clip
  const view = kind === 'cctv' ? poseOf(String(rec.view ?? '')) : undefined
  if (view) link.view = view
  return link
}

export const CLIPS =['V1', 'V2', 'V3', 'V4', 'V5', 'V6', 'V7']

/** A video file name in static/dashboard/assets/video without .mp4, or 'none' */
export const isClipName = (s: string) => /^[\w .()-]{1,80}$/.test(s) && s.trim() === s

/** The clips in the video folder; the seven demo names when the folder can't be listed */
export async function listClips(): Promise<{ names: string[]; listed: boolean }> {
  try {
    const res = await fetch('/static/dashboard/assets/video/clips.json', { cache: 'no-store' })
    const names = res.ok ? (await res.json() as unknown[]).filter((n): n is string => typeof n === 'string' && isClipName(n) && n !== 'none') : null
    if (names) return { names, listed: true }
  } catch { /* not served by the Studio's dev server */ }
  return { names: CLIPS, listed: false }
}

/** CCTV_01 → V1 … CCTV_07 → V7, CCTV_08 → V1 */
export function defaultClip(name: string): string {
  const n = Number((name.match(/\d+/g) ?? []).pop())
  const i = Number.isFinite(n) && n > 0 ? n - 1 : [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7)
  return CLIPS[i % CLIPS.length]
}

/** A JSON list of links, the old { name: { bimId, type } } table, or CSV with an equip,guid header. kind=space marks a heatmap room, kind=cctv a camera. */
export function parseLinks(text: string, nameWords = false): { links?: AssetLink[]; error?: string } {
  const trimmed = text.trim()
  if (!trimmed) return { error: 'Nothing to import.' }
  const out: AssetLink[] = []
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    let parsed: unknown
    try {
      parsed = JSON.parse(trimmed)
    } catch (e) {
      return { error: `Invalid JSON. ${e instanceof Error ? e.message : ''}`.trim() }
    }
    if (Array.isArray(parsed)) {
      for (const rec of parsed) {
        const link = typeof rec === 'object' && rec ? linkFrom(rec as Record<string, unknown>, nameWords) : 'every entry must be an object'
        if (typeof link === 'string') return { error: `Not imported: ${link}.` }
        out.push(link)
      }
    } else if (parsed && typeof parsed === 'object') {
      // Old table: entries with no element only carried a type, so they are not links
      for (const [equip, rec] of Object.entries(parsed as Record<string, { bimId?: unknown; type?: unknown }>)) {
        if (!rec || !finGuid(rec.bimId)) continue
        const link = linkFrom({ equip, guid: rec.bimId, type: rec.type }, nameWords)
        if (typeof link !== 'string') out.push(link)
      }
    }
  } else {
    const lines = trimmed.split(/\r?\n/).filter(l => l.trim())
    const header = csvCells(lines[0]).map(h => h.toLowerCase())
    const col = Object.fromEntries(CSV_COLUMNS.map(c => [c, header.indexOf(c.toLowerCase())]))
    if (col.equip < 0 || col.guid < 0) return { error: 'The CSV needs a header row with at least equip and guid.' }
    for (const [i, line] of lines.slice(1).entries()) {
      const cells = csvCells(line)
      const rec = Object.fromEntries(CSV_COLUMNS.filter(c => col[c] >= 0).map(c => [c, cells[col[c]] ?? '']))
      const link = linkFrom(rec, nameWords)
      if (typeof link === 'string') return { error: `Not imported: line ${i + 2}: ${link}.` }
      out.push(link)
    }
  }
  return out.length ? { links: out } : { error: 'No links found.' }
}

/** Imported equipment and cameras replace the same name. Imported spaces replace the same GlobalId. */
export function mergeLinks(current: AssetLink[], incoming: AssetLink[]): { links: AssetLink[]; added: number; replaced: number } {
  const equip = new Map(current.filter(l => l.kind !== 'space').map(l => [foldName(l.equip), l]))
  const spaces = new Map(current.filter(l => l.kind === 'space').map(l => [l.guid, l]))
  let added = 0
  let replaced = 0
  for (const link of incoming) {
    if (link.kind === 'space') {
      if (spaces.has(link.guid)) replaced++
      else added++
      spaces.set(link.guid, link)
    } else {
      const key = foldName(link.equip)
      const previous = equip.get(key)
      if (previous) replaced++
      else added++
      const previousRef = finRecordRef(previous?.finId)
      const nextRef = finRecordRef(link.finId)
      const keepRooms = link.kind !== 'cctv' && previous?.kind !== 'cctv' && previous?.servedRoomGuids
        && link.servedRoomGuids === undefined && (!previousRef || !nextRef || previousRef === nextRef)
      equip.set(key, keepRooms
        ? { ...link, finId: link.finId || previous.finId, servedRoomGuids: previous.servedRoomGuids }
        : link)
    }
  }
  return { links: [...equip.values(), ...spaces.values()], added, replaced }
}

export function linksToCsv(links: AssetLink[]): string {
  const columns = links.some(l => l.kind === 'space') ? CSV_COLUMNS : LINK_COLUMNS
  const cell = (v: string | undefined) => (/[",\n]/.test(v ?? '') ? `"${(v ?? '').replace(/"/g, '""')}"` : v ?? '')
  const value = (l: AssetLink, c: typeof CSV_COLUMNS[number]) => {
    if (c === 'view') return poseText(l.view)
    if (c === 'servedRoomGuids') return l.servedRoomGuids?.join(' ')
    if (c in HEAT_SOURCE_COLUMNS) return l.heatSources?.[HEAT_SOURCE_COLUMNS[c as HeatSourceColumn]]
    return l[c]
  }
  return [columns.join(','), ...links.map(l => columns.map(c => cell(value(l, c))).join(','))].join('\n') + '\n'
}
