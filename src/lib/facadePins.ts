import { childrenOf } from '@/lib/mapConfig'
import { metresBetween, movedBy } from '@/lib/geo'
import type { LngLat, MapConfig, MapFacade } from '@/types'

/** A shell drawn on one pin. Offset, rotation, and scale are saved on that pin. */
export interface FacadePin {
  id: string
  hash: string
  position: LngLat
  offset: [number, number, number]
  rotation: [number, number, number]
  scale: [number, number, number]
  /** Drawn from this zoom at any distance; without it, only close to the camera */
  showFrom?: number
}

const ZERO: [number, number, number] = [0, 0, 0]
const ONE: [number, number, number] = [1, 1, 1]

export function facadePinsFor(config: MapConfig, levelId: string | null): FacadePin[] {
  const pins: FacadePin[] = []
  for (const location of childrenOf(config.locations, levelId)) {
    const facade = location.facade
    if (!facade?.hash) continue
    pins.push(facadePin(location.id, location.position, facade))
  }
  return pins
}

export function facadePin(id: string, position: LngLat, facade: MapFacade, showFrom?: number): FacadePin {
  return {
    id,
    hash: facade.hash,
    position,
    offset: facade.offset ? [...facade.offset] : [...ZERO],
    rotation: facade.rotation ? [...facade.rotation] : [...ZERO],
    scale: facade.scale ? [...facade.scale] : [...ONE],
    showFrom,
  }
}

/** The ground under a project's building, where its tag belongs */
export function buildingPlace(position: LngLat, building: MapFacade | undefined): LngLat {
  const [east, , south] = building?.offset ?? ZERO
  return movedBy(position, east, south)
}

/** Where the project must stand for its building to end up at `place` */
export function positionForBuilding(place: LngLat, building: MapFacade | undefined): LngLat {
  const [east, , south] = building?.offset ?? ZERO
  return movedBy(place, -east, -south)
}

/** Where the exported projects map reads a building from */
export const buildingFile = (hash: string) => `map/buildings/${hash}.glb`

/** The buildings on a project's own map, moved so that each stays in place when attached to `position` */
export function buildingsOnOwnMap(config: MapConfig | undefined, position: LngLat): { name: string; building: MapFacade }[] {
  return (config?.locations ?? []).flatMap(({ name, position: at, facade }) => {
    if (!facade) return []
    const [east, south] = metresBetween(position, at ?? position)
    const [x, y, z] = facade.offset ?? ZERO
    return [{ name, building: { ...facade, offset: [x + east, y, z + south] as [number, number, number] } }]
  })
}
