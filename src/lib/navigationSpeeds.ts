import type { ProjectNavigation } from '@/types'

/**
 * Dashboard Settings → Navigation: one speed each for zoom, pan and orbit. Each is a multiplier the engine applies once,
 * to that operation's adaptive (or, with adaptive navigation off, plain) step.
 */

/** The four speeds offered for each operation */
export const SPEED_LEVELS = [
  { label: 'Very Slow', value: 0.25 },
  { label: 'Slow', value: 0.5 },
  { label: 'Normal', value: 1 },
  { label: 'Fast', value: 1.5 },
] as const

export type NavigationOp = 'zoom' | 'pan' | 'orbit'
export type NavigationSpeeds = Record<NavigationOp, number>

const FIELD = { zoom: 'zoomSpeed', pan: 'panSpeed', orbit: 'orbitSpeed' } as const
const OPS: NavigationOp[] = ['zoom', 'pan', 'orbit']

/** A missing, zero, negative or absurd multiplier (a hand-edited project.json) counts as Normal */
const valid = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= 4

/**
 * Pan and Orbit speed are hidden in Dashboard Settings, so the one visible control (Zoom speed) is the shared speed for
 * all three, and a hidden saved Pan or Orbit speed (Khazna's 25%) can no longer slow movement unseen. Their fields stay
 * in project.json as saved; set this true together with showing their controls to use them again.
 */
export const SEPARATE_SPEEDS = false

/** The multiplier each operation's own setting gives, as saved (see navigationSpeeds for what the engine applies) */
function savedSpeeds(nav?: ProjectNavigation | null): NavigationSpeeds {
  const shared = valid(nav?.speed) ? nav.speed : 1
  const one = (op: NavigationOp) => {
    const own = nav?.[FIELD[op]]
    if (valid(own)) return own
    const override = nav?.[op]
    return Math.min((valid(override) ? override : 1) * shared, 4)
  }
  return { zoom: one('zoom'), pan: one('pan'), orbit: one('orbit') }
}

/**
 * Each operation's multiplier, applied once by the engine. A project saved before the three speeds existed keeps what
 * it had: its shared speed times the old per-operation override, if it had one. While SEPARATE_SPEEDS is off, pan and
 * orbit take the zoom multiplier.
 */
export function navigationSpeeds(nav?: ProjectNavigation | null): NavigationSpeeds {
  const saved = savedSpeeds(nav)
  return SEPARATE_SPEEDS ? saved : { zoom: saved.zoom, pan: saved.zoom, orbit: saved.zoom }
}

/**
 * The navigation with one operation's speed changed and the other two as they were. All three are written in their own
 * fields (Normal is left out, as defaults are not written) and the old shared speed and overrides are dropped, so no
 * multiplier is ever applied twice.
 */
export function withNavigationSpeed(nav: ProjectNavigation | undefined | null, op: NavigationOp, value: number): ProjectNavigation {
  // the other two as saved, not as applied: a hidden speed is kept for when its control returns
  const speeds = { ...savedSpeeds(nav), [op]: value }
  const next: ProjectNavigation = { ...(nav ?? {}) }
  delete next.speed
  for (const o of OPS) {
    delete next[o]
    if (speeds[o] === 1) delete next[FIELD[o]]
    else next[FIELD[o]] = speeds[o]
  }
  return next
}

/** The level a multiplier shows on: its own, or the nearest for a hand-edited value in between */
export function speedLevel(value: number): number {
  const normal = SPEED_LEVELS.findIndex(l => l.value === 1)
  return SPEED_LEVELS.reduce((best, l, i) => (Math.abs(l.value - value) < Math.abs(SPEED_LEVELS[best].value - value) ? i : best), normal)
}
