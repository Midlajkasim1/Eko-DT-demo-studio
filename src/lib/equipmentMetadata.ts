import type { FragmentsModel, ItemData } from '@thatopen/fragments'

const fields = {
  make: ['Manufacturer', 'ManufacturerName', 'Make'],
  model: ['ModelNumber', 'ModelLabel', 'ManufacturerModelName', 'ModelName', 'Model'],
  serial: ['SerialNumber', 'SerialNo', 'Serial'],
  installed: ['InstallationDate', 'InstalledDate', 'DateInstalled', 'InstalledOn', 'Installed'],
  svc: ['ServiceContractor', 'MaintenanceContractor'],
} as const

export type EquipmentMetadata = Partial<Record<keyof typeof fields, string>>

const keyOf = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, '')
const children = (item: ItemData, name: string) => Array.isArray(item[name]) ? item[name] as ItemData[] : []

function text(attribute: ItemData[string] | undefined) {
  const value = attribute && !Array.isArray(attribute) ? attribute.value : undefined
  const shown = typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
  return /^(?:-|--|—|n\/?a|not recorded|null|<none>)$/i.test(shown) ? '' : shown
}

function valuesFor(item: ItemData, sets: ItemData[]) {
  const values = new Map<string, string>()
  const record = (name: string, value: string) => {
    const key = keyOf(name)
    if (key && value && !values.has(key)) values.set(key, value)
  }
  for (const [name, attr] of Object.entries(item)) record(name, text(attr))
  for (const set of sets) {
    for (const property of children(set, 'HasProperties')) record(text(property.Name), text(property.NominalValue))
  }
  return values
}

export async function readEquipmentMetadata(model: FragmentsModel, guid: string): Promise<EquipmentMetadata | null> {
  const [localId] = await model.getLocalIdsByGuids([guid])
  if (localId == null) return null
  const follow = { attributes: true, relations: true }
  const ignore = { attributes: false, relations: false }
  const [item] = await model.getItemsData([localId], {
    relationsDefault: ignore,
    relations: { IsDefinedBy: follow, IsTypedBy: follow, HasPropertySets: follow, HasProperties: follow, DefinesOccurrence: ignore, ObjectTypeOf: ignore },
  })
  if (!item || text(item._guid) !== guid) return null

  const definitions = children(item, 'IsDefinedBy')
  const types = children(item, 'IsTypedBy').concat(definitions.filter(def => /TYPE$/i.test(text(def._category))))
  const sources = [valuesFor(item, definitions), ...types.map(type => valuesFor(type, children(type, 'HasPropertySets')))]
  const result: EquipmentMetadata = {}
  for (const field of Object.keys(fields) as (keyof EquipmentMetadata)[]) {
    for (const source of sources) {
      const value = fields[field].map(name => source.get(keyOf(name))).find(Boolean)
      if (value) { result[field] = value; break }
    }
  }
  return result
}
