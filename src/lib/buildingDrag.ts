import type { MapFacade } from '@/types'

/** Metres east, up and south of the building's pin, at ground level */
export type Metres = [east: number, up: number, south: number]
export interface ViewRay { from: Metres; along: Metres }

export type DragPart = 'x' | 'y' | 'z' | 'ground' | 'turn'

export const AXES: Record<'x' | 'y' | 'z', Metres> = { x: [1, 0, 0], y: [0, 0, 1], z: [0, 1, 0] }

const ZERO: Metres = [0, 0, 0]
const FARTHEST = 20_000
const dot = (a: Metres, b: Metres) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const step = (value: number, size: number) => Number((Math.round(value / size) * size).toFixed(6))

export const offsetOf = (building: MapFacade): Metres => [...(building.offset ?? ZERO)] as Metres

/** How far along an axis through `at` the view ray passes closest to it; null when looking straight down the axis */
function alongAxis({ from, along }: ViewRay, at: Metres, axis: Metres): number | null {
  const between: Metres = [at[0] - from[0], at[1] - from[1], at[2] - from[2]]
  const facing = dot(axis, along)
  const spread = 1 - facing * facing
  if (spread < 1e-3) return null
  return (facing * dot(along, between) - dot(axis, between)) / spread
}

/** Where the view ray meets a level plane; null at or above the horizon */
function onLevel({ from, along }: ViewRay, height: number): Metres | null {
  const reach = (height - from[1]) / along[1]
  if (!(reach > 0) || reach > FARTHEST) return null
  return [from[0] + along[0] * reach, height, from[2] + along[2] * reach]
}

/** Gives the building for each later ray of one drag, or null; `coarse` moves by whole metres and turns by 15 degrees */
export function startBuildingDrag(part: DragPart, building: MapFacade, first: ViewRay, grabbedHeight?: number) {
  const start = offsetOf(building)
  const [tiltX, heading, tiltZ] = building.rotation ?? ZERO
  const moved = (by: Metres, coarse: boolean): MapFacade => ({
    ...building,
    offset: start.map((n, i) => (by[i] ? step(n + by[i], coarse ? 1 : 0.1) : n)) as Metres,
  })

  if (part === 'x' || part === 'y' || part === 'z') {
    const axis = AXES[part]
    const began = alongAxis(first, start, axis)
    return (ray: ViewRay, coarse: boolean): MapFacade | null => {
      const now = alongAxis(ray, start, axis)
      if (began === null || now === null || Math.abs(now - began) > FARTHEST) return null
      return moved(axis.map(n => n * (now - began)) as Metres, coarse)
    }
  }

  // A high grab point near eye level would send the building far away for a small movement
  const height = part === 'turn' ? start[1] : Math.min(grabbedHeight ?? start[1], first.from[1] / 2)
  const began = onLevel(first, height)
  return (ray: ViewRay, coarse: boolean): MapFacade | null => {
    const now = onLevel(ray, height)
    if (!began || !now) return null
    if (part === 'ground') return moved([now[0] - began[0], 0, now[2] - began[2]], coarse)
    const angle = (p: Metres) => Math.atan2(p[2] - start[2], p[0] - start[0])
    const degrees = step(((heading - (angle(now) - angle(began))) * 180) / Math.PI, coarse ? 15 : 0.5)
    const turned = ((((degrees + 180) % 360) + 360) % 360) - 180
    return { ...building, rotation: [tiltX, (turned * Math.PI) / 180, tiltZ] }
  }
}
