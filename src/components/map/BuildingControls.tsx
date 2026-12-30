import { useRef } from 'react'
import { CutOutReviewPanel } from '@/components/upload/CutOutReview'
import type { BuildingImport } from '@/hooks/useBuildingImport'
import type { MapFacade } from '@/types'

const DEG = 180 / Math.PI
const round3 = (n: number) => Math.round(n * 1000) / 1000

function ShellNumber({
  id, axis, label, unit, value, step, onChange,
}: {
  id: string
  axis?: 'x' | 'y' | 'z'
  label: string
  unit?: string
  value: number
  step: number
  onChange: (n: number) => void
}) {
  return (
    <div className="map-field">
      <label className="map-label" htmlFor={id}>
        {axis && <span className={`map-axis map-axis--${axis}`}>{axis} </span>}
        {label}
        {unit && <span className="map-unit"> {unit}</span>}
      </label>
      <input
        id={id}
        className="map-input map-input-mono"
        type="number"
        step={step}
        value={value}
        onChange={event => {
          const n = Number(event.target.value)
          if (Number.isFinite(n)) onChange(n)
        }}
      />
    </div>
  )
}

function ShellTransform({ facade, onChange }: { facade: MapFacade; onChange: (facade: MapFacade) => void }) {
  const offset = facade.offset ?? [0, 0, 0]
  const rotation = facade.rotation ?? [0, 0, 0]
  const scale = facade.scale?.[0] || 1
  const setOffset = (index: 0 | 1 | 2, n: number) => {
    const next: [number, number, number] = [...offset]
    next[index] = n
    onChange({ ...facade, offset: next })
  }
  return (
    <>
      <div className="map-row">
        <ShellNumber id="map-shell-east" axis="x" label="East" unit="m" value={round3(offset[0])} step={1} onChange={n => setOffset(0, n)} />
        <ShellNumber id="map-shell-south" axis="y" label="South" unit="m" value={round3(offset[2])} step={1} onChange={n => setOffset(2, n)} />
        <ShellNumber id="map-shell-height" axis="z" label="Height" unit="m" value={round3(offset[1])} step={0.5} onChange={n => setOffset(1, n)} />
      </div>
      <div className="map-row">
        <ShellNumber
          id="map-shell-heading"
          label="Heading"
          unit="°"
          value={round3(rotation[1] * DEG)}
          step={1}
          onChange={n => onChange({ ...facade, rotation: [rotation[0], n / DEG, rotation[2]] })}
        />
        <ShellNumber
          id="map-shell-scale"
          label="Scale"
          value={round3(scale)}
          step={0.05}
          onChange={n => { if (n > 0) onChange({ ...facade, scale: [n, n, n] }) }}
        />
      </div>
    </>
  )
}

interface BuildingControlsProps {
  importer: BuildingImport
  building: MapFacade | undefined
  onSave: (glb: ArrayBuffer) => Promise<void> | void
  onChange: (building: MapFacade) => void
  onRemove: () => void
}

/** Adds a building from a GLB or IFC file, then moves, turns and scales it */
export function BuildingControls({ importer, building, onSave, onChange, onRemove }: BuildingControlsProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={fileRef}
        type="file"
        accept=".glb,.ifc"
        hidden
        onChange={event => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) void importer.start(file, onSave)
        }}
      />
      <button className="map-ghost-btn" type="button" disabled={importer.busy} onClick={() => fileRef.current?.click()}>
        {importer.label ?? (building ? 'Replace building (GLB or IFC)' : 'Import building (GLB or IFC)')}
      </button>
      {importer.busy && !importer.review && (
        <button className="map-ghost-btn" type="button" onClick={importer.cancel}>Cancel import</button>
      )}
      {importer.review && (
        <CutOutReviewPanel
          report={importer.review.report}
          fileName={importer.review.fileName}
          action="place the building"
          jobName="import"
          primaryClass="map-ghost-btn"
          secondaryClass="map-ghost-btn"
          onDecide={importer.decide}
          onCancel={() => importer.decide(null)}
        />
      )}
      {importer.error && <p className="map-hint" role="alert">{importer.error}</p>}
      {importer.note && <p className="map-hint" role="status">{importer.note}</p>}
      {building && !importer.busy && (
        <>
          <p className="map-hint" title="Hold Shift to move in whole metres or turn in 15° steps. Esc cancels.">Drag the building, its arrows or the ring.</p>
          <ShellTransform facade={building} onChange={onChange} />
          <button className="map-ghost-btn" type="button" onClick={() => { importer.clear(); onRemove() }}>Remove building</button>
        </>
      )}
    </>
  )
}
