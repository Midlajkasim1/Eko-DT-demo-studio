/**
 * Wheel zoom steps for camera-controls' dolly. Pure arithmetic: the engine's adaptive zoom (fragmentsEngine.ts) measures
 * the distances, this sizes the steps and keeps them reversible.
 *
 * camera-controls scales the distance to its target by 0.95^(delta × dollySpeed) per wheel event. Sizing every event afresh
 * from what is left makes the way back differ from the way in: short at site range, and far too long when the surface
 * under the cursor was measured late. So the steps of the scroll in progress are kept, and scrolling the other way undoes
 * them exactly; only beyond them is a step sized afresh.
 */

/** camera-controls' delta for one 100 px wheel notch (deltaY / -30 outside macOS) */
export const NOTCH_DELTA = 100 / 30
/** One event never counts for more than this many notches (a trackpad fling, a fast free-spinning wheel) */
export const MAX_NOTCHES_PER_EVENT = 2

export interface WheelLike { deltaY: number, deltaMode: number, ctrlKey?: boolean }

/** The delta camera-controls' onMouseWheel derives from the event, which its dolly raises 0.95 to */
export function controlsWheelDelta(e: WheelLike, isMac: boolean): number {
  const f = isMac ? -1 : -3
  return e.deltaMode === 1 && !e.ctrlKey ? e.deltaY / f : e.deltaY / (f * 10)
}

/** Notches the event is worth: 3 lines (Firefox) or camera-controls' 100 px notch count as one; capped */
export function wheelNotches(e: WheelLike, isMac: boolean): number {
  const n = e.deltaMode === 1 ? Math.abs(e.deltaY) / 3 : Math.abs(controlsWheelDelta(e, isMac)) / NOTCH_DELTA
  return Math.min(n, MAX_NOTCHES_PER_EVENT)
}

/**
 * Distance the camera moves along the cursor ray for `notches` notches towards (dir 1) or away from (dir -1) a reference
 * `d` metres ahead, each notch covering `share` of what is left. Away is the exact inverse of towards.
 */
export function rayTravel(d: number, share: number, notches: number, dir: 1 | -1): number {
  const keep = Math.pow(1 - share, notches)
  return dir === 1 ? d * (1 - keep) : d * (1 / keep - 1)
}

/** One step of a scroll: the notches it took and the change it made to the target distance (negative: in) */
export interface ZoomStep { notches: number, dr: number }

/**
 * Undoes, newest first, up to `notches` notches of the trail's steps made in the other direction (dir 1: this event
 * zooms in, so steps out are undone). Returns the change to the target distance that undoes them and the notches left
 * over once the trail runs out. A step is undone in proportion, so trackpad events of other sizes still add up exactly.
 */
export function unwindTrail(trail: ZoomStep[], notches: number, dir: 1 | -1): { dr: number, left: number } {
  let left = notches
  let dr = 0
  while (left > 1e-9 && trail.length) {
    const top = trail[trail.length - 1]
    if (Math.sign(top.dr) !== dir) break
    const take = Math.min(left, top.notches)
    const part = top.dr * take / top.notches
    dr -= part
    top.dr -= part
    top.notches -= take
    if (top.notches <= 1e-9) trail.pop()
    left -= take
  }
  return { dr, left: left > 1e-9 ? left : 0 }
}

/**
 * Share of the distance one notch moves at a dolly speed: camera-controls' own step, so adaptive zoom moves the same share
 * as plain zoom at the same Zoom speed and only the distance it is measured from differs (no second multiplier)
 */
export function notchShare(dollySpeed: number): number {
  return 1 - Math.pow(0.95, NOTCH_DELTA * dollySpeed)
}

/** The dolly speed at which camera-controls turns target distance r into r + dr for an event of camera-controls delta */
export function dollySpeedFor(r: number, dr: number, delta: number): number {
  if (!delta || !(r > 0)) return 0
  const scale = Math.max((r + dr) / r, 0.1)
  return Math.log(scale) / (delta * Math.log(0.95))
}
