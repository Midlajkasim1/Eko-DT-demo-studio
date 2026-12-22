import { useMemo, useState } from 'react'
import { ConfirmButton } from '@/components/ui/ConfirmButton'
import type { FinResource } from '@/lib/finProjects'
import { newRowId } from '@/lib/mappingRows'
import { pointRefOf, pointTitle, pointViews } from '@/lib/finMappingCatalog'
import { Chips, PointPicker } from '@/components/project/FinPointMapping'
import { ExpandAllButton } from '@/components/project/ExpandAllButton'
import { useOpenKeys } from '@/hooks/useOpenKeys'
import { DC_TYPES, dcFill, dcSuggestions, dcType } from '@/modules/datacentre/equipment'
import type { DcEquipmentLink } from '@/types'

interface DcEquipmentEditorProps {
  value: DcEquipmentLink[] | undefined
  /** the points of the FIN project chosen in FIN Config */
  points?: FinResource[]
  onChange: (rows: DcEquipmentLink[] | undefined) => void
}

type Row = DcEquipmentLink & { id: number }

const saved = (rows: Row[]): DcEquipmentLink[] | undefined =>
  rows.length ? rows.map(({ name, type, equip, points }) => ({ name, type, equip, points })) : undefined

/** One row per piece of Data Centre equipment and the FIN point behind each of its readings. Remount (change `key`) to load a new value. */
export function DcEquipmentEditor({ value, points, onChange }: DcEquipmentEditorProps) {
  const [rows, setRows] = useState<Row[]>(() => (value ?? []).map(r => ({ ...r, points: r.points ?? {}, id: newRowId() })))
  /** the equipment rows drawn open, and the one point list open ("row:field") */
  const { keys: open, toggle, openOnly } = useOpenKeys<number>()
  const [picking, setPicking] = useState<string | null>(null)
  const views = useMemo(() => pointViews(points), [points])
  const byRef = useMemo(() => new Map(views.map(v => [v.ref, v])), [views])
  const equipNames = useMemo(() => [...new Set(views.map(v => v.equip).filter(Boolean))].sort(), [views])
  const offered = useMemo(() => dcSuggestions(views, rows), [views, rows])

  const commit = (next: Row[]) => {
    setRows(next)
    onChange(saved(next))
  }
  const edit = (id: number, patch: Partial<Row>) => commit(rows.map(r => (r.id === id ? { ...r, ...patch } : r)))
  const setPoint = (row: Row, field: string, ref: string) => {
    const next = { ...row.points }
    if (ref) next[field] = ref
    else delete next[field]
    edit(row.id, { points: next })
  }
  const add = (list: DcEquipmentLink[]) => commit([...rows, ...list.map(r => ({ ...r, id: newRowId() }))])

  const row = (r: Row) => {
    const fields = dcType(r.type)?.fields ?? []
    const mapped = fields.filter(f => r.points[f.key]).length
    const fill = dcFill(r, views)
    const fillable = Object.keys(fill).length - Object.keys(r.points).length
    // this equipment's own points head the list
    const listed = [...views.filter(v => v.equip === r.equip), ...views.filter(v => v.equip !== r.equip)]
    return (
      <details key={r.id} className="fpm-item" open={open.has(r.id)} onToggle={e => toggle(r.id, e.currentTarget.open)}>
        <summary>{r.name || r.equip || 'New equipment'} · {mapped} of {fields.length} mapped</summary>
        {open.has(r.id) && <>
          <div className="fpm-row">
            <div className="fpm-what">
              <input className="fpm-keyin fpb-name" aria-label="Name on the dashboard" placeholder="Name on the dashboard"
                value={r.name} onChange={e => edit(r.id, { name: e.target.value })} />
              <input className="fpm-keyin fpb-meter" aria-label="FIN equipment" placeholder="FIN equipment" list="dc-equip"
                value={r.equip} onChange={e => edit(r.id, { equip: e.target.value })} />
              <select className="fpm-keyin" aria-label="Equipment type" value={r.type} onChange={e => edit(r.id, { type: e.target.value })}>
                {DC_TYPES.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </div>
            <div className="fpm-val">
              {fillable > 0 && (
                <div className="fpm-suggest">
                  {fillable} more {fillable === 1 ? 'point matches' : 'points match'} by name.
                  <button type="button" className="fpm-use" onClick={() => edit(r.id, { points: fill })}>Use</button>
                </div>
              )}
            </div>
            <div className="fpm-side">
              <ConfirmButton className="fpm-x" title="Delete this equipment" aria-label={`Delete ${r.name || 'equipment'}`}
                question="Delete this equipment?" confirmLabel="Delete"
                onConfirm={() => commit(rows.filter(x => x.id !== r.id))}>✕</ConfirmButton>
            </div>
          </div>
          {fields.map(field => {
            const current = r.points[field.key] ?? ''
            const view = byRef.get(pointRefOf(current) ?? current)
            const pickId = `${r.id}:${field.key}`
            const isOpen = picking === pickId
            return (
              <div key={field.key} data-open={isOpen}>
                <div className="fpm-row">
                  <div className="fpm-what"><div className="fpm-label">{field.label}</div></div>
                  <div className="fpm-val">
                    <button type="button" className="fpm-pick" data-empty={!current} onClick={() => setPicking(isOpen ? null : pickId)}>
                      {view ? (
                        <><span className="fpm-pname">{pointTitle(view)}</span><Chips v={view} /></>
                      ) : current ? (
                        <code className="fpm-rawval">{current}</code>
                      ) : (
                        <span>Choose a FIN point</span>
                      )}
                      <span className="fpm-caret" aria-hidden="true">▾</span>
                    </button>
                  </div>
                  <div className="fpm-side">
                    {current && (
                      <ConfirmButton className="fpm-x" title="Clear this mapping" aria-label={`Clear ${field.label}`}
                        question="Clear this mapping?" confirmLabel="Clear"
                        onConfirm={() => setPoint(r, field.key, '')}>✕</ConfirmButton>
                    )}
                  </div>
                </div>
                {isOpen && (
                  <PointPicker block="live" views={listed} current={current}
                    onPick={text => { setPoint(r, field.key, pointRefOf(text) ?? text.trim()); setPicking(null) }}
                    onClose={() => setPicking(null)} />
                )}
              </div>
            )
          })}
        </>}
      </details>
    )
  }

  return (
    <div className="fpm" data-testid="dc-equipment-editor">
      {!rows.length && <p className="fpm-note">No equipment yet. The dashboard shows only what is listed here.</p>}
      {!points && <p className="fpm-note">Load the FIN project's points (FIN Config) to find its equipment.</p>}
      {offered.length > 0 && (
        <div className="fpm-suggest" data-testid="dc-suggestions">
          From FIN: {offered.length} {offered.length === 1 ? 'piece' : 'pieces'} of equipment not listed yet.
          <button type="button" className="fpm-use" onClick={() => add(offered)}>+ Add all, with matching points</button>
        </div>
      )}
      {rows.length > 1 && <div className="fpm-csv"><ExpandAllButton rows={rows.map(r => r.id)} open={open} openOnly={openOnly} /></div>}
      {DC_TYPES.map(t => {
        const list = rows.filter(r => r.type === t.id)
        if (!list.length) return null
        return (
          <section key={t.id} className="fpm-group">
            <h4 className="fpm-gh">{t.label} ({list.length})</h4>
            {list.map(row)}
          </section>
        )
      })}
      <datalist id="dc-equip">
        {equipNames.map(n => <option key={n} value={n} />)}
      </datalist>
      <div>
        <button type="button" className="ds-btn ds-btn-secondary fpm-btn"
          onClick={() => {
            const id = newRowId()
            commit([...rows, { id, name: '', type: DC_TYPES[0].id, equip: '', points: {} }])
            toggle(id, true)
          }}>
          + Add equipment
        </button>
      </div>
    </div>
  )
}
