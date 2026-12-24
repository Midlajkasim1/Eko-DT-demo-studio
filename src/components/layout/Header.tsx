import { useProjectStore } from '@/store/useProjectStore'
import { useAppStore } from '@/store/useAppStore'
import { useModelStore } from '@/store/useModelStore'
import { useMapStore } from '@/store/useMapStore'
import { hasMap } from '@/lib/mapConfig'

export function Header() {
  const currentProject = useProjectStore(s => s.currentProject)
  const isDirty = useProjectStore(s => s.isDirty)
  const closeProject = useProjectStore(s => s.closeProject)
  const saveProject = useProjectStore(s => s.saveProject)
  const setStep = useAppStore(s => s.setStep)
  const step = useAppStore(s => s.step)
  const clearModels = useModelStore(s => s.clearModels)

  const handleBack = () => {
    useAppStore.getState().setMaterialPickerActive(false)
    useAppStore.getState().setSelectedMaterialElement(null)
    useAppStore.getState().setIsFullscreen(false)
    useAppStore.getState().setIsToolbarVisible(true)

    // Only bounce to the map if this 3D session came from a pin. Otherwise Back
    // would trap an editing session on the map every time.
    const returnToMap = (window as never as { __returnToMap?: () => void }).__returnToMap
    const fromMap = !!useMapStore.getState().activeLocationId
    if (step === 'viewing' && hasMap(currentProject) && fromMap && returnToMap) {
      returnToMap()
      return
    }

    clearModels()
    useModelStore.getState().setActiveModelId(null)
    useMapStore.getState().reset()
    closeProject()
    setStep('projects')
  }

  const handleSave = async () => {
    await saveProject()
  }

  return (
    <header className="header">
      <div className="header-brand">
        {currentProject ? (
          <button className="header-back-btn" onClick={handleBack} title="Back to projects">
            <svg viewBox="0 0 20 20" fill="currentColor" width="16" height="16">
              <path fillRule="evenodd" d="M9.707 16.707a1 1 0 01-1.414 0l-6-6a1 1 0 010-1.414l6-6a1 1 0 011.414 1.414L5.414 9H17a1 1 0 110 2H5.414l4.293 4.293a1 1 0 010 1.414z" clipRule="evenodd"/>
            </svg>
          </button>
        ) : (
          <svg className="header-logo header-logo-wordmark" viewBox="4 6 196 92" role="img" aria-label="EKO">
            <defs>
              <linearGradient id="header-eko-gradient" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#1E3A9E"/>
                <stop offset="50%" stopColor="#2E7D6B"/>
                <stop offset="100%" stopColor="#5AA51F"/>
              </linearGradient>
            </defs>
            <text
              x="8" y="92" textLength="186" lengthAdjust="spacingAndGlyphs"
              fontFamily="Futura, 'Century Gothic', 'Avenir Next', 'Nunito Sans', system-ui, sans-serif"
              fontSize="110" fontWeight="500" fill="url(#header-eko-gradient)"
            >eko</text>
          </svg>
        )}
        <div>
          {currentProject ? (
            <>
              <h1 className="header-title">
                {currentProject.name}
                {isDirty && <span className="header-unsaved-dot" title="Unsaved changes" />}
              </h1>
              <p className="header-subtitle">Project</p>
            </>
          ) : (
            <>
              <h1 className="header-title">EKO Studio</h1>
              <p className="header-subtitle">Digital Twin</p>
            </>
          )}
        </div>
      </div>
      <div className="header-actions">
        {currentProject && (
          <button
            className={`header-save-btn ${isDirty ? 'unsaved' : ''}`}
            onClick={handleSave}
            title={isDirty ? 'Save project' : 'Project saved'}
          >
            <svg viewBox="0 0 20 20" fill="currentColor" width="14" height="14">
              <path d="M5 3a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2V7.414a2 2 0 00-.586-1.414l-2.414-2.414A2 2 0 0012.586 3H5zm1 6a1 1 0 011-1h6a1 1 0 110 2H7a1 1 0 01-1-1zm1 4a1 1 0 100 2h6a1 1 0 100-2H7z"/>
            </svg>
            {isDirty ? 'Save' : 'Saved'}
          </button>
        )}
      </div>
    </header>
  )
}
