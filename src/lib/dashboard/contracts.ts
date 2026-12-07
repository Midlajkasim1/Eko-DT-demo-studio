import type { LayerGroupId } from '../layerGroups'
import type { PluginModuleId } from '../../modules/registry'
import type { ProjectMeta } from '@/types'

// Draft B01 handoff for the dashboard host and UI. The host adapts provider payloads.
export type DashboardModuleId =
  | 'overview' | 'exec' | 'systems' | 'energy' | 'utilities' | 'assets' | 'spaces'
  | 'esg' | 'maintenance' | 'security' | 'reports' | 'notifications' | 'alarm-center'
  | PluginModuleId

type LocalizedText = { en: string; ar: string }
type ProjectId = ProjectMeta['projectId']
type EquipmentId = string
type AlarmId = string

interface DashboardMenuItem {
  id: DashboardModuleId
  pageId: string
  labelKey: string
  subs?: { id: string; pageId: string; labelKey: string }[]
}

interface DashboardAlarm {
  id: AlarmId
  asset: EquipmentId
  sev: 'critical' | 'high' | 'medium'
  state: 'active' | 'returned' | 'shelved'
  ack: boolean
  title: LocalizedText
  raisedAt: string | null
  ackAt?: string | null
  ackBy?: string
  canAcknowledge: boolean
  canShelve: boolean
}

interface WorkOrder {
  id: string
  equipmentId: EquipmentId
  alarmId?: AlarmId
  title: LocalizedText
  type: 'corrective' | 'preventive'
  state: 'open' | 'assigned' | 'in-progress' | 'closed'
  priority?: 'P1' | 'P2' | 'P3'
  raisedAt: string
  closedAt?: string
}

interface EquipmentGraphicsInput {
  familyId: string
  variantId: string
  modelId: string | null
  // Casing dimensions in metres. The renderer can use family defaults when null.
  sizeM: { width: number; height: number; depth: number } | null
  // One entry per resolved part. Repeated kinds have distinct instance IDs.
  parts: { id: string; kind: string }[]
  readings: Record<string, string | number | boolean | null>
}

interface EquipmentComparison {
  label: LocalizedText
  unit: string
  // Supply samples in chronological order, with both series on the same time buckets.
  // Null represents a missing reading. Zero is a reading.
  samples: { at: string; actual: number | null; setpoint: number | null }[]
}

interface DashboardEquipment {
  id: EquipmentId
  displayName: LocalizedText
  type: LocalizedText
  level: LocalizedText
  modelGuid: string | null
  graphics: EquipmentGraphicsInput | null
  comparison: EquipmentComparison | null
}

export type DashboardLayerId = Exclude<LayerGroupId, 'spaces'>

export type LayerSelection =
  | { mode: 'default' }
  | { mode: 'custom'; visibleGroupIds: DashboardLayerId[] }

export interface LayerPreset {
  id: string
  name: string
  selection: LayerSelection
}

export interface LayersPanelData {
  groups: { id: DashboardLayerId; labelKey: string; visible: boolean }[]
  // A custom selection with an empty list represents all disciplines off.
  selection: LayerSelection
  selectedPresetId: string | null
  presets: LayerPreset[]
}

// The host resolves the active project and revision for each request.
// Alarm actions use EKO state and remain subject to server-side checks.
export type DashboardAction = { projectId: ProjectId; revision: number } & (
  | { type: 'focus-asset' | 'open-equipment'; equipmentId: EquipmentId }
  | { type: 'acknowledge-alarm' | 'shelve-alarm'; alarmId: AlarmId }
  | { type: 'set-alarm-markers'; visible: boolean }
  | { type: 'set-layer'; groupId: DashboardLayerId; visible: boolean }
  | { type: 'reset-layers' }
  | { type: 'save-layer-preset'; name: string }
  | { type: 'apply-layer-preset' | 'delete-layer-preset'; presetId: string }
)

export interface DashboardSnapshot {
  project: {
    id: ProjectId
    name: LocalizedText
    revision: number
    mode: 'demo' | 'live' | 'hybrid'
  }
  connection: 'unconfigured' | 'demo' | 'connecting' | 'connected' | 'unavailable'
  // Enabled routes only. Sidebar Alarm Center is identified by its module ID.
  menu: DashboardMenuItem[]
  alarms: DashboardAlarm[]
  equipment: DashboardEquipment[]
  workOrders: {
    state: 'off' | 'pending' | 'error' | 'ok'
    orders: WorkOrder[]
  }
  layers: LayersPanelData
}
