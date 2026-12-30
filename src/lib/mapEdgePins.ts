import type { LngLat } from '@/types'

export interface EdgeCamera {
  center: LngLat
  zoom: number
  bearing: number
  pitch: number
  /** Vertical field of view in degrees */
  fov: number
  width: number
  height: number
}

export interface Box { left: number; top: number; right: number; bottom: number }

export interface EdgePlace {
  id: string
  name: string
  position: LngLat
  /** How far the pin is drawn from its place, in pixels */
  shift?: [x: number, y: number]
}

/** One off-screen place: the centre and width of its label, and where its arrow points (0 is right, clockwise) */
export interface EdgePin { id: string; name: string; x: number; y: number; width: number; angle: number }

const RAD = Math.PI / 180
const ROW = 36
const PIN_HEIGHT = 32
const GAP = 6
const FAR = 1e5

const world = ([lng, lat]: LngLat, zoom: number) => {
  const size = 512 * 2 ** zoom
  return [(lng / 360) * size, (-Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2)) / (2 * Math.PI)) * size]
}

/** Where a place falls on the screen. One behind a tilted camera comes back far out in its direction. */
export function screenPoint(position: LngLat, camera: EdgeCamera): { x: number; y: number; behind: boolean } {
  const [cx, cy] = world(camera.center, camera.zoom)
  const [px, py] = world(position, camera.zoom)
  const [sin, cos] = [Math.sin(camera.bearing * RAD), Math.cos(camera.bearing * RAD)]
  const right = (px - cx) * cos + (py - cy) * sin
  const down = (py - cy) * cos - (px - cx) * sin
  const distance = camera.height / 2 / Math.tan((camera.fov * RAD) / 2)
  const depth = distance - down * Math.sin(camera.pitch * RAD)
  const behind = depth < distance * 0.05
  const scale = behind ? FAR / Math.max(1, Math.hypot(right, down)) : distance / depth
  return { x: camera.width / 2 + right * scale, y: camera.height / 2 + down * Math.cos(camera.pitch * RAD) * scale, behind }
}

const within = (x: number, y: number, box: Box) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom

/** Capitals are wider; a name that still does not fit is cut with an ellipsis */
const widthOf = (name: string) => Math.min(190, 48 + [...name].reduce((sum, c) => sum + (c !== c.toLowerCase() ? 9.5 : 7), 0))

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))

/** True when the middle of a pin's label, or more than half of it, cannot be seen */
function hidden(x: number, y: number, width: number, view: Box, covers: Box[]) {
  if (!within(x, y, view) || covers.some(box => within(x, y, box))) return true
  const label = { left: x - width / 2, top: y - PIN_HEIGHT / 2, right: x + width / 2, bottom: y + PIN_HEIGHT / 2 }
  const shown = covers.reduce((area, box) => area - overlap(label, box), overlap(label, view))
  return shown < (width * PIN_HEIGHT) / 2
}

/** Moves labels along one edge until none overlap; the farthest are left out when the edge is full */
function spread<T extends { at: number; size: number; far: number }>(items: T[], from: number, to: number): T[] {
  const kept = [...items].sort((a, b) => a.far - b.far)
  while (kept.length && kept.reduce((sum, i) => sum + i.size + GAP, -GAP) > to - from) kept.pop()
  kept.sort((a, b) => a.at - b.at)
  let edge = from
  for (const item of kept) {
    item.at = Math.max(item.at, edge + item.size / 2)
    edge = item.at + item.size / 2 + GAP
  }
  edge = to
  for (const item of kept.reverse()) {
    item.at = Math.min(item.at, edge - item.size / 2)
    edge = item.at - item.size / 2 - GAP
  }
  return kept
}

/** A label on the edge of `clear` for every pin outside `view` or under one of the `covers`; pins stand `lift` above their place */
export function edgePins(places: EdgePlace[], camera: EdgeCamera, view: Box, clear: Box, covers: Box[], lift = 0): EdgePin[] {
  const [midX, midY] = [(clear.left + clear.right) / 2, (clear.top + clear.bottom) / 2]
  const off = places.flatMap(place => {
    const spot = screenPoint(place.position, camera)
    const [aside, below] = place.shift ?? [0, 0]
    const target = { x: spot.x + aside, y: spot.y + below - lift }
    const width = widthOf(place.name)
    if (!spot.behind && !hidden(target.x, target.y, width, view, covers)) return []
    const [dx, dy] = [target.x - midX, target.y - midY]
    const toSide = (clear.right - midX) / Math.max(1e-6, Math.abs(dx))
    const toEnd = (clear.bottom - midY) / Math.max(1e-6, Math.abs(dy))
    const side = toSide < toEnd
    const reach = Math.min(toSide, toEnd)
    return [{
      place, target, width, edge: side ? (dx < 0 ? 'left' : 'right') : (dy < 0 ? 'top' : 'bottom'),
      at: side ? midY + dy * reach : midX + dx * reach, size: side ? ROW - GAP : width, far: Math.hypot(dx, dy),
    }]
  })
  return ['left', 'right', 'top', 'bottom'].flatMap(edge => {
    const side = edge === 'left' || edge === 'right'
    const items = off.filter(o => o.edge === edge)
    return spread(items, side ? clear.top + ROW : clear.left, side ? clear.bottom - ROW : clear.right).map(({ place, target, width, at }) => {
      const x = edge === 'left' ? clear.left + width / 2 : edge === 'right' ? clear.right - width / 2 : at
      const y = edge === 'top' ? clear.top + ROW / 2 : edge === 'bottom' ? clear.bottom - ROW / 2 : at
      return { id: place.id, name: place.name, x, y, width, angle: Math.atan2(target.y - y, target.x - x) / RAD }
    })
  })
}
