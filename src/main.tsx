import { startEngineChoice } from './lib/rendererSwitch'

;(window as unknown as { EKO_RUNTIME?: string }).EKO_RUNTIME = 'studio'

// Pick WebGL or WebGPU before anything heavy loads: a switch is a reload into the other build
if (!startEngineChoice()) void import('./boot')
