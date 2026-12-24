import type { RenderSettings } from '@/constants/renderSettings'
import type { DashboardSetup } from '@/lib/dashboard/setup'
import type { ModelSystemsViews } from '@/lib/dashboard/systemsViews'

export type AppStep =
  | 'projects'
  | 'map'
  | 'idle'
  | 'uploading'
  | 'converting'
  | 'reviewing'
  | 'viewing'
  | 'error'

/** What the IFC geometry check found, and what the user chose to remove */
export interface ConversionReport {
  heavyCutOuts: number
  cutOutsRemoved: number
  heavyElements: Array<{ name: string; ifcClass: string; faces: number }>
}

export interface LoadedModel {
  modelId: string
  originalFileName: string
  originalFileSizeBytes: number
  convertedFileSizeBytes: number
  conversionTimeMs: number
  fragBytes: ArrayBuffer
  type?: 'frag' | 'glb'
  position?: [number, number, number]
  rotation?: [number, number, number]
  scale?: [number, number, number]
  conversionReport?: ConversionReport
}

export interface ConversionProgress {
  progress: number
  label: string
}

export interface ProjectModelEntry {
  modelId: string
  originalFileName: string
  originalFileSizeBytes: number
  convertedFileSizeBytes: number
  conversionTimeMs: number
  fragFile: string
  addedAt: number
  type?: 'frag' | 'glb'
  position?: [number, number, number]
  rotation?: [number, number, number]
  scale?: [number, number, number]
  conversionReport?: ConversionReport
}

export interface MaterialOverride {
  id: string
  modelId: string
  targetId: number | string // Fragment Item ID or category name
  targetType: 'item' | 'category'
  color?: string
  roughness?: number
  metalness?: number
  opacity?: number
  transparent?: boolean
  /** assetsVersion 1 only — the image inlined as a base64 data URL */
  textureDataUrl?: string
  textureHash?: string
  textureScale?: number
  /** Set when the target model was removed; kept for recovery, excluded from exports */
  orphanedAt?: number
}

/** A texture stored beside project.json at textures/<hash>.<ext> */
export interface TextureAsset {
  hash: string
  src: string
  mime: string
  width: number
  height: number
  sourceWidth: number
  sourceHeight: number
  bytes: number
}


export interface ProjectCamera {
  position: [number, number, number]
  target: [number, number, number]
}

/** [longitude, latitude] — MapLibre's order, not the geolocation field's */
export type LngLat = [number, number]

/** top-left, top-right, bottom-right, bottom-left */
export type GeoQuad = [LngLat, LngLat, LngLat, LngLat]

export interface MapCamera {
  center: LngLat
  zoom: number
  bearing?: number
  pitch?: number
}

/** No layer resolves to the flat background colour, which is a valid offline map */
export type MapBasemap =
  | { kind: 'void' }
  | { kind: 'image'; hash: string; coordinates: GeoQuad }
  | { kind: 'xyz'; template: string; tileSize?: 256 | 512; maxzoom?: number; attribution?: string }
  | { kind: 'pack'; hash: string; minzoom?: number; maxzoom?: number }

export interface MapOverlay {
  id: string
  /** key into ProjectMeta.mapAssets */
  hash: string
  coordinates: GeoQuad
  fadeIn?: [number, number]
  fadeOut?: [number, number]
  opacity?: number
  /** the level this render belongs to; absent means the root level */
  parentId?: string
  /** the tile rectangle it was snapped to, so the snap can be re-derived */
  grid?: { z: number; x: number; y: number; w: number; h: number }
  hidden?: boolean
}

export interface MapLocation {
  id: string
  /** absent = top level; present = a child of that location's level */
  parentId?: string
  name: string
  position: LngLat
  description?: string
  color?: string
  category?: string
  /** place and road are non-interactive labels, not pins */
  kind?: 'pin' | 'place' | 'road'
  rotation?: number
  polygon?: LngLat[]
  /** loaded into the 3D viewer when this pin is opened */
  modelIds?: string[]
  /** where the map lands when entering this node */
  view?: MapCamera
  /** the same, on the 3D city */
  view3d?: MapCamera
  /** the 3D camera restored once this pin's models are in */
  camera?: ProjectCamera
  stats?: { label: string; value: string }[]
  /** outside of an IFC, drawn on this pin in the 3D city */
  facade?: MapFacade
}

/** The shell GLB for one pin. Offset, rotation, and scale are edited on the map. */
export interface MapFacade {
  hash: string
  /** metres east, up, and south of the pin */
  offset?: [number, number, number]
  /** Euler XYZ radians. Y is the heading. */
  rotation?: [number, number, number]
  scale?: [number, number, number]
}

/** Present when the map offers its region's 3D city beside the renders */
export interface MapCity {
  /** the map opens on the 3D city */
  start?: boolean
  /** the 3D start view; absent tilts the 2D one */
  camera?: MapCamera
  theme?: MapTheme
}

export type MapMode = '2d' | '3d'
export type MapTheme = 'light' | 'dark'

/** How the projects map looks: set in the Studio, fixed in an export */
export interface MapLook {
  mode: MapMode
  theme: MapTheme
}

export interface MapConfig {
  version: 1
  camera: MapCamera
  minZoom?: number
  maxZoom?: number
  maxPitch?: number
  /** maxBounds padding as a fraction of the content span */
  padding?: number
  basemap: MapBasemap
  /** Set false to drop the bundled Dubai render pyramid, e.g. for a site somewhere else */
  builtinRenders?: boolean
  overlays?: MapOverlay[]
  locations?: MapLocation[]
  city?: MapCity
  categories?: { id: string; label: string; color?: string }[]
  intro?: { enabled: boolean; pullBack: number; bearingOffset: number; duration: number }
}

/** A map image or tile pack stored beside project.json at mapassets/<hash>.<ext> */
export interface MapAsset {
  kind: 'image' | 'pack' | 'glb'
  hash: string
  src: string
  mime: string
  bytes: number
  width?: number
  height?: number
  sourceWidth?: number
  sourceHeight?: number
}

/** Projects written before a setting existed simply omit it, so the store default applies */
export type ProjectRenderSettings =
  Partial<RenderSettings> & Pick<RenderSettings, 'realisticMode'>

export interface ProjectNavigation {
  /** Dashboard Settings → Navigation → Zoom speed: a multiplier on every zoom step (0.25 very slow, 0.5 slow, 1 normal, 1.5 fast). Absent: normal. */
  zoomSpeed?: number
  /** Dashboard Settings → Navigation → Pan speed: a multiplier on every pan step. Absent: normal. */
  panSpeed?: number
  /** Dashboard Settings → Navigation → Orbit speed: a multiplier on every orbit step. Absent: normal. */
  orbitSpeed?: number
  /** Dashboard Settings → Adaptive navigation. On unless false: zoom, pan and orbit are sized on the surface under the cursor. */
  adaptive?: boolean
  /** Before the three speeds: one speed for zoom, pan and orbit alike. Still read for projects saved then
   *  (lib/navigationSpeeds.ts); the Navigation tab replaces it with the three speeds when it next saves. */
  speed?: number
  /** Before the three speeds: hand-edited multipliers on top of `speed`. Read as above, never written. */
  orbit?: number
  pan?: number
  zoom?: number
  /** The near plane follows the view distance, for sites seen from hundreds of metres. Off: a fixed 0.1 m. */
  distanceNearPlane?: boolean
  /** With distanceNearPlane: measured to the nearest rendered tile rather than whole models. Off until enabled per project. */
  tileNearPlane?: boolean
}

export type DashboardCanvasPage = 'power' | 'anom' | 'water' | 'gas'
export type DashboardCanvasRole = 'operator' | 'executive' | 'engineer' | 'security' | 'fm'

interface DashboardCanvasWidget {
  id: string
  x: number
  y: number
  w: number
  h: number
}

export interface DashboardCanvasLayout {
  v: 1
  set: number
  at: string | null
  cols: Partial<Record<'12' | '6', DashboardCanvasWidget[]>>
  order: string[] | null
}

export type DashboardCanvasDefaults = Partial<Record<DashboardCanvasPage, Partial<Record<DashboardCanvasRole, DashboardCanvasLayout>>>>

export interface ProjectMeta {
  version: number
  /** 2 once textures live in textures/ instead of inline data URLs. Emitted first
   *  so the migration state can be read from a short prefix of the file. */
  assetsVersion?: number
  textures?: Record<string, TextureAsset>
  projectId: string
  name: string
  description?: string
  createdAt: number
  updatedAt: number
  models: ProjectModelEntry[]
  geolocation: {
    latitude: number
    longitude: number
    altitude: number
    rotation: number
  } | null
  camera?: ProjectCamera
  /** Camera tuning for this project. Absent: the viewer defaults. */
  navigation?: ProjectNavigation
  renderSettings?: ProjectRenderSettings
  isFinProject?: boolean
  apiSettings?: ProjectApiSettings
  dashboardLayouts?: DashboardCanvasDefaults
  materialOverrides?: Record<string, MaterialOverride>
  mapConfig?: MapConfig
  mapAssets?: Record<string, MapAsset>
  /** Drawn at the project's position on the projects map */
  mapBuilding?: MapFacade
  /** FIN equipment and heatmap spaces ↔ model elements, edited in Model Links */
  assetLinks?: AssetLink[]
  /** Attached from thumbnail.webp on open, and persisted back by saveProjectMeta */
  thumbnail?: string
}

/**
 * One named thing and the model element it is drawn as.
 * Equipment links omit `kind`. Space links set `kind: 'space'` and use `equip` as the heatmap name.
 * CCTV links set `kind: 'cctv'` and the camera's space in `room`.
 * Keyed on the IFC GlobalId, which a revised model keeps.
 */
export interface AssetLink {
  /** FIN equipment name, or the heatmap name of a space */
  equip: string
  /** FIN equipment record id, so a rename in FIN can be followed */
  finId?: string
  /** IFC GlobalId */
  guid: string
  /** Equipment type (FCU, AHU…) or SPACE. The type picks the schematic drawn inside equipment. */
  type: string
  /** The element's name when it was linked */
  element?: string
  /** Absent on equipment links saved before spaces existed */
  kind?: 'equip' | 'space' | 'cctv'
  /** IFC GlobalId of the saved space a CCTV camera is in */
  room?: string
  /** IFC GlobalIds of the saved spaces this equipment serves */
  servedRoomGuids?: string[]
  /** Storey of a space */
  level?: string
  /** Room readings with their own FIN source. Other readings use equip. */
  heatSources?: RoomHeatSources
  /** A camera's demo clip (V1–V7) or 'none'; absent: the clip in order */
  clip?: string
  /** Where Locate in 3D puts the studio camera for this CCTV. Absent frames the camera body. */
  view?: ProjectCamera
}

/** Everything the project list renders, so opening it never parses project.json */
export interface RecentProjectCard {
  projectId: string
  name: string
  modelCount: number
  updatedAt: number
  isFinProject?: boolean
  hasMap?: boolean
  /** On the projects map; null when the project is not placed */
  position?: LngLat | null
  mapBuilding?: MapFacade
  thumbnail?: string
}

/** Same shapes as the backend config.json blocks of the same name */
export interface FinEquipmentClasses {
  system_tags?: string[]
  type_priority?: string[]
}

export interface FinMeterProfile {
  prefix?: string
  point_map?: Record<string, string[]>
}

export interface FinSeverityBands {
  order?: 'asc' | 'desc'
  critical?: number
  warning?: number
}

/** One reading the heat map can colour by. */
export type HeatMeasureId = 'temp' | 'comfort' | 'hum' | 'occ' | 'energy'
export type RoomHeatReading = Exclude<HeatMeasureId, 'occ'>
export type RoomHeatSources = Partial<Record<RoomHeatReading, string>>

/**
 * How one reading becomes a colour. Absent fields keep that reading's usual scale.
 * The room's point is chosen in Model Links, not here.
 */
export interface HeatMeasure {
  id: HeatMeasureId
  /** false hides the button. Absent is on. */
  on?: boolean
  /** scale paints low to high. rank compares the rooms. Absent is scale, except energy, which ranks. */
  method?: 'scale' | 'rank'
  /** Scale ends. Absent keeps that reading's usual ends. */
  low?: number
  high?: number
  /** Colours from low to high, #rrggbb. Rank with three or more uses one colour per step. */
  colors?: string[]
  /** A locked window. Absent follows the heat bar's Today, Week, and Month. */
  window?: 'hour' | 'today' | 'week' | 'month'
  /** sum adds the samples in the window. Absent averages them. Energy adds them up. */
  reduce?: 'avg' | 'sum'
}

/**
 * How this project's heatmap is drawn. Absent fields keep the Marsa behaviour:
 * top view, ground floor, nothing faded, colour filling the whole room height.
 */
export interface HeatmapSetup {
  /** Legacy automatic camera mode. Inside looks in from a high corner under the ceiling. */
  camera?: 'top' | 'inside'
  /** The Heat Map's saved opening camera. Defaults to an automatic top view. */
  view?: ProjectCamera
  /** A storey id from the model, or ALL. Absent isolates Ground floor. */
  floor?: string
  /**
   * Storey names that are not Ground, Level 1, or Roof. `name` is the name in the model.
   * `floor` is ground, basement, roof, or a level number (1 is the first floor).
   * Each project keeps its own list. Absent maps nothing.
   * The level list keeps the floor's own name, such as Ground floor.
   */
  storeyFloors?: { name: string; floor: string }[]
  /** Numbered storeys count from Level 1 as the ground floor, and Level 0 is the basement. Absent counts from Level 0. */
  levelOneGround?: boolean
  /** Draw room colours and occupancy markers through the walls. Absent is off. */
  seeThrough?: boolean
  /** Hide roofs and ceilings while the heatmap is open. Absent leaves them on. */
  cutCeiling?: boolean
  /** File names to fade while the heatmap is open. Absent, or an empty list, fades nothing. */
  fadeModels?: string[]
  /** How solid a faded model stays, from 0.15 to 0.8. Absent is 0.35. */
  fadeAmount?: number
  /** Pull the colour in under the ceiling so it reads inside the walls. */
  insideWalls?: boolean
  /**
   * Sample readings for linked rooms that have no FIN value. The rooms share seven sensors.
   * Absent is on. Set false to colour only rooms named IS-01 or IAQ-02.
   * Marsa has no space links, so its rooms are never filled. A real FIN reading is kept.
   */
  sampleSpaces?: boolean
  /** People drawn on the occupancy tab. Absent is 80. Shared across levels. Capped at 400. */
  people?: number
  /** A level's own people count, keyed by the toolbar floor id. A missing level keeps its share of `people`. */
  peopleByLevel?: Record<string, number>
  /** How fast those people walk. 1 is a stroll. Absent is 1. */
  speed?: number
  /**
   * People stand still except in rooms whose name matches walkRooms.
   * Absent is on. Set false and everyone walks, still inside their own room.
   */
  stillRooms?: boolean
  /**
   * Room-name words where people walk, matched inside the room label.
   * Absent is corridor, circulation, public area, lobby, waiting, and lounge.
   * An empty list means nobody walks while stillRooms is on.
   */
  walkRooms?: string[]
  /**
   * What the heatmap's right panel lists. Absent is sensors, the zone ranking.
   * rooms lists each linked room, grouped by level and collapsed.
   * both puts a Sensors / Rooms switch on that panel.
   */
  panel?: 'sensors' | 'rooms' | 'both'
  /**
   * The viewer look the heat map opens on. Absent is Studio.
   * The same ids as the Style toolbar: Basic, B/W, Studio, X-ray.
   */
  style?: 'default' | 'minimal' | 'studio' | 'xray'
  /**
   * Which readings colour the rooms, and how. Absent keeps Marsa's four.
   * ADNOC with nothing saved here keeps Energy, ranked, for the current hour.
   */
  measures?: HeatMeasure[]
}

/** One O&M or warranty PDF. `ref` is the FIN record, "@p:project:r:id". */
export interface FinManual {
  name: string
  nameAr?: string
  ref: string
}

/** Equipment that share one O&M manual and one warranty. Match words are the same ones
 *  the manuals list uses: tags, codes in the asset id, and words in the type or the id. */
export interface FinDocumentFamily {
  id: string
  /** The name typed in Dashboard Settings. The id stays put when this is renamed. */
  label?: string
  tags: string[]
  codes: string[]
  types: string[]
  names: string[]
  om?: FinManual
  warranty?: FinManual
}

/** Per-project FIN settings live here. A field a project does not set falls back to the
 *  backend config.json default, so projects saved before a field existed keep working. */
export interface ProjectApiSettings {
  dashboard?: DashboardSetup
  /** FIN_SETTINGS_VERSION at the last Save Settings; absent on projects saved before it existed */
  schemaVersion?: number
  /** IANA timezone of the site ("Asia/Dubai"): the day boundary for today's readings */
  siteTimezone?: string
  /** Show the sample data set's demo figures in the dashboard. Off: FIN readings and this project's
   *  own settings; with the medical set, its figures stay wherever the project maps no FIN data. */
  dashboardDemo?: boolean
  /** The sample data set: the dashboard's layout and its sample figures; absent = Marsa Al Arab. ADNOC is that dashboard with gas and IAQ hidden. */
  dashboardSampleData?: 'medical' | 'adnoc'
  /** The dashboard's module set. 'extended' adds ESG, Maintenance, and Security and life safety; absent = standard. */
  dashboardModules?: 'extended'
  /** 'model': every CCTV element of the loaded model; absent: only linked FIN cameras */
  dashboardCameraSource?: 'model'
  /** Reporting basis. A cost or CO₂ figure whose rate is not set is reported as unavailable. */
  energyTariff?: number
  gasTariff?: number
  /** ISO 4217 code shown with every cost, e.g. "AED" */
  currency?: string
  /** Names the tariff in the report basis, e.g. "DEWA-C 2026-Q3" */
  tariffName?: string
  /** kg CO₂ per kWh */
  co2Factor?: number
  /** The hourly energy history also fills current load, the hourly chart, and the month totals. */
  energyFromHourly?: boolean
  /** Words in the FIN point name for the asset chart. Blank keeps return air and zone temp. */
  ahuTemp?: string
  ahuSetpoint?: string
  fcuTemp?: string
  fcuSetpoint?: string
  /** Which FIN points the dashboard may write. Absent uses the standard roles and names. */
  pointControl?: PointControlSettings
  /** Names the emission factor in the report basis, e.g. "DEWA grid 2025" */
  co2FactorName?: string
  /** The Power page's distribution boards. Absent: the built-in board keys, shown where the
   *  project maps them (Marsa Al Arab's six through config.json). Each board names Data Mapping
   *  keys, never a FIN point ID. */
  finPowerBoards?: PowerBoard[]
  /** The meters on Energy › Anomalies. Absent: every meter FIN reports. */
  finMeters?: MeterLink[]
  /** Data Centre: each piece of equipment and the FIN point behind each of its readings */
  finDcEquipment?: DcEquipmentLink[]
  /** Show all available meters in the Anomalies charts and cards. */
  anomalyAllMeters?: boolean
  /** The equipment card lists what each unit is joined to through the MEP model's ports. */
  connectedEquipment?: boolean
  finBaseUrl?: string
  finProjectName?: string
  finDisplayName?: string
  finInterval?: number
  finDirectMode?: boolean
  finLivePoints?: Record<string, string>
  /** Warning, Good, On Target, Acceptable and optional Problem percentage cutoffs when no FIN status point is mapped. */
  energyPerformanceBands?: number[]
  finEndpoints?: Record<string, string>
  finWorkorderExpr?: string
  finMeterProfile?: FinMeterProfile
  finSeverityBands?: FinSeverityBands
  finEquipmentClasses?: FinEquipmentClasses
  /** O&M and warranty manuals for this project. Saved: the dashboard and the backend use this list. Absent: the project has no manuals (there is no shared catalogue file). */
  finDocuments?: FinDocumentFamily[]
  finRealtimeEndpoints?: Record<string, string>
  finRealtimeMs?: number
  weatherApiKey?: string
  weatherLat?: number
  weatherLon?: number

  // Dashboard Configuration
  navButtons?: Array<{ id: string, icon: string, tooltip: string, action: string, panel?: string, event?: string }>
  leftCards?: Array<{ id: string, label: string, icon: string, accent: string, source: string, format?: string, field?: string }>
  rightCards?: Array<{ id: string, label: string, icon: string, accent: string, source: string, format?: string, field?: string }>
  sideButtons?: Array<{ id: string, icon: string, label: string, action: string, dashboard: string, enabled?: boolean }>
  subPanels?: Record<string, { label: string, type: string }>
  modelsConfig?: Array<{ id: string, label: string, name: string, active: boolean }>
  floorsConfig?: Array<{ id: string, label: string, name: string }>
  /** Heatmap camera, floor, and which models fade. Absent keeps the Marsa heatmap. */
  heatmap?: HeatmapSetup
  /** Discipline chosen in Dashboard Settings, by model id. Wins over the file name. Stays in project.json. */
  modelDisciplines?: Record<string, string>
  /** An entry sets the Systems views for a model. An absent entry follows the page defaults. */
  modelSystemsViews?: ModelSystemsViews
  /** Legacy Systems view checkbox, read for projects saved before model view assignments. */
  modelsInBothSystemsViews?: string[]
}

export type PointControlClass = 'fcu' | 'vav' | 'ahu' | 'fahu' | 'mahu'
export type PointControlRole = 'setpoint' | 'status' | 'output' | 'choice'

/** Per-project FIN write policy. A missing class keeps that equipment's standard roles.
 *  Name fields add to the standard names; they do not replace them. */
export interface PointControlSettings {
  /** Absent means on. */
  enabled?: boolean
  equipment?: Partial<Record<PointControlClass, PointControlRole[]>>
  /** Writable numbers that are not already named Sp or Setpoint. */
  setpoints?: string
  /** Writable on/off points to add, such as Occupancy. */
  statusPoints?: string
  /** Writable valve, damper, and speed commands to add. */
  outputPoints?: string
  /** Writable mode points to add. The point must have a FIN enum. */
  choicePoints?: string
}

/** One distribution board on the Power page */
export interface PowerBoard {
  name: string
  /** A key of FIN Live Points Mapping (e.g. "mcc1"): the board's reading */
  liveKey: string
  /** A key of FIN Historical Endpoints (e.g. "Hourly_EC_MCC1_his"): its hourly energy */
  historyKey?: string
  /** The meter that feeds it, as the meter profile names it (e.g. "PMU09") */
  meter?: string
  /** The board's own FIN point (p:{project}:r:…), polled under liveKey */
  point?: string
  /** The hisRead query for that point, read under historyKey */
  history?: string
  /** The expected kWh point, such as BaselineHVAC. Its current reading is the comparison. */
  baseline?: string
  /** Live readings key the baseline is polled under */
  baselineKey?: string
}

export type PmuMeasurement = 'current' | 'voltage' | 'frequency' | 'active_power' | 'power_factor'

export interface DcEquipmentLink {
  name: string
  /** a DC_TYPES id (src/modules/datacentre/equipment.ts) */
  type: string
  /** its FIN equipment, as the point list names it */
  equip: string
  /** field key -> FIN point ID */
  points: Record<string, string>
}

export interface MeterLink {
  name: string
  equip: string
  /** Its energy point, p:{project}:r:… */
  point?: string
  history?: string
  /** Expected kWh, such as BaselineHVAC. The current reading is the baseline. */
  baseline?: string
  main?: boolean
  /** Live FIN point IDs. Current and voltage may also use 'average'. */
  measurements?: Partial<Record<PmuMeasurement, string>>
}

export interface ProjectModel extends ProjectModelEntry {
  fragBytes: ArrayBuffer
}
