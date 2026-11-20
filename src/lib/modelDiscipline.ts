export type LayerId = 'all' | 'arch' | 'elec' | 'int' | 'mech' | 'str' | 'plumb' | 'firefight' | 'firesafe' | 'firealarm'

export const TOKEN: Record<string, Exclude<LayerId, 'all'>> = {
  AR: 'arch', ARCH: 'arch', ARC: 'arch',
  ST: 'str', STR: 'str', STRUCT: 'str', STRUCTURAL: 'str', STEEL: 'str', SS: 'str',
  EL: 'elec', EE: 'elec', ELEC: 'elec',
  IN: 'int', INT: 'int', ID: 'int',
  ME: 'mech', MEP: 'mech', HVAC: 'mech', HV: 'mech',
  PL: 'plumb', PLUMB: 'plumb', PLUMBING: 'plumb',
  FF: 'firefight', FS: 'firefight', FIREFIGHT: 'firefight', FIREFIGHTING: 'firefight',
  FIRESAFE: 'firesafe', FIRESAFETY: 'firesafe',
  FA: 'firealarm', FIREALARM: 'firealarm', FIREALARMS: 'firealarm',
}

export const FIRE_NEXT: Record<string, Exclude<LayerId, 'all'>> = {
  FIGHTING: 'firefight',
  PROTECTION: 'firefight',
  SAFETY: 'firesafe',
  ALARM: 'firealarm',
  ALARMS: 'firealarm',
}

const MENU: Exclude<LayerId, 'all'>[] = ['arch', 'elec', 'int', 'mech', 'str', 'plumb', 'firefight', 'firesafe', 'firealarm']

export function disciplineOf(fileName: string): Exclude<LayerId, 'all'> | null {
  const tokens = String(fileName || '').replace(/([a-z])([A-Z])/g, '$1 $2').toUpperCase().split(/[^A-Z0-9]+/).filter(Boolean)
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]
    if (token === 'FIRE') {
      const paired = FIRE_NEXT[tokens[i + 1] ?? '']
      if (paired) return paired
    }
    const hit = TOKEN[token]
    if (hit) return hit
  }
  return null
}

export function layersFor(disciplines: Array<string | null>): LayerId[] {
  const present = new Set(disciplines.filter((d): d is string => !!d))
  const ids: LayerId[] = ['all']
  for (const id of MENU) {
    if (present.has(id)) ids.push(id)
    else if (id === 'elec' && present.has('mech')) ids.push('elec')
  }
  return ids
}

export function layerShows(discipline: string | null, layer: string | string[], present: Set<string>): boolean {
  const selected = Array.isArray(layer) ? layer.filter(id => id && id !== 'all') : (!layer || layer === 'all' ? [] : [layer])
  if (!selected.length) return true
  if (!discipline) return true
  return selected.some(id => discipline === id || (id === 'elec' && discipline === 'mech' && !present.has('elec')))
}
