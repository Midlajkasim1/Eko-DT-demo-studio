import { useState, type ReactNode } from 'react'
import { ConfirmButton } from '@/components/ui/ConfirmButton'
import { useConfirm } from '@/hooks/useConfirm'
import { HEAT_ADNOC_ENERGY, HEAT_BUILTIN, HEAT_LABEL, HEAT_UNIT, heatMeasures } from '@/lib/heatMeasures'
import { isProperStorey, STOREY_FLOOR_OPTIONS, type StoreyFloorRow } from '@/lib/storeyFloors'
import type { HeatmapSetup, HeatMeasure, HeatMeasureId, ProjectCamera } from '@/types'

interface HeatmapPaneProps {
  heat?: HeatmapSetup
  floors: { id: string; name: string }[]
  models: string[]
  storeys: string[]
  sample?: string | null
  allowSampleReadings: boolean
  onChange: (next: HeatmapSetup) => void
}

type HeatSettings = { settings: HeatmapSetup; onChange: (next: HeatmapSetup) => void }
const SECTIONS = [['readings', 'Readings'], ['occupancy', 'Occupancy'], ['view', 'Model view']] as const
type Section = typeof SECTIONS[number][0]
const WALK_ROOMS = ['Corridor', 'Circulation', 'Public area', 'Lobby', 'Waiting', 'Lounge']
const isCommonWalkRoom = (name: string) => WALK_ROOMS.some(room => room.toLowerCase() === name.toLowerCase())
const peopleCount = (value: string) => Math.max(0, Math.min(400, Math.round(Number(value) || 0)))

function ChoiceButtons<T extends string>({ label, value, choices, onChange }: {
  label: string
  value: T
  choices: readonly (readonly [T, string])[]
  onChange: (next: T) => void
}) {
  return (
    <div className="al-filters" role="group" aria-label={label}>
      {choices.map(([id, name]) => (
        <button key={id} type="button" className={`ds-toggle-btn ${value === id ? 'active' : ''}`}
          aria-pressed={value === id} onClick={() => onChange(id)}>{name}</button>
      ))}
    </div>
  )
}

function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="heat-settings-group">
      <h3>{title}</h3>
      {children}
    </section>
  )
}

function Readings({ settings, sample, allowSampleReadings, onChange }: HeatSettings &
  Pick<HeatmapPaneProps, 'sample' | 'allowSampleReadings'>) {
  const [expanded, setExpanded] = useState<HeatMeasureId | null>(null)
  const [confirmDialog, askConfirm] = useConfirm()
  const rows = heatMeasures(settings.measures, sample)
  const enabled = rows.filter(row => row.on !== false).length
  const edit = (id: HeatMeasureId, changes: Partial<HeatMeasure>) =>
    onChange({ ...settings, measures: rows.map(row => row.id === id ? { ...row, ...changes } : row) })

  return (
    <>
      <p className="heat-settings-hint">Choose the measures to show. Assign room sources in Model Links › Spaces.</p>
      <div className="heat-settings-readings">
        {rows.map(row => {
          const label = HEAT_LABEL[row.id]
          const colors = row.colors ?? HEAT_BUILTIN[row.id].colors!
          const occupancy = row.id === 'occ'
          const rank = row.method === 'rank'
          const open = expanded === row.id
          const lastEnabled = row.on !== false && enabled === 1
          const unit = HEAT_UNIT[row.id]
          const summary = rank ? 'Rank' : occupancy ? 'Scale' : `${row.low}–${row.high} ${unit}`
          return (
            <div className="heat-settings-reading" key={row.id}>
              <div className="heat-settings-reading-head">
                <label className="heat-settings-check" title={lastEnabled ? 'Keep at least one measure enabled' : undefined}>
                  <input type="checkbox" checked={row.on !== false} disabled={lastEnabled}
                    onChange={event => edit(row.id, { on: event.target.checked })} />
                  <strong>{label}</strong>
                </label>
                <span className="heat-settings-reading-summary" data-enabled={row.on !== false}>
                  <span className="heat-settings-gradient" aria-hidden="true"
                    style={{ background: `linear-gradient(to right, ${colors.join(', ')})` }} />
                  {summary}
                </span>
                <button type="button" className="ds-btn ds-btn-secondary al-small"
                  aria-label={`Edit ${label} settings`} aria-expanded={open}
                  onClick={() => setExpanded(open ? null : row.id)}>
                  {open ? 'Done' : 'Edit'}
                </button>
              </div>
              {open && (
                <div className="heat-settings-reading-body">
                  <div className="heat-settings-control">
                    <span>{occupancy ? 'Room ranking' : 'Colour method'}</span>
                    <ChoiceButtons label={`${label} colour method`} value={row.method ?? 'scale'}
                      choices={[[ 'scale', 'Scale' ], [ 'rank', 'Rank' ]]}
                      onChange={method => edit(row.id, { method })} />
                  </div>
                  {!rank && !occupancy && (
                    <div className="heat-settings-scale">
                      <label className="heat-settings-field">
                        <span>Minimum ({unit})</span>
                        <input type="number" step="any" value={row.low ?? ''} onChange={e =>
                          edit(row.id, { low: e.target.value === '' ? undefined : Number(e.target.value) })} />
                      </label>
                      <label className="heat-settings-field">
                        <span>Maximum ({unit})</span>
                        <input type="number" step="any" value={row.high ?? ''} onChange={e =>
                          edit(row.id, { high: e.target.value === '' ? undefined : Number(e.target.value) })} />
                      </label>
                    </div>
                  )}
                  <div className="heat-settings-control">
                    <span>{occupancy ? 'Room ranking colours' : 'Colours'}</span>
                    <div className="heat-settings-actions">
                      {colors.map((color, index) => (
                        <input key={index} type="color" className="heat-settings-colour"
                          aria-label={`${label} colour ${index + 1}`} value={color}
                          onChange={e => edit(row.id, { colors: colors.map((c, i) => i === index ? e.target.value : c) })} />
                      ))}
                      {colors.length < 6 && (
                        <button type="button" className="ds-btn ds-btn-secondary al-small"
                          onClick={() => edit(row.id, { colors: [...colors, colors[colors.length - 1]] })}>Add colour</button>
                      )}
                      {colors.length > 2 && (
                        <ConfirmButton className="ds-btn ds-btn-secondary al-small"
                          question="Remove the last colour?" confirmLabel="Remove"
                          onConfirm={() => edit(row.id, { colors: colors.slice(0, -1) })}>Remove last</ConfirmButton>
                      )}
                      <ConfirmButton className="ds-btn ds-btn-secondary al-small"
                        question="Reset these colours?" confirmLabel="Reset" onConfirm={() => {
                          const defaults = row.id === 'energy' && sample === 'adnoc' ? HEAT_ADNOC_ENERGY : HEAT_BUILTIN[row.id]
                          edit(row.id, { colors: defaults.colors?.slice() })
                        }}>Reset colours</ConfirmButton>
                    </div>
                  </div>
                  {!occupancy && (
                    <div className="heat-settings-columns">
                      <label className="heat-settings-field">
                        <span>Reading window</span>
                        <select value={row.window ?? ''} onChange={e =>
                          edit(row.id, { window: (e.target.value || undefined) as HeatMeasure['window'] })}>
                          <option value="">Follow Heat Map range</option>
                          <option value="hour">This hour</option>
                          <option value="today">Today</option>
                          <option value="week">Last 7 days</option>
                          <option value="month">This month</option>
                        </select>
                      </label>
                      <div className="heat-settings-field">
                        <span>Aggregation</span>
                        <ChoiceButtons label={`${label} aggregation`} value={row.reduce ?? 'avg'}
                          choices={[[ 'avg', 'Average' ], [ 'sum', 'Sum' ]]}
                          onChange={reduce => edit(row.id, { reduce })} />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
      <div className="heat-settings-actions heat-settings-reading-actions">
        {settings.measures?.length > 0 && (
          <button type="button" className="ds-btn ds-btn-secondary al-small" onClick={() => askConfirm({
            title: 'Reset reading settings?',
            message: 'Every reading goes back to its default range, colours and on or off. Nothing is kept until you press Save Settings.',
            confirmLabel: 'Reset',
            onConfirm: () => {
              onChange({ ...settings, measures: undefined })
              setExpanded(null)
            },
          })}>Reset reading settings</button>
        )}
        {confirmDialog}
        {allowSampleReadings && (
          <label className="heat-settings-check">
            <input type="checkbox" checked={settings.sampleSpaces !== false}
              onChange={e => onChange({ ...settings, sampleSpaces: e.target.checked ? undefined : false })} />
            Use sample readings when FIN has no reading
          </label>
        )}
      </div>
    </>
  )
}

function Occupancy({ settings, floors, onChange }: HeatSettings & Pick<HeatmapPaneProps, 'floors'>) {
  const [otherRooms, setOtherRooms] = useState(() => (settings.walkRooms ?? []).filter(room => !isCommonWalkRoom(room)).join(', '))
  const walking = settings.walkRooms ?? WALK_ROOMS
  return (
    <>
      <SettingsGroup title="Simulated people">
        <p className="heat-settings-hint">People are shared between floors by room count. A floor override sets its own count. The display shows up to 400 people.</p>
        <label className="heat-settings-field heat-settings-number">
          <span>People</span>
          <input type="number" min={0} max={400} value={settings.people ?? 80}
            onChange={e => onChange({ ...settings, people: peopleCount(e.target.value) })} />
        </label>
        {floors.length > 0 && (
          <div className="heat-settings-floor-counts" role="group" aria-label="People by floor">
            {floors.map(floor => (
              <label key={floor.id} className="heat-settings-field">
                <span>{floor.name || floor.id}</span>
                <input type="number" min={0} max={400} placeholder="Use share"
                  value={settings.peopleByLevel?.[floor.id] ?? ''}
                  onChange={e => {
                    const peopleByLevel = { ...settings.peopleByLevel }
                    if (e.target.value) peopleByLevel[floor.id] = peopleCount(e.target.value)
                    else delete peopleByLevel[floor.id]
                    onChange({ ...settings, peopleByLevel: Object.keys(peopleByLevel).length ? peopleByLevel : undefined })
                  }} />
              </label>
            ))}
          </div>
        )}
      </SettingsGroup>

      <SettingsGroup title="Movement">
        <label className="heat-settings-check">
          <input type="checkbox" checked={settings.stillRooms !== false}
            onChange={e => onChange({ ...settings, stillRooms: e.target.checked ? undefined : false })} />
          Stand still in rooms
        </label>
        <label className="heat-settings-range">
          <span>Walking speed</span>
          <input type="range" min={0.4} max={2} step={0.1} value={settings.speed ?? 1}
            onChange={e => onChange({ ...settings, speed: Number(e.target.value) })} />
          <output>{(settings.speed ?? 1).toFixed(1)}×</output>
        </label>
        {settings.stillRooms !== false && (
          <>
            <p className="heat-settings-hint">People can walk in rooms whose names contain these words.</p>
            <div className="heat-settings-actions">
              {WALK_ROOMS.map(room => {
                const selected = walking.some(word => word.toLowerCase() === room.toLowerCase())
                return (
                  <label key={room} className="heat-settings-check">
                    <input type="checkbox" checked={selected} onChange={() =>
                      onChange({ ...settings, walkRooms: selected
                        ? walking.filter(word => word.toLowerCase() !== room.toLowerCase())
                        : [...walking, room] })} />
                    {room}
                  </label>
                )
              })}
            </div>
            <label className="heat-settings-field">
              <span>Other room names, separated by commas</span>
              <input type="text" placeholder="Atrium, concourse" value={otherRooms}
                onChange={e => {
                  setOtherRooms(e.target.value)
                  const extra = e.target.value.split(',').map(word => word.trim()).filter(Boolean)
                  onChange({ ...settings, walkRooms: [...walking.filter(isCommonWalkRoom), ...extra] })
                }} />
            </label>
          </>
        )}
      </SettingsGroup>
    </>
  )
}

function StoreyNames({ settings, storeys, onChange }: HeatSettings & Pick<HeatmapPaneProps, 'storeys'>) {
  const [confirmDialog, askConfirm] = useConfirm()
  const rows = Array.isArray(settings.storeyFloors) ? settings.storeyFloors : []
  const write = (storeyFloors: StoreyFloorRow[]) => onChange({ ...settings, storeyFloors })
  const taken = new Set(rows.map(row => row.name.trim().toUpperCase()))
  const spare = storeys.filter(name => name.trim() && !isProperStorey(name) && !taken.has(name.trim().toUpperCase()))

  return (
    <details className="heat-settings-group heat-settings-storeys">
      <summary>Storey aliases</summary>
      <div className="heat-settings-storey-body">
        <label className="heat-settings-check">
          <input type="checkbox" checked={settings.levelOneGround === true}
            onChange={e => onChange({ ...settings, levelOneGround: e.target.checked || undefined })} />
          Level 1 is the ground floor
        </label>
        <p className="heat-settings-hint">Map IFC storey names such as FPL to the floors shown in the viewer.</p>
        {rows.map((row, index) => (
          <div key={index} className="heat-settings-storey-row">
            <input type="text" aria-label="IFC storey name" placeholder="FPL" value={row.name}
              onChange={e => write(rows.map((item, at) => at === index ? { ...item, name: e.target.value } : item))} />
            <select aria-label="Viewer floor" value={row.floor}
              onChange={e => write(rows.map((item, at) => at === index ? { ...item, floor: e.target.value } : item))}>
              {!STOREY_FLOOR_OPTIONS.some(option => option.floor === row.floor) && <option value={row.floor}>{row.floor}</option>}
              {STOREY_FLOOR_OPTIONS.map(option => <option key={option.floor} value={option.floor}>{option.label}</option>)}
            </select>
            <ConfirmButton className="ds-btn ds-btn-secondary al-small"
              aria-label={`Remove storey alias ${row.name || index + 1}`}
              question="Remove this alias?" confirmLabel="Remove"
              onConfirm={() => write(rows.filter((_, at) => at !== index))}>Remove</ConfirmButton>
          </div>
        ))}
        <div className="heat-settings-actions">
          <button type="button" className="ds-btn ds-btn-secondary al-small"
            onClick={() => write([...rows, { name: '', floor: 'ground' }])}>Add alias</button>
          {settings.storeyFloors && (
            <button type="button" className="ds-btn ds-btn-secondary al-small"
              onClick={() => askConfirm({
                title: 'Reset storey aliases?',
                message: 'Every alias here is removed and the built-in ones are used. Nothing is kept until you press Save Settings.',
                confirmLabel: 'Reset',
                onConfirm: () => onChange({ ...settings, storeyFloors: undefined }),
              })}>Reset aliases</button>
          )}
          {confirmDialog}
        </div>
        {spare.length > 0 && (
          <div className="heat-settings-control">
            <span>Unmapped IFC storeys</span>
            <div className="heat-settings-actions">
              {spare.map(name => (
                <button key={name} type="button" className="ds-btn ds-btn-secondary al-small"
                  onClick={() => write([...rows, { name, floor: 'ground' }])}>{name}</button>
              ))}
            </div>
          </div>
        )}
      </div>
    </details>
  )
}

function ModelView({ settings, floors, models, storeys, onChange }: HeatSettings &
  Pick<HeatmapPaneProps, 'floors' | 'models' | 'storeys'>) {
  const [cameraStatus, setCameraStatus] = useState('')
  const faded = new Set(settings.fadeModels ?? [])
  const openingFloor = settings.floor === 'Ground floor' ? '' : settings.floor ?? ''
  const patch = (part: HeatmapSetup) => onChange({ ...settings, ...part })
  const capture = () => {
    const host = (window as { EKO_HOST_ENGINE?: { captureCamera?: (receiveEndValue: boolean) => ProjectCamera | null } }).EKO_HOST_ENGINE
    const view = host?.captureCamera?.(false)
    if (!view) {
      setCameraStatus('Open the dashboard and position the model to select a view.')
      return
    }
    patch({ camera: undefined, view })
    setCameraStatus('View selected. Click Save Settings to keep it.')
  }
  const resetView = () => {
    patch({ camera: undefined, view: undefined })
    setCameraStatus('Automatic top view selected. Click Save Settings to keep it.')
  }

  return (
    <>
      <SettingsGroup title="Opening view">
        <p className="heat-settings-hint">Set the angle and zoom in the viewer, then use that view as the Heat Map’s starting point.</p>
        <div className="heat-settings-actions">
          <button type="button" className="ds-btn ds-btn-secondary al-small" onClick={capture}>Use current view</button>
          {(settings.view || settings.camera === 'inside') && (
            <ConfirmButton className="ds-btn ds-btn-secondary al-small"
              question="Reset to the automatic view?" confirmLabel="Reset" onConfirm={resetView}>
              Reset to automatic view
            </ConfirmButton>
          )}
          <p className="heat-settings-hint" role="status">{cameraStatus || (
            settings.camera === 'inside' ? 'Opens inside the floor.' : settings.view ? 'Opens with a custom view.' : 'Opens from above.'
          )}</p>
        </div>
        <div className="heat-settings-columns">
          <div className="heat-settings-field">
            <span>Model style</span>
            <ChoiceButtons label="Heat Map style" value={settings.style ?? 'studio'}
              choices={[[ 'studio', 'Studio' ], [ 'default', 'Basic' ], [ 'minimal', 'Black & white' ], [ 'xray', 'X-ray' ]]}
              onChange={style => patch({ style: style === 'studio' ? undefined : style })} />
          </div>
          <label className="heat-settings-field">
            <span>Opening floor</span>
            <select value={openingFloor} onChange={e => patch({ floor: e.target.value || undefined })}>
              <option value="">Ground floor</option>
              <option value="ALL">All floors</option>
              {floors.filter(floor => floor.id && floor.id !== 'Ground floor' && floor.id !== 'ALL')
                .map(floor => <option key={floor.id} value={floor.id}>{floor.name || floor.id}</option>)}
              {openingFloor && openingFloor !== 'ALL' && !floors.some(floor => floor.id === openingFloor) && (
                <option value={openingFloor}>{openingFloor}</option>
              )}
            </select>
          </label>
          <div className="heat-settings-field">
            <span>Zone ranking</span>
            <ChoiceButtons label="Heat Map zone ranking" value={settings.panel ?? 'sensors'}
              choices={[[ 'sensors', 'Sensors' ], [ 'rooms', 'Rooms' ], [ 'both', 'Both' ]]}
              onChange={panel => patch({ panel: panel === 'sensors' ? undefined : panel })} />
          </div>
        </div>
      </SettingsGroup>

      <SettingsGroup title="Model visibility">
        <div className="heat-settings-actions">
          <label className="heat-settings-check">
            <input type="checkbox" checked={settings.seeThrough === true}
              onChange={e => patch({ seeThrough: e.target.checked || undefined })} />
            See through walls
          </label>
          <label className="heat-settings-check">
            <input type="checkbox" checked={settings.cutCeiling === true}
              onChange={e => patch({ cutCeiling: e.target.checked || undefined })} />
            Hide roofs and ceilings
          </label>
        </div>
        <p className="heat-settings-hint">See through walls keeps room colours and people visible behind model geometry.</p>

        <div className="heat-settings-control heat-settings-fade">
          <span>Models to fade</span>
          {models.length ? (
            <div className="heat-settings-models">
              {models.map(name => (
                <label key={name} className="heat-settings-check" title={name}>
                  <input type="checkbox" checked={faded.has(name)} onChange={e => patch({
                    fadeModels: e.target.checked ? [...faded, name] : [...faded].filter(file => file !== name),
                  })} />
                  <span>{name.split(/[/\\]/).pop()}</span>
                </label>
              ))}
            </div>
          ) : <p className="heat-settings-hint">Open a model to select files to fade.</p>}
          {faded.size > 0 && (
            <div className="heat-settings-actions">
              <label className="heat-settings-range">
                <span>Opacity</span>
                <input type="range" min={0.15} max={0.8} step={0.05} value={settings.fadeAmount ?? 0.35}
                  onChange={e => patch({ fadeAmount: Number(e.target.value) })} />
                <output>{Math.round((settings.fadeAmount ?? 0.35) * 100)}%</output>
              </label>
              <button type="button" className="ds-btn ds-btn-secondary al-small"
                onClick={() => patch({ fadeModels: undefined })}>Clear selection</button>
            </div>
          )}
        </div>
      </SettingsGroup>

      <StoreyNames settings={settings} storeys={storeys} onChange={onChange} />
    </>
  )
}

export function HeatmapPane({ heat, floors, models, storeys, sample, allowSampleReadings, onChange }: HeatmapPaneProps) {
  const [section, setSection] = useState<Section>('readings')
  const settings = heat ?? {}
  return (
    <div className="heat-settings">
      <div className="heat-settings-nav">
        <ChoiceButtons<Section> label="Heatmap settings" value={section} choices={SECTIONS} onChange={setSection} />
      </div>
      {section === 'readings' && (
        <Readings settings={settings} sample={sample} allowSampleReadings={allowSampleReadings} onChange={onChange} />
      )}
      {section === 'occupancy' && <Occupancy settings={settings} floors={floors} onChange={onChange} />}
      {section === 'view' && <ModelView settings={settings} floors={floors} models={models} storeys={storeys} onChange={onChange} />}
    </div>
  )
}
