import type { Box3, Matrix4, Object3D } from 'three'
import { createFcuSchematic } from '@/lib/fcuSchematic'
import { projectAhuSchematic } from '@/lib/ekoAhuSchematic'
import { projectVavSchematic } from '@/lib/ekoVavSchematic'
import { fahuSchematicFor } from '@/lib/ekoFahuSchematic'
import { createMauSchematic } from '@/lib/mauSchematic'
import { createEcoSchematic } from '@/lib/ecoSchematic'
import { createEruSchematic } from '@/lib/eruSchematic'
import type { HvacSchematic } from '@/lib/hvacGeometry'
import { finPointLabelsEnabled, hospitalHvacEnabled, isLiveSchematic } from '@/lib/hospitalHvac'
import type { ProjectApiSettings } from '@/types'

interface SchematicOptions {
  hospitalHvac: boolean
  finPointLabels: boolean
}

type Factory = (box: Box3, matrix: Matrix4, casing: Object3D, options: SchematicOptions) => HvacSchematic | null

const families = {
  FCU: (box, matrix, casing, options) => createFcuSchematic(box, matrix, casing, options),
  AHU: (box, matrix, casing, options) => projectAhuSchematic(options.hospitalHvac, box, matrix, casing),
  FAHU: (box, matrix, casing, options) => fahuSchematicFor(options.hospitalHvac)(box, matrix, casing),
  VAV: (box, matrix, casing, options) => projectVavSchematic(options.hospitalHvac, box, matrix, casing),
  MAHU: (box, matrix, casing) => createMauSchematic(box, matrix, casing),
  ECO: (box, matrix, casing) => createEcoSchematic(box, matrix, casing),
  ERU: (box, matrix, casing) => createEruSchematic(box, matrix, casing),
} satisfies Record<string, Factory>

type Family = keyof typeof families

export function hasEquipmentGraphics(type: string): type is Family {
  return Object.prototype.hasOwnProperty.call(families, type)
}

/** Select the renderer and data capability from this project's saved variant. */
export function resolveEquipmentGraphics(type: string, project?: { apiSettings?: ProjectApiSettings } | null) {
  if (!hasEquipmentGraphics(type)) return null
  const hospitalHvac = hospitalHvacEnabled(project)
  const finPointLabels = type === 'FCU' && finPointLabelsEnabled(project)
  if (type === 'VAV' && !hospitalHvac) return null
  const medicalVariant = hospitalHvac && (type === 'FCU' || type === 'AHU' || type === 'FAHU' || type === 'VAV')
  const create: Factory = families[type]
  return {
    familyId: type.toLowerCase(),
    variantId: medicalVariant ? 'hospital' : finPointLabels ? 'adnoc-point-labels' : 'standard',
    live: isLiveSchematic(type, hospitalHvac),
    create: (box: Box3, matrix: Matrix4, casing: Object3D) => create(box, matrix, casing, { hospitalHvac, finPointLabels }),
  }
}
