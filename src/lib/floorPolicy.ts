/**
 * What the Levels picker hides, per model. Visibility only: nothing here changes a model.
 *
 * A floor shows its own elements and everything on the floors below it; the floors above hide.
 * With `alone` it shows its own elements only: the floors below hide as well.
 * Two things refine that, both from what the model itself says (IFC class and attributes):
 *  - the ceilings of the picked floor hide, because with the floors above gone they are the top
 *    surface over the plan;
 *  - mechanical (HVAC) elements that belong with the picked floor stay, even when the model files
 *    them under another storey or none.
 */

/** IfcCovering is a ceiling when its PredefinedType says so. Names are not consulted. */
export const isCeilingType = (predefinedType: string): boolean =>
  predefinedType.replace(/\./g, '').trim().toUpperCase() === 'CEILING'

/** Classes that are mechanical wherever they appear */
export const HVAC_SPECIFIC =
  /^IFC(?:DUCT(?:SEGMENT|FITTING|SILENCER)|AIRTERMINAL(?:BOX)?|AIRTOAIRHEATRECOVERY|FAN|DAMPER|COIL|BOILER|CHILLER|COOLINGTOWER|COMPRESSOR|CONDENSER|EVAPORATOR|HEATEXCHANGER|HUMIDIFIER|PUMP|PIPE(?:SEGMENT|FITTING)|VALVE|UNITARYEQUIPMENT|SPACEHEATER|TANK|BURNER|FILTER)$/i

/**
 * The generic distribution classes the MEP exports use for ducts, pipes, terminals and equipment. The
 * electrical export uses the same classes for cable and light work, so the caller leaves these out for a
 * model it knows is electrical.
 */
export const HVAC_GENERIC =
  /^IFC(?:FLOW(?:SEGMENT|FITTING|TERMINAL|MOVINGDEVICE|CONTROLLER|STORAGEDEVICE|TREATMENTDEVICE)|ENERGYCONVERSIONDEVICE|DISTRIBUTIONFLOWELEMENT)$/i

/** Layer groups (lib/layerGroups) that are the ground around the building, not part of its floor stack */
const GROUND_CONTEXT: ReadonlySet<string> = new Set(['land', 'site'])

/**
 * Whether the floor pick leaves a model of this layer group alone. The Landscape and the Site have no floors of
 * their own to match against the pick (their elements sit on the site, or on storeys the building does not share),
 * so the floor filter would hide them at every pick. Isolating a floor is the one case that still filters them.
 */
export const floorFilterSkips = (group: string, alone: boolean): boolean => !alone && GROUND_CONTEXT.has(group)

export interface MechanicalInfo {
  /** The model puts this element on some floor (by containment or by height) */
  assigned: boolean
  /** The floor its geometry sits at, read from height; null when that could not be worked out */
  heightFloor: string | null
}

export interface LevelIndex {
  /** Every item with geometry */
  geom: number[]
  /** Floor id -> its items */
  byFloor: Map<string, number[]>
  ceilings: ReadonlySet<number>
  hvac: ReadonlyMap<number, MechanicalInfo>
  /**
   * Items of the ground classes (IfcSite, IfcGeographicElement) a building model can carry: the terrain it
   * stands on. They are not part of the floor stack, so a pick that keeps the floors below keeps them too.
   */
  ground?: ReadonlySet<number>
  /** Items on storeys that match no floor. Every pick keeps them, and the rest of the model is filtered as usual. */
  offFloor?: ReadonlySet<number>
}

export interface PickedFloor {
  id: string
  rank: number
}

export interface LevelOptions {
  /** Show the picked floor only, not the floors below it */
  alone?: boolean
}

/**
 * The items to hide for the picked floor, or null when there is nothing to filter by.
 * `rankOf` gives a floor id's rank (higher is further up), undefined for a floor it does not know.
 */
export function levelHides(
  ix: LevelIndex,
  picked: PickedFloor | undefined,
  rankOf: (floorId: string) => number | undefined,
  options: LevelOptions = {},
): number[] | null {
  if (!picked) return ix.geom
  const alone = !!options.alone
  /** Is a floor of this rank one the picked floor shows? */
  const shown = (rank: number) => (alone ? rank === picked.rank : rank <= picked.rank)

  const show = new Set<number>()
  let covered = false
  for (const [id, ids] of ix.byFloor) {
    const rank = rankOf(id)
    if (rank === undefined || !shown(rank)) continue
    covered = true
    for (const n of ids) show.add(n)
  }
  if (covered && !show.size) {
    // Nothing to filter by, unless the model does place elements on other floors: then this floor is simply empty
    const informative = alone && [...ix.byFloor.values()].some(list => list.length > 0)
    if (!informative) return null
  }

  // HVAC stays when the model does not place it off the picked floor: no floor at all, or its geometry is on a floor the pick shows
  for (const [id, info] of ix.hvac) {
    if (show.has(id)) continue
    const at = info.heightFloor == null ? undefined : rankOf(info.heightFloor)
    if (!info.assigned || (at !== undefined && shown(at))) show.add(id)
  }

  // The ground the model carries is under every floor, so only isolating a floor takes it away
  if (!alone && ix.ground) for (const id of ix.ground) show.add(id)

  if (ix.offFloor) for (const id of ix.offFloor) show.add(id)

  // The picked floor's own ceilings. Ceilings of the floors below are under the plan and stay.
  if (ix.ceilings.size) {
    for (const id of ix.byFloor.get(picked.id) ?? []) if (ix.ceilings.has(id)) show.delete(id)
  }

  return ix.geom.filter(id => !show.has(id))
}

export interface LevelReport {
  /** Items with geometry in the model */
  geometry: number
  /** Items the model files under each floor */
  floors: Record<string, number>
  /** Items the pick hides */
  hidden: number
  /** Of the hidden ones, the items the model files under no floor at all (a site, a topography, loose proxies) */
  onNoFloor: number[]
  /** The pick leaves this whole model alone (floorFilterSkips) */
  skipped: boolean
  /** Ground items of this model (IfcSite, terrain) the pick keeps because the floor is not isolated */
  groundKept: number
  /** Items on storeys that match no floor, which every pick keeps */
  offFloorKept: number
}

/**
 * What a floor pick does to one model, for finding out why something disappears. Read-only: it only
 * restates levelHides. `group` is the model's layer group (lib/layerGroups).
 */
export function reportLevel(
  ix: LevelIndex,
  picked: PickedFloor | undefined,
  rankOf: (floorId: string) => number | undefined,
  options: LevelOptions,
  group: string,
): LevelReport {
  const floors: Record<string, number> = {}
  const onAFloor = new Set<number>()
  for (const [id, ids] of ix.byFloor) {
    floors[id] = ids.length
    for (const n of ids) onAFloor.add(n)
  }
  const skipped = floorFilterSkips(group, !!options.alone)
  const hides = skipped ? [] : (levelHides(ix, picked, rankOf, options) ?? [])
  const groundKept = skipped || options.alone ? 0 : (ix.ground?.size ?? 0)
  const offFloorKept = skipped ? 0 : (ix.offFloor?.size ?? 0)
  return { geometry: ix.geom.length, floors, hidden: hides.length, onNoFloor: hides.filter(id => !onAFloor.has(id)), skipped, groundKept, offFloorKept }
}
