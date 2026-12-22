/* Storey names that are not Ground or Level 1, and the floor they belong to. */

export interface FloorSpec {
  id: string
  name: string
  rank: number
}

export interface StoreyFloorRow {
  name: string
  /** ground, basement, roof, or a level number. 0 and ground are the ground floor. 1 is the first floor. */
  floor: string
}

const ORDINALS = ['Ground floor', 'First floor', 'Second floor', 'Third floor', 'Fourth floor', 'Fifth floor', 'Sixth floor', 'Seventh floor', 'Eighth floor', 'Ninth floor', 'Tenth floor', 'Eleventh floor', 'Twelfth floor', 'Thirteenth floor', 'Fourteenth floor', 'Fifteenth floor', 'Sixteenth floor', 'Seventeenth floor', 'Eighteenth floor', 'Nineteenth floor', 'Twentieth floor']

const numbered = (n: number): FloorSpec => {
  const name = n >= 0 && n < ORDINALS.length ? ORDINALS[n] : `Floor ${n}`
  return { id: name, name, rank: n }
}

/** Choices for the storey-name setting. */
export const STOREY_FLOOR_OPTIONS: { floor: string; label: string }[] = [
  { floor: 'ground', label: 'Ground floor' },
  { floor: 'basement', label: 'Basement' },
  { floor: 'roof', label: 'Roof' },
  ...ORDINALS.slice(1, 11).map((label, i) => ({ floor: String(i + 1), label })),
]

export function floorOfToken(floor: string): FloorSpec | null {
  const s = floor.trim().toLowerCase()
  if (s === 'ground' || s === '0') return numbered(0)
  if (s === 'basement') return { id: 'Basement', name: 'Basement', rank: -10 }
  if (s === 'roof') return { id: 'Roof', name: 'Roof', rank: 1000 }
  if (!/^\d+$/.test(s)) return null
  const n = parseInt(s, 10)
  if (!Number.isFinite(n) || n < 0 || n > 40) return null
  return numbered(n)
}

/** The project's saved aliases. Absent maps nothing. */
export function storeyRows(saved: unknown): StoreyFloorRow[] {
  if (!Array.isArray(saved)) return []
  const out: StoreyFloorRow[] = []
  for (const row of saved) {
    if (!row || typeof row !== 'object') continue
    const name = String((row as { name?: unknown }).name ?? '').trim()
    const floor = String((row as { floor?: unknown }).floor ?? '').trim().toLowerCase()
    if (!name || !floorOfToken(floor)) continue
    out.push({ name, floor })
  }
  return out
}

export interface FloorNumbering {
  /** Numbered storeys count from Level 1 as the ground floor, and Level 0 is the basement */
  levelOneGround?: boolean
}

const BASEMENT: FloorSpec = { id: 'Basement', name: 'Basement', rank: -10 }

/** Ground, Level 1, Roof, and the other names the model already uses as floors. */
export function properFloor(raw: string, numbering: FloorNumbering = {}): FloorSpec | null {
  const name = raw.trim()
  if (!name) return null
  const s = name.toUpperCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim()
  if (/\bBASEMENT\b|^BF$|^B\d+$/.test(s)) return BASEMENT
  if (/\bROOF\b|^RF$/.test(s)) return { id: 'Roof', name: 'Roof', rank: 1000 }
  if (/\bGROUND\b|^GF$|\bENTRANCE\b/.test(s)) return numbered(0)
  const words: [RegExp, number][] = [
    [/\bFIRST\b|\b1ST\b/, 1], [/\bSECOND\b|\b2ND\b/, 2], [/\bTHIRD\b|\b3RD\b/, 3],
    [/\bFOURTH\b|\b4TH\b/, 4], [/\bFIFTH\b|\b5TH\b/, 5], [/\bSIXTH\b|\b6TH\b/, 6],
    [/\bSEVENTH\b|\b7TH\b/, 7], [/\bEIGHTH\b|\b8TH\b/, 8], [/\bNINTH\b|\b9TH\b/, 9],
    [/\bTENTH\b|\b10TH\b/, 10],
  ]
  for (const [re, n] of words) if (re.test(s)) return numbered(n)
  const lv = s.match(/\bLEVEL\s*0*(\d+)\b/) || s.match(/^L\s*0*(\d+)$/) || s.match(/^0*(\d+)\s*F$/) || s.match(/^0*(\d+)$/)
  if (!lv) return null
  const n = parseInt(lv[1], 10)
  if (!Number.isFinite(n)) return null
  if (numbering.levelOneGround) return n === 0 ? BASEMENT : numbered(n - 1)
  return numbered(n)
}

export function isProperStorey(raw: string): boolean {
  return properFloor(raw) != null
}

/** The floor a coded storey name belongs to, from the project's own aliases. */
export function aliasFloor(raw: string, saved: unknown): FloorSpec | null {
  const key = raw.trim().toUpperCase()
  if (!key) return null
  for (const row of storeyRows(saved)) {
    if (row.name.trim().toUpperCase() !== key) continue
    return floorOfToken(row.floor)
  }
  return null
}

/** Joins a floor name with model storey names. The level list shows the floor name on its own. */
export function floorCaption(name: string, model: string[]): string {
  const extra: string[] = []
  for (const raw of model) {
    const shown = raw.trim()
    if (!shown || shown.toLowerCase() === name.toLowerCase()) continue
    if (extra.some(n => n.toUpperCase() === shown.toUpperCase())) continue
    extra.push(shown)
  }
  return extra.length ? `${name} (${extra.join(', ')})` : name
}
