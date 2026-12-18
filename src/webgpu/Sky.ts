// WebGPU test build only (vite --mode webgpu): `three/examples/jsm/objects/Sky.js` resolves here.
// three's Sky is a WebGL shader and cannot load against the WebGPU build; SkyMesh is the same sky
// written for WebGPU, with the same settings under the same names. The engine reaches the sky's
// settings through `sky.material.uniforms[name].value`, as with the WebGL Sky, so this class
// hands it SkyMesh's own settings under that shape. The WebGL build never loads this file.
import { SkyMesh } from 'three/examples/jsm/objects/SkyMesh.js'

export class Sky extends SkyMesh {
  constructor() {
    super()
    const uniforms = {
      turbidity: this.turbidity,
      rayleigh: this.rayleigh,
      mieCoefficient: this.mieCoefficient,
      mieDirectionalG: this.mieDirectionalG,
      sunPosition: this.sunPosition,
      up: this.upUniform,
      cloudScale: this.cloudScale,
      cloudSpeed: this.cloudSpeed,
      cloudCoverage: this.cloudCoverage,
      cloudDensity: this.cloudDensity,
      cloudElevation: this.cloudElevation,
      showSunDisc: this.showSunDisc,
    }
    ;(this.material as unknown as { uniforms: typeof uniforms }).uniforms = uniforms
  }
}
