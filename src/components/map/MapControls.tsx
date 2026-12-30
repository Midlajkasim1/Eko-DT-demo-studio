import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react'
import type { MapEngine } from '@/lib/mapEngine'
import type { MapMode, MapTheme } from '@/types'

interface MapControlsProps {
  engine: MapEngine | null
  /** null when the map has no 3D city to switch to */
  mode: MapMode | null
  onModeChange: (mode: MapMode) => void
  theme: MapTheme
  onThemeChange: (theme: MapTheme) => void
  /** The theme also colours what surrounds the map, so it is offered on the 2D map too */
  themeIn2d?: boolean
}

export function MapHomeButton({ engine }: { engine: MapEngine | null }) {
  return (
    <button className="map-btn" title="Back to overview" onClick={() => engine?.flyToOverview()}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" width="17" height="17">
        <path d="M3 11l9-7 9 7" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M5 10v9h14v-9" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )
}

export function MapControls({ engine, mode, onModeChange, theme, onThemeChange, themeIn2d }: MapControlsProps) {
  const needleRef = useRef<SVGSVGElement>(null)
  const city = useSyncExternalStore(
    useCallback((notify: () => void) => engine?.subscribe(notify) ?? (() => {}), [engine]),
    useCallback(() => engine?.getState().city ?? 'off', [engine])
  )

  // Written straight to a custom property so rotating the needle costs no React render
  useEffect(() => {
    if (!engine) return
    const apply = (bearing: number) => needleRef.current?.style.setProperty('--bearing', `${-bearing}deg`)
    apply(engine.getState().bearing)
    return engine.subscribe(s => apply(s.bearing))
  }, [engine])

  return (
    <div className="map-controls">
      {mode && (
        <div className="map-mode" role="group" aria-label="Map view">
          {(['2d', '3d'] as const).map(option => (
            <button
              key={option}
              type="button"
              className={`map-btn map-mode-btn ${mode === option ? 'active' : ''}`}
              aria-pressed={mode === option}
              title={option === '3d'
                ? city === 'error' ? '3D city could not be loaded' : '3D city'
                : 'Map renders'}
              onClick={() => onModeChange(option)}
            >
              {option === '3d' && mode === '3d' && city === 'loading'
                ? <span className="map-mode-spinner" aria-label="Loading 3D city" />
                : option.toUpperCase()}
            </button>
          ))}
        </div>
      )}
      {(mode === '3d' || themeIn2d) && (
        <div className="map-mode" role="group" aria-label={themeIn2d ? 'Map theme' : '3D map theme'}>
          {(['light', 'dark'] as const).map(option => (
            <button
              key={option}
              type="button"
              className={`map-btn map-mode-btn ${theme === option ? 'active' : ''}`}
              aria-pressed={theme === option}
              title={`${option === 'light' ? 'Light' : 'Dark'} map theme`}
              onClick={() => onThemeChange(option)}
            >
              {option === 'light' ? 'Light' : 'Dark'}
            </button>
          ))}
        </div>
      )}
      <button className="map-btn" title="Zoom in" onClick={() => engine?.zoomBy(1)}>
        <svg viewBox="0 0 20 20" fill="currentColor" width="16" height="16">
          <path d="M10 5a1 1 0 011 1v3h3a1 1 0 110 2h-3v3a1 1 0 11-2 0v-3H6a1 1 0 110-2h3V6a1 1 0 011-1z" />
        </svg>
      </button>
      <button className="map-btn" title="Zoom out" onClick={() => engine?.zoomBy(-1)}>
        <svg viewBox="0 0 20 20" fill="currentColor" width="16" height="16">
          <path d="M6 9h8a1 1 0 110 2H6a1 1 0 110-2z" />
        </svg>
      </button>
      <button className="map-btn" title="Reset bearing" onClick={() => engine?.resetBearing()}>
        <svg ref={needleRef} className="map-compass-needle" viewBox="0 0 24 24" width="17" height="17" fill="none">
          <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.5" opacity="0.4" />
          <path d="M12 5.5 14.6 13 12 11.4 9.4 13Z" fill="#ff5a4a" />
          <path d="M12 18.5 9.4 11 12 12.6 14.6 11Z" fill="currentColor" />
        </svg>
      </button>
      <MapHomeButton engine={engine} />
    </div>
  )
}
