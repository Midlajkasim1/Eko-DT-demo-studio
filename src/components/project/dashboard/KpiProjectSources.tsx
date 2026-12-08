import type { ProjectApiSettings } from '@/types'
import type { KpiDataSource } from '@/lib/dashboard/kpiDataSources'
import { catalogFor, GROUP_MARSA, pointRefOf, pointTitle, pointViews } from '@/lib/finMappingCatalog'
import type { FinResource } from '@/lib/finProjects'
import { DEFAULT_CURRENCY } from '@/lib/finSettings'

export function KpiProjectSources({ source, settings, points, onFinConfig }: {
  source: KpiDataSource
  settings: ProjectApiSettings
  points?: FinResource[]
  onFinConfig: () => void
}) {
  const sections = source.projectSources ?? []
  if (!sections.length) return null

  const views = new Map(pointViews(points).map(point => [point.ref, point]))
  const reading = (value?: string) => {
    const ref = value ? pointRefOf(value) : null
    const point = ref ? views.get(ref) : undefined
    return point ? pointTitle(point) : ref ?? value
  }
  const standardHistory = catalogFor('history').filter(entry => entry.group === GROUP_MARSA)
  const mappedStandardBoards = catalogFor('live').filter(entry => entry.group === GROUP_MARSA).flatMap(entry => {
    const live = settings.finLivePoints?.[entry.key]
    const historyKey = standardHistory.find(history => history.label === entry.label)?.key
    const history = historyKey ? settings.finEndpoints?.[historyKey] : undefined
    return live || history ? [{ name: entry.label, live, history, baseline: undefined }] : []
  })
  const boards = settings.finPowerBoards?.length ? settings.finPowerBoards.map(board => {
    const live = board.point || (board.liveKey ? settings.finLivePoints?.[board.liveKey] : undefined)
    const history = board.history || (board.historyKey ? settings.finEndpoints?.[board.historyKey] : undefined)
    return { name: board.name, live, history, baseline: board.baseline || (board.baselineKey ? settings.finLivePoints?.[board.baselineKey] : undefined) }
  }) : mappedStandardBoards
  const meters = settings.finMeters?.map(meter => ({
    name: meter.name || meter.equip, live: meter.point, history: meter.history || meter.point, baseline: meter.baseline,
  })) ?? []
  const lists = [
    { id: 'boards' as const, label: 'Power boards', items: boards, empty: 'No custom power boards saved. The dashboard can use mapped standard boards.' },
    { id: 'meters' as const, label: 'Meters', items: meters, empty: 'No custom meters saved. The dashboard can use meters discovered in FIN.' },
  ]

  return (
    <div className="ds-kpi-project-sources">
      {lists.filter(list => sections.includes(list.id)).map(list => (
        <section key={list.id}>
          <h4>{list.label}</h4>
          {list.items.length ? (
            <ul>{list.items.map((item, index) => {
              const sources = [
                item.live && `Reading · ${reading(item.live)}`,
                item.history && `History · ${reading(item.history)}`,
                item.baseline && `Baseline · ${reading(item.baseline)}`,
              ].filter(Boolean)
              return <li key={index}><b>{item.name}</b>{sources.length ? ` — ${sources.join(' · ')}` : ''}</li>
            })}</ul>
          ) : <p className="ds-hint">{list.empty}</p>}
        </section>
      ))}
      {sections.includes('equipment') && <p className="ds-hint">Equipment and alarm feed from {settings.finProjectName || 'the FIN project selected in FIN Config'}.</p>}
      {sections.includes('workOrders') && <p className="ds-hint">Work-order query {settings.finWorkorderExpr?.trim() ? 'configured in FIN Config.' : 'is empty in this project’s FIN Config.'}</p>}
      {sections.includes('basis') && (
        <section>
          <h4>Reporting basis</h4>
          <p className="ds-hint">Electricity tariff · {settings.energyTariff == null ? 'Unset' : `${settings.energyTariff} ${settings.currency || DEFAULT_CURRENCY}/kWh`}</p>
          <p className="ds-hint">CO₂ factor · {settings.co2Factor == null ? 'Unset' : `${settings.co2Factor} kg/kWh`}</p>
        </section>
      )}
      {(sections.includes('equipment') || sections.includes('basis') || sections.includes('workOrders')) &&
        <button className="ds-btn ds-btn-secondary" type="button" onClick={onFinConfig}>Open FIN Config</button>}
    </div>
  )
}
