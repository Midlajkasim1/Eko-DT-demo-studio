import { DUBAI } from './dubai'
import type { MapRegion } from './types'
import { BUILTIN_RENDERS_DIR } from './paths'
import type { LngLat, MapOverlay } from '@/types'

/** Add a region here and drop its renders in public/map/regions/<id>/ — nothing else changes. */
export const REGIONS: MapRegion[] = [DUBAI]

export const BUILTIN_RENDERS: MapOverlay[] = REGIONS.flatMap(region => region.renders)

export const findRegion = (id: string) => REGIONS.find(region => region.id === id) ?? null

export const findBuiltinRender = (id: string) => BUILTIN_RENDERS.find(render => render.id === id) ?? null

const contains = ([[west, south], [east, north]]: [LngLat, LngLat], [lng, lat]: LngLat) =>
  lng >= west && lng <= east && lat >= south && lat <= north

/** The region whose 3D city covers this point */
export const findCityRegion = (point: LngLat) =>
  REGIONS.find(region => region.city && contains(region.city.bounds, point)) ?? null

export const cityIndexUrl = (region: MapRegion, base = './') =>
  `${base}${BUILTIN_RENDERS_DIR}/${region.city!.path}/index.json`

export type { MapRegion }
export { BUILTIN_PREFIX, BUILTIN_RENDERS_DIR, builtinHash } from './paths'
