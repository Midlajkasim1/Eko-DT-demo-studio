import { roundLngLat } from '@/lib/geo'
import type { LngLat, ProjectMeta } from '@/types'

/** Where the project stands on the projects map, from its geolocation */
export function projectPosition(meta: Pick<ProjectMeta, 'geolocation'>): LngLat | null {
  const at = meta.geolocation
  return at && Number.isFinite(at.longitude) && Number.isFinite(at.latitude) ? [at.longitude, at.latitude] : null
}

export function withProjectPosition(meta: ProjectMeta, position: LngLat): ProjectMeta {
  const [longitude, latitude] = roundLngLat(position)
  return { ...meta, geolocation: { altitude: 0, rotation: 0, ...meta.geolocation, latitude, longitude } }
}
