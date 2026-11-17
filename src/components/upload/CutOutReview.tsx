import { useMemo, useState } from 'react'
import { useConversionStore } from '@/store/useConversionStore'

interface HostGroup {
  hostId: number
  label: string
  relationIds: number[]
  faces: number
}

const count = (n: number) => n.toLocaleString('en-US')
const plural = (n: number, word: string) => `${count(n)} ${word}${n === 1 ? '' : 's'}`

export function CutOutReview() {
  const fileName = useConversionStore(s => s.fileName)
  const report = useConversionStore(s => s.review)
  const decide = useConversionStore(s => s.decide)
  const cancel = useConversionStore(s => s.cancel)
  const [kept, setKept] = useState<Set<number>>(new Set())

  const hosts = useMemo<HostGroup[]>(() => {
    const byHost = new Map<number, HostGroup>()
    for (const cut of report?.heavyCutOuts ?? []) {
      let group = byHost.get(cut.hostId)
      if (!group) {
        group = { hostId: cut.hostId, label: cut.hostName || `${cut.hostClass || 'Element'} #${cut.hostId}`, relationIds: [], faces: 0 }
        byHost.set(cut.hostId, group)
      }
      group.relationIds.push(cut.relationId)
      group.faces += cut.faces
    }
    return [...byHost.values()].sort((a, b) => b.faces - a.faces)
  }, [report])

  if (!report) return null

  const totalFaces = report.heavyCutOuts.reduce((sum, c) => sum + c.faces, 0)
  const selected = hosts.filter(h => !kept.has(h.hostId)).flatMap(h => h.relationIds)
  const allSelected = kept.size === 0

  const toggle = (hostId: number) => setKept(prev => {
    const next = new Set(prev)
    if (next.has(hostId)) next.delete(hostId)
    else next.add(hostId)
    return next
  })

  return (
    <div className="conversion-section cutout-review">
      <div>
        <p className="conversion-title">Detailed cut-outs found</p>
        <p className="conversion-file" title={fileName}>{fileName}</p>
      </div>

      <p className="cutout-review-text">
        {plural(report.heavyCutOuts.length, 'opening')} in {plural(hosts.length, 'element')} use very detailed shapes
        ({count(totalFaces)} faces). Cutting them out can keep the conversion running for a very long time.
        A removed cut-out leaves its wall solid; every element and its data are kept.
      </p>

      <label className="cutout-review-row cutout-review-all">
        <input
          type="checkbox"
          checked={allSelected}
          onChange={() => setKept(allSelected ? new Set(hosts.map(h => h.hostId)) : new Set())}
        />
        <span>Remove all</span>
      </label>
      <div className="cutout-review-list">
        {hosts.map(h => (
          <label key={h.hostId} className="cutout-review-row" title={h.label}>
            <input type="checkbox" checked={!kept.has(h.hostId)} onChange={() => toggle(h.hostId)} />
            <span className="cutout-review-name">{h.label}</span>
            <span className="cutout-review-meta">{plural(h.relationIds.length, 'cut-out')} · {count(h.faces)} faces</span>
          </label>
        ))}
      </div>

      {report.heavyElements.length > 0 && (
        <div className="conversion-note">
          Kept as they are: {plural(report.heavyElements.length, 'detailed element')}, such as{' '}
          {report.heavyElements.slice(0, 2).map(e => `${e.name || e.ifcClass} (${count(e.faces)} faces)`).join(', ')}.
        </div>
      )}

      <button className="download-btn" disabled={selected.length === 0} onClick={() => decide(selected)}>
        Remove {plural(selected.length, 'cut-out')} and convert
      </button>
      <button className="load-another-btn" onClick={() => decide([])}>Keep all and convert</button>
      <button className="load-another-btn" onClick={cancel}>Cancel</button>
    </div>
  )
}
