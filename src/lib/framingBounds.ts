/**
 * Where the camera frames a model. Some IFC exports carry a few stray elements far from the
 * building (a pipe fitting 150 m above the roof, a flat space record floating over it, a pipe stub
 * 350 m away). They are real elements and stay loaded, visible and selectable; they are only left
 * out of the box the camera aims at, so Reset view, Top view and model focus look at the building
 * and not at the sky. model.box, selection, visibility and geometry keep using the full bounds.
 */
import * as THREE from 'three'

/** Fewer elements than this and there is no "rest of the model" to compare against */
export const MIN_ELEMENTS = 20
/** Share of element centres, per axis, that counts as the model's core */
const LOW = 0.02
const HIGH = 0.98
/** Leaving out more than this share of the elements (and more than one) means the model is not "core plus strays": use the full box */
export const MAX_LEFT_OUT = 0.02
/**
 * An element far from the core is still framed when it is solid: its smallest side is at least this
 * share of the core's largest side. Isolated equipment (an 11 m switchgear, 3 m across, beside a 94 m
 * core) is solid; the strays seen in practice are points, flat records and pipe fittings well under it.
 */
export const SOLID_SHARE = 0.01

const quantile = (sorted: Float64Array, q: number): number => sorted[Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))))]

/**
 * The box to frame, from the model's element boxes, or null when the full box should be used.
 * The core is where the element centres are (2nd to 98th percentile per axis), widened by a margin:
 * half the core on that axis, and at least a quarter of the core's largest side. An element is left
 * out only when its whole box lies outside that window and it is not solid (SOLID_SHARE), so a site
 * surface or a duct run that reaches into the building and isolated equipment are kept, and a point,
 * a flat space or a fitting floating far from it is not.
 */
export function framingBoxFrom(boxes: THREE.Box3[]): { box: THREE.Box3; leftOut: number } | null {
  const items = boxes.filter(b => !b.isEmpty() && [b.min.x, b.min.y, b.min.z, b.max.x, b.max.y, b.max.z].every(Number.isFinite))
  if (items.length < MIN_ELEMENTS) return null
  const axes = ['x', 'y', 'z'] as const
  const lo = { x: 0, y: 0, z: 0 }
  const hi = { x: 0, y: 0, z: 0 }
  for (const a of axes) {
    const centres = Float64Array.from(items, b => (b.min[a] + b.max[a]) / 2).sort()
    lo[a] = quantile(centres, LOW)
    hi[a] = quantile(centres, HIGH)
  }
  const largest = Math.max(...axes.map(a => hi[a] - lo[a]))
  if (!(largest > 0)) return null
  const margin = (a: 'x' | 'y' | 'z') => Math.max((hi[a] - lo[a]) / 2, largest / 4)
  const solid = (b: THREE.Box3) => Math.min(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) >= largest * SOLID_SHARE
  const box = new THREE.Box3()
  let leftOut = 0
  for (const b of items) {
    const outside = axes.some(a => b.max[a] < lo[a] - margin(a) || b.min[a] > hi[a] + margin(a))
    if (outside && !solid(b)) leftOut++
    else box.union(b)
  }
  if (box.isEmpty() || leftOut > Math.max(MAX_LEFT_OUT * items.length, 1)) return null
  return { box, leftOut }
}

/** The slice of a fragments model this reads */
export interface FramingModel {
  object: THREE.Object3D
  box: THREE.Box3
  getItemsIdsWithGeometry(): Promise<number[]>
  getBoxes(localIds?: number[]): Promise<THREE.Box3[]>
}

/** Per loaded model (weakly held, so a disposed model takes its entry with it): the framing box and the placement it was measured at */
const cache = new WeakMap<object, { box: THREE.Box3; at: THREE.Matrix4 }>()
const pending = new WeakMap<object, Promise<THREE.Box3>>()

/** The framing box, moved along if the model was placed differently since it was measured */
function placed(model: FramingModel, entry: { box: THREE.Box3; at: THREE.Matrix4 }): THREE.Box3 {
  model.object.updateMatrixWorld(true)
  if (model.object.matrixWorld.equals(entry.at)) return entry.box.clone()
  const move = model.object.matrixWorld.clone().multiply(entry.at.clone().invert())
  return entry.box.clone().applyMatrix4(move)
}

/** The full box, or an empty one when even that cannot be read (a model disposed meanwhile) */
function fullBox(model: FramingModel): THREE.Box3 {
  try { return model.box.clone() } catch { return new THREE.Box3() }
}

/**
 * Measures the model once (one worker request for its element boxes). Never rejects: on any failure
 * it gives the full box and caches nothing, so the next call tries again.
 */
export function computeFramingBox(model: FramingModel): Promise<THREE.Box3> {
  const done = cache.get(model)
  if (done) return Promise.resolve(placed(model, done))
  const running = pending.get(model)
  if (running) return running
  const job = (async () => {
    try {
      const ids = await model.getItemsIdsWithGeometry()
      const boxes = ids.length ? await model.getBoxes(ids) : []
      // getBoxes placed the boxes with the matrix as it is now, and model.box reads the same one
      const at = model.object.matrixWorld.clone()
      const found = framingBoxFrom(boxes)
      const entry = { box: found ? found.box : model.box.clone(), at }
      cache.set(model, entry)
      return placed(model, entry)
    } catch {
      return fullBox(model)
    } finally {
      pending.delete(model)
    }
  })()
  pending.set(model, job)
  return job
}

/** The framing box now, for callers that cannot wait: the full box until the model has been measured */
export function framingBoxOf(model: FramingModel): THREE.Box3 {
  const done = cache.get(model)
  if (done) return placed(model, done)
  void computeFramingBox(model)
  return fullBox(model)
}
