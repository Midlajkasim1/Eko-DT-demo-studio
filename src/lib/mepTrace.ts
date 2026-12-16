type RelationData = Record<string, number[]>
type Relations = Map<number, { data?: RelationData }> | Array<[number, { data?: RelationData }]> | Record<string, { data?: RelationData }>
type Attr = { value?: unknown }
type ItemData = Record<string, unknown> & { _category?: Attr; _localId?: Attr; _guid?: Attr; Name?: Attr; HasAssignments?: ItemData[] }

export interface MepModel {
  getItemsOfCategories(categories: RegExp[]): Promise<Record<string, number[]>> | Record<string, number[]>
  getRelations(ids?: number[]): Promise<Relations> | Relations
  getItemsData(ids: number[], config?: object): Promise<ItemData[]> | ItemData[]
}

export interface MepGraph {
  next: Map<number, number[]>
  ports: Map<number, number>
  units: Set<number>
}

export interface MepRun { items: number[]; units: number[] }
export interface MepTrace { start: number; items: number[]; units: number[]; runs: MepRun[]; capped: boolean }

export type MepKind = 'air' | 'water' | 'drain' | 'other'
export interface MepRunSummary {
  system: { name: string; type: string } | null
  kind: MepKind
  count: number
  valves: number
  ends: { name: string; count: number }[]
  units: { localId: number; guid: string | null; name: string }[]
}
export interface MepSummary { total: number; capped: boolean; runs: MepRunSummary[] }

export const TRACE_LIMIT = 600
const PORT = /^IFC(DISTRIBUTIONPORT|PORT)$/
const PROXY = /^IFCBUILDINGELEMENTPROXY$/
const UNIT = /^IFC(FLOWMOVINGDEVICE|ENERGYCONVERSIONDEVICE|FLOWSTORAGEDEVICE|UNITARYEQUIPMENT|AIRTERMINALBOX|AIRTOAIRHEATRECOVERY|BOILER|BURNER|CHILLER|COIL|COMPRESSOR|CONDENSER|COOLEDBEAM|COOLINGTOWER|EVAPORATIVECOOLER|EVAPORATOR|FAN|HEATEXCHANGER|HUMIDIFIER|PUMP|TANK|SPACEHEATER|ENGINE|ELECTRICGENERATOR|ELECTRICMOTOR|TRANSFORMER|ELECTRICDISTRIBUTIONBOARD)$/
const TERMINAL = /^IFC(FLOWTERMINAL|AIRTERMINAL|SANITARYTERMINAL|WASTETERMINAL|STACKTERMINAL|FIRESUPPRESSIONTERMINAL)$/
const VALVE = /^IFC(FLOWCONTROLLER|VALVE|DAMPER)$/

function relationEntries(rels: Relations): Array<[number, RelationData]> {
  const out: Array<[number, RelationData]> = []
  const put = (id: unknown, rec: unknown) => {
    if (rec == null || id == null || typeof rec !== 'object') return
    const data = (rec as { data?: unknown }).data
    out.push([Number(id), (data && typeof data === 'object' ? data : rec) as RelationData])
  }
  if (rels instanceof Map) rels.forEach((v, k) => put(k, v))
  else if (Array.isArray(rels)) for (const pair of rels) put(pair?.[0], pair?.[1])
  else if (rels && typeof rels === 'object') for (const [k, v] of Object.entries(rels)) put(k, v)
  return out
}

export function graphFromPorts(relations: Relations, unitClasses: Set<number> = new Set(), proxies: Set<number> = new Set()): MepGraph {
  const rels = relationEntries(relations)
  const owner = new Map<number, number>()
  const ports = new Map<number, number>()
  for (const [port, rel] of rels) {
    const el = rel.ContainedIn?.[0] ?? rel.Nests?.[0]
    if (el == null) continue
    owner.set(port, el)
    ports.set(el, (ports.get(el) ?? 0) + 1)
  }
  const sets = new Map<number, Set<number>>()
  const join = (a: number, b: number) => {
    let s = sets.get(a)
    if (!s) sets.set(a, s = new Set())
    s.add(b)
  }
  for (const [port, rel] of rels) {
    const a = owner.get(port)
    if (a == null) continue
    for (const peer of [...(rel.ConnectedTo ?? []), ...(rel.ConnectedFrom ?? [])]) {
      const b = owner.get(peer)
      if (b == null || b === a) continue
      join(a, b)
      join(b, a)
    }
  }
  const units = new Set(unitClasses)
  for (const id of proxies) if ((ports.get(id) ?? 0) >= 3) units.add(id)
  return { next: new Map([...sets].map(([k, v]) => [k, [...v]])), ports, units }
}

export function traceFrom(graph: MepGraph, start: number, linked: Set<number> = new Set(), limit = TRACE_LIMIT): MepTrace {
  const isUnit = (id: number) => id !== start && (graph.units.has(id) || linked.has(id))
  const seen = new Set([start])
  const items: number[] = []
  const units: number[] = []
  const queue = [start]
  let capped = false
  for (let i = 0; i < queue.length && !capped; i++) {
    const id = queue[i]
    if (isUnit(id)) {
      units.push(id)
      continue
    }
    for (const n of graph.next.get(id) ?? []) {
      if (seen.has(n)) continue
      if (items.length >= limit) {
        capped = true
        break
      }
      seen.add(n)
      items.push(n)
      queue.push(n)
    }
  }
  const inTrace = new Set(items)
  const taken = new Set([start])
  const runs: MepRun[] = []
  for (const first of graph.next.get(start) ?? []) {
    if (taken.has(first) || !inTrace.has(first)) continue
    taken.add(first)
    const run: MepRun = { items: [first], units: [] }
    for (let i = 0; i < run.items.length; i++) {
      const id = run.items[i]
      if (isUnit(id)) {
        run.units.push(id)
        continue
      }
      for (const n of graph.next.get(id) ?? []) {
        if (!inTrace.has(n) || taken.has(n)) continue
        taken.add(n)
        run.items.push(n)
      }
    }
    runs.push(run)
  }
  runs.sort((a, b) => b.items.length - a.items.length)
  return { start, items, units, runs, capped }
}

const graphs = new WeakMap<object, Promise<MepGraph | null>>()

/** null when the model was converted without ports */
export function readMepGraph(model: MepModel): Promise<MepGraph | null> {
  let hit = graphs.get(model)
  if (!hit) {
    hit = (async () => {
      const byClass = await model.getItemsOfCategories([PORT, UNIT, PROXY])
      const portIds: number[] = []
      const unitIds = new Set<number>()
      const proxyIds = new Set<number>()
      for (const [cls, ids] of Object.entries(byClass)) {
        if (PORT.test(cls)) portIds.push(...ids)
        else if (PROXY.test(cls)) ids.forEach(id => proxyIds.add(id))
        else ids.forEach(id => unitIds.add(id))
      }
      if (!portIds.length) return null
      return graphFromPorts(await model.getRelations(portIds), unitIds, proxyIds)
    })()
    hit.catch(() => graphs.delete(model))
    graphs.set(model, hit)
  }
  return hit
}

const text = (a?: Attr) => (typeof a?.value === 'string' ? a.value : '')
const family = (name: string) => name.split(':')[0].trim() || name
const unitName = (name: string) => {
  const parts = name.split(':').map(p => p.trim()).filter(Boolean)
  if (parts.length < 2) return name
  return /[A-Za-z]{3,}/.test(parts[1]) ? parts[1] : `${parts[0]} ${parts[1]}`
}
export const systemType = (type: string) => type.replace(/^[A-Z]{2,5}_[A-Z]{2,3}_/, '').replace(/_[A-Z0-9]{2,6}$/, '').replace(/_/g, ' ').trim()

export function mediumOf(words: string): MepKind | null {
  if (/soil|waste|drain|vent|sanitary|condensate|storm|rain/i.test(words)) return 'drain'
  if (/chilled|water|chw|lthw|ltr|lts|hws|hwr|cws|refrigerant|pipe|valve/i.test(words)) return 'water'
  if (/air|exhaust|fresh|duct|grille|diffuser|damper|kitchen hood/i.test(words)) return 'air'
  return null
}

export function summarizeRuns(trace: MepTrace, data: Map<number, ItemData>): MepSummary {
  const runs = trace.runs.map(run => {
    const systems = new Map<string, { name: string; type: string; n: number }>()
    const ends = new Map<string, number>()
    let valves = 0
    const names: string[] = []
    for (const id of run.items) {
      const d = data.get(id)
      if (!d) continue
      const cls = text(d._category)
      const name = text(d.Name)
      if (names.length < 6) names.push(name)
      for (const s of d.HasAssignments ?? []) {
        const key = `${text(s.Name)}|${text(s.ObjectType as Attr)}`
        const rec = systems.get(key) ?? { name: text(s.Name), type: systemType(text(s.ObjectType as Attr)), n: 0 }
        rec.n++
        systems.set(key, rec)
      }
      if (run.units.includes(id)) continue
      if (TERMINAL.test(cls)) ends.set(family(name), (ends.get(family(name)) ?? 0) + 1)
      else if (VALVE.test(cls) || /damper|valve/i.test(family(name))) valves++
    }
    const top = [...systems.values()].sort((a, b) => b.n - a.n)[0]
    const kind = mediumOf(top ? `${top.type} ${top.name}` : '') ?? mediumOf(names.join(' ')) ?? 'other'
    return {
      system: top ? { name: top.name, type: top.type } : null,
      kind,
      count: run.items.length,
      valves,
      ends: [...ends].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count),
      units: run.units.map(id => ({ localId: id, guid: (data.get(id)?._guid?.value as string) ?? null, name: unitName(text(data.get(id)?.Name)) })),
    }
  })
  return { total: trace.items.length, capped: trace.capped, runs }
}

export async function describeTrace(model: MepModel, trace: MepTrace): Promise<MepSummary> {
  const data = new Map<number, ItemData>()
  if (trace.items.length) {
    const rows = await model.getItemsData(trace.items, {
      attributesDefault: false,
      attributes: ['Name', 'ObjectType'],
      relations: { HasAssignments: { attributes: true, relations: false } },
      relationsDefault: { attributes: false, relations: false },
    })
    rows.forEach((row, i) => data.set(typeof row?._localId?.value === 'number' ? row._localId.value : trace.items[i], row))
  }
  return summarizeRuns(trace, data)
}
