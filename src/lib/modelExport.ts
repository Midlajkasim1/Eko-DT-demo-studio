import type { CategoryGroup, StoreyGroup } from '@/lib/modelTree'

export interface ExportSourceModel {
  getItemsData(localIds: number[], config?: unknown): Promise<unknown[]>
}

export interface ExportItem {
  id: number
  category: string | null
  level: string
  elevation: number | null
}

export interface ExportSource {
  modelName: string
  model: ExportSourceModel
  items: ExportItem[]
}

export type PropertyValue = string | number | boolean

export interface ExportedElement {
  model: string
  globalId: string
  ifcClass: string
  name: string
  type: string
  tag: string
  level: string
  levelElevation: number | null
  properties?: Record<string, Record<string, PropertyValue>>
}

export interface ExportOptions {
  withProperties: boolean
  onProgress?: (done: number, total: number) => void
}

type Row = Record<string, unknown>

const CORE_CHUNK = 2000
const PROPERTY_CHUNK = 250
const ATTRIBUTE_SET = 'Attributes'
const CORE_ATTRIBUTES = new Set(['Name', 'ObjectType', 'Tag'])

const isRow = (v: unknown): v is Row => !!v && typeof v === 'object' && !Array.isArray(v)
const list = (row: Row, key: string): Row[] => (Array.isArray(row[key]) ? (row[key] as unknown[]).filter(isRow) : [])

function primitive(v: unknown): PropertyValue | undefined {
  const raw = isRow(v) && 'value' in v ? v.value : v
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : undefined
  if (typeof raw === 'boolean') return raw
  if (typeof raw === 'string') return raw.trim() === '' ? undefined : raw
  return undefined
}

const text = (row: Row, key: string): string => {
  const v = primitive(row[key])
  return v === undefined ? '' : String(v)
}

/** A single value, an enumerated or list value, or a quantity's LengthValue / AreaValue / ... */
function propertyValue(prop: Row): PropertyValue | undefined {
  const nominal = primitive(prop.NominalValue)
  if (nominal !== undefined) return nominal
  for (const key of ['EnumerationValues', 'ListValues']) {
    const values = Array.isArray(prop[key]) ? (prop[key] as unknown[]).map(primitive).filter(v => v !== undefined) : []
    if (values.length) return values.join('; ')
  }
  for (const key of Object.keys(prop)) {
    if (key !== 'NominalValue' && /Value$/.test(key)) {
      const v = primitive(prop[key])
      if (v !== undefined) return v
    }
  }
  return undefined
}

function addSets(target: Record<string, Record<string, PropertyValue>>, sets: Row[], overwrite: boolean) {
  for (const set of sets) {
    const setName = text(set, 'Name')
    if (!setName) continue
    const props = [...list(set, 'HasProperties'), ...list(set, 'Quantities')]
    for (const prop of props) {
      const name = text(prop, 'Name')
      const value = propertyValue(prop)
      if (!name || value === undefined) continue
      const bucket = (target[setName] ??= {})
      if (overwrite || !(name in bucket)) bucket[name] = value
    }
  }
}

const isTypeObject = (row: Row) => /TYPE$/i.test(text(row, '_category'))
const isPropertySet = (row: Row) => /^IFC(PROPERTYSET|ELEMENTQUANTITY)$/i.test(text(row, '_category'))

/** Own attributes beyond the core columns, then the type's sets, then the element's own sets, which win */
export function propertiesOf(row: Row): Record<string, Record<string, PropertyValue>> {
  const out: Record<string, Record<string, PropertyValue>> = {}
  for (const [key, v] of Object.entries(row)) {
    if (key.startsWith('_') || CORE_ATTRIBUTES.has(key)) continue
    const value = primitive(v)
    if (value !== undefined) (out[ATTRIBUTE_SET] ??= {})[key] = value
  }
  const definitions = list(row, 'IsDefinedBy')
  const types = [...list(row, 'IsTypedBy'), ...definitions.filter(isTypeObject)]
  for (const type of types) addSets(out, list(type, 'HasPropertySets'), false)
  addSets(out, definitions.filter(isPropertySet), true)
  return out
}

const FOLLOW = { attributes: true, relations: true }
const IGNORE = { attributes: false, relations: false }

const CORE_CONFIG = {
  attributesDefault: false,
  attributes: [...CORE_ATTRIBUTES],
  relationsDefault: IGNORE,
}

const PROPERTY_CONFIG = {
  attributesDefault: true,
  relationsDefault: IGNORE,
  relations: {
    IsDefinedBy: FOLLOW,
    IsTypedBy: FOLLOW,
    HasPropertySets: FOLLOW,
    HasProperties: FOLLOW,
    Quantities: FOLLOW,
    DefinesOccurrence: IGNORE,
    ObjectTypeOf: IGNORE,
    HasAssociations: IGNORE,
  },
}

export async function readExportElements(sources: ExportSource[], options: ExportOptions): Promise<ExportedElement[]> {
  const total = sources.reduce((n, s) => n + s.items.length, 0)
  const chunkSize = options.withProperties ? PROPERTY_CHUNK : CORE_CHUNK
  const out: ExportedElement[] = []
  let done = 0
  options.onProgress?.(0, total)
  for (const source of sources) {
    for (let i = 0; i < source.items.length; i += chunkSize) {
      const chunk = source.items.slice(i, i + chunkSize)
      const rows = await source.model.getItemsData(chunk.map(item => item.id), options.withProperties ? PROPERTY_CONFIG : CORE_CONFIG)
      chunk.forEach((item, j) => {
        const row = isRow(rows[j]) ? rows[j] as Row : {}
        out.push({
          model: source.modelName,
          globalId: text(row, '_guid'),
          ifcClass: text(row, '_category') || item.category || '',
          name: text(row, 'Name'),
          type: text(row, 'ObjectType'),
          tag: text(row, 'Tag'),
          level: item.level,
          levelElevation: item.elevation,
          ...(options.withProperties ? { properties: propertiesOf(row) } : {}),
        })
      })
      done += chunk.length
      options.onProgress?.(done, total)
    }
  }
  return out
}

export function exportItems(
  storeys: StoreyGroup[],
  only?: (storey: StoreyGroup, group: CategoryGroup) => boolean,
  skip?: (group: CategoryGroup, id: number) => boolean,
): ExportItem[] {
  const items: ExportItem[] = []
  for (const storey of storeys) {
    const elevation = storey.elevation === null ? null : Math.round(storey.elevation * 1e6) / 1e6
    for (const group of storey.categories) {
      if (only && !only(storey, group)) continue
      for (const id of group.ids) {
        if (group.hidden.has(id) || skip?.(group, id)) continue
        items.push({ id, category: group.category, level: storey.unassigned ? '' : storey.name, elevation })
      }
    }
  }
  return items
}

const CORE_COLUMNS: [string, (e: ExportedElement) => PropertyValue | null][] = [
  ['Model', e => e.model],
  ['GlobalId', e => e.globalId],
  ['IFC class', e => e.ifcClass],
  ['Name', e => e.name],
  ['Type', e => e.type],
  ['Tag', e => e.tag],
  ['Level', e => e.level],
  ['Level elevation', e => e.levelElevation],
]

function csvCell(value: PropertyValue | null | undefined): string {
  const s = value === null || value === undefined ? '' : String(value)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function elementsToCsv(elements: ExportedElement[]): string {
  const propertyColumns = new Map<string, [string, string]>()
  for (const e of elements) {
    for (const [set, props] of Object.entries(e.properties ?? {})) {
      for (const prop of Object.keys(props)) propertyColumns.set(`${set}.${prop}`, [set, prop])
    }
  }
  const extra = [...propertyColumns.entries()].sort(([a, [setA]], [b, [setB]]) => {
    if ((setA === ATTRIBUTE_SET) !== (setB === ATTRIBUTE_SET)) return setA === ATTRIBUTE_SET ? -1 : 1
    return a.localeCompare(b)
  })
  const head = [...CORE_COLUMNS.map(([label]) => label), ...extra.map(([label]) => label)]
  const lines = [head.map(csvCell).join(',')]
  for (const e of elements) {
    const cells = [
      ...CORE_COLUMNS.map(([, value]) => value(e)),
      ...extra.map(([, [set, prop]]) => e.properties?.[set]?.[prop]),
    ]
    lines.push(cells.map(csvCell).join(','))
  }
  return lines.join('\n') + '\n'
}

export interface ExportMeta {
  project: string
  scope: string
  includesHidden: boolean
  exportedAt?: string
}

export function elementsToJson(elements: ExportedElement[], meta: ExportMeta): string {
  return JSON.stringify({
    project: meta.project,
    scope: meta.scope,
    exportedAt: meta.exportedAt ?? new Date().toISOString(),
    includesHidden: meta.includesHidden,
    models: [...new Set(elements.map(e => e.model))],
    elementCount: elements.length,
    elements,
  }, null, 2) + '\n'
}

export const modelLabel = (fileName: string): string =>
  (fileName.split(/[/\\]/).pop() || fileName).replace(/\.(ifc|frag|glb|gltf)$/i, '')

export function exportFileName(...parts: string[]): string {
  return parts
    .map(p => p.replace(/[^\p{L}\p{N}._-]+/gu, '_').replace(/^_+|_+$/g, ''))
    .filter(Boolean)
    .join('-') || 'model-elements'
}

export const exportText = (format: 'csv' | 'json', elements: ExportedElement[], meta: ExportMeta): string =>
  format === 'csv' ? '\uFEFF' + elementsToCsv(elements) : elementsToJson(elements, meta)

export function downloadFile(content: Blob | string, fileName: string, mime: string): void {
  const url = URL.createObjectURL(typeof content === 'string' ? new Blob([content], { type: mime }) : content)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
