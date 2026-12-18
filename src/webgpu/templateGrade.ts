import * as THREE from 'three'
import type { TemplateFrame } from '@/constants/viewTemplates'

/**
 * The view style's colour grade (saturation, contrast, warmth, vignette, tone steps) for the WebGPU
 * build: the same maths as TemplateGradeShader, written as a node material, since WebGPU cannot run
 * GLSL. Only called in the WebGPU build, where `three` resolves to three/webgpu.
 *
 * The scene is drawn into a frame of its own (linear, half float, no tone mapping), then graded onto
 * the screen. That last draw goes through the renderer's own output frame, which tone-maps and turns
 * it into sRGB, so the grade lands before tone mapping, as it does after the WebGL chain's grade pass.
 * It also leaves the graded picture in that output frame, which is what the dashboard overlay (heat
 * map, ghost) draws over next without clearing: the overlay stays ungraded, as in WebGL.
 */
type Grade = NonNullable<TemplateFrame['grade']>

export interface WebgpuTemplateGrade {
  /** Draws the scene graded. `samples` is the multisampling of the scene frame (0 for a large federation);
   *  `scale` below 1 draws the scene with fewer pixels (while the view moves), stretched to the screen. */
  render(scene: THREE.Object3D, camera: THREE.Camera, grade: Grade, samples: number, scale?: number): void
  dispose(): void
}

const webgpu = () => THREE as any

export function createWebgpuTemplateGrade(renderer: any): WebgpuTemplateGrade {
  const { RenderTarget, QuadMesh, NodeMaterial, TSL } = webgpu()
  const { texture, uniform, screenUV, vec3, vec4, float, dot, mix, pow, max, clamp, floor, length, smoothstep, select } = TSL

  let target: any = null
  const size = new THREE.Vector2()
  const frameFor = (samples: number, scale: number) => {
    renderer.getDrawingBufferSize(size)
    const w = Math.max(1, Math.floor(size.x * scale))
    const h = Math.max(1, Math.floor(size.y * scale))
    if (target && target.samples !== samples) {
      target.dispose()
      target = null
    }
    if (!target) {
      target = new RenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthBuffer: true, generateMipmaps: false })
      sceneTexture.value = target.texture
    } else if (target.width !== w || target.height !== h) {
      target.setSize(w, h)
    }
    return target
  }

  const saturation = uniform(1)
  const contrast = uniform(1)
  const warmth = uniform(0)
  const vignette = uniform(0)
  const levels = uniform(0)
  const sceneTexture = texture(new THREE.Texture(), screenUV)

  // TemplateGradeShader, line for line: grade in display space, then back to linear
  const texel = sceneTexture
  let color = pow(max(texel.rgb, 0), vec3(1 / 2.2))
  const luma = dot(color, vec3(0.2126, 0.7152, 0.0722))
  color = mix(vec3(luma), color, saturation)
  color = color.sub(0.5).mul(contrast).add(0.5)
  color = color.mul(vec3(warmth.add(1), warmth.mul(0.2).add(1), float(1).sub(warmth)))
  const stepped = floor(clamp(color, 0, 1).mul(levels).add(0.5)).div(levels)
  color = select(levels.greaterThan(0.5), stepped, color)
  const radius = length(screenUV.sub(0.5)).mul(1.414)
  color = color.mul(float(1).sub(vignette.mul(smoothstep(0.35, 1, radius))))

  const material = new NodeMaterial()
  material.name = 'TemplateGrade'
  material.depthTest = false
  material.depthWrite = false
  material.fragmentNode = vec4(pow(clamp(color, 0, 1), vec3(2.2)), texel.a)
  const quad = new QuadMesh(material)
  quad.name = 'Template grade'

  return {
    render(scene, camera, grade, samples, scale = 1) {
      saturation.value = grade.saturation
      contrast.value = grade.contrast
      warmth.value = grade.warmth
      vignette.value = grade.vignette
      levels.value = grade.levels
      const frame = frameFor(samples, Math.min(1, Math.max(0.25, scale)))
      const before = renderer.getRenderTarget()
      renderer.setRenderTarget(frame)
      renderer.render(scene, camera)
      renderer.setRenderTarget(before)
      quad.render(renderer)
    },
    dispose() {
      target?.dispose()
      target = null
      material.dispose()
    },
  }
}
