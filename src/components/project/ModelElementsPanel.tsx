import { useEffect, useMemo, useReducer, useRef, useState } from 'react'
import JSZip from 'jszip'
import type { FragmentsEngine } from '@/lib/fragmentsEngine'
import { useModelStore } from '@/store/useModelStore'
import { isHidden } from '@/lib/visibilityCoordinator'
import {
  buildModelTree, checkStateOf, ifcClassLabel, loadElementNames, setCategoriesVisible, setElementVisible,
  tallyCategories, type CategoryGroup, type CheckState, type ModelTreeData, type StoreyGroup, type Tally, type TreeSourceModel,
} from '@/lib/modelTree'
import {
  downloadFile, exportFileName, exportItems, exportText, modelLabel, readExportElements,
  type ExportSource, type ExportSourceModel,
} from '@/lib/modelExport'

type FragModel = TreeSourceModel & ExportSourceModel & object

interface Entry {
  model: FragModel
  status: 'loading' | 'ready' | 'error'
  data?: ModelTreeData
  names: Map<number, string>
  asked: Set<string>
}

/** Kept while the dialog is closed, so the ticks survive reopening it */
const entries = new Map<string, Entry>()

const PAGE = 50

type Format = 'csv' | 'json'

interface Scope {
  label: string
  modelIds: string[]
  only?: (storey: StoreyGroup, group: CategoryGroup) => boolean
}

interface Props {
  engineRef: React.MutableRefObject<FragmentsEngine | null>
  projectName: string
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`
const storeyLabel = (s: StoreyGroup) => (s.unassigned ? 'No level' : s.name || 'Unnamed level')
const classLabel = (g: CategoryGroup) => ifcClassLabel(g.category) || 'Other'
const countText = ({ total, hidden }: Tally) => (hidden ? `${(total - hidden).toLocaleString()}/${total.toLocaleString()}` : total.toLocaleString())

function TriCheck({ state, label, onChange }: { state: CheckState; label: string; onChange: (checked: boolean) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = state === 'mixed'
  }, [state])
  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label={label}
      checked={state === 'checked'}
      onChange={e => onChange(e.target.checked)}
    />
  )
}

export function ModelElementsPanel({ engineRef, projectName }: Props) {
  const [, bump] = useReducer((n: number) => n + 1, 0)
  const models = useModelStore(s => s.models)
  const loaded = useModelStore(s => s.modelsLoadedInEngine)
  const modelShown = useModelStore(s => s.modelVisibility)
  const records = useMemo(() => models.filter(m => m.type !== 'glb' && loaded[m.modelId]), [models, loaded])

  const [flipped, setFlipped] = useState<Set<string>>(() => new Set())
  const [pages, setPages] = useState<Map<string, number>>(() => new Map())
  const [query, setQuery] = useState('')
  const [includeHidden, setIncludeHidden] = useState(true)
  const [withProperties, setWithProperties] = useState(false)
  const [busy, setBusy] = useState<{ done: number; total: number; job: string } | null>(null)
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null)
  const [exportOpen, setExportOpen] = useState(false)
  const [rowExport, setRowExport] = useState<string | null>(null)
  const exportRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!exportOpen) return
    const onPointer = (e: MouseEvent) => {
      if (!exportRef.current?.contains(e.target as Node)) setExportOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setExportOpen(false)
    }
    document.addEventListener('mousedown', onPointer)
    window.addEventListener('keydown', onKey, true)
    return () => {
      document.removeEventListener('mousedown', onPointer)
      window.removeEventListener('keydown', onKey, true)
    }
  }, [exportOpen])

  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    const live = new Set<string>()
    for (const rec of records) {
      const model = engine.fragments.models.list.get(rec.modelId) as FragModel | undefined
      if (!model) continue
      live.add(rec.modelId)
      if (entries.get(rec.modelId)?.model === model) continue
      const entry: Entry = { model, status: 'loading', names: new Map(), asked: new Set() }
      entries.set(rec.modelId, entry)
      void (async () => {
        // The worker registers a model a moment after it loads, so an early query can reject
        for (let attempt = 0; attempt < 4; attempt++) {
          try {
            const data = await buildModelTree(model, rec.modelId)
            if (entries.get(rec.modelId) !== entry) return
            entry.data = data
            entry.status = 'ready'
            break
          } catch (err) {
            if (entries.get(rec.modelId) !== entry) return
            if (attempt === 3) {
              console.error('Model tree failed', err)
              entry.status = 'error'
            } else {
              await new Promise(resolve => setTimeout(resolve, 300 * (attempt + 1)))
            }
          }
        }
        bump()
      })()
    }
    for (const id of [...entries.keys()]) if (!live.has(id)) entries.delete(id)
    bump()
  }, [engineRef, records])

  const setGroups = (groups: CategoryGroup[], ticked: boolean) => {
    setCategoriesVisible(groups, ticked)
    bump()
  }

  const q = query.trim().toLowerCase()
  const matches = (...texts: (string | null)[]) => texts.some(t => !!t && t.toLowerCase().includes(q))
  const isOpen = (key: string, byDefault: boolean) => (flipped.has(key) ? !byDefault : byDefault)
  const toggle = (key: string) => setFlipped(prev => {
    const next = new Set(prev)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    return next
  })

  const listed = records.flatMap(rec => {
    const entry = entries.get(rec.modelId)
    const name = modelLabel(rec.originalFileName)
    const storeys = (entry?.data?.storeys ?? []).map(storey => ({
      storey,
      groups: !q || matches(name, storeyLabel(storey))
        ? storey.categories
        : storey.categories.filter(g => matches(classLabel(g), g.category)),
    })).filter(s => s.groups.length)
    if (q && !storeys.length && !matches(name)) return []
    return [{ rec, name, entry, storeys }]
  })

  const listedGroups = listed.flatMap(m => m.storeys.map(s => ({ modelId: m.rec.modelId, groups: s.groups })))
  const listedTicked = checkStateOf(tallyCategories(listedGroups.flatMap(l => l.groups))) === 'checked'
  const setListed = (ticked: boolean) => setGroups(listedGroups.flatMap(l => l.groups), ticked)

  const allGroups = [...entries.values()].flatMap(e => e.data?.storeys.flatMap(s => s.categories) ?? [])
  const overall = tallyCategories(allGroups)
  const loading = records.some(r => (entries.get(r.modelId)?.status ?? 'loading') === 'loading')

  const wanted: { modelId: string; key: string; ids: number[] }[] = []
  for (const m of listed) {
    if (!(q || isOpen(`m:${m.rec.modelId}`, true)) || !m.entry) continue
    for (const { storey, groups } of m.storeys) {
      if (!(q || isOpen(storey.key, false))) continue
      for (const g of groups) {
        if (!isOpen(g.key, false)) continue
        const page = pages.get(g.key) ?? 1
        for (let p = 0; p < page; p++) wanted.push({ modelId: m.rec.modelId, key: `${g.key}:${p}`, ids: g.ids.slice(p * PAGE, (p + 1) * PAGE) })
      }
    }
  }
  const wantedKey = wanted.map(w => w.key).join('|')
  useEffect(() => {
    for (const w of wanted) {
      const entry = entries.get(w.modelId)
      if (!entry || entry.asked.has(w.key) || !w.ids.length) continue
      entry.asked.add(w.key)
      loadElementNames(entry.model, w.ids)
        .then(names => {
          if (entries.get(w.modelId) !== entry) return
          names.forEach((name, id) => entry.names.set(id, name))
          bump()
        })
        .catch(() => entry.asked.delete(w.key))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantedKey])

  const anyLevelOpen = listed.some(m => isOpen(`m:${m.rec.modelId}`, true) && m.storeys.some(s => isOpen(s.storey.key, false)))
  const setAllOpen = (open: boolean) => {
    const next = new Set<string>()
    for (const m of listed) {
      if (!open) next.add(`m:${m.rec.modelId}`)
      else m.storeys.forEach(s => next.add(s.storey.key))
    }
    setFlipped(next)
  }

  const runExport = async (scope: Scope, format: Format, perModel = false) => {
    const sources: ExportSource[] = []
    for (const id of scope.modelIds) {
      const entry = entries.get(id)
      const rec = records.find(r => r.modelId === id)
      if (!entry?.data || !rec) continue
      if (!includeHidden && modelShown[id] === false) continue
      const { model } = entry
      const hiddenInView = includeHidden
        ? undefined
        : (group: CategoryGroup, item: number) => (group.hideIds.get(item) ?? [item]).every(part => isHidden(model, part))
      const items = exportItems(entry.data.storeys, scope.only, hiddenInView)
      if (items.length) sources.push({ modelName: modelLabel(rec.originalFileName), model: entry.model, items })
    }
    if (!sources.length) {
      setMessage({
        tone: 'error',
        text: includeHidden
          ? 'Nothing here is selected.'
          : 'Nothing selected here is shown in the 3D view. Select Include hidden elements to export it.',
      })
      return
    }
    const total = sources.reduce((n, s) => n + s.items.length, 0)
    const meta = (label: string) => ({ project: projectName, scope: label, includesHidden: includeHidden })
    const job = `${scope.label}|${perModel}|${format}`
    setMessage(null)
    setBusy({ done: 0, total, job })
    try {
      if (!perModel) {
        const elements = await readExportElements(sources, { withProperties, onProgress: done => setBusy({ done, total, job }) })
        const file = `${exportFileName(projectName, scope.label)}.${format}`
        downloadFile(exportText(format, elements, meta(scope.label)), file, format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json')
        setMessage({ tone: 'ok', text: `Exported ${plural(elements.length, 'element')} to ${file}.` })
        return
      }
      const zip = new JSZip()
      const used = new Set<string>()
      let offset = 0
      for (const source of sources) {
        const elements = await readExportElements([source], { withProperties, onProgress: done => setBusy({ done: offset + done, total, job }) })
        offset += source.items.length
        const base = exportFileName(source.modelName)
        let name = base
        for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base}-${n}`
        used.add(name.toLowerCase())
        zip.file(`${name}.${format}`, exportText(format, elements, meta(source.modelName)))
      }
      const file = `${exportFileName(projectName, 'each-model', format)}.zip`
      downloadFile(await zip.generateAsync({ type: 'blob' }), file, 'application/zip')
      setMessage({ tone: 'ok', text: `Exported ${plural(total, 'element')} from ${plural(sources.length, 'model')} to ${file}, one ${format.toUpperCase()} per model.` })
    } catch (err) {
      console.error('Model export failed', err)
      setMessage({ tone: 'error', text: 'The export failed while reading the model. Try again, or export a smaller part.' })
    } finally {
      setBusy(null)
    }
  }

  const exportButtons = (scope: Scope, title: string, key: string) => (
    <span className="al-mt-export">
      {rowExport === key
        ? (['csv', 'json'] as Format[]).map(format => (
            <button
              key={format}
              type="button"
              className="al-mt-export-btn"
              disabled={!!busy}
              aria-label={`Export ${title} as ${format.toUpperCase()}`}
              onClick={() => {
                setRowExport(null)
                void runExport(scope, format)
              }}
            >
              {format.toUpperCase()}
            </button>
          ))
        : (
            <button type="button" className="al-mt-export-icon" disabled={!!busy} title={`Export ${title}`}
              aria-label={`Export ${title}`} onClick={() => setRowExport(key)}>
              <i className="bx bx-download" aria-hidden="true" />
            </button>
          )}
    </span>
  )

  const caret = (open: boolean) => <i className={`bx ${open ? 'bx-chevron-down' : 'bx-chevron-right'}`} aria-hidden="true" />
  const icon = (name: string, tone = '') => <i className={`bx ${name} al-mt-icon ${tone}`} aria-hidden="true" />
  const ticked = overall.total - overall.hidden
  const tickedModels = records.filter(r => {
    const t = tallyCategories(entries.get(r.modelId)?.data?.storeys.flatMap(s => s.categories) ?? [])
    return t.total > t.hidden
  }).length
  const percent = busy?.total ? Math.round((busy.done / busy.total) * 100) : 0

  const exportRow = (perModel: boolean, title: string, detail: string) => (
    <div className="al-export-choice">
      <span className="al-export-choice-text">
        <span className="al-export-choice-title">{title}</span>
        <span className="al-sub">{loading ? 'Reading the models…' : detail}</span>
      </span>
      {(['csv', 'json'] as Format[]).map(format => (
        <button
          key={format}
          type="button"
          className="al-mt-btn"
          disabled={!!busy || loading || !tickedModels}
          aria-label={`${title}: export ${format.toUpperCase()}`}
          onClick={() => {
            setExportOpen(false)
            void runExport({ label: 'all-models', modelIds: records.map(r => r.modelId) }, format, perModel)
          }}
        >
          {format.toUpperCase()}
        </button>
      ))}
    </div>
  )

  return (
    <div className="al-mt">
      <div className="al-toolbar">
        <span className="al-mt-search">
          <i className="bx bx-search" aria-hidden="true" />
          <input placeholder="Search models, levels and classes" aria-label="Search models, levels and classes" value={query} onChange={e => setQuery(e.target.value)} />
        </span>
        <button type="button" className="al-mt-link" disabled={!!q} onClick={() => setAllOpen(!anyLevelOpen)}>
          {anyLevelOpen ? 'Collapse all' : 'Expand all'}
        </button>
        <button type="button" className="al-mt-link" disabled={!listedGroups.length} onClick={() => setListed(!listedTicked)}>
          {listedTicked && listedGroups.length ? 'Clear selection' : q ? 'Select listed' : 'Select all'}
        </button>
        <span className="al-toolbar-end">
          <div className="al-menu-wrap" ref={exportRef}>
            <button type="button" className="al-mt-btn al-mt-btn-primary" aria-haspopup="menu" aria-expanded={exportOpen}
              disabled={loading || !records.length} onClick={() => setExportOpen(!exportOpen)}>
              <i className={`bx ${busy ? 'bx-loader-alt bx-spin' : 'bx-download'}`} aria-hidden="true" />
              {busy ? `Exporting ${percent}%` : 'Export'}
              <i className="bx bx-chevron-down" aria-hidden="true" />
            </button>
            {exportOpen && (
              <div className="al-menu al-export-pop" role="menu">
                {exportRow(false, 'All models, one file', `${plural(ticked, 'element')} from ${plural(tickedModels, 'model')}`)}
                {exportRow(true, 'Each model, separate files', `${plural(tickedModels, 'file')} in one .zip`)}
                <hr className="al-menu-sep" />
                <label className="al-mt-option" title="Also export elements the 3D view hides right now: hidden models and layers, levels, or elements hidden in the dashboard tree.">
                  <input type="checkbox" checked={includeHidden} onChange={e => setIncludeHidden(e.target.checked)} />
                  Include hidden elements
                </label>
                <label className="al-mt-option" title="Adds every property set and quantity as extra columns. Slower on large models.">
                  <input type="checkbox" checked={withProperties} onChange={e => setWithProperties(e.target.checked)} />
                  All properties
                </label>
              </div>
            )}
          </div>
        </span>
      </div>
      <p className="al-hint-line">
        Select what to export. The 3D view does not change.{' '}
        {loading ? 'Reading the models…' : `${ticked.toLocaleString()} of ${plural(overall.total, 'element')} selected in ${plural(records.length, 'model')}.`}
      </p>
      {busy && (
        <div className="al-mt-progress" role="progressbar" aria-label="Export progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
          <span style={{ width: `${percent}%` }} />
        </div>
      )}
      {busy && (
        <p className="al-mt-status">
          Reading {busy.done.toLocaleString()} of {plural(busy.total, 'element')}{withProperties ? ' with their properties' : ''}…
        </p>
      )}
      {!busy && message && <p className={message.tone === 'ok' ? 'al-notice' : 'al-error'}>{message.text}</p>}

      <section className="al-mt-card">
        <div className="al-mt-tree" role="tree" aria-label="Model elements">
          {!records.length && <p className="al-sub al-empty">No model is loaded.</p>}
          {records.length > 0 && !listed.length && <p className="al-sub al-empty">Nothing matches.</p>}
          {listed.map(({ rec, name, entry, storeys }) => {
            const modelId = rec.modelId
            const modelKey = `m:${modelId}`
            const modelGroups = entry?.data?.storeys.flatMap(s => s.categories) ?? []
            const modelTally = tallyCategories(modelGroups)
            const modelOpen = !!q || isOpen(modelKey, true)
            return (
              <div key={modelId} className="al-mt-model">
                <div className="al-mt-row al-mt-depth0">
                  <button type="button" className="al-mt-caret" aria-expanded={modelOpen} aria-label={`${modelOpen ? 'Collapse' : 'Expand'} ${name}`} onClick={() => toggle(modelKey)}>
                    {caret(modelOpen)}
                  </button>
                  {entry?.data
                    ? <TriCheck state={checkStateOf(modelTally)} label={`Select ${name}`} onChange={v => setGroups(modelGroups, v)} />
                    : <span className="al-mt-check-space" />}
                  {icon('bxs-cube', 'al-mt-icon-model')}
                  <button type="button" className="al-mt-label al-mt-model-name" title={rec.originalFileName} onClick={() => toggle(modelKey)}>{name}</button>
                  <span className="al-mt-count">
                    {entry?.status === 'ready' ? countText(modelTally) : entry?.status === 'error' ? 'Could not read' : 'Reading…'}
                  </span>
                  {entry?.data && exportButtons({ label: name, modelIds: [modelId] }, name, modelKey)}
                </div>

                {modelOpen && storeys.map(({ storey, groups }) => {
                  const storeyOpen = !!q || isOpen(storey.key, false)
                  const storeyTally = tallyCategories(groups)
                  const level = storeyLabel(storey)
                  return (
                    <div key={storey.key}>
                      <div className="al-mt-row al-mt-depth1">
                        <button type="button" className="al-mt-caret" aria-expanded={storeyOpen} aria-label={`${storeyOpen ? 'Collapse' : 'Expand'} ${level}`} onClick={() => toggle(storey.key)}>
                          {caret(storeyOpen)}
                        </button>
                        <TriCheck state={checkStateOf(storeyTally)} label={`Select ${level}`} onChange={v => setGroups(groups, v)} />
                        {icon('bx-layer')}
                        <button type="button" className="al-mt-label" onClick={() => toggle(storey.key)}>{level}</button>
                        <span className="al-mt-count">{countText(storeyTally)}</span>
                        {exportButtons({ label: `${name}-${level}`, modelIds: [modelId], only: (s, g) => s === storey && groups.includes(g) }, `${name} ${level}`, storey.key)}
                      </div>

                      {storeyOpen && groups.map(group => {
                        const groupOpen = isOpen(group.key, false)
                        const groupTally = tallyCategories([group])
                        const label = classLabel(group)
                        const shown = group.ids.slice(0, (pages.get(group.key) ?? 1) * PAGE)
                        return (
                          <div key={group.key}>
                            <div className="al-mt-row al-mt-depth2">
                              <button type="button" className="al-mt-caret" aria-expanded={groupOpen} aria-label={`${groupOpen ? 'Collapse' : 'Expand'} ${label}`} onClick={() => toggle(group.key)}>
                                {caret(groupOpen)}
                              </button>
                              <TriCheck state={checkStateOf(groupTally)} label={`Select ${label} on ${level}`} onChange={v => setGroups([group], v)} />
                              {icon('bxs-folder', 'al-mt-icon-folder')}
                              <button type="button" className="al-mt-label" title={group.category ?? undefined} onClick={() => toggle(group.key)}>{label}</button>
                              <span className="al-mt-count">{countText(groupTally)}</span>
                              {exportButtons({ label: `${name}-${level}-${label}`, modelIds: [modelId], only: (_, g) => g === group }, `${label} on ${level}`, group.key)}
                            </div>

                            {groupOpen && shown.map(id => (
                              <div key={id} className="al-mt-row al-mt-depth3">
                                <span className="al-mt-caret-space" />
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${entry?.names.get(id) ?? `element ${id}`}`}
                                  checked={!group.hidden.has(id)}
                                  onChange={e => {
                                    setElementVisible(group, id, e.target.checked)
                                    bump()
                                  }}
                                />
                                {icon('bx-cube')}
                                <span className="al-mt-label al-mt-element">{entry?.names.get(id) ?? <span className="al-sub">Element</span>}</span>
                                <span className="al-mt-id">#{id}</span>
                              </div>
                            ))}
                            {groupOpen && group.ids.length > shown.length && (
                              <div className="al-mt-row al-mt-depth3">
                                <button type="button" className="ds-btn ds-btn-secondary al-small"
                                  onClick={() => setPages(prev => new Map(prev).set(group.key, (prev.get(group.key) ?? 1) + 1))}>
                                  Show {Math.min(PAGE, group.ids.length - shown.length)} more of {(group.ids.length - shown.length).toLocaleString()}
                                </button>
                              </div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            )
          })}
      </div>
      </section>
    </div>
  )
}
