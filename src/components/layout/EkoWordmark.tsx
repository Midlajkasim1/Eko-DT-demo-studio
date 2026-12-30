import { useId } from 'react'
import type { MapTheme } from '@/types'

const GRADIENT: Record<MapTheme, [string, string, string]> = {
  light: ['#1E3A9E', '#2E7D6B', '#5AA51F'],
  dark: ['#4C7DFF', '#3E9C8F', '#7BC94A'],
}

export function EkoWordmark({ theme = 'light', className }: { theme?: MapTheme; className?: string }) {
  const id = useId()
  const [from, middle, to] = GRADIENT[theme]
  return (
    <svg className={className} viewBox="4 6 196 92" role="img" aria-label="EKO">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor={from}/>
          <stop offset="50%" stopColor={middle}/>
          <stop offset="100%" stopColor={to}/>
        </linearGradient>
      </defs>
      <text
        x="8" y="92" textLength="186" lengthAdjust="spacingAndGlyphs"
        fontFamily="Futura, 'Century Gothic', 'Avenir Next', 'Nunito Sans', system-ui, sans-serif"
        fontSize="110" fontWeight="500" fill={`url(#${id})`}
      >eko</text>
    </svg>
  )
}
