import { useEffect, useState } from 'react'
import { BuildingControls } from '@/components/map/BuildingControls'
import { useBuildingImport } from '@/hooks/useBuildingImport'
import { buildingsOnOwnMap } from '@/lib/facadePins'
import { readProjectJson } from '@/lib/projectFile'
import type { RecentProject } from '@/store/useProjectStore'
import type { LngLat, MapFacade, MapLook, ProjectMeta } from '@/types'

interface ProjectBuildingProps {
  project: RecentProject
  position: LngLat
  building: MapFacade | undefined
  mode: MapLook['mode']
  onShow3d: () => void
  onSave: (building: ArrayBuffer | MapFacade | null) => Promise<void>
  /** A number was edited; many can follow each other */
  onAdjust: (building: MapFacade) => void
  onDone: () => void
}

/** One project's building on the projects map: import it, take it from the project's own map, or line it up */
export function ProjectBuilding({ project, position, building, mode, onShow3d, onSave, onAdjust, onDone }: ProjectBuildingProps) {
  const importer = useBuildingImport()
  const [own, setOwn] = useState<ProjectMeta['mapConfig']>()
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    let mounted = true
    void readProjectJson<ProjectMeta>(project.handle).then(read => { if (mounted && 'meta' in read) setOwn(read.meta.mapConfig) })
    return () => { mounted = false }
  }, [project.handle])

  const save = (next: MapFacade | null) => {
    setProblem(null)
    onSave(next).catch(err => setProblem(`The building was not saved. ${err instanceof Error ? err.message : String(err)}`))
  }

  return (
    <div className="projects-building">
      {mode === '2d' && (
        <>
          <p className="map-hint">Buildings show in 3D only.</p>
          <button type="button" className="map-ghost-btn" onClick={onShow3d}>Switch to 3D</button>
        </>
      )}
      <BuildingControls
        importer={importer}
        building={building}
        onSave={onSave}
        onChange={onAdjust}
        onRemove={() => save(null)}
      />
      {!building && !importer.busy && buildingsOnOwnMap(own, position).map((found, i) => (
        <button key={i} type="button" className="map-ghost-btn" onClick={() => save(found.building)}>
          Use “{found.name}” from its own map
        </button>
      ))}
      {problem && <p className="map-hint" role="alert">{problem}</p>}
      {building && !importer.busy && <button type="button" className="map-cta" onClick={onDone}>Done</button>}
    </div>
  )
}
