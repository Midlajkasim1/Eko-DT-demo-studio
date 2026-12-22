import { useMemo, useState } from 'react'
import { ConfirmButton } from '@/components/ui/ConfirmButton'
import type { FinResource } from '@/lib/finProjects'
import { newRowId, parseImport, type JsonObject } from '@/lib/mappingRows'
import type { ItemResult } from '@/lib/mappingValidation'
import { StatusBadge, type EditorState } from '@/components/project/FinMappingEditors'
import { DEFAULT_ENERGY_PERFORMANCE_BANDS, energyPerformanceBandsProblem } from '@/lib/finSettings'
import {
  GROUP_MARSA,
  GROUP_UNUSED,
  HISTORY_GROUPS,
  LIVE_GROUPS,
  SAVING_GROUP,
  WASTE_RISK_GROUP,
  catalogEntry,
  catalogFor,
  foldName,
  mappingKeys,
  historyExpression,
  isStandardHistory,
  normalizeRef,
  pointRefOf,
  pointTitle,
  pointViews,
  rankPoints,
  type CatalogEntry,
  type MappingBlock,
  type PointView,
} from '@/lib/finMappingCatalog'

interface Row {
  id: number
  key: string
  text: string
  /** a key the catalog does not describe, named by the user */
  own: boolean
  /** an Energy Saving history row shown in the live editor; its value lives in the history block (LinkedHistory) */
  linked?: boolean
}

/** The Energy Saving history mappings, shown in the live editor's Energy Waste & Risk section. The history block keeps
 *  owning (and saving) them; the live editor only shows them and hands each edit back as the history block's new value. */
export interface LinkedHistory {
  value: JsonObject | undefined
  onChange: (value: JsonObject | undefined) => void
  results?: Record<string, ItemResult>
  /** why they cannot be edited now (the history block has an error, so its value is not known), or null */
  locked: string | null
}

const COMBINED_TITLE = 'Energy Saving & Energy Waste & Risk'

interface FinPointMappingProps {
  block: MappingBlock
  value: JsonObject | undefined
  onChange: (state: EditorState) => void
  /** the points of the FIN project chosen in FIN Config */
  points?: FinResource[]
  /** Validate Mapping's result per key */
  results?: Record<string, ItemResult>
  /** The verified standard project's keys only; remount when they arrive. Other projects use their saved keys. */
  suggestedKeys?: string[]
  /** live block: the Energy Saving history rows to show in the Energy Waste & Risk section */
  linked?: LinkedHistory
  /** history block: no Energy Saving group here (ADNOC shows it in the live editor; other projects do not use it).
   *  Its rows stay, so they are still saved. */
  hideSaving?: boolean
  /** the pages that are on, where only their readings are listed (mappingPages) */
  pages?: ReadonlySet<string> | null
  focusKeys?: readonly string[]
  energyPerformanceBands?: { value?: number[]; onChange: (bands: number[]) => void }
}

const ENERGY_PERFORMANCE_LIMIT_LABELS = [
  'Warning (Investigate) below (%)', 'Good below (%)', 'On Target below (%)',
  'Acceptable through (%)', 'Problem (Action needed) above (%)',
]

function EnergyPerformanceBandsEditor({ value, onChange }: NonNullable<FinPointMappingProps['energyPerformanceBands']>) {
  const saved = Array.isArray(value) ? value : DEFAULT_ENERGY_PERFORMANCE_BANDS
  const bands = saved.length === 4 ? [...saved, saved[3]] : saved
  const problem = energyPerformanceBandsProblem(value)
  return (
    <details className="fmt-measurements">
      <summary>Manual status bands</summary>
      <p className="fpm-sub">Used when no FIN status point is mapped.</p>
      <div className="fmt-sources">
        {ENERGY_PERFORMANCE_LIMIT_LABELS.map((label, cutoff) => (
          <label key={label}>{label}
            <input className="fpm-keyin" type="number" min="0" step="any"
              value={Number.isFinite(bands[cutoff]) ? bands[cutoff] : ''}
              onChange={e => onChange(DEFAULT_ENERGY_PERFORMANCE_BANDS.map((_, i) => i === cutoff ? e.currentTarget.valueAsNumber : bands[i]))} />
          </label>
        ))}
      </div>
      <p className="fpm-sub">Above the Acceptable cutoff and through the Problem cutoff, the dashboard shows the percentage with a blank status.</p>
      {problem && <p className="fpm-warn" role="alert">{problem}</p>}
    </details>
  )
}

/** Why a chosen point does not look like this reading: a flag or text where a number is read, or another unit */
function fitProblem(entry: CatalogEntry, v: PointView): string | null {
  if (!entry.kind && (v.kind === 'Bool' || v.kind === 'Str')) return `This point is ${v.kind === 'Bool' ? 'an on/off flag' : 'text'}; this reading needs a number.`
  if (entry.units?.length && v.unit && !entry.units.includes(v.unit)) return `This point is in ${v.unit}; this reading is in ${entry.units.join(' or ')}.`
  return null
}

const textOf = (v: unknown) => (typeof v === 'string' ? v : JSON.stringify(v))

const KEY_NAMES: Record<string, string> = {
  PMU04_MCC_02_his: 'MCC 02',
  PMU09_MCC_01_his: 'MCC 01',
  PMU05_SMDB_KIT_his: 'Kitchen SMDB',
  PMU06_LVFP_Z7_01_his: 'LVFP zone 7',
  PMU07_ATS_E_his: 'ATS',
  PMU08_SWPS02_his: 'Sump pump 02',
  PMU10_EDB_BS01_his: 'Basement distribution board',
  PMU11_EDB_GF01_his: 'Ground floor distribution board',
  WM_BF_Cold_Wtr_his: 'Basement cold water',
  WM_FF_Sup_Cold_Wtr_his: 'First floor cold water supply',
  WM_FF_Sup_Hot_Wtr_his: 'First floor hot water supply',
  WM_FF_Ret_Hot_Wtr_his: 'First floor hot water return',
  GM_GF_01_his: 'Ground floor gas 01',
  GM_GF_02_his: 'Ground floor gas 02',
  GM_GF_03_his: 'Ground floor gas 03',
}

function keyLabel(key: string): string | null {
  if (KEY_NAMES[key]) return KEY_NAMES[key]
  const pmu = /^PMU(\d+)_(.+)_his$/i.exec(key)
  if (!pmu) return null
  const words = pmu[2].split('_').filter(Boolean).map(part => (
    /^\d+$/.test(part) ? part : part.replace(/([a-z])([A-Z])/g, '$1 $2')
  ))
  return words.join(' ')
}

function rowsFrom(block: MappingBlock, value: JsonObject | undefined, standardKeys?: string[], pages?: ReadonlySet<string> | null): Row[] {
  const known = catalogFor(block).map(e => e.key)
  return mappingKeys(block, value, standardKeys, pages).map(key => ({ id: newRowId(), key, text: value && key in value ? textOf(value[key]) : '', own: !known.includes(key) }))
}

function emitFrom(rows: Row[]): EditorState {
  const out: JsonObject = {}
  for (const r of rows) {
    if (!r.text.trim()) continue
    const key = r.key.trim()
    if (!key) return { error: 'An own key with a FIN point needs a name.' }
    if (key in out) return { error: `The key "${key}" is used twice.` }
    out[key] = r.text.trim()
  }
  return Object.keys(out).length ? { value: out } : {}
}

export function Chips({ v }: { v: PointView }) {
  return (
    <span className="fpm-chips">
      {v.unit && <span className="fpm-chip">{v.unit}</span>}
      {v.kind && v.kind !== 'Number' && <span className="fpm-chip" data-kind={v.kind}>{v.kind}</span>}
      {v.his && <span className="fpm-chip" data-his="1">history</span>}
    </span>
  )
}

interface PickerProps {
  block: MappingBlock
  entry?: CatalogEntry
  views: PointView[]
  current: string
  onPick: (value: string) => void
  onClose: () => void
}

/** The point list for one key: its best matches first, then every point, searchable; or a value typed by hand */
export function PointPicker({ block, entry, views, current, onPick, onClose }: PickerProps) {
  const [query, setQuery] = useState('')
  const [typed, setTyped] = useState(current)
  const currentRef = pointRefOf(current)
  const pool = block === 'history' ? views.filter(v => v.his) : views
  const best = useMemo(() => (entry ? rankPoints(entry, views, 6) : []), [entry, views])
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  const found = terms.length ? pool.filter(v => terms.every(t => v.search.includes(t))) : pool
  const shown = found.slice(0, 120)
  const pick = (v: PointView) => onPick(block === 'history' ? historyExpression(v.ref) : v.ref)
  const applyTyped = () => {
    const t = typed.trim()
    if (!t) return
    const ref = normalizeRef(t)
    onPick(block === 'history' ? (t.startsWith('/') ? t : ref ? historyExpression(ref) : t) : (ref ?? t))
  }
  const option = (v: PointView) => (
    <button key={v.ref} type="button" className="fpm-opt" data-on={v.ref === currentRef} onClick={() => pick(v)}>
      <span className="fpm-pname">{pointTitle(v)}</span>
      <Chips v={v} />
      <code className="fpm-ref">{v.ref}</code>
    </button>
  )
  return (
    <div className="fpm-picker" onKeyDown={e => { if (e.key === 'Escape') onClose() }}>
      <input
        autoFocus
        className="fpm-search"
        placeholder="Search equipment or point"
        value={query}
        onChange={e => setQuery(e.target.value)}
      />
      {!views.length && (
        <p className="fpm-note">Points not loaded. Choose the FIN project, or type a point ID.</p>
      )}
      {!terms.length && best.length > 0 && (
        <>
          <div className="fpm-lh">Best matches{entry ? ` for ${entry.label}` : ''}</div>
          <div className="fpm-list fpm-best">{best.map(option)}</div>
        </>
      )}
      {views.length > 0 && (
        <>
          <div className="fpm-lh">
            {terms.length ? `${found.length} found` : `All points${block === 'history' ? ' that keep history' : ''} (${pool.length})`}
          </div>
          <div className="fpm-list">
            {shown.map(option)}
            {found.length > shown.length && <p className="fpm-note">Showing {shown.length} of {found.length}. Type to narrow the list.</p>}
            {!found.length && <p className="fpm-note">No point matches.</p>}
          </div>
        </>
      )}
      <div className="fpm-manual">
        <input
          placeholder={block === 'history' ? 'Point ID, or a full history query starting with /api/' : 'Point ID, e.g. p:{project}:r:3263834f-25aeafd4'}
          value={typed}
          onChange={e => setTyped(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') applyTyped() }}
        />
        <button type="button" className="ds-btn ds-btn-secondary fpm-btn" disabled={!typed.trim()} onClick={applyTyped}>Use typed value</button>
        <button type="button" className="ds-btn ds-btn-secondary fpm-btn" onClick={onClose}>Close</button>
      </div>
    </div>
  )
}

/** One row per dashboard reading and the FIN point it reads. Remount (change `key`) to load a new value. */
export function FinPointMapping({ block, value, onChange, points, results, suggestedKeys, linked, hideSaving, focusKeys, energyPerformanceBands, pages }: FinPointMappingProps) {
  const [rows, setRows] = useState<Row[]>(() =>
    rowsFrom(block, value, focusKeys ? [...(suggestedKeys ?? []), ...focusKeys] : suggestedKeys, pages))
  const [open, setOpen] = useState<number | null>(null)
  const [filter, setFilter] = useState('')
  const [pasting, setPasting] = useState(false)
  const [pasteText, setPasteText] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const views = useMemo(() => pointViews(points), [points])
  const byRef = useMemo(() => new Map(views.map(v => [v.ref, v])), [views])

  const commit = (next: Row[]) => {
    setRows(next)
    onChange(emitFrom(next))
  }
  // the Energy Saving history rows, read from the history block's value (negative ids: never a newRowId)
  const linkedRows: Row[] = linked
    ? catalogFor('history').filter(e => e.group === SAVING_GROUP).map((e, i) => ({
      id: -(i + 1), key: e.key, text: linked.value && e.key in linked.value ? textOf(linked.value[e.key]) : '', own: false, linked: true }))
    : []
  const blockOf = (r: Row): MappingBlock => (r.linked ? 'history' : block)
  const setLinked = (key: string, text: string) => {
    if (!linked || linked.locked) return
    const next: JsonObject = { ...(linked.value ?? {}) }
    if (text.trim()) next[key] = text.trim()
    else delete next[key]
    linked.onChange(Object.keys(next).length ? next : undefined)
  }
  const setText = (id: number, text: string) => {
    const lr = linkedRows.find(r => r.id === id)
    if (lr) setLinked(lr.key, text)
    else commit(rows.map(r => (r.id === id ? { ...r, text } : r)))
  }

  const groups = (block === 'live' ? LIVE_GROUPS : HISTORY_GROUPS).filter(g => !(hideSaving && g === SAVING_GROUP))
  const terms = filter.toLowerCase().split(/\s+/).filter(Boolean)
  const visible = (r: Row) => {
    if (!terms.length) return true
    const e = catalogEntry(blockOf(r), r.key)
    const v = byRef.get(pointRefOf(r.text) ?? '')
    const hay = `${r.key} ${e?.label ?? ''} ${e?.group ?? ''} ${e?.shows ?? ''} ${v ? pointTitle(v) : ''} ${r.text}`.toLowerCase()
    return terms.every(t => {
      const name = foldName(t)
      return hay.includes(t) || (name !== '' && !!e?.words.some(alias => alias.includes(name)))
    })
  }
  const usedRows = [...rows, ...linkedRows].filter(r => {
    const e = catalogEntry(blockOf(r), r.key)
    return !!e?.used && e.group !== GROUP_MARSA && groups.concat(linked ? [SAVING_GROUP] : []).includes(e.group)
  })
  const mapped = usedRows.filter(r => r.text.trim()).length

  const row = (r: Row) => {
    const block = blockOf(r)   // a linked row is a history row in every way: picker, query, check, value
    const entry = catalogEntry(block, r.key)
    const ref = pointRefOf(r.text)
    const view = ref ? byRef.get(ref) : undefined
    const best = !r.text.trim() && entry?.used ? rankPoints(entry, views, 1)[0] : undefined
    const result = (r.linked ? linked?.results : results)?.[r.key.trim()]
    const misfit = view && entry ? fitProblem(entry, view) : null
    const isOpen = open === r.id
    const locked = r.linked && !!linked?.locked
    const canRemoveKey = r.own && !focusKeys
    return (
      <div key={r.id} className="fpm-item" data-open={isOpen}>
        <div className="fpm-row">
          <div className="fpm-what">
            {r.own && keyLabel(r.key) ? (
              <>
                <div className="fpm-label">{keyLabel(r.key)}</div>
                <code className="fpm-key">{r.key}</code>
              </>
            ) : r.own && focusKeys ? (
              <code className="fpm-key">{r.key}</code>
            ) : r.own ? (
              <input
                className="fpm-keyin"
                aria-label="Key"
                placeholder="key name, e.g. gf_energy"
                value={r.key}
                onChange={e => commit(rows.map(x => (x.id === r.id ? { ...x, key: e.target.value } : x)))}
              />
            ) : (
              <div className="fpm-label">{entry?.label}</div>
            )}
            {entry?.shows && <div className="fpm-shows">{entry.shows}</div>}
            {!r.own && <code className="fpm-key">{r.key}</code>}
          </div>
          <div className="fpm-val">
            <button type="button" className="fpm-pick" data-empty={!r.text.trim()} disabled={locked} onClick={() => setOpen(isOpen ? null : r.id)}>
              {view ? (
                <><span className="fpm-pname">{pointTitle(view)}</span><Chips v={view} /></>
              ) : r.text.trim() ? (
                <code className="fpm-rawval">{ref ?? r.text}</code>
              ) : (
                <span>Choose a FIN point</span>
              )}
              <span className="fpm-caret" aria-hidden="true">▾</span>
            </button>
            {r.text.trim() && (
              <div className="fpm-sub">
                {block === 'history' && !isStandardHistory(r.text) ? (
                  <span title={r.text}>Own history query: <code>{r.text}</code></span>
                ) : (
                  <code title={r.text}>{ref ?? r.text}</code>
                )}
                {!view && views.length > 0 && <span className="fpm-warn"> · not in this FIN project's point list</span>}
              </div>
            )}
            {misfit && <div className="fpm-warn fpm-misfit">{misfit}</div>}
            {result && <div className="fpm-status"><StatusBadge status={result.status} detail={result.detail} /></div>}
            {best && !locked && (
              <div className="fpm-suggest">
                Best match: <b>{pointTitle(best)}</b>{best.unit ? ` (${best.unit})` : ''}
                <button type="button" className="fpm-use" onClick={() => setText(r.id, block === 'history' ? historyExpression(best.ref) : best.ref)}>Use</button>
              </div>
            )}
          </div>
          <div className="fpm-side">
            {(r.text.trim() || canRemoveKey) && !locked && (
              <ConfirmButton
                className="fpm-x"
                title={canRemoveKey ? 'Remove this key' : 'Clear this mapping'}
                aria-label={canRemoveKey ? `Remove ${r.key || 'key'}` : `Clear ${entry?.label ?? r.key}`}
                question={canRemoveKey ? 'Remove this key?' : 'Clear this mapping?'}
                confirmLabel={canRemoveKey ? 'Remove' : 'Clear'}
                onConfirm={() => (canRemoveKey ? commit(rows.filter(x => x.id !== r.id)) : setText(r.id, ''))}
              >
                ✕
              </ConfirmButton>
            )}
          </div>
        </div>
        {isOpen && (
          <PointPicker
            block={block}
            entry={entry}
            views={views}
            current={r.text}
            onPick={v => { setText(r.id, v); setOpen(null) }}
            onClose={() => setOpen(null)}
          />
        )}
        {block === 'live' && r.key === 'kpi_energy_performance' && energyPerformanceBands && (
          <EnergyPerformanceBandsEditor {...energyPerformanceBands} />
        )}
      </div>
    )
  }

  const runPaste = () => {
    const parsed = parseImport(pasteText, 'string')
    if (parsed.error || !parsed.entries) { setNotice(parsed.error ?? 'Nothing to import.'); return }
    let next = rows.map(r => ({ ...r }))
    let n = 0
    for (const [key, v] of Object.entries(parsed.entries)) {
      const at = next.findIndex(r => r.key.trim() === key)
      if (at >= 0) next[at] = { ...next[at], text: String(v) }
      else next = [...next, { id: newRowId(), key, text: String(v), own: true }]
      n++
    }
    commit(next)
    setPasting(false)
    setPasteText('')
    setNotice(`${n} entries taken from the pasted text.`)
  }
  const copyJson = () => {
    navigator.clipboard?.writeText(JSON.stringify(emitFrom(rows).value ?? {}, null, 2)).then(
      () => setNotice('JSON copied.'),
      () => setNotice('Could not copy.'),
    )
  }

  const ownRows = rows.filter(r => !catalogEntry(block, r.key) || r.own)
  if (focusKeys) return (
    <div className="fpm">
      {focusKeys.map(key => rows.find(r => r.key === key)).filter((r): r is Row => !!r).map(row)}
    </div>
  )

  return (
    <div className="fpm" data-testid={`fpm-${block}`}>
      <div className="fpm-top">
        <span className="fpm-count">{mapped} of {usedRows.length} dashboard {block === 'live' ? 'readings' : 'charts'} mapped</span>
        <input className="fpm-filter" placeholder="Find a reading or point" value={filter} onChange={e => setFilter(e.target.value)} />
      </div>
      {groups.map(g => {
        const combined = !!linked && g === WASTE_RISK_GROUP   // Energy Saving first, then Energy Waste & Risk, one section
        const list = [...(combined ? linkedRows : []), ...rows.filter(r => !r.own && catalogEntry(block, r.key)?.group === g)].filter(visible)
        if (!list.length) return null
        const folded = g === GROUP_UNUSED || g === GROUP_MARSA
        const body = list.map(row)
        if (!folded) return (
          <section key={g} className="fpm-group" data-testid={combined ? 'fpm-energy-saving-waste' : undefined}>
            <h4 className="fpm-gh">{combined ? COMBINED_TITLE : g}</h4>
            {combined && linked?.locked && <p className="fpm-note fpm-warn">{linked.locked}</p>}
            {body}
          </section>
        )
        const anySet = list.some(r => r.text.trim())
        return (
          <details key={g} className="fpm-group" open={anySet || terms.length > 0}>
            <summary className="fpm-gh">{g} ({list.length})</summary>
            <p className="fpm-note">{g === GROUP_UNUSED ? 'Not on a page yet.' : 'Marsa Al Arab boards.'}</p>
            {body}
          </details>
        )
      })}
      <section className="fpm-group">
        <h4 className="fpm-gh">Your own keys</h4>
        <p className="fpm-note">A reading this list does not have. Boards go under Power Boards, with their own point.</p>
        {ownRows.filter(visible).map(row)}
        <button type="button" className="ds-btn ds-btn-secondary fpm-btn"
          onClick={() => { const id = newRowId(); commit([...rows, { id, key: '', text: '', own: true }]); setOpen(id) }}>
          + Add your own key
        </button>
      </section>
      <details className="fpm-group fpm-adv">
        <summary className="fpm-gh">Paste or copy as JSON</summary>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', margin: '6px 0' }}>
          <button type="button" className="ds-btn ds-btn-secondary fpm-btn" onClick={() => setPasting(v => !v)}>Paste JSON or KEY=VALUE lines</button>
          <button type="button" className="ds-btn ds-btn-secondary fpm-btn" onClick={copyJson}>Copy JSON</button>
        </div>
        {pasting && (
          <div>
            <textarea className="fpm-paste" rows={5} spellCheck={false} value={pasteText} onChange={e => setPasteText(e.target.value)}
              placeholder={'{ "peak_demand": "p:{project}:r:3263834f-25aeafd4" }\nor peak_demand=p:{project}:r:3263834f-25aeafd4'} />
            <button type="button" className="ds-btn ds-btn-primary fpm-btn" onClick={runPaste}>Take these entries</button>
          </div>
        )}
      </details>
      {notice && <p className="fpm-note">{notice}</p>}
    </div>
  )
}
