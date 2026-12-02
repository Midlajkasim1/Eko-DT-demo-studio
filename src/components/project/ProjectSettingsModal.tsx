import { useState, useEffect, useRef, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import { useProjectStore } from '@/store/useProjectStore'
import { useModelStore } from '@/store/useModelStore'
import { useFinStore } from '@/store/useFinStore'
import { FinProjectPicker } from '@/components/project/FinProjectPicker'
import { fetchFinResources, fetchMappingSchema, type FinResource, type MappingSchema } from '@/lib/finProjects'
import {
  KeyValueEditor,
  MappingSection,
  MeterProfileEditor,
  SeverityEditor,
  type EditorState,
} from '@/components/project/FinMappingEditors'
import { SeverityBandsWarning } from '@/components/project/SeverityBandsWarning'
import {
  DEFAULT_SITE_TIMEZONE,
  FIN_SETTINGS_VERSION,
  MAPPING_FIELDS,
  MAPPING_TITLES,
  applyMappingValues,
  basisProblem,
  boardKeyOptions,
  isStandardProject,
  metersProblem,
  powerBoardsProblem,
  severityBandsFromBackend,
  DEFAULT_CURRENCY,
  isTimeZone,
  mappingProblem,
  type MappingField,
} from '@/lib/finSettings'
import type { JsonObject } from '@/lib/mappingRows'
import { validateMappings, type ValidationResponse } from '@/lib/mappingValidation'
import { FinPointMapping } from '@/components/project/FinPointMapping'
import { FinDocumentsEditor } from '@/components/project/FinDocumentsEditor'
import { PowerBoardsEditor } from '@/components/project/FinPowerBoards'
import { PointControlEditor } from '@/components/project/PointControlEditor'
import { MetersEditor } from '@/components/project/FinMeters'
import { importMappingCsv, mappingCsv, pointListCsv, pointViews } from '@/lib/finMappingCatalog'
import type { HeatMeasure, HeatmapSetup, HeatMeasureId, ProjectApiSettings, ProjectNavigation } from '@/types'
import { SPEED_LEVELS, navigationSpeeds, speedLevel, withNavigationSpeed, type NavigationOp } from '@/lib/navigationSpeeds'
import { isProperStorey, STOREY_FLOOR_OPTIONS, type StoreyFloorRow } from '@/lib/storeyFloors'
import { HEAT_ADNOC_ENERGY, HEAT_BUILTIN, HEAT_LABEL, HEAT_UNIT, heatMeasures } from '@/lib/heatMeasures'
import { classifyModel, GROUP_ORDER, type LayerGroupId } from '@/lib/layerGroups'
import { DashboardEnergyMappings, DashboardSetupPane } from './dashboard/DashboardSetupPane'
import { dashboardBindingProblem, dashboardSetupProblem, resolveDashboardSetup } from '@/lib/dashboard/setup'

interface ProjectSettingsModalProps {
  visible: boolean
  onClose: () => void
}

function HeatColour({
  heat,
  sample,
  onChange,
}: {
  heat: HeatmapSetup | undefined
  sample?: string | null
  onChange: (next: HeatmapSetup) => void
}) {
  const current = heat ?? {}
  const saved = Array.isArray(current.measures) && current.measures.length > 0
  const rows = heatMeasures(current.measures, sample)
  const write = (next: HeatMeasure[]) => onChange({ ...current, measures: next })
  const edit = (id: HeatMeasureId, part: Partial<HeatMeasure>) => {
    write(rows.map(m => m.id === id ? { ...m, ...part } : m))
  }
  const field: CSSProperties = {
    width: 72, padding: '4px 8px', borderRadius: 6,
    background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border)',
  }
  return (
    <>
      <h3 className="ds-section-title" style={{ marginTop: 24 }}>Colour</h3>
      <p className="ds-hint">
        Turn on the readings this project colours by. Scale runs from the low number to the high number.
        Rank compares the rooms, and the highest takes the last colour.
        The room's point is chosen in Equipment & Spaces.
      </p>
      {rows.map(m => {
        const unit = HEAT_UNIT[m.id]
        const occ = m.id === 'occ'
        const colors = m.colors && m.colors.length >= 2 ? m.colors : (HEAT_BUILTIN[m.id].colors || [])
        return (
          <div key={m.id} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '10px 12px', marginBottom: 10 }}>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 13, fontWeight: 600 }}>
              <input
                type="checkbox"
                checked={m.on !== false}
                onChange={e => {
                  if (!e.target.checked && rows.filter(r => r.on !== false && r.id !== m.id).length === 0) return
                  edit(m.id, { on: e.target.checked })
                }}
              />
              {HEAT_LABEL[m.id]}
            </label>
            <div className="al-filters" style={{ margin: '8px 0' }}>
              <button type="button" className={`ds-toggle-btn ${m.method !== 'rank' ? 'active' : ''}`} onClick={() => edit(m.id, { method: 'scale' })}>Scale</button>
              <button type="button" className={`ds-toggle-btn ${m.method === 'rank' ? 'active' : ''}`} onClick={() => edit(m.id, { method: 'rank' })}>Rank</button>
            </div>
            {!occ && (
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', fontSize: 13, marginBottom: 8 }}>
                <label>From
                  <input
                    type="number"
                    value={m.low ?? ''}
                    disabled={m.method === 'rank'}
                    onChange={e => edit(m.id, { low: Number(e.target.value) })}
                    style={{ ...field, marginLeft: 6 }}
                  />
                </label>
                <label>to
                  <input
                    type="number"
                    value={m.high ?? ''}
                    disabled={m.method === 'rank'}
                    onChange={e => edit(m.id, { high: Number(e.target.value) })}
                    style={{ ...field, marginLeft: 6 }}
                  />
                  {unit ? ` ${unit}` : ''}
                </label>
              </div>
            )}
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 8 }}>
              {colors.map((c, i) => (
                <input
                  key={i}
                  type="color"
                  aria-label={`${HEAT_LABEL[m.id]} colour ${i + 1}`}
                  value={c}
                  onChange={e => {
                    const next = colors.slice()
                    next[i] = e.target.value
                    edit(m.id, { colors: next })
                  }}
                  style={{ width: 28, height: 22, padding: 0, border: '1px solid var(--border)', background: 'transparent' }}
                />
              ))}
              {colors.length < 6 && (
                <button type="button" className="ds-btn ds-btn-secondary al-small" onClick={() => edit(m.id, { colors: [...colors, colors[colors.length - 1] || '#888888'] })}>Add colour</button>
              )}
              {colors.length > 2 && (
                <button type="button" className="ds-btn ds-btn-secondary al-small" onClick={() => edit(m.id, { colors: colors.slice(0, -1) })}>Remove last</button>
              )}
              <button
                type="button"
                className="ds-btn ds-btn-secondary al-small"
                onClick={() => edit(m.id, { colors: (m.id === 'energy' && sample === 'adnoc' ? HEAT_ADNOC_ENERGY.colors : HEAT_BUILTIN[m.id].colors)?.slice() })}
              >Reset colours</button>
            </div>
            {!occ && (
              <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', fontSize: 13 }}>
                <label>Window
                  <select
                    value={m.window || ''}
                    onChange={e => {
                      const win = e.target.value as HeatMeasure['window'] | ''
                      if (!win) {
                        const next = { ...m }
                        delete next.window
                        write(rows.map(row => row.id === m.id ? next : row))
                      } else edit(m.id, { window: win })
                    }}
                    style={{ ...field, width: 140, marginLeft: 6 }}
                  >
                    <option value="">Heat bar</option>
                    <option value="hour">This hour</option>
                    <option value="today">Today</option>
                    <option value="week">Last 7 days</option>
                    <option value="month">This month</option>
                  </select>
                </label>
                <span className="al-filters">
                  <button type="button" className={`ds-toggle-btn ${m.reduce !== 'sum' ? 'active' : ''}`} onClick={() => edit(m.id, { reduce: 'avg' })}>Average</button>
                  <button type="button" className={`ds-toggle-btn ${m.reduce === 'sum' ? 'active' : ''}`} onClick={() => edit(m.id, { reduce: 'sum' })}>Sum</button>
                </span>
              </div>
            )}
          </div>
        )
      })}
      <button
        type="button"
        className="ds-btn ds-btn-secondary al-small"
        onClick={() => {
          const next = { ...current }
          delete next.measures
          onChange(next)
        }}
      >Usual colours</button>
      <p className="ds-hint">
        {saved
          ? 'Save Settings to keep this. Usual colours puts the project back.'
          : sample === 'adnoc'
            ? 'Nothing saved yet, so this project uses Energy, ranked, for this hour, added up.'
            : 'Nothing saved yet, so this project uses temperature, comfort, humidity, and occupancy.'}
      </p>
    </>
  )
}

function StoreyNames({
  heat,
  storeys,
  onChange,
}: {
  heat: HeatmapSetup
  storeys: string[]
  onChange: (next: HeatmapSetup) => void
}) {
  const custom = Array.isArray(heat.storeyFloors)
  const rows: StoreyFloorRow[] = custom ? heat.storeyFloors : [{ name: 'FPL', floor: 'ground' }]
  const write = (next: StoreyFloorRow[]) => onChange({ ...heat, storeyFloors: next })
  const taken = (name: string) => rows.some(row => row.name.trim().toUpperCase() === name.trim().toUpperCase())
  const spare = storeys.filter(name => name.trim() && !isProperStorey(name) && !taken(name))
  const choicesFor = (floor: string) => (
    STOREY_FLOOR_OPTIONS.some(opt => opt.floor === floor)
      ? STOREY_FLOOR_OPTIONS
      : [...STOREY_FLOOR_OPTIONS, { floor, label: floor }]
  )
  return (
    <>
      <h3 className="ds-section-title" style={{ marginTop: 8 }}>Storey names</h3>
      <p className="ds-hint">When a storey is not called Ground or Level 1, say which floor it is. The level list keeps the floor name, such as Ground floor. Nothing saved keeps FPL as the ground floor. A saved list replaces that.</p>
      {rows.map((row, i) => (
        <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '6px 0' }}>
          <input
            type="text"
            value={row.name}
            placeholder="FPL"
            aria-label="Storey name"
            onChange={e => {
              const next = rows.map((item, at) => at === i ? { ...item, name: e.target.value } : item)
              write(next)
            }}
            style={{ width: 120, padding: '4px 8px', borderRadius: 6, background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}
          />
          <select
            value={row.floor}
            aria-label="Floor for this storey"
            onChange={e => {
              const next = rows.map((item, at) => at === i ? { ...item, floor: e.target.value } : item)
              write(next)
            }}
            style={{ padding: '6px 10px', borderRadius: 6, background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}
          >
            {choicesFor(row.floor).map(opt => <option key={opt.floor} value={opt.floor}>{opt.label}</option>)}
          </select>
          <button
            type="button"
            className="ds-btn ds-btn-secondary al-small"
            onClick={() => write(rows.filter((_, at) => at !== i))}
          >Remove</button>
        </div>
      ))}
      <div className="al-filters" style={{ margin: '8px 0' }}>
        <button type="button" className="ds-btn ds-btn-secondary al-small" onClick={() => write([...rows, { name: '', floor: 'ground' }])}>Add storey</button>
        {custom && (
          <button type="button" className="ds-btn ds-btn-secondary al-small" onClick={() => {
            const next = { ...heat }
            delete next.storeyFloors
            onChange(next)
          }}>Usual names</button>
        )}
      </div>
      {spare.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <p className="ds-hint">In this model, not mapped yet:</p>
          <div className="al-filters">
            {spare.map(name => (
              <button key={name} type="button" className="ds-toggle-btn" onClick={() => write([...rows, { name, floor: 'ground' }])}>{name}</button>
            ))}
          </div>
        </div>
      )}
    </>
  )
}

function HeatmapPane({
  heat,
  floors,
  models,
  storeys,
  sample,
  onChange,
}: {
  heat: HeatmapSetup | undefined
  floors: { id: string; name: string }[]
  models: string[]
  storeys: string[]
  sample?: string | null
  onChange: (next: HeatmapSetup) => void
}) {
  const current = heat ?? {}
  const patch = (part: HeatmapSetup) => onChange({ ...current, ...part })
  const namedFade = Array.isArray(current.fadeModels)
  const faded = new Set(current.fadeModels ?? [])
  const toggleModel = (name: string) => {
    const base = namedFade ? [...(current.fadeModels ?? [])] : []
    const next = base.includes(name) ? base.filter(n => n !== name) : [...base, name]
    patch({ fadeModels: next })
  }
  return (
    <div className="ds-pane">
      <h3 className="ds-section-title">Heatmap</h3>
      <p className="ds-hint">Rooms are coloured from FIN readings.</p>
      <HeatColour heat={current} sample={sample} onChange={onChange} />

      <h3 className="ds-section-title" style={{ marginTop: 24 }}>Style</h3>
      <div className="al-filters" style={{ marginBottom: 8 }}>
        {([
          ['studio', 'Studio'],
          ['default', 'Basic'],
          ['minimal', 'B/W'],
          ['xray', 'X-ray'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`ds-toggle-btn ${(current.style || 'studio') === id ? 'active' : ''}`}
            onClick={() => {
              if (id === 'studio') {
                const next = { ...current }
                delete next.style
                onChange(next)
              } else patch({ style: id })
            }}
          >{label}</button>
        ))}
      </div>
      <p className="ds-hint">The look the heat map uses. Studio is the usual one. Save Settings to keep it.</p>

      <h3 className="ds-section-title" style={{ marginTop: 24 }}>Right panel</h3>
      <div className="al-filters" style={{ marginBottom: 8 }}>
        <button type="button" className={`ds-toggle-btn ${current.panel !== 'rooms' && current.panel !== 'both' ? 'active' : ''}`} onClick={() => {
          const next = { ...current }
          delete next.panel
          onChange(next)
        }}>Sensors</button>
        <button type="button" className={`ds-toggle-btn ${current.panel === 'rooms' ? 'active' : ''}`} onClick={() => patch({ panel: 'rooms' })}>Rooms</button>
        <button type="button" className={`ds-toggle-btn ${current.panel === 'both' ? 'active' : ''}`} onClick={() => patch({ panel: 'both' })}>Both</button>
      </div>
      <p className="ds-hint">Sensors lists each sensor. Rooms lists each linked room, by level, collapsed. Both puts a switch on the panel, for a project that has sensors and equipment on its rooms.</p>

      <h3 className="ds-section-title" style={{ marginTop: 24 }}>Sample readings</h3>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0', fontSize: 13 }}>
        <input
          type="checkbox"
          checked={current.sampleSpaces !== false}
          onChange={e => {
            if (e.target.checked) {
              const next = { ...current }
              delete next.sampleSpaces
              onChange(next)
            } else patch({ sampleSpaces: false })
          }}
        />
        Fill linked rooms when FIN has no reading
      </label>
      <p className="ds-hint">Off: only rooms named after a sensor (IS-01, IAQ-02) are coloured.</p>

      <h3 className="ds-section-title" style={{ marginTop: 24 }}>Occupancy</h3>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0', fontSize: 13 }}>
        <input
          type="checkbox"
          checked={current.stillRooms !== false}
          onChange={e => {
            if (e.target.checked) {
              const next = { ...current }
              delete next.stillRooms
              onChange(next)
            } else patch({ stillRooms: false })
          }}
        />
        Stand still in rooms
      </label>
      <p className="ds-hint">On, people stand still. They walk only in a room whose name contains a word below, and they stay inside that room. Off, everyone walks, still inside their own room.</p>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0', fontSize: 13 }}>
        People
        <input
          type="number"
          min={0}
          max={400}
          value={current.people ?? 80}
          onChange={e => patch({ people: Math.max(0, Math.min(400, Math.round(Number(e.target.value) || 0))) })}
          style={{ width: 72, padding: '4px 8px', borderRadius: 6, background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}
        />
      </label>
      <p className="ds-hint">A drawn count, not a live reading. It is shared across the levels, so a level with more rooms gets more people. Set a level to give it its own count. A blank level keeps its share. The crowd drawn at once stops at 400.</p>
      {floors.length ? floors.map(f => {
        const saved = current.peopleByLevel?.[f.id]
        return (
          <label key={f.id} style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '6px 0', fontSize: 13 }}>
            {f.name}
            <input
              type="number"
              min={0}
              max={400}
              placeholder="share"
              value={saved ?? ''}
              onChange={e => {
                const next = { ...(current.peopleByLevel || {}) }
                if (e.target.value === '') delete next[f.id]
                else next[f.id] = Math.max(0, Math.min(400, Math.round(Number(e.target.value) || 0)))
                if (Object.keys(next).length) patch({ peopleByLevel: next })
                else {
                  const cleared = { ...current }
                  delete cleared.peopleByLevel
                  onChange(cleared)
                }
              }}
              style={{ width: 72, padding: '4px 8px', borderRadius: 6, background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}
            />
          </label>
        )
      }) : <p className="ds-hint">Open the model to set a count for each level.</p>}
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0', fontSize: 13 }}>
        Speed
        <input
          type="range"
          min={0.4}
          max={2}
          step={0.1}
          value={current.speed ?? 1}
          onChange={e => patch({ speed: Number(e.target.value) })}
        />
        <span>{(current.speed ?? 1).toFixed(1)}</span>
      </label>
      <p className="ds-hint">People walk in rooms whose name contains:</p>
      {['Corridor', 'Circulation', 'Public area', 'Lobby', 'Waiting', 'Lounge'].map(word => {
        const on = (current.walkRooms ?? ['Corridor', 'Circulation', 'Public area', 'Lobby', 'Waiting', 'Lounge']).some(w => w.toLowerCase() === word.toLowerCase())
        return (
          <label key={word} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={on}
              onChange={() => {
                const base = current.walkRooms ?? ['Corridor', 'Circulation', 'Public area', 'Lobby', 'Waiting', 'Lounge']
                const next = on ? base.filter(w => w.toLowerCase() !== word.toLowerCase()) : [...base, word]
                patch({ walkRooms: next })
              }}
            />
            {word}
          </label>
        )
      })}
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0 16px', fontSize: 13 }}>
        Also
        <input
          type="text"
          placeholder="atrium, concourse"
          value={(current.walkRooms ?? []).filter(w => !['corridor', 'circulation', 'public area', 'lobby', 'waiting', 'lounge'].includes(w.toLowerCase())).join(', ')}
          onChange={e => {
            const known = (current.walkRooms ?? ['Corridor', 'Circulation', 'Public area', 'Lobby', 'Waiting', 'Lounge'])
              .filter(w => ['corridor', 'circulation', 'public area', 'lobby', 'waiting', 'lounge'].includes(w.toLowerCase()))
            const extra = e.target.value.split(',').map(s => s.trim()).filter(Boolean)
            patch({ walkRooms: [...known, ...extra] })
          }}
          style={{ flex: 1, padding: '4px 8px', borderRadius: 6, background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}
        />
      </label>

      <h3 className="ds-section-title" style={{ marginTop: 24 }}>View</h3>
      <div className="al-filters" style={{ marginBottom: 12 }}>
        <button type="button" className={`ds-toggle-btn ${current.camera !== 'inside' ? 'active' : ''}`} onClick={() => patch({ camera: 'top' })}>Top view</button>
        <button type="button" className={`ds-toggle-btn ${current.camera === 'inside' ? 'active' : ''}`} onClick={() => patch({ camera: 'inside' })}>Inside the floor</button>
      </div>
      <div className="al-filters" style={{ marginBottom: 8 }}>
        <button type="button" className="ds-btn ds-btn-secondary al-small" onClick={() => {
          const shot = (window as { EKO_HOST_ENGINE?: { captureCamera?: () => { position: [number, number, number]; target: [number, number, number] } | null } }).EKO_HOST_ENGINE?.captureCamera?.()
          if (!shot) return
          patch({ camera: 'top', view: shot })
        }}>Save this top view</button>
        {current.view && (
          <button type="button" className="ds-btn ds-btn-secondary al-small" onClick={() => {
            const next = { ...current }
            delete next.view
            onChange(next)
          }}>Use the automatic top view</button>
        )}
      </div>
      <p className="ds-hint">The heatmap opens on the saved top view. The colour is already inside the rooms.</p>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0', fontSize: 13 }}>
        <input
          type="checkbox"
          checked={current.seeThrough === true}
          onChange={e => {
            if (e.target.checked) patch({ seeThrough: true })
            else {
              const next = { ...current }
              delete next.seeThrough
              onChange(next)
            }
          }}
        />
        See through the walls
      </label>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0 4px', fontSize: 13 }}>
        <input
          type="checkbox"
          checked={current.cutCeiling === true}
          onChange={e => {
            if (e.target.checked) patch({ cutCeiling: true })
            else {
              const next = { ...current }
              delete next.cutCeiling
              onChange(next)
            }
          }}
        />
        Cut the ceiling
      </label>
      <p className="ds-hint">See through draws the room colour through the walls. The other models stay as they are. Cut the ceiling takes the roof off. Save Settings while the heatmap is open.</p>

      <h3 className="ds-section-title">Floor</h3>
      <select
        value={current.floor || ''}
        onChange={e => patch({ floor: e.target.value || undefined })}
        style={{ marginBottom: 16, padding: '6px 10px', borderRadius: 6, background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid var(--border)' }}
      >
        <option value="">Ground floor</option>
        <option value="ALL">All floors</option>
        {floors.filter(f => f.id && f.id !== 'Ground floor').map(f => (
          <option key={f.id} value={f.id}>{f.name || f.id}</option>
        ))}
      </select>
      {!floors.length && <p className="ds-hint">Open the model to list its floors.</p>}
      <StoreyNames heat={current} storeys={storeys} onChange={onChange} />

      <h3 className="ds-section-title" style={{ marginTop: 8 }}>Fade</h3>
      <p className="ds-hint">Ticked models stay light so the colour shows through.</p>
      {models.length ? models.map(name => (
        <label key={name} style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 6, fontSize: 13 }}>
          <input type="checkbox" checked={namedFade && faded.has(name)} onChange={() => toggleModel(name)} />
          {name.split(/[/\\]/).pop()}
        </label>
      )) : <p className="ds-hint">No model is loaded.</p>}
      {faded.size > 0 && (
        <button type="button" className="ds-btn ds-btn-secondary al-small" onClick={() => {
          const next = { ...current }
          delete next.fadeModels
          onChange(next)
        }}>Don't fade any model</button>
      )}
      <label style={{ display: 'block', marginTop: 12, fontSize: 13 }}>
        Stays {Math.round((current.fadeAmount ?? 0.35) * 100)}% solid
        <input
          type="range"
          min={0.15}
          max={0.8}
          step={0.05}
          value={current.fadeAmount ?? 0.35}
          onChange={e => patch({ fadeAmount: Number(e.target.value) })}
          style={{ display: 'block', width: '100%', maxWidth: 280 }}
        />
      </label>
    </div>
  )
}

const DISCIPLINE_LABEL: Record<Exclude<LayerGroupId, 'spaces'>, string> = {
  arch: 'Architecture',
  elec: 'Electrical',
  int: 'Interior',
  mech: 'Mechanical',
  str: 'Structures',
  plumb: 'Plumbing',
  firefight: 'Fire fighting',
  firesafe: 'Fire safety',
  firealarm: 'Fire alarm',
  equip: 'Equipment',
  site: 'Site',
  land: 'Landscape',
  other: 'Other',
}
const DISCIPLINE_OPTIONS = GROUP_ORDER.filter((id): id is Exclude<LayerGroupId, 'spaces'> => id !== 'spaces')

function disciplineModels(
  projectModels: { modelId: string; originalFileName: string }[] | undefined,
  loaded: { modelId: string; originalFileName: string }[],
): { modelId: string; name: string }[] {
  const names = new Map<string, string>()
  for (const m of projectModels || []) {
    if (!m?.modelId) continue
    names.set(m.modelId, m.originalFileName || m.modelId)
  }
  for (const m of loaded) {
    if (!m?.modelId) continue
    if (m.originalFileName) names.set(m.modelId, m.originalFileName)
    else if (!names.has(m.modelId)) names.set(m.modelId, m.modelId)
  }
  return [...names.entries()]
    .map(([modelId, name]) => ({ modelId, name }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }))
}

const SPEED_CONTROLS: { op: NavigationOp; title: string; hint: string }[] = [
  { op: 'zoom', title: 'Zoom speed', hint: 'Zooming in and out with the wheel or trackpad.' },
  { op: 'pan', title: 'Pan speed', hint: 'Moving the view sideways and up or down.' },
  { op: 'orbit', title: 'Orbit speed', hint: 'Turning the view around its orbit point.' },
]
// Pan and Orbit speed are hidden for now, not removed: their saved values are still read, kept on save and applied by the engine
const SHOWN_SPEEDS: NavigationOp[] = ['zoom']

/** Navigation tab: adaptive navigation on or off, and one speed each for zoom, pan and orbit. Defaults are not written. */
function NavigationPane({ nav, onChange }: { nav: ProjectNavigation | undefined; onChange: (next: ProjectNavigation) => void }) {
  const current = nav ?? {}
  // Older projects show the speed they had (lib/navigationSpeeds.ts); a hand-edited value in between shows on the nearest level, with its own percentage
  const speeds = navigationSpeeds(current)
  const tidy = (next: ProjectNavigation) => {
    if (next.adaptive !== false) delete next.adaptive
    onChange(next)
  }
  return (
    <div className="ds-pane">
      <h3 className="ds-section-title">Navigation</h3>
      <label style={{ display: 'flex', gap: 8, alignItems: 'center', margin: '8px 0', fontSize: 13 }}>
        <input type="checkbox" checked={current.adaptive !== false} onChange={e => tidy({ ...current, adaptive: e.target.checked })} />
        Adaptive navigation
      </label>
      <p className="ds-hint">
        Zoom, pan and orbit follow the model surface under the cursor: wide steps across a site, fine ones near walls, furniture and equipment.
        Off: each step is a fixed share of the distance to the orbit point.
      </p>

      <h3 className="ds-section-title" style={{ marginTop: 24 }}>Navigation speed</h3>
      {SPEED_CONTROLS.filter(c => SHOWN_SPEEDS.includes(c.op)).map(({ op, title, hint }) => {
        const value = speeds[op]
        const level = speedLevel(value)
        const shown = `${SPEED_LEVELS[level].label} (${Math.round(value * 100)}%)`
        return (
          <div key={op} data-speed={op} style={{ margin: '10px 0 14px' }}>
            <label style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', fontSize: 13 }}>
              <span style={{ minWidth: 96, fontWeight: 600 }}>{title}</span>
              <span>{SPEED_LEVELS[0].label}</span>
              <input
                type="range"
                min={0}
                max={SPEED_LEVELS.length - 1}
                step={1}
                value={level}
                style={{ flex: '1 1 120px', minWidth: 100 }}
                aria-label={title}
                aria-valuetext={`${SPEED_LEVELS[level].label}, ${Math.round(value * 100)}%`}
                onChange={e => tidy(withNavigationSpeed(current, op, SPEED_LEVELS[Number(e.target.value)].value))}
              />
              <span>{SPEED_LEVELS[SPEED_LEVELS.length - 1].label}</span>
              <span data-speed-value style={{ minWidth: 112, fontWeight: 600 }}>{shown}</span>
            </label>
            <p className="ds-hint" style={{ margin: '2px 0 0' }}>{hint}</p>
          </div>
        )
      })}
      <p className="ds-hint">The same speed with adaptive navigation on or off; adaptive only measures each step from the surface under the cursor. Save Settings to keep it for this project.</p>
    </div>
  )
}

function DisciplinePane({
  projectModels,
  loaded,
  chosen,
  onChange,
}: {
  projectModels: { modelId: string; originalFileName: string }[] | undefined
  loaded: { modelId: string; originalFileName: string }[]
  chosen: Record<string, string> | undefined
  onChange: (modelId: string, group: string) => void
}) {
  const [query, setQuery] = useState('')
  const rows = disciplineModels(projectModels, loaded)
  const q = query.trim().toLowerCase()
  const shown = q
    ? rows.filter(row => {
        const auto = classifyModel(row.name)
        const guess = DISCIPLINE_LABEL[auto.group as keyof typeof DISCIPLINE_LABEL] || ''
        const pick = DISCIPLINE_LABEL[chosen?.[row.modelId] as keyof typeof DISCIPLINE_LABEL] || ''
        return `${row.name} ${guess} ${pick}`.toLowerCase().includes(q)
      })
    : rows
  return (
    <div className="ds-pane">
      <h3 className="ds-section-title">Model disciplines</h3>
      <p className="ds-hint">
        The discipline you choose here is the one Layers and the model tree use. It stays with the model when the file name changes. Leave a model on Automatic to follow its file name. Save Settings to keep the list.
      </p>
      {!rows.length ? (
        <p className="ds-hint">This project has no models yet.</p>
      ) : (
        <>
          <div className="ds-field">
            <label>Find a model</label>
            <input type="text" value={query} placeholder="Name or discipline" onChange={e => setQuery(e.target.value)} />
          </div>
          <div className="ds-list">
            {shown.map(row => {
              const auto = classifyModel(row.name)
              const guess = auto.known
                ? (DISCIPLINE_LABEL[auto.group as keyof typeof DISCIPLINE_LABEL] || auto.group)
                : 'no discipline'
              const stored = chosen?.[row.modelId]
              const value = stored && stored in DISCIPLINE_LABEL ? stored : ''
              const file = row.name.split(/[/\\]/).pop() || row.name
              return (
                <div className="ds-model-row" key={row.modelId}>
                  <div className="ds-model-name">
                    <div title={row.name}>{file}</div>
                    <div className="ds-model-guess">File name reads as {guess}</div>
                  </div>
                  <select className="ds-model-pick" value={value} onChange={e => onChange(row.modelId, e.target.value)} aria-label={`Discipline for ${file}`}>
                    <option value="">Automatic</option>
                    {DISCIPLINE_OPTIONS.map(id => (
                      <option key={id} value={id}>{DISCIPLINE_LABEL[id]}</option>
                    ))}
                  </select>
                </div>
              )
            })}
            {q && !shown.length && <p className="ds-hint">No model matches.</p>}
          </div>
        </>
      )}
    </div>
  )
}

// Connection values the modal starts from. A project that never set them is not given them on save.
const CONNECTION_DEFAULTS = {
  finBaseUrl: 'https://localhost',
  finProjectName: '',
  finInterval: 5000,
  weatherApiKey: '',
  weatherLat: 24.469,
  weatherLon: 54.358,
}

type MappingStates = Record<MappingField, EditorState>

/** An empty field is "not set", never 0 */
const numberOrUndefined = (text: string): number | undefined => (text.trim() === '' ? undefined : Number(text))

const mappingStatesFrom = (s: ProjectApiSettings): MappingStates =>
  Object.fromEntries(MAPPING_FIELDS.map(f => [f, { value: s[f] as JsonObject | undefined }])) as MappingStates

// What each Data Mapping block controls. No other site's values are offered here: a project's
// mapping is only what the user enters for it.
const MAPPING_SECTIONS: { field: MappingField; hint: string }[] = [
  { field: 'finLivePoints', hint: 'One FIN point each. Empty shows --.' },
  { field: 'finEndpoints', hint: 'One history point each. For water, use the hourly usage or cumulative meter mapping. Hourly usage takes priority when both are mapped.' },
  { field: 'finEquipmentClasses', hint: 'Equipment tags for systems and meters.' },
  { field: 'finMeterProfile', hint: 'Meter name prefixes, comma-separated, and point aliases. FIN equipment tagged elecMeter is a meter whatever its name.' },
  { field: 'finSeverityBands', hint: 'Alarm priority: critical, warning, info.' },
]

const DEFAULT_DASHBOARD_CONFIG = {
  navButtons: [
    { id: "floor-nav", icon: "bx bx-show", tooltip: "Navigate Floors", action: "toggle-panel", panel: "floorIsolation" },
    { id: "layers", icon: "bx bx-layer", tooltip: "Layers", action: "toggle-panel", panel: "treeViewer" },
    { id: "tree-viewer", icon: "bx bx-cube", tooltip: "Tree Viewer", action: "toggle-panel", panel: "treeViewer" },
    { id: "ruler", icon: "bx bx-ruler", tooltip: "Measure", action: "toggle-panel", panel: "rulerPanel" },
    { id: "pointer", icon: "bx bx-pointer", tooltip: "Select", action: "emit", event: "obj-select" },
    { id: "reset", icon: "bx bx-refresh", tooltip: "Reset View", action: "emit", event: "reset-viewer" },
    { id: "slice", icon: "bx bx-cut", tooltip: "Slice", action: "emit", event: "slice-model" },
    { id: "brush", icon: "bx bx-paint", tooltip: "Visual Settings", action: "toggle-panel", panel: "visualSettings" },
    { id: "settings", icon: "bx bx-cog", tooltip: "Settings", action: "toggle-panel", panel: "settingsPanel" },
    { id: "help", icon: "bx bx-help-circle", tooltip: "Help", action: "emit", event: "help" },
  ],
  leftCards: [
    { id: "date", label: "Date", icon: "bx bx-calendar", accent: "date", source: "clock", format: "date" },
    { id: "time", label: "Time", icon: "bx bx-time", accent: "time", source: "clock", format: "time" },
    { id: "temp", label: "Temp", icon: "bx bx-sun", accent: "temp", source: "weather", field: "temp" },
  ],
  rightCards: [
    { id: "humid", label: "Humidity", icon: "bx bx-droplet", accent: "humid", source: "weather", field: "humidity" },
    { id: "aqi", label: "Air Quality", icon: "bx bx-leaf", accent: "air", source: "weather", field: "aqi" },
    { id: "sky", label: "Weather", icon: "bx bx-cloud", accent: "sky", source: "weather", field: "description" },
  ],
  sideButtons: [
    { id: "overview", icon: "bx bx-bar-chart-alt-2", label: "Overview", action: "show-dashboard", dashboard: "overview", enabled: true },
    { id: "asset-reg", icon: "bx bx-book", label: "Asset Register", action: "show-dashboard", dashboard: "assetRegister", enabled: true },
    { id: "power-kpi", icon: "bx bx-bolt-circle", label: "Power KPI", action: "show-dashboard", dashboard: "powerAnalysis", enabled: true },
    { id: "hvac-kpi", icon: "bx bx-wind", label: "HVAC KPI", action: "show-dashboard", dashboard: "hvacStats", enabled: true },
    { id: "water-kpi", icon: "bx bx-water", label: "Water KPI", action: "show-dashboard", dashboard: "waterKPI", enabled: true },
    { id: "maintenance", icon: "bx bx-calendar-check", label: "Maintenance", action: "show-dashboard", dashboard: "maintenance", enabled: true },
    { id: "cctv", icon: "bx bx-camera", label: "CCTV Controller", action: "show-dashboard", dashboard: "cctv", enabled: false },
    { id: "heatmap", icon: "bx bx-map", label: "Crowd Heatmap", action: "show-dashboard", dashboard: "heatmap", enabled: false },
    { id: "queue", icon: "bx bx-group", label: "QueManagement", action: "show-dashboard", dashboard: "queManagement", enabled: false },
    { id: "ai-assistant", icon: "bx bx-bot", label: "AI Assistant", action: "show-dashboard", dashboard: "aiAssistant", enabled: false },
    { id: "equipment", icon: "bx bx-chip", label: "Equipment Analytics", action: "show-dashboard", dashboard: "equipment", enabled: true },
    { id: "codeblue", icon: "bx bx-plus-medical", label: "Code Blue Dashboard", action: "show-dashboard", dashboard: "codeBlue", enabled: false },
  ]
}

export function ProjectSettingsModal({ visible, onClose }: ProjectSettingsModalProps) {
  const currentProject = useProjectStore(s => s.currentProject)
  const folderHandle = useProjectStore(s => s.folderHandle)

  const [activeTab, setActiveTab] = useState<'setup'|'nav'|'info'|'side'|'fin'|'data'|'heat'|'models'|'navigation'>('setup')
  const [navDraft, setNavDraft] = useState<ProjectNavigation | undefined>(undefined)
  const loadedModels = useModelStore(s => s.models)
  const [heatFloors, setHeatFloors] = useState<{ id: string; name: string }[]>([])
  const [heatStoreys, setHeatStoreys] = useState<string[]>([])
  
  const [settings, setSettings] = useState<ProjectApiSettings>({
    ...CONNECTION_DEFAULTS,
    ...DEFAULT_DASHBOARD_CONFIG
  })
  const [saving, setSaving] = useState(false)
  // What each Data Mapping editor last reported (undefined value = not set). `revs` remounts an
  // editor when its content is replaced from outside: opening a project, a preset or Clear.
  const [mappings, setMappings] = useState<MappingStates>(() => mappingStatesFrom({}))
  // remounts the Power boards editor when its content is replaced (opening a project, Clear)
  const [boardsRev, setBoardsRev] = useState(0)
  const [metersRev, setMetersRev] = useState(0)
  const [docsRev, setDocsRev] = useState(0)
  const [docsError, setDocsError] = useState<string | null>(null)
  // Mount the editor only after this open has copied the saved catalog, so an empty first mount cannot clear it.
  const [docsLoadedFor, setDocsLoadedFor] = useState<string | null>(null)
  const [revs, setRevs] = useState<Record<MappingField, number>>(
    () => Object.fromEntries(MAPPING_FIELDS.map(f => [f, 0])) as Record<MappingField, number>
  )
  const [saveError, setSaveError] = useState<string | null>(null)
  // The latest Validate Mapping answer for the open project. Never saved, never edits the mappings.
  const [validation, setValidation] = useState<ValidationResponse | null>(null)
  const [validating, setValidating] = useState(false)
  const [validateError, setValidateError] = useState<string | null>(null)
  const [csvNotice, setCsvNotice] = useState<string | null>(null)
  const csvInput = useRef<HTMLInputElement>(null)
  const finConnected = useFinStore(s => s.isConnected)
  const finStatus = useFinStore(s => s.status)
  const openProjectId = useRef<string | undefined>(undefined)
  useEffect(() => { openProjectId.current = currentProject?.projectId }, [currentProject?.projectId])

  // The points of the FIN project selected in FIN Config, read from that project (not from the
  // session's). Keyed by the project they were loaded for, so a late answer for a previously
  // selected project, or for another Eko-DT project, is dropped and never shown.
  const selectedFinProject = settings.finProjectName || ''
  const [resources, setResources] = useState<
    { project: string; state: 'ready' | 'error'; items: FinResource[]; truncated?: boolean; message?: string } | null
  >(null)
  useEffect(() => {
    if (!visible || !finConnected || !selectedFinProject) return
    let cancelled = false
    const project = selectedFinProject
    // typing an identifier by hand must not query FIN for every keystroke
    const timer = setTimeout(() => {
      fetchFinResources(project).then(
        r => { if (!cancelled) setResources({ project, state: 'ready', items: r.resources, truncated: r.truncated }) },
        (e: unknown) => { if (!cancelled) setResources({ project, state: 'error', items: [], message: e instanceof Error ? e.message : 'Unknown error' }) }
      )
    }, 300)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [visible, finConnected, selectedFinProject, currentProject?.projectId])

  // The keys each block can have, offered as blank rows in a block this project has not set.
  // Names only: no value from config.json or from any other project reaches the editor.
  // Also says whether the session verified this project as config.json's site, so it is re-read
  // whenever the open project or the FIN session changes. schemaLoaded: the backend answered.
  const [schema, setSchema] = useState<MappingSchema>({})
  const [schemaLoaded, setSchemaLoaded] = useState(false)
  useEffect(() => {
    if (!visible) return
    let cancelled = false
    fetchMappingSchema().then(
      s => { if (!cancelled) { setSchema(s); setSchemaLoaded(true) } },
      () => { if (!cancelled) { setSchema({}); setSchemaLoaded(false) } },   // rows can still be added by hand
    )
    return () => { cancelled = true }
  }, [visible, currentProject?.projectId, finConnected, finStatus?.project_id, finStatus?.project_name])

  useEffect(() => {
    if (!visible || activeTab !== 'heat') return
    const read = () => {
      const host = (window as { EKO_HOST_ENGINE?: { listLevels?: () => { id: string; name: string }[]; listStoreys?: () => string[] } }).EKO_HOST_ENGINE
      const list = host?.listLevels?.()
      const next = Array.isArray(list) ? list : []
      setHeatFloors(prev => (
        prev.length === next.length && prev.every((f, i) => f.id === next[i]?.id && f.name === next[i]?.name) ? prev : next
      ))
      const names = host?.listStoreys?.()
      const storeys = Array.isArray(names) ? names : []
      setHeatStoreys(prev => (
        prev.length === storeys.length && prev.every((n, i) => n === storeys[i]) ? prev : storeys
      ))
    }
    read()
    const id = window.setInterval(read, 1000)
    return () => window.clearInterval(id)
  }, [visible, activeTab])

  useEffect(() => {
    if (!(visible && currentProject)) {
      setDocsLoadedFor(null)
      return
    }
    const savedSettings = currentProject.apiSettings || {}
    setMappings(mappingStatesFrom(savedSettings))
    setRevs(prev => Object.fromEntries(MAPPING_FIELDS.map(f => [f, prev[f] + 1])) as typeof prev)
    setBoardsRev(r => r + 1)
    setMetersRev(r => r + 1)
    setDocsRev(r => r + 1)
    setDocsError(null)
    setDocsLoadedFor(currentProject.projectId)
    setSaveError(null)
    setValidation(null)
    setValidateError(null)
    const mergedSettings: any = { 
      ...DEFAULT_DASHBOARD_CONFIG,
      ...savedSettings 
    }

    // FIN never returns a project name. The one name that is known to work is the one this
    // project was just connected with, so offer it, but only into an empty field of the project
    // that made the connection. It is saved with Save Settings like any other edit.
    const fin = useFinStore.getState()
    const connectedName = fin.status?.project_name
    if (
      currentProject.isFinProject && !savedSettings.finProjectName && connectedName &&
      fin.isConnected && fin.status?.project_validated === true &&
      fin.status.project_source === 'request' && fin.status.project_id === currentProject.projectId
    ) {
      mergedSettings.finProjectName = connectedName
    }
    
    // Ensure any newly added default items that aren't in the saved database are appended
    const arrayKeys = ['navButtons', 'leftCards', 'rightCards', 'sideButtons'] as const;
    arrayKeys.forEach(key => {
      if (savedSettings[key]) {
        const savedIds = new Set(savedSettings[key].map((item: any) => item.id))
        const missingItems = DEFAULT_DASHBOARD_CONFIG[key].filter((item: any) => !savedIds.has(item.id))
        mergedSettings[key] = [...savedSettings[key], ...missingItems]
      }
    })

    // Start from this project's own settings. Carrying the previous project's state
    // over (the modal stays mounted) would leak its mappings into this one on save.
    setSettings({ ...CONNECTION_DEFAULTS, ...mergedSettings })
    setNavDraft(currentProject.navigation)
    // Re-read on open or project switch only; other changes to the project (a new thumbnail)
    // must not wipe edits in progress
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, currentProject?.projectId])

  if (!visible || !currentProject) return null

  const dashboardSetup = resolveDashboardSetup(settings)
  const useStandardMappingKeys = isStandardProject(currentProject.projectId, settings.finProjectName, schema)

  // Power boards name Data Mapping keys the backend serves this project (as edited now)
  /* The boards' problem against a mapping-schema answer (loaded: the backend answered), said so the
     user can act on it: config.json's keys count only when the backend verified this project */
  const boardsCheck = (sch: MappingSchema, loaded: boolean): string | null => {
    const keys = boardKeyOptions(currentProject.projectId, settings.finProjectName,
      { live: mappings.finLivePoints.value, history: mappings.finEndpoints.value }, sch)
    const prefix = !keys.standard && typeof mappings.finMeterProfile.value?.prefix === 'string' ? mappings.finMeterProfile.value.prefix : undefined
    const problem = powerBoardsProblem(settings.finPowerBoards, keys, prefix, settings.finMeters)
    if (!problem) return null
    if (!loaded) return `${problem} The Eko-DT backend could not be reached to check which mapping keys it serves this project, so only this project's own Data Mapping keys are accepted.`
    if (keys.unverifiedStandard) return `${problem} config.json's standard keys are accepted only once the backend has verified ${sch.standardProfile}'s records on the FIN server it is signed in to: connect to FIN with this project open, then save again.`
    return problem
  }
  const boardsError = boardsCheck(schema, schemaLoaded)
  const metersError = metersProblem(settings.finMeters)
  // isFin only decides FIN-specific side effects below; every settings tab is for every project
  const isFin = !!currentProject.isFinProject
  // Validation reads the FIN project the backend session serves. A project picked here but not
  // saved yet is not that project, so it would be checked against the wrong one.
  const validateBlocked = (finStatus?.project_name ?? '') !== selectedFinProject

  const setMapping = (field: MappingField, state: EditorState) => {
    const problem = state.value ? mappingProblem(field, state.value) : null
    setMappings(prev => ({ ...prev, [field]: { value: state.value, error: state.error ?? problem ?? undefined } }))
    // An edited block no longer matches what was checked
    setValidation(prev => {
      if (!prev?.blocks[field]) return prev
      const blocks = { ...prev.blocks }
      delete blocks[field]
      return { ...prev, blocks }
    })
  }

  const handleValidate = async () => {
    const projectId = currentProject.projectId
    setValidating(true)
    setValidateError(null)
    try {
      // Make sure the backend session is on this project before asking it to check anything
      await useFinStore.getState().syncProjectSettings()
      const result = await validateMappings(
        projectId,
        Object.fromEntries(MAPPING_FIELDS.map(f => [f, mappings[f].error ? undefined : mappings[f].value]))
      )
      // The user may have switched project while FIN was answering
      if (openProjectId.current === projectId && result.project_id === projectId) setValidation(result)
    } catch (e) {
      if (openProjectId.current === projectId) setValidateError(e instanceof Error ? e.message : 'Validation failed.')
    } finally {
      setValidating(false)
    }
  }
  // A preset or Clear replaces the editor's content, so it is remounted to show it
  const loadMapping = (field: MappingField, value: JsonObject | undefined) => {
    setMapping(field, { value })
    setRevs(prev => ({ ...prev, [field]: prev[field] + 1 }))
  }

  const finPoints = resources?.state === 'ready' && resources.project === selectedFinProject ? resources.items : undefined
  const csvName = (what: string) => `${(selectedFinProject || currentProject.name || 'project').replace(/[^\w-]+/g, '_')}-${what}.csv`
  const saveCsv = (name: string, text: string) => {
    const url = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = name
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  const downloadMappingCsv = () => saveCsv(csvName('fin-mapping'), mappingCsv(mappings.finLivePoints.value, mappings.finEndpoints.value,
    pointViews(finPoints), useStandardMappingKeys ? { live: schema.finLivePoints ?? [], history: schema.finEndpoints ?? [] } : {}))
  const downloadPointsCsv = () => saveCsv(csvName('fin-points'), pointListCsv(pointViews(finPoints)))
  const importCsv = async (file: File) => {
    const r = importMappingCsv(await file.text(), pointViews(finPoints))
    if (r.error) { setCsvNotice(`Not imported: ${r.error}`); return }
    if (Object.keys(r.live).length) loadMapping('finLivePoints', { ...(mappings.finLivePoints.value ?? {}), ...r.live })
    if (Object.keys(r.history).length) loadMapping('finEndpoints', { ...(mappings.finEndpoints.value ?? {}), ...r.history })
    const missing = r.unresolved.length
      ? ` Not found by name${finPoints ? '' : ' (the FIN point list is not loaded)'}: ${r.unresolved.join('; ')}.`
      : ''
    setCsvNotice(`${r.applied} ${r.applied === 1 ? 'mapping' : 'mappings'} imported from ${file.name}.${missing} Save Settings to keep them.`)
  }

  const handleSave = async () => {
    if (!folderHandle) {
      setSaveError('Not saved: this project has no folder open.')
      return
    }
    // Nothing malformed is written; say which sections need fixing
    const invalid = MAPPING_FIELDS.filter(f => mappings[f].error)
    if (invalid.length) {
      setActiveTab('data')
      setSaveError(`Not saved. Fix ${invalid.map(f => MAPPING_TITLES[f]).join(', ')}.`)
      return
    }
    if (settings.siteTimezone && !isTimeZone(settings.siteTimezone)) {
      setActiveTab('fin')
      setSaveError(`Not saved. "${settings.siteTimezone}" is not a timezone name (e.g. Asia/Dubai).`)
      return
    }
    if (settings.finPowerBoards?.length) {
      // Checked against the backend's answer now, once it serves this project (not a stale one)
      if (useFinStore.getState().isConnected) await useFinStore.getState().syncProjectSettings()
      let fresh: MappingSchema = {}, loaded = true
      try { fresh = await fetchMappingSchema() } catch { loaded = false }
      setSchema(fresh); setSchemaLoaded(loaded)
      const problem = boardsCheck(fresh, loaded)
      if (problem) {
        setActiveTab('data')
        setSaveError(`Not saved. ${problem}`)
        return
      }
    }
    const meterProblem = metersProblem(settings.finMeters)
    if (meterProblem) {
      setActiveTab('data')
      setSaveError(`Not saved. ${meterProblem}`)
      return
    }
    if (docsError) {
      setActiveTab('data')
      setSaveError(`Not saved. ${docsError}`)
      return
    }
    const basisError = basisProblem(settings)
    if (basisError) {
      setActiveTab('fin')
      setSaveError(`Not saved. ${basisError}`)
      return
    }
    const validSettings = applyMappingValues(
      { ...settings, schemaVersion: FIN_SETTINGS_VERSION },
      Object.fromEntries(MAPPING_FIELDS.map(f => [f, mappings[f].value]))
    )
    const setupError = validSettings.dashboard === currentProject.apiSettings?.dashboard &&
      validSettings.dashboard?.version !== 1 ? null : dashboardSetupProblem(validSettings)
    if (setupError) {
      setActiveTab('setup')
      setSaveError(setupError)
      return
    }
    const bindingError = dashboardBindingProblem(validSettings)
    if (bindingError) {
      setActiveTab('data')
      setSaveError(bindingError)
      return
    }
    if (!isFin) {
      // Opening and saving must not stamp a normal project with the defaults the modal starts from
      const saved = (currentProject.apiSettings || {}) as Record<string, unknown>
      const out = validSettings as Record<string, unknown>
      for (const [key, def] of Object.entries(CONNECTION_DEFAULTS)) {
        if (!(key in saved) && out[key] === def) delete out[key]
      }
    }
    setSaveError(null)
    const open = useProjectStore.getState()
    if (open.currentProject?.projectId !== currentProject.projectId || open.folderHandle !== folderHandle) return
    setSaving(true)
    const projectId = currentProject.projectId
    try {
      await useProjectStore.getState().saveApiSettings(validSettings, navDraft && Object.keys(navDraft).length ? navDraft : null)
    } catch (e) {
      // Shown only while this project is open; the modal stays open so nothing typed is lost.
      // project.json may already hold the save (only the api-config.json copy failed): then the
      // open project uses it, and the backend must follow it too.
      const message = e instanceof Error ? e.message : String(e)
      const inProjectJson = useProjectStore.getState().currentProject?.apiSettings === validSettings
      if (openProjectId.current === projectId) {
        setSaveError(inProjectJson ? message : `Not saved. ${message}`)
        if (inProjectJson) await useFinStore.getState().syncProjectSettings()
      }
      setSaving(false)
      return
    }
    // Saved. The backend session now serves what was saved (not the form), before the dashboard
    // asks it for data. Not mounting FinLoginPanel must not leave the previous mapping running.
    if (openProjectId.current === projectId) await useFinStore.getState().syncProjectSettings()
    setSaving(false)
    if (openProjectId.current === projectId) onClose()
  }

  const update = (field: keyof ProjectApiSettings, value: any) => {
    setSettings(prev => ({ ...prev, [field]: value }))
  }

  const setModelDiscipline = (modelId: string, group: string) => {
    setSettings(prev => {
      const next = { ...(prev.modelDisciplines || {}) }
      if (group) next[modelId] = group
      else delete next[modelId]
      return { ...prev, modelDisciplines: Object.keys(next).length ? next : undefined }
    })
  }

  const moveItem = (arrayKey: keyof ProjectApiSettings, index: number, direction: 'up' | 'down') => {
    const arr = [...(settings[arrayKey] as any[])]
    if (direction === 'up' && index > 0) {
      const temp = arr[index]
      arr[index] = arr[index - 1]
      arr[index - 1] = temp
    } else if (direction === 'down' && index < arr.length - 1) {
      const temp = arr[index]
      arr[index] = arr[index + 1]
      arr[index + 1] = temp
    }
    update(arrayKey, arr)
  }

  const toggleSideButton = (index: number) => {
    const arr = [...(settings.sideButtons || [])]
    arr[index].enabled = arr[index].enabled === false ? true : false
    update('sideButtons', arr)
  }

  const renameSideButton = (index: number, newLabel: string) => {
    const arr = [...(settings.sideButtons || [])]
    arr[index].label = newLabel
    update('sideButtons', arr)
  }

  return createPortal(
    <div className="dashboard-settings-overlay">
      <div className="dashboard-settings-modal" role="dialog" aria-modal="true" aria-label="Dashboard Settings">
        <div className="dashboard-settings-header">
          <h2>
            <i className="bx bx-slider-alt" style={{ marginRight: '8px' }}></i>
            Dashboard Settings
          </h2>
          <button className="ds-close-btn" aria-label="Close Dashboard Settings" onClick={onClose}>×</button>
        </div>

        <div className="dashboard-settings-tabs">
          <button className={`ds-tab ${activeTab === 'setup' ? 'active' : ''}`} onClick={() => setActiveTab('setup')}>Dashboard Setup</button>
          <button className={`ds-tab ${activeTab === 'fin' ? 'active' : ''}`} onClick={() => setActiveTab('fin')}>FIN Config</button>
          <button className={`ds-tab ${activeTab === 'data' ? 'active' : ''}`} onClick={() => setActiveTab('data')}>Data Mapping</button>
          <button className={`ds-tab ${activeTab === 'nav' ? 'active' : ''}`} onClick={() => setActiveTab('nav')}>Nav Buttons</button>
          <button className={`ds-tab ${activeTab === 'info' ? 'active' : ''}`} onClick={() => setActiveTab('info')}>Info Cards</button>
          <button className={`ds-tab ${activeTab === 'side' ? 'active' : ''}`} onClick={() => setActiveTab('side')}>Side Panel Dashboards</button>
          <button className={`ds-tab ${activeTab === 'heat' ? 'active' : ''}`} onClick={() => setActiveTab('heat')}>Heatmap</button>
          <button className={`ds-tab ${activeTab === 'models' ? 'active' : ''}`} onClick={() => setActiveTab('models')}>Disciplines</button>
          <button className={`ds-tab ${activeTab === 'navigation' ? 'active' : ''}`} onClick={() => setActiveTab('navigation')}>Navigation</button>
        </div>

        <div className="dashboard-settings-body">
          {activeTab === 'setup' && (
            <DashboardSetupPane
              settings={settings}
              onChange={setup => update('dashboard', setup)}
            />
          )}
          
          {activeTab === 'fin' && (
            <div className="ds-pane">
              <h3 className="ds-section-title">FIN Framework Connection</h3>
              <div className="ds-field">
                <label>FIN Base URL</label>
                <input type="text" value={settings.finBaseUrl || ''} onChange={e => update('finBaseUrl', e.target.value)} />
              </div>
              <div className="ds-field">
                <label>FIN Project</label>
                <FinProjectPicker
                  value={settings.finProjectName || ''}
                  connected={finConnected}
                  onChange={id => update('finProjectName', id)}
                />
              </div>
              <div className="ds-field">
                <label>Display Name</label>
                <input type="text" value={settings.finDisplayName || ''} onChange={e => update('finDisplayName', e.target.value)} placeholder={`Shown on the sign-in screen and in reports (default: ${currentProject.name})`} />
              </div>
              <div className="ds-field">
                <label>Polling Interval (ms)</label>
                <input type="number" value={settings.finInterval || 5000} onChange={e => update('finInterval', parseInt(e.target.value) || 5000)} />
              </div>
              <div className="ds-field">
                <label>Site Timezone</label>
                <input type="text" value={settings.siteTimezone || ''} onChange={e => update('siteTimezone', e.target.value.trim() || undefined)} placeholder={DEFAULT_SITE_TIMEZONE} />
                <p className="ds-hint">IANA name, e.g. Asia/Dubai. Sets where "today" starts in the dashboard and reports.</p>
              </div>

              <div className="ds-field">
                <label>Work-order query</label>
                <input type="text" value={settings.finWorkorderExpr || ''} onChange={e => update('finWorkorderExpr', e.target.value || undefined)} placeholder='e.g. sqlQuery(read(sqlConn), "SELECT * FROM <your work-order table>")' />
                <p className="ds-hint">Read-only queries only. Left empty, work orders and the work-order sync notification are not configured for this project.</p>
              </div>

              <h3 className="ds-section-title" style={{ marginTop: '24px' }}>Reporting Basis</h3>
              <p className="ds-hint">Costs and CO₂ are calculated only from the rates entered here, and every report states them. A rate left empty makes the figures that need it unavailable.</p>
              <div className="ds-field-row">
                <div className="ds-field">
                  <label>Electricity Tariff (per kWh)</label>
                  <input type="number" step="any" min="0" value={settings.energyTariff ?? ''} onChange={e => update('energyTariff', numberOrUndefined(e.target.value))} />
                </div>
                <div className="ds-field">
                  <label>Currency</label>
                  <input type="text" value={settings.currency || ''} placeholder={DEFAULT_CURRENCY} maxLength={3}
                    onChange={e => update('currency', e.target.value.trim().toUpperCase() || undefined)} />
                </div>
              </div>
              <div className="ds-field">
                <label>Tariff Name</label>
                <input type="text" value={settings.tariffName || ''} placeholder="e.g. DEWA-C 2026-Q3" onChange={e => update('tariffName', e.target.value.trim() || undefined)} />
              </div>
              <div className="ds-field-row">
                <div className="ds-field">
                  <label>CO₂ Factor (kg per kWh)</label>
                  <input type="number" step="any" min="0" value={settings.co2Factor ?? ''} onChange={e => update('co2Factor', numberOrUndefined(e.target.value))} />
                </div>
                <div className="ds-field">
                  <label>CO₂ Factor Source</label>
                  <input type="text" value={settings.co2FactorName || ''} placeholder="e.g. DEWA grid 2025" onChange={e => update('co2FactorName', e.target.value.trim() || undefined)} />
                </div>
              </div>
              <div className="ds-field">
                <label>Gas Tariff (per m³)</label>
                <input type="number" step="any" min="0" value={settings.gasTariff ?? ''} onChange={e => update('gasTariff', numberOrUndefined(e.target.value))} />
              </div>

              {!dashboardSetup && <section>
              <h3 className="ds-section-title" style={{ marginTop: '24px' }}>Demo Figures</h3>
              <div className="ds-field">
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={settings.dashboardDemo === true} style={{ width: 'auto' }}
                    onChange={e => update('dashboardDemo', e.target.checked || undefined)} />
                  Show the prototype's demo figures
                </label>
                <p className="ds-hint">Off: the dashboard shows this project's FIN readings and settings. With Medical centre sample data, a reading this project maps in FIN shows FIN's value (-- when FIN has none), and everything else stays as sample data. With Marsa Al Arab and ADNOC the rest is left empty, and modules with no FIN source (forecast, benchmark) are hidden. Anomalies shows empty until FIN reports meters.</p>
              </div>
              <div className="ds-field">
                <label>Sample data</label>
                <select value={settings.dashboardSampleData || ''}
                  onChange={e => update('dashboardSampleData', e.target.value || undefined)}>
                  <option value="">Marsa Al Arab</option>
                  <option value="adnoc">ADNOC</option>
                  <option value="medical">Medical centre</option>
                </select>
                <p className="ds-hint">The dashboard's tabs and panels, and the sample figures. ADNOC is Marsa Al Arab with gas and IAQ hidden on Overview, and gas hidden on Utilities. Takes effect the next time the dashboard opens.</p>
              </div>

              <h3 className="ds-section-title" style={{ marginTop: '24px' }}>Modules</h3>
              <div className="ds-field">
                <label>Module set</label>
                <select value={settings.dashboardModules || ''} onChange={e => update('dashboardModules', e.target.value || undefined)}>
                  <option value="">Standard</option>
                  <option value="extended">Extended</option>
                </select>
                <p className="ds-hint">Extended adds ESG, Maintenance, and Security and life safety, with the Other systems, Data health, Occupancy, Evacuation and Nurse call views. Works with sample data or live data. Takes effect the next time the dashboard opens.</p>
              </div>

              </section>}

              <h3 className="ds-section-title" style={{ marginTop: '24px' }}>Weather API</h3>
              <div className="ds-field">
                <label>OpenWeatherMap API Key</label>
                <input type="text" value={settings.weatherApiKey || ''} onChange={e => update('weatherApiKey', e.target.value)} />
              </div>
              <div className="ds-field-row">
                <div className="ds-field">
                  <label>Latitude</label>
                  <input type="number" value={settings.weatherLat ?? 0} onChange={e => update('weatherLat', parseFloat(e.target.value) || 0)} />
                </div>
                <div className="ds-field">
                  <label>Longitude</label>
                  <input type="number" value={settings.weatherLon ?? 0} onChange={e => update('weatherLon', parseFloat(e.target.value) || 0)} />
                </div>
              </div>
            </div>
          )}

          {/* Kept mounted (just hidden) so rows being edited survive a switch of tab */}
          {(
            <div className="ds-pane" style={activeTab === 'data' ? undefined : { display: 'none' }}>
              <h3 className="ds-section-title">Direct FIN</h3>
              <div className="ds-field">
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input 
                    type="checkbox" 
                    checked={settings.finDirectMode || false} 
                    onChange={e => update('finDirectMode', e.target.checked)} 
                    style={{ width: 'auto' }}
                  />
                  Direct FIN API
                </label>
              </div>

              <h3 className="ds-section-title" style={{ marginTop: '24px' }}>Equipment charts</h3>
              <p className="ds-hint">Leave these blank. AHU, FAHU, and MAHU use supply air, then return air. FCU and VAV use zone temp, then space temp. Fill a box only when that project uses another name.</p>
              <div className="ds-field-row">
                <div className="ds-field">
                  <label>AHU temperature</label>
                  <input type="text" value={settings.ahuTemp || ''} placeholder="sa temp" onChange={e => update('ahuTemp', e.target.value || undefined)} />
                </div>
                <div className="ds-field">
                  <label>AHU setpoint</label>
                  <input type="text" value={settings.ahuSetpoint || ''} placeholder="sp" onChange={e => update('ahuSetpoint', e.target.value || undefined)} />
                </div>
              </div>
              <div className="ds-field-row">
                <div className="ds-field">
                  <label>FCU temperature</label>
                  <input type="text" value={settings.fcuTemp || ''} placeholder="zone temp, space temp" onChange={e => update('fcuTemp', e.target.value || undefined)} />
                </div>
                <div className="ds-field">
                  <label>FCU setpoint</label>
                  <input type="text" value={settings.fcuSetpoint || ''} placeholder="sp" onChange={e => update('fcuSetpoint', e.target.value || undefined)} />
                </div>
              </div>

              <PointControlEditor value={settings.pointControl} onChange={next => update('pointControl', next)} />

              <h3 className="ds-section-title" style={{ marginTop: '24px' }}>Energy history</h3>
              <div className="ds-field">
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={settings.energyFromHourly === true}
                    onChange={e => update('energyFromHourly', e.target.checked || undefined)}
                    style={{ width: 'auto' }}
                  />
                  Use the hourly history for consumption
                </label>
                <p className="ds-hint">One Energy point with history fills hourly, today, week, and month. A separate month point is used only for the month.</p>
              </div>

              <h3 className="ds-section-title" style={{ marginTop: '24px' }}>Mapping validation</h3>
              <DashboardEnergyMappings
                settings={applyMappingValues(settings, Object.fromEntries(MAPPING_FIELDS.map(f => [f, mappings[f].value])))}
                onChange={setup => update('dashboard', setup)}
              />

              {MAPPING_FIELDS.every(f => !mappings[f].value) && (
                <p className="ds-hint">No mappings yet.</p>
              )}
              {!selectedFinProject && (
                <p className="ds-hint">Choose a FIN project in FIN Config.</p>
              )}
              {selectedFinProject && finConnected && resources?.project !== selectedFinProject && (
                <p className="ds-hint" data-testid="fin-resources-status">Loading points…</p>
              )}
              {selectedFinProject && finConnected && resources?.project === selectedFinProject && (
                <p className="ds-hint" data-testid="fin-resources-status">
                  {resources.state === 'ready' && (
                    `${resources.items.length} points${resources.truncated ? ', list cut short' : ''}.`
                  )}
                  {resources.state === 'error' && `Could not load points. Type a point ID.`}
                </p>
              )}
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '8px' }}>
                <button
                  type="button"
                  className="ds-btn ds-btn-secondary"
                  style={{ padding: '4px 12px', fontSize: '12px' }}
                  disabled={!finConnected || validating || validateBlocked}
                  title={finConnected ? 'Check these mappings against the connected FIN project' : 'Connect to FIN first'}
                  onClick={handleValidate}
                >
                  {validating ? 'Validating…' : 'Validate Mapping'}
                </button>
                {!finConnected && <span className="ds-hint" style={{ margin: 0 }}>Connect to FIN first.</span>}
                {finConnected && validateBlocked && (
                  <span className="ds-hint" style={{ margin: 0 }}>Save Settings first.</span>
                )}
                {validation && (
                  <span className="ds-hint" style={{ margin: 0 }}>Checked. Nothing changed.</span>
                )}
              </div>
              {validateError && <div style={{ color: 'var(--red)', fontSize: '12px', marginBottom: '8px' }}>{validateError}</div>}

              <h3 className="ds-section-title" style={{ marginTop: '24px' }}>Import and export</h3>
              <p className="ds-hint">CSV of readings and points. A blank cell stays as it is.</p>
              <div className="fpm-csv">
                <button type="button" className="ds-btn ds-btn-secondary fpm-btn" onClick={downloadMappingCsv}>Download mapping CSV</button>
                <button type="button" className="ds-btn ds-btn-secondary fpm-btn" disabled={!finPoints?.length}
                  title={finPoints?.length ? undefined : 'Load the FIN project\'s points first (FIN Config)'} onClick={downloadPointsCsv}>
                  Download FIN point list
                </button>
                <button type="button" className="ds-btn ds-btn-secondary fpm-btn" onClick={() => csvInput.current?.click()}>Import mapping CSV</button>
                <input ref={csvInput} type="file" accept=".csv,text/csv" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void importCsv(f) }} />
              </div>
              {csvNotice && <p className="ds-hint" style={{ marginTop: 0 }} data-testid="csv-notice">{csvNotice}</p>}

              {MAPPING_SECTIONS.map(section => {
                const { field } = section
                const editorKey = `${currentProject.projectId}-${field}-${revs[field]}`
                const onChange = (state: EditorState) => setMapping(field, state)
                return (
                  <MappingSection
                    key={field}
                    title={MAPPING_TITLES[field]}
                    hint={section.hint}
                    hasValue={!!mappings[field].value}
                    error={mappings[field].error}
                    onLoad={value => loadMapping(field, value)}
                    result={validation?.blocks[field]}
                  >
                    {field === 'finLivePoints' || field === 'finEndpoints' ? (
                      <FinPointMapping
                        key={`${editorKey}-${useStandardMappingKeys}-${schema[field]?.length ?? 0}`}
                        block={field === 'finLivePoints' ? 'live' : 'history'}
                        value={mappings[field].value}
                        onChange={onChange}
                        points={finPoints}
                        results={validation?.blocks[field]?.items}
                        suggestedKeys={useStandardMappingKeys ? schema[field] ?? [] : undefined}
                        // ADNOC only: Energy Saving (history) is shown and edited in the live block's Energy Waste & Risk section; its
                        // value stays in finEndpoints. loadMapping remounts the history editor, so it never holds a stale copy.
                        // Other projects do not use Energy Saving: no combined section, no Energy Saving group (any saved value is kept).
                        linked={field === 'finLivePoints' && settings.dashboardSampleData === 'adnoc' ? {
                          value: mappings.finEndpoints.value,
                          onChange: value => loadMapping('finEndpoints', value),
                          results: validation?.blocks.finEndpoints?.items,
                          locked: mappings.finEndpoints.error ? 'Fix the FIN Historical Endpoints error first: these four are saved with that block.' : null,
                        } : undefined}
                        hideSaving={field === 'finEndpoints'}
                      />
                    ) : field === 'finMeterProfile' ? (
                      <MeterProfileEditor key={editorKey} value={mappings[field].value} onChange={onChange} results={validation?.blocks[field]?.items} suggestedKeys={schema.finMeterProfile} />
                    ) : field === 'finSeverityBands' ? (
                      <>
                        <SeverityBandsWarning
                          value={mappings[field].value}
                          bandsFromBackend={severityBandsFromBackend(currentProject.projectId, selectedFinProject, schema, { connected: finConnected, schemaLoaded })}
                        />
                        <SeverityEditor key={editorKey} value={mappings[field].value} onChange={onChange} />
                      </>
                    ) : (
                      <KeyValueEditor
                        key={editorKey}
                        value={mappings[field].value}
                        kind="list"
                        suggestedKeys={schema[field]}
                        onChange={onChange}
                        results={validation?.blocks[field]?.items}
                      />
                    )}
                  </MappingSection>
                )
              })}

              <MappingSection
                title="O&M and warranty"
                hint="Equipment groups and their manuals."
                hasValue={!!settings.finDocuments?.length || !!docsError}
                unsetText="Not set. Marsa Al Arab still uses om-warranty.json."
                error={docsError ?? undefined}
                onLoad={() => { update('finDocuments', undefined); setDocsError(null); setDocsRev(r => r + 1) }}
              >
                {docsLoadedFor === currentProject.projectId && (
                  <FinDocumentsEditor
                    key={`${currentProject.projectId}-docs-${docsRev}`}
                    value={settings.finDocuments}
                    finProject={selectedFinProject}
                    finConnected={finConnected}
                    onChange={(families, error) => { update('finDocuments', families); setDocsError(error) }}
                  />
                )}
              </MappingSection>

              <MappingSection
                title="Power Boards"
                hint="The boards on Energy › Consumption. Name each board and choose its FIN point; charts read the same point's history when FIN keeps it."
                hasValue={!!settings.finPowerBoards?.length}
                unsetText="No boards for this project yet. Add them here. The sample boards stay until you do."
                error={boardsError ?? undefined}
                onLoad={() => { update('finPowerBoards', undefined); setBoardsRev(r => r + 1) }}
              >
                <PowerBoardsEditor
                  key={`${currentProject.projectId}-boards-${boardsRev}`}
                  value={settings.finPowerBoards}
                  points={finPoints}
                  onChange={boards => update('finPowerBoards', boards)}
                />
              </MappingSection>

              <MappingSection
                title="Meters"
                hint="The meters on Energy › Anomalies. Choose the energy point, and the Baseline point (BaselineHVAC and the others) as the expected kWh. The percent is (actual − baseline) / baseline."
                hasValue={!!settings.finMeters?.length}
                unsetText="No meters set. Anomalies lists every meter FIN reports. It leads with the meters named in Power Boards (Meter), or with all of them when no board names one."
                error={metersError ?? undefined}
                onLoad={() => { update('finMeters', undefined); setMetersRev(r => r + 1) }}
              >
                <div className="ds-field">
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
                    <input type="checkbox" checked={settings.anomalyAllMeters === true} style={{ width: 'auto' }}
                      onChange={e => update('anomalyAllMeters', e.target.checked || undefined)} />
                    Show every meter (PMU measurement)
                  </label>
                  <p className="ds-hint">Off: the page leads with the main meters, those ticked Main meter below and those Power Boards name in Meter, as on Marsa Al Arab. With no main meter it shows every meter. The meter list on the right shows them all either way.</p>
                </div>
                <MetersEditor
                  key={`${currentProject.projectId}-meters-${metersRev}`}
                  value={settings.finMeters}
                  points={finPoints}
                  prefix={typeof mappings.finMeterProfile.value?.prefix === 'string' && mappings.finMeterProfile.value.prefix.trim() ? mappings.finMeterProfile.value.prefix : 'PMU'}
                  onChange={meters => update('finMeters', meters)}
                />
              </MappingSection>
            </div>
          )}

          {activeTab === 'nav' && (
            <div className="ds-pane">
              <h3 className="ds-section-title">Header Navigation Buttons</h3>
              <p className="ds-hint">Reorder the buttons shown in the top header bar.</p>
              <div className="ds-list">
                {settings.navButtons?.map((btn, i) => (
                  <div key={btn.id} className="ds-list-item">
                    <div className="ds-list-controls">
                      <button onClick={() => moveItem('navButtons', i, 'up')} disabled={i===0}>▲</button>
                      <button onClick={() => moveItem('navButtons', i, 'down')} disabled={i===(settings.navButtons?.length||0)-1}>▼</button>
                    </div>
                    <div className="ds-list-content">
                      <i className={btn.icon}></i> {btn.tooltip}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'info' && (
            <div className="ds-pane">
              <h3 className="ds-section-title">Left Cards (Date/Time)</h3>
              <div className="ds-list">
                {settings.leftCards?.map((c, i) => (
                  <div key={c.id} className="ds-list-item">
                    <div className="ds-list-controls">
                      <button onClick={() => moveItem('leftCards', i, 'up')} disabled={i===0}>▲</button>
                      <button onClick={() => moveItem('leftCards', i, 'down')} disabled={i===(settings.leftCards?.length||0)-1}>▼</button>
                    </div>
                    <div className="ds-list-content"><i className={c.icon}></i> {c.label}</div>
                  </div>
                ))}
              </div>

              <h3 className="ds-section-title" style={{ marginTop: '24px' }}>Right Cards (Weather/Environment)</h3>
              <div className="ds-list">
                {settings.rightCards?.map((c, i) => (
                  <div key={c.id} className="ds-list-item">
                    <div className="ds-list-controls">
                      <button onClick={() => moveItem('rightCards', i, 'up')} disabled={i===0}>▲</button>
                      <button onClick={() => moveItem('rightCards', i, 'down')} disabled={i===(settings.rightCards?.length||0)-1}>▼</button>
                    </div>
                    <div className="ds-list-content"><i className={c.icon}></i> {c.label}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === 'side' && (
            <div className="ds-pane">
              <h3 className="ds-section-title">Dashboard Menus</h3>
              <p className="ds-hint">Enable, disable, and reorder the dashboards available in the left side drawer.</p>
              <div className="ds-list">
                {settings.sideButtons?.map((btn, i) => {
                  const isEnabled = btn.enabled !== false;
                  return (
                    <div key={btn.id} className="ds-list-item" style={{ opacity: isEnabled ? 1 : 0.5 }}>
                      <div className="ds-list-controls">
                        <button onClick={() => moveItem('sideButtons', i, 'up')} disabled={i===0}>▲</button>
                        <button onClick={() => moveItem('sideButtons', i, 'down')} disabled={i===(settings.sideButtons?.length||0)-1}>▼</button>
                      </div>
                      <div className="ds-list-content" style={{ flex: 1, gap: '12px' }}>
                        <i className={btn.icon}></i> 
                        <input 
                          type="text" 
                          value={btn.label || ''} 
                          onChange={(e) => renameSideButton(i, e.target.value)}
                          style={{ 
                            background: 'transparent', 
                            border: '1px solid transparent', 
                            color: 'inherit',
                            fontFamily: 'inherit',
                            fontSize: 'inherit',
                            padding: '4px 8px',
                            width: '100%',
                            borderRadius: '4px',
                            outline: 'none'
                          }}
                          onFocus={(e) => e.target.style.border = '1px solid var(--border)'}
                          onBlur={(e) => e.target.style.border = '1px solid transparent'}
                        />
                      </div>
                      <button 
                        className={`ds-toggle-btn ${isEnabled ? 'active' : ''}`}
                        onClick={() => toggleSideButton(i)}
                      >
                        {isEnabled ? 'Enabled' : 'Disabled'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {activeTab === 'heat' && (
            <HeatmapPane
              heat={settings.heatmap}
              floors={heatFloors}
              models={loadedModels.map(m => m.originalFileName).filter(Boolean)}
              storeys={heatStoreys}
              sample={dashboardSetup ? (dashboardSetup.template === 'medical' ? 'medical' : undefined) : settings.dashboardSampleData}
              onChange={next => update('heatmap', next)}
            />
          )}

          {activeTab === 'navigation' && <NavigationPane nav={navDraft} onChange={setNavDraft} />}

          {activeTab === 'models' && (
            <DisciplinePane
              projectModels={currentProject.models}
              loaded={loadedModels}
              chosen={settings.modelDisciplines}
              onChange={setModelDiscipline}
            />
          )}

        </div>

        <div className="dashboard-settings-footer">
          {saveError && <span style={{ color: 'var(--red)', fontSize: '12px', marginRight: 'auto' }}>{saveError}</span>}
          <button className="ds-btn ds-btn-secondary" onClick={onClose}>Cancel</button>
          <button className="ds-btn ds-btn-primary" onClick={handleSave} disabled={saving}>
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
      </div>
    </div>,
    document.body
  )
}
