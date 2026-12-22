import { useMemo, useState } from 'react'
import { ConfirmButton } from '@/components/ui/ConfirmButton'
import type { FinResource } from '@/lib/finProjects'
import { newRowId } from '@/lib/mappingRows'
import { baselineSuggestions, boardSuggestions, historyExpression, meterSuggestions, pointRefOf, pointTitle, pointViews, type PointView } from '@/lib/finMappingCatalog'
import { Chips, PointPicker } from '@/components/project/FinPointMapping'
import type { MeterLink, PmuMeasurement } from '@/types'

interface MetersEditorProps {
  value: MeterLink[] | undefined
  /** the points of the FIN project chosen in FIN Config */
  points?: FinResource[]
  prefix: string
  onChange: (meters: MeterLink[] | undefined) => void
}

interface Row {
  id: number; name: string; equip: string; point: string; history: string; baseline: string; main: boolean
  measurements?: MeterLink['measurements']
}

interface Measurement {
  key: PmuMeasurement; label: string; units: RegExp; name: RegExp; phases?: boolean
}

const POWER_FACTOR: Measurement = {
  key: 'power_factor', label: 'Power factor', units: /^(?:%|percent|pct|1|ratio|unitless)$/i, name: /\b(?:power\s*factor|pf)\b/i,
}

const MEASUREMENTS: Measurement[] = [
  { key: 'current', label: 'Current', units: /^(?:[km]?a|amps?|amperes?)$/i, name: /current|\bamps?\b/i, phases: true },
  { key: 'voltage', label: 'Voltage', units: /^(?:[km]?v|volts?)$/i, name: /voltage|\bvolts?\b|\bv(?:ln|ll)\b/i, phases: true },
  { key: 'frequency', label: 'Frequency', units: /^(?:k?hz|hertz)$/i, name: /freq/i },
  { key: 'active_power', label: 'Active power', units: /^(?:[km]?w|watts?)$/i, name: /^(?!.*\b(?:reactive|apparent|power factor)\b).*\bpower\b/i },
  POWER_FACTOR,
]

function matchesMeasurement(v: PointView, metric: Measurement): boolean {
  const unit = v.unit.trim()
  const name = v.point.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_-]/g, ' ')
  const matchesName = metric.name.test(name)
  if (!unit) return matchesName
  if (metric.key === 'power_factor') return matchesName && metric.units.test(unit)
  if (metric.units.test(unit)) return true
  // Keep explicitly named active-power points visible when the FIN unit needs correction.
  return metric.key === 'active_power' && matchesName && /\bactive\s+power\b/i.test(name)
}

const blank = (): Row => ({ id: newRowId(), name: '', equip: '', point: '', history: '', baseline: '', main: false })

const fold = (s: string) => s.trim().toLowerCase()

function metersFromRows(rows: Row[]): MeterLink[] | undefined {
  const out: MeterLink[] = []
  for (const r of rows) {
    const equip = r.equip.trim(), point = r.point.trim(), name = r.name.trim() || equip
    if (!name && !point) continue
    const measurements = Object.fromEntries(Object.entries(r.measurements ?? {}).filter(([, source]) => source))
    out.push({
      name, equip,
      ...(point ? { point } : {}),
      ...(point && r.history ? { history: r.history } : {}),
      ...(r.baseline.trim() ? { baseline: r.baseline.trim() } : {}),
      ...(r.main ? { main: true } : {}),
      ...(Object.keys(measurements).length ? { measurements } : {}),
    })
  }
  return out.length ? out : undefined
}

/** Remount (change `key`) to load a new value. */
export function MetersEditor({ value, points, prefix, onChange }: MetersEditorProps) {
  const [rows, setRows] = useState<Row[]>(() => (value ?? []).map(m => ({
    id: newRowId(), name: m.name ?? '', equip: m.equip ?? '', point: m.point ?? '', history: m.history ?? '', baseline: m.baseline ?? '', main: m.main === true, measurements: m.measurements,
  })))
  const [open, setOpen] = useState<number | null>(null)
  const [openBase, setOpenBase] = useState<number | null>(null)
  const views = useMemo(() => pointViews(points), [points])
  const byRef = useMemo(() => new Map(views.map(v => [v.ref, v])), [views])
  const powerFactorPoints = useMemo(() => views.filter(v =>
    v.equip && v.kind !== 'Bool' && v.kind !== 'Str' && matchesMeasurement(v, POWER_FACTOR),
  ), [views])
  const meterPoints = useMemo(() => {
    const byEquipment = new Map<string, PointView[]>()
    const fullNames = new Map((points ?? []).map(p => [p.ref, p.equip || '']))
    for (const v of views) {
      if (v.kind === 'Bool' || v.kind === 'Str' || !v.equip) continue
      const keys = new Set([fold(v.equip), fold(fullNames.get(v.ref) || v.equip)])
      for (const key of keys) {
        const list = byEquipment.get(key) ?? []
        list.push(v)
        byEquipment.set(key, list)
      }
    }
    return byEquipment
  }, [views, points])
  const equipNames = useMemo(() => [...new Set(views.map(v => v.equip).filter(Boolean))].sort(), [views])
  const found = useMemo(() => meterSuggestions(views, prefix), [views, prefix])
  const baselines = useMemo(() => baselineSuggestions(views), [views])

  const commit = (next: Row[]) => {
    setRows(next)
    onChange(metersFromRows(next))
  }
  const edit = (id: number, patch: Partial<Row>) => commit(rows.map(r => (r.id === id ? { ...r, ...patch } : r)))
  const pointPatch = (text: string): Partial<Row> => {
    const ref = pointRefOf(text) ?? text.trim()
    return { point: ref, history: ref.startsWith('p:') ? historyExpression(ref) : '' }
  }
  const fromFin = (m: { equip: string; point?: PointView }): Row =>
    ({ ...blank(), name: m.equip, equip: m.equip, ...(m.point ? pointPatch(m.point.ref) : {}) })
  const fromEnergy = (name: string, view: PointView): Row =>
    ({ ...blank(), name, equip: view.equip, ...pointPatch(view.ref) })

  const listed = new Set(rows.map(r => fold(r.equip)).filter(Boolean))
  const usedPoints = new Set(rows.map(r => pointRefOf(r.point)).filter(Boolean))
  const offered = found.filter(m => !listed.has(fold(m.equip)))
  const energy = boardSuggestions(views).filter(s => !usedPoints.has(s.view.ref))
  const names = rows.map(r => fold(r.name || r.equip)).filter(Boolean)
  const twice = new Set(names.filter((n, i) => names.indexOf(n) !== i))

  const row = (r: Row, i: number) => {
    const ref = pointRefOf(r.point)
    const view = ref ? byRef.get(ref) : undefined
    const isOpen = open === r.id
    const baseOpen = openBase === r.id
    const baseRef = pointRefOf(r.baseline)
    const baseView = baseRef ? byRef.get(baseRef) : undefined
    const baseOffer = baselines.filter(b => fold(b.name) === fold(r.name || r.equip) && b.view.ref !== baseRef)
    const livePoints = meterPoints.get(fold(r.equip)) ?? []
    return (
      <div key={r.id} className="fpm-item" data-open={isOpen}>
        <div className="fpm-row">
          <div className="fpm-what">
            <input className="fpm-keyin fpb-name" aria-label={`Meter ${i + 1} name`} placeholder="Name on the dashboard, e.g. PMU01"
              value={r.name} onChange={e => edit(r.id, { name: e.target.value })} />
            <input className="fpm-keyin fpb-meter" aria-label={`Meter ${i + 1} FIN equipment`} placeholder="FIN equipment, e.g. PMU01_MSB_1"
              list="fmt-equip" value={r.equip} onChange={e => edit(r.id, { equip: e.target.value })} />
            <label className="fpm-sub" style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
              <input type="checkbox" checked={r.main} style={{ width: 'auto' }} onChange={e => edit(r.id, { main: e.target.checked })} />
              Main meter
            </label>
            {twice.has(fold(r.name || r.equip)) && <div className="fpm-warn">Another meter has this name. Give each meter its own name.</div>}
          </div>
          <div className="fpm-val">
            <button type="button" className="fpm-pick" data-empty={!r.point} onClick={() => setOpen(isOpen ? null : r.id)}>
              {view ? (
                <><span className="fpm-pname">{pointTitle(view)}</span><Chips v={view} /></>
              ) : r.point ? (
                <code className="fpm-rawval">{r.point}</code>
              ) : (
                <span>Choose its energy point</span>
              )}
              <span className="fpm-caret" aria-hidden="true">▾</span>
            </button>
            {r.point && r.history && <div className="fpm-sub">The anomaly chart reads this point's history.</div>}
            {r.point && !r.history && view && (
              <div className="fpm-warn fpm-misfit">FIN keeps no history for this point: the meter shows its live readings, with no chart.</div>
            )}
            {!r.point && <div className="fpm-sub">No energy point: live readings only.</div>}
            <button type="button" className="fpm-pick" data-empty={!r.baseline} onClick={() => { setOpenBase(baseOpen ? null : r.id); setOpen(null) }}>
              {baseView ? (
                <><span className="fpm-pname">Expected · {pointTitle(baseView)}</span><Chips v={baseView} /></>
              ) : r.baseline ? (
                <code className="fpm-rawval">{r.baseline}</code>
              ) : (
                <span>Expected baseline, optional</span>
              )}
              <span className="fpm-caret" aria-hidden="true">▾</span>
            </button>
            {baseOffer.map(b => (
              <button key={b.view.ref} type="button" className="fpm-use" onClick={() => edit(r.id, { baseline: b.view.ref })}>
                + {b.name} baseline
              </button>
            ))}
          </div>
          <div className="fpm-side">
            <ConfirmButton className="fpm-x" title="Delete this meter" aria-label={`Delete meter ${i + 1}`}
              question="Delete this meter?" confirmLabel="Delete"
              onConfirm={() => commit(rows.filter(x => x.id !== r.id))}>
              ✕
            </ConfirmButton>
          </div>
        </div>
        <details className="fmt-measurements">
          <summary>Live PMU measurements</summary>
          <div className="fmt-sources">
            {MEASUREMENTS.map(metric => {
              const source = r.measurements?.[metric.key] || ''
              const candidates = livePoints.filter(v => matchesMeasurement(v, metric))
              const isPowerFactor = metric.key === 'power_factor'
              const otherPoints = isPowerFactor && !candidates.length ? powerFactorPoints : []
              const savedPoint = byRef.get(source)
              const available = candidates.some(v => v.ref === source) || otherPoints.some(v => v.ref === source)
              const automaticLabel = isPowerFactor && points && !candidates.length
                ? 'Automatic (no matching point)'
                : 'Automatic'
              return (
                <label key={metric.key}>
                  {metric.label}
                  <select className="fpm-keyin" aria-label={`Meter ${i + 1} ${metric.label.toLowerCase()} source`} value={source}
                    onChange={e => edit(r.id, { measurements: { ...r.measurements, [metric.key]: e.target.value } })}>
                    <option value="">{automaticLabel}</option>
                    {metric.phases && <option value="average">Average available phases</option>}
                    {source && source !== 'average' && !available && (
                      <option value={source}>{savedPoint ? (isPowerFactor ? pointTitle(savedPoint) : savedPoint.point) : source}</option>
                    )}
                    {candidates.map(v => <option key={v.ref} value={v.ref}>{v.point}{v.unit ? ` (${v.unit})` : ''}</option>)}
                    {otherPoints.length > 0 && (
                      <optgroup label="Other equipment">
                        {otherPoints.map(v => <option key={v.ref} value={v.ref}>{pointTitle(v)}{v.unit ? ` (${v.unit})` : ''}</option>)}
                      </optgroup>
                    )}
                  </select>
                </label>
              )
            })}
          </div>
        </details>
        {isOpen && (
          <PointPicker
            block="history"
            views={views}
            current={r.point}
            onPick={text => { edit(r.id, pointPatch(text)); setOpen(null) }}
            onClose={() => setOpen(null)}
          />
        )}
        {baseOpen && (
          <PointPicker
            block="live"
            views={views}
            current={r.baseline}
            onPick={text => { edit(r.id, { baseline: pointRefOf(text) ?? text.trim() }); setOpenBase(null) }}
            onClose={() => setOpenBase(null)}
          />
        )}
      </div>
    )
  }

  return (
    <div className="fpm" data-testid="meters-editor">
      {rows.length === 0 && <p className="fpm-note">No meters yet. Add the ones FIN has below, or add an empty row and fill it in.</p>}
      {rows.map(row)}
      {!points && <p className="fpm-note">Load the FIN project's points (FIN Config) to find its meters.</p>}
      {points && !found.length && !energy.length && (
        <p className="fpm-note">No FIN equipment starts with {prefix} or has voltage, current and energy points. Add prefixes in Meter Profile (e.g. PMU, EM), or add meters by hand.</p>
      )}
      {(offered.length > 0 || energy.length > 0) && (
        <div className="fpm-suggest" data-testid="meter-suggestions">
          From FIN:
          {offered.length + energy.length > 1 && (
          <button type="button" className="fpm-use" onClick={() => commit([...rows, ...offered.map(fromFin), ...energy.map(s => fromEnergy(s.name, s.view))])}>
            + All {offered.length + energy.length}
          </button>
          )}
          {offered.map(m => (
            <button key={m.equip} type="button" className="fpm-use"
              title={`${m.byName ? 'Name matches the Meter Profile prefix' : 'Has voltage, current and energy points'}. ${m.point ? pointTitle(m.point) : 'No energy point with history.'}`}
              onClick={() => commit([...rows, fromFin(m)])}>
              + {m.equip}
            </button>
          ))}
          {energy.map(s => (
            <button key={s.view.ref} type="button" className="fpm-use" title={pointTitle(s.view)}
              onClick={() => commit([...rows, fromEnergy(s.name, s.view)])}>
              + {s.name}
            </button>
          ))}
        </div>
      )}
      <datalist id="fmt-equip">
        {equipNames.map(n => <option key={n} value={n} />)}
      </datalist>
      <div>
        <button type="button" className="ds-btn ds-btn-secondary fpm-btn"
          onClick={() => commit([...rows, blank()])}>
          + Add meter
        </button>
      </div>
    </div>
  )
}
