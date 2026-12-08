import * as THREE from 'three'
import {
  HvacAnchor, HvacPoint, HvacSchematic,
  COIL_CLOSED, COIL_OPEN, COIL_IDLE, FAN_ON, FAN_OFF, NO_DATA,
  casingCloud, resolveFrame, makeHvacCtx, shown, stateOf,
  buildCoil, buildCentrifugalFan, buildSensorProbe,
  fitToCasing,
} from '@/lib/hvacGeometry'
import { buildHeatWheel } from '@/lib/fahuSchematic'
import { pick, part, sensor, statusOf, isCommand, isFault, isSetpoint, type PointRule } from '@/lib/ekoPointRules'

/**
 * An energy recovery unit (ADNOC Warsan's ERU, an "ERV Unit" in the IFC): a flat box with two airstreams side by side
 * across its width, as its four duct spigots show (one at each end of each stream). The supply stream is the side the
 * refrigerant connections enter, and carries the DX coil and the supply fan; the return stream carries the return fan;
 * the heat recovery wheel stands across both, as on the unit's FIN graphic. Fitted to the element by resolveFrame, like
 * the FCU, and driven only by the asset's own FIN points: a point FIN does not send is "—" and its part no-data grey.
 */

export type EruReading = {
  supplyFan: string
  returnFan: string
  hrw:       string
  dx1:       string
  dx2:       string
  zoneTemp:  string
  zoneHum:   string
  supplyOn:  boolean | null
  returnOn:  boolean | null
  hrwOn:     boolean | null
  /** Either DX stage running; null when FIN sends neither */
  dxOn:      boolean | null
}

/** DX-01_ON/OFF folds to dx01onoff: the stage's on/off, never a command, set-point or fault */
const dxStage = (n: number): PointRule => k =>
  new RegExp(`dx0?${n}(?!\\d)`).test(k) && !isCommand(k) && !isSetpoint(k) && !isFault(k)

const RULES = {
  supplyFan: [statusOf(part(['sf'], ['supplyfan', 'safan']))],
  returnFan: [statusOf(part(['rf'], ['returnfan', 'rafan']))],
  // HRW STS and HRW(HPHR COIL)_STS: the wheel's status, never its command or speed
  hrw:       [statusOf(part(['hrw'], ['heatrecovery', 'hrw']))],
  dx1:       [dxStage(1)],
  dx2:       [dxStage(2)],
  zoneTemp:  [sensor('zonetemp')],
  zoneHum:   [sensor('zonehum')],
} satisfies Record<string, PointRule[]>

export function readEruPoints(points: HvacPoint[]): EruReading {
  const raw = Object.fromEntries(Object.entries(RULES).map(([k, rules]) => [k, pick(points, rules)])) as Record<keyof typeof RULES, string | null>
  const d1 = stateOf(raw.dx1)
  const d2 = stateOf(raw.dx2)
  return {
    supplyFan: shown(raw.supplyFan, ''),
    returnFan: shown(raw.returnFan, ''),
    hrw:       shown(raw.hrw, ''),
    dx1:       shown(raw.dx1, ''),
    dx2:       shown(raw.dx2, ''),
    zoneTemp:  shown(raw.zoneTemp, ' °C'),
    zoneHum:   shown(raw.zoneHum, ' %RH'),
    supplyOn:  stateOf(raw.supplyFan),
    returnOn:  stateOf(raw.returnFan),
    hrwOn:     stateOf(raw.hrw),
    dxOn:      d1 === true || d2 === true ? true : d1 == null && d2 == null ? null : false,
  }
}

/**
 * The refrigerant pipe stubs stand out of one side face of the box: that side is the supply stream, and they enter beside
 * the coil. Null when nothing stands out of a side face.
 */
function pipeSide(casing: THREE.Object3D, center: THREE.Vector3, long: THREE.Vector3, width: THREE.Vector3, hx: number, hz: number) {
  let n = 0, sz = 0, sx = 0
  const d = new THREE.Vector3()
  for (const p of casingCloud(casing)) {
    d.subVectors(p, center)
    const z = d.dot(width), x = d.dot(long)
    if (Math.abs(z) <= hz * 1.02 || Math.abs(x) >= hx) continue
    n++; sz += Math.sign(z); sx += x
  }
  return n ? { z: sz < 0 ? -1 : 1, x: sx / n } : null
}

export function createEruSchematic(
  localBox:    THREE.Box3,
  modelMatrix: THREE.Matrix4,
  casing?:     THREE.Object3D,
): HvacSchematic | null {
  const frame = resolveFrame(localBox, modelMatrix, casing)
  if (!frame) return null
  const { center, long, up, width, hx, hy, hz } = frame

  // The supply stream is the side the refrigerant pipes stand out of, its coil where they enter, the wheel at the other end
  const pipes = casing ? pipeSide(casing, center, long, width, hx, hz) : null
  if (pipes && pipes.x < 0) {
    long.negate()
    width.negate()
  }
  const sz = pipes ? pipes.z * (pipes.x < 0 ? -1 : 1) : -1

  const group = new THREE.Group()
  group.position.copy(center)
  group.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(long, up, width))
  group.userData.ekoEru = true
  const ctx = makeHvacCtx('ekoEru')

  // Two streams, each half the width
  const hs = hz * 0.5
  const supplyZ = sz * hs
  const returnZ = -sz * hs
  const supply = new THREE.Group()
  supply.position.z = supplyZ
  const ret = new THREE.Group()
  ret.position.z = returnZ
  group.add(supply, ret)

  // The partition between the streams, cut where the wheel stands
  const wallMat = ctx.metal(0x9aa3ab, 0.5, 0.45)
  wallMat.transparent = true
  wallMat.opacity = 0.55
  const wheelX = -hx * 0.55
  const wheelR = Math.min(hy * 0.92, hz * 0.9)
  const wallT = Math.max(hz * 0.01, 0.006)
  const wallH = hy * 1.9
  const gap = Math.max(wheelR * 0.18, 0.04)
  const wallA = (wheelX - gap) + hx * 0.95
  const wallB = hx * 0.95 - (wheelX + gap)
  ctx.add(new THREE.BoxGeometry(wallA, wallH, wallT), wallMat, group).position.set(-hx * 0.95 + wallA / 2, 0, 0)
  ctx.add(new THREE.BoxGeometry(wallB, wallH, wallT), wallMat, group).position.set(wheelX + gap + wallB / 2, 0, 0)

  // Heat recovery wheel: across both streams, half in each, axle along the air
  const wheel = buildHeatWheel(ctx, group, wheelX, 0, 0, wheelR, 'eruHrw')
  const wheelFace = (wheel.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial

  // Supply: DX coil where the refrigerant enters, then the supply fan toward the outlet
  const coilX = pipes ? Math.min(hx * 0.3, Math.max(-hx * 0.1, Math.abs(pipes.x))) : hx * 0.1
  const coil = buildCoil(ctx, { parent: supply, hx, hy, hz: hs, coilX })
  const supplyFanX = hx * 0.62
  const sf = buildCentrifugalFan(ctx, { group: supply, hy, hz: hs, fanX: supplyFanX })

  // Return: the return fan, and the zone sensors at the inlet from the zone
  const returnFanX = hx * 0.3
  const rf = buildCentrifugalFan(ctx, { group: ret, hy, hz: hs, fanX: returnFanX, pivotRotY: -Math.PI / 2 })
  const probeX = hx * 0.82
  const tempZ = sz * hs * 0.35
  const humZ = -sz * hs * 0.35
  buildSensorProbe(ctx, ret, probeX, hy * 0.78, tempZ, hy, 0xe7edf2)
  buildSensorProbe(ctx, ret, probeX, hy * 0.78, humZ, hy, 0xbfdbfe)

  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const anchors: HvacAnchor[] = [
    { key: 'supplyFan', title: 'SUPPLY_FAN_STS', position: v(supplyFanX, sf.fanR * 1.2 + hy * 0.08, supplyZ), side: 'above' },
    { key: 'returnFan', title: 'RETURN_FAN_STS', position: v(returnFanX, rf.fanR * 1.2 + hy * 0.08, returnZ), side: 'above' },
    { key: 'hrw',       title: 'HRW_STS',        position: v(wheelX, -wheelR * 1.05, 0),                    side: 'below' },
    { key: 'dx1',       title: 'DX-01_ON/OFF',   position: v(coilX, coil.yBot - hy * 0.25, supplyZ),        side: 'below' },
    { key: 'dx2',       title: 'DX-02_ON/OFF',   position: v(coilX, hy * 0.92, supplyZ),                    side: 'above', optional: true },
    { key: 'zoneTemp',  title: 'ZONE_TEMP',      position: v(probeX, hy * 0.55, returnZ + tempZ),           side: 'below' },
    { key: 'zoneHum',   title: 'ZONE_HUMIDITY',  position: v(probeX, hy * 0.95, returnZ + humZ),            side: 'above' },
  ]

  let rates = { sf: 0, rf: 0, hrw: 0 }
  const apply = (points: HvacPoint[]) => {
    const r = readEruPoints(points || [])
    const fanColour = (on: boolean | null) => on == null ? NO_DATA : on ? FAN_ON : FAN_OFF
    sf.bladeMat.color.copy(fanColour(r.supplyOn))
    rf.bladeMat.color.copy(fanColour(r.returnOn))
    coil.coilMat.color.copy(r.dxOn == null ? COIL_IDLE : r.dxOn ? COIL_OPEN : COIL_CLOSED)
    wheelFace.color.setHex(r.hrwOn == null ? NO_DATA.getHex() : 0x2a3138)
    rates = { sf: r.supplyOn ? 2 : 0, rf: r.returnOn ? 2 : 0, hrw: r.hrwOn ? 1.15 : 0 }
    return r
  }
  apply([])

  return fitToCasing(frame, {
    group,
    anchors,
    apply,
    tick: dt => {
      if (rates.sf) sf.rotor.rotation.z += rates.sf * dt
      if (rates.rf) rf.rotor.rotation.z += rates.rf * dt
      if (rates.hrw) wheel.rotation.z += rates.hrw * dt
    },
    dispose: () => { group.removeFromParent(); ctx.disposeAll() },
  })
}
