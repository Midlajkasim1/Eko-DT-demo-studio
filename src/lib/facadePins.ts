import { childrenOf } from '@/lib/mapConfig'
import type { LngLat, MapConfig } from '@/types'

/** A shell drawn on one pin. Offset, rotation, and scale are saved on that pin. */
export interface FacadePin {
  id: string
  hash: string
  position: LngLat
  offset: [number, number, number]
  rotation: [number, number, number]
  scale: [number, number, number]
}

const ZERO: [number, number, number] = [0, 0, 0]
const ONE: [number, number, number] = [1, 1, 1]

export function facadePinsFor(config: MapConfig, levelId: string | null): FacadePin[] {
  const pins: FacadePin[] = []
  for (const location of childrenOf(config.locations, levelId)) {
    const facade = location.facade
    if (!facade?.hash) continue
    pins.push({
      id: location.id,
      hash: facade.hash,
      position: location.position,
      offset: facade.offset ? [...facade.offset] : [...ZERO],
      rotation: facade.rotation ? [...facade.rotation] : [...ZERO],
      scale: facade.scale ? [...facade.scale] : [...ONE],
    })
  }
  return pins
}
