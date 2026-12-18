import * as THREE from 'three'

/**
 * WebGPU versions of the dashboard's two GLSL ShaderMaterials (WebGPU cannot run GLSL), built as
 * node materials. Only called in the WebGPU test build, where `three` resolves to three/webgpu and
 * so carries MeshBasicNodeMaterial and TSL; the WebGL build never reaches these.
 */
const webgpu = () => THREE as any

/** The heat map's room solid: each vertex's RGBA as is. The GLSL wrote the colour out with no colour
 *  conversion, and WebGPU converts its output to sRGB, so the colour is taken back first to match.
 *  WebGPU also mixes a see-through colour with what is behind it in linear light (WebGL mixes the
 *  sRGB values), which lifts the dark channels and makes the rooms look paler. A higher opacity,
 *  1 - (1 - a)^1.6 (0.55 becomes about 0.72), brings the look back close to WebGL's. */
export function heatRoomNodeMaterial(): THREE.Material {
  const { MeshBasicNodeMaterial, TSL } = webgpu()
  const { attribute, sRGBTransferEOTF } = TSL
  const color = attribute('color', 'vec4')
  const mat = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    toneMapped: false,
  })
  mat.colorNode = sRGBTransferEOTF(color.rgb)
  mat.opacityNode = color.a.oneMinus().pow(1.6).oneMinus()
  return mat
}

/**
 * The ghost fill: flat-shaded towards the camera from screen derivatives, so the shape reads the
 * same whatever lights the style has. Keeps the GLSL version's `uniforms.uColor` / `uOpacity`
 * handles, so the code that recolours it is unchanged. Node uniforms are shared by `clone()`, so
 * every copy (trace, alarm) must come from here instead.
 */
export function ghostFillNodeMaterial(): THREE.ShaderMaterial {
  const { MeshBasicNodeMaterial, TSL } = webgpu()
  const { uniform, positionView, dFdx, dFdy, cross, normalize, dot, abs } = TSL
  const uColor = uniform(new THREE.Color())
  const uOpacity = uniform(0.6)
  const view = positionView.negate()
  const normal = normalize(cross(dFdx(view), dFdy(view)))
  const facing = abs(dot(normal, normalize(view)))
  const mat = new MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  })
  mat.colorNode = uColor.mul(facing.mul(0.45).add(0.55))
  mat.opacityNode = uOpacity
  mat.uniforms = { uColor, uOpacity }
  return mat as THREE.ShaderMaterial
}
