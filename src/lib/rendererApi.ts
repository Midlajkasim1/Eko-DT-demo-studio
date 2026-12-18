/**
 * Which GPU API this build draws with. `vite --mode webgpu` is the WebGPU build; every other
 * build is today's WebGL viewer. Fixed at build time: the two builds load different three.js
 * modules (see vite.config.ts), so one page can never switch between them. Studio picks one at
 * start-up and reloads into it (rendererSwitch.ts, scripts/engineSwitch.ts).
 */
export const WEBGPU = import.meta.env.MODE === 'webgpu'

/** Whether this browser and device can draw with WebGPU at all */
export async function webgpuAvailable(): Promise<boolean> {
  const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu
  if (!gpu) return false
  try {
    return (await gpu.requestAdapter()) !== null
  } catch {
    return false
  }
}
