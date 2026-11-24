import type { HeatMeasure, HeatMeasureId } from '@/types'

/** Same defaults as static/js/heat-spec.js. A check keeps the two lists together. */

export const HEAT_ORDER: HeatMeasureId[] = ['temp', 'comfort', 'hum', 'occ', 'energy']

export const HEAT_BUILTIN: Record<HeatMeasureId, HeatMeasure> = {
  temp: { id: 'temp', on: true, method: 'scale', low: 21, high: 25, colors: ['#5B8DEF', '#D61F1F'], reduce: 'avg' },
  comfort: { id: 'comfort', on: true, method: 'scale', low: 600, high: 1200, colors: ['#6BCB77', '#C45C26'], reduce: 'avg' },
  hum: { id: 'hum', on: true, method: 'scale', low: 40, high: 80, colors: ['#E6C35C', '#0E7C74'], reduce: 'avg' },
  occ: { id: 'occ', on: true, method: 'scale', low: 0, high: 1, colors: ['#60a5fa', '#fbbf24', '#ef4444'], reduce: 'avg' },
  energy: { id: 'energy', on: false, method: 'rank', low: 0, high: 1, colors: ['#6BCB77', '#D61F1F'], reduce: 'sum' },
}

/** Warsan: lowest light green, then dark green, yellow, orange, highest red. */
export const HEAT_ADNOC_ENERGY: HeatMeasure = {
  id: 'energy', on: true, method: 'rank', low: 0, high: 1,
  colors: ['#86efac', '#10b981', '#eab308', '#f97316', '#ef4444'],
  window: 'hour', reduce: 'sum',
}

const HEX = /^#[0-9a-fA-F]{6}$/

function copy(m: HeatMeasure): HeatMeasure {
  const row: HeatMeasure = {
    id: m.id, on: m.on !== false, method: m.method, low: m.low, high: m.high,
    colors: (m.colors || []).slice(), reduce: m.reduce,
  }
  if (m.window) row.window = m.window
  return row
}

function normalize(row: HeatMeasure): HeatMeasure | null {
  if (!row || !HEAT_BUILTIN[row.id]) return null
  const b = HEAT_BUILTIN[row.id]
  const colors = (row.colors || []).filter(c => HEX.test(c)).slice(0, 6)
  const low = Number.isFinite(Number(row.low)) ? Number(row.low) : b.low
  let high = Number.isFinite(Number(row.high)) ? Number(row.high) : b.high
  if (high === low) high = low + ((b.high ?? 1) - (b.low ?? 0) || 1)
  const out: HeatMeasure = {
    id: row.id,
    on: row.on !== false,
    method: row.method === 'rank' || row.method === 'scale' ? row.method : b.method,
    low,
    high,
    colors: colors.length >= 2 ? colors : (b.colors || []).slice(),
    reduce: row.reduce === 'sum' || row.reduce === 'avg' ? row.reduce : b.reduce,
  }
  if (row.window === 'hour' || row.window === 'today' || row.window === 'week' || row.window === 'month') out.window = row.window
  return out
}

/** What the heat map will use. Nothing saved keeps Marsa, or Energy when the sample is ADNOC. */
export function heatMeasures(saved: HeatMeasure[] | undefined, sample?: string | null): HeatMeasure[] {
  if (Array.isArray(saved) && saved.length) {
    const byId = new Map<HeatMeasureId, HeatMeasure>()
    for (const row of saved) {
      const n = normalize(row)
      if (n) byId.set(n.id, n)
    }
    return HEAT_ORDER.map(id => {
      const hit = byId.get(id)
      if (hit) return hit
      return { ...copy(HEAT_BUILTIN[id]), on: false }
    })
  }
  if (sample === 'adnoc') {
    return HEAT_ORDER.map(id => id === 'energy' ? copy(HEAT_ADNOC_ENERGY) : { ...copy(HEAT_BUILTIN[id]), on: false })
  }
  return HEAT_ORDER.map(id => copy(HEAT_BUILTIN[id]))
}

export const HEAT_LABEL: Record<HeatMeasureId, string> = {
  temp: 'Temperature',
  comfort: 'Comfort',
  hum: 'Humidity',
  occ: 'Occupancy',
  energy: 'Energy',
}

export const HEAT_UNIT: Record<HeatMeasureId, string> = {
  temp: '°C',
  comfort: 'ppm',
  hum: '%',
  occ: '',
  energy: 'kWh',
}
