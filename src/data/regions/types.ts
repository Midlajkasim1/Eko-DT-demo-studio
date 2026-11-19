import type { LngLat, MapCamera, MapOverlay } from '@/types'

/** A 3D city built by scripts/buildCityMap.mjs into public/map/regions/<path>/ */
export interface RegionCity {
  path: string
  /** [south-west, north-east], from the build's index.json */
  bounds: [LngLat, LngLat]
}

/** One city, state or country's bundled render pyramid. Regions are geographically disjoint,
 *  so every registered region's renders can be mounted at once and zoom decides what shows. */
export interface MapRegion {
  id: string
  name: string
  country: string
  camera: MapCamera
  renders: MapOverlay[]
  city?: RegionCity
}
