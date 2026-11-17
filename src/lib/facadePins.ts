import { childrenOf } from '@/lib/mapConfig'
import type { LngLat, MapConfig, ProjectModelEntry } from '@/types'

/** A shell drawn on one pin. Offset, rotation, and scale are the linked model's viewer transform. */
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

export function facadePinsFor(
  config: MapConfig,
  levelId: string | null,
  models: ProjectModelEntry[],
): FacadePin[] {
  const byId = new Map(models.map(model => [model.modelId, model]))
  const pins: FacadePin[] = []
  for (const location of childrenOf(config.locations, levelId)) {
    const facade = location.facade
    if (!facade?.hash) continue
    const model = facade.modelId ? byId.get(facade.modelId) : undefined
    pins.push({
      id: location.id,
      hash: facade.hash,
      position: location.position,
      offset: model?.position ?? [...ZERO],
      rotation: model?.rotation ?? [...ZERO],
      scale: model?.scale ?? [...ONE],
    })
  }
  return pins
}
