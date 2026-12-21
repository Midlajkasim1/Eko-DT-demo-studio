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
 *
 * Soft contact shading (ambient occlusion, AO) is put on before the grade, as WebGL's GTAOPass does: the
 * scene's depth is drawn once more (meshes only, no multisampling, which the AO cannot read), three's
 * GTAO node works out the shading from it with the WebGL pass's settings, its denoise node smooths it,
 * and the colour is multiplied by mix(1, ao, intensity). Like WebGL, the caller leaves AO off while the
 * view moves.
 */
type Grade = NonNullable<TemplateFrame['grade']>
type Ao = NonNullable<TemplateFrame['ao']>

export interface WebgpuTemplateGrade {
  /** Draws the scene graded. `samples` is the multisampling of the scene frame (0 for a large federation);
   *  `scale` below 1 draws the scene with fewer pixels (while the view moves), stretched to the screen;
   *  `ao` adds the soft contact shading (`half`: at half resolution, for a large federation). */
  render(scene: THREE.Object3D, camera: THREE.Camera, grade: Grade, samples: number, scale?: number, ao?: (Ao & { half: boolean }) | null): void
  dispose(): void
}

/** three's GTAO and denoise nodes. Loaded apart, so only the WebGPU build fetches them. */
export interface WebgpuAoNodes {
  ao: (depth: unknown, normal: unknown, camera: THREE.Camera) => any
  denoise: (node: unknown, depth: unknown, normal: unknown, camera: THREE.Camera) => any
}

export async function loadWebgpuAoNodes(): Promise<WebgpuAoNodes> {
  const [{ ao }, { denoise }] = await Promise.all([
    import('three/examples/jsm/tsl/display/GTAONode.js'),
    import('three/examples/jsm/tsl/display/DenoiseNode.js'),
  ])
  return { ao: ao as WebgpuAoNodes['ao'], denoise: denoise as WebgpuAoNodes['denoise'] }
}

const webgpu = () => THREE as any

export function createWebgpuTemplateGrade(renderer: any, aoNodes: WebgpuAoNodes | null): WebgpuTemplateGrade {
  const { RenderTarget, QuadMesh, NodeMaterial, MeshBasicNodeMaterial, DepthTexture, TSL } = webgpu()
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
  const texel = sceneTexture

  /** TemplateGradeShader, line for line: grade in display space, then back to linear */
  const graded = (linear: any) => {
    let color = pow(max(linear, 0), vec3(1 / 2.2))
    const luma = dot(color, vec3(0.2126, 0.7152, 0.0722))
    color = mix(vec3(luma), color, saturation)
    color = color.sub(0.5).mul(contrast).add(0.5)
    color = color.mul(vec3(warmth.add(1), warmth.mul(0.2).add(1), float(1).sub(warmth)))
    const stepped = floor(clamp(color, 0, 1).mul(levels).add(0.5)).div(levels)
    color = select(levels.greaterThan(0.5), stepped, color)
    const radius = length(screenUV.sub(0.5)).mul(1.414)
    color = color.mul(float(1).sub(vignette.mul(smoothstep(0.35, 1, radius))))
    return vec4(pow(clamp(color, 0, 1), vec3(2.2)), texel.a)
  }
  const quadMaterial = (name: string, fragment: any) => {
    const material = new NodeMaterial()
    material.name = name
    material.depthTest = false
    material.depthWrite = false
    material.fragmentNode = fragment
    return material
  }

  const plain = quadMaterial('TemplateGrade', graded(texel.rgb))
  const quad = new QuadMesh(plain)
  quad.name = 'Template grade'

  // ── Soft contact shading ─────────────────────────────────────────────────
  const aoIntensity = uniform(1)
  const depthOnly = new MeshBasicNodeMaterial({ colorWrite: false })
  depthOnly.name = 'TemplateAoDepth'
  let depthTarget: any = null
  const depthFor = (half: boolean) => {
    renderer.getDrawingBufferSize(size)
    const w = Math.max(1, Math.round(size.x * (half ? 0.5 : 1)))
    const h = Math.max(1, Math.round(size.y * (half ? 0.5 : 1)))
    if (!depthTarget) {
      depthTarget = new RenderTarget(w, h, { samples: 0, depthBuffer: true, generateMipmaps: false })
      depthTarget.depthTexture = new DepthTexture(w, h)
    } else if (depthTarget.width !== w || depthTarget.height !== h) {
      depthTarget.setSize(w, h)
    }
    return depthTarget
  }
  // The AO nodes hold the camera they were made with: a new camera object (projection switch) makes new ones
  let aoFor: { camera: THREE.Camera; gtao: any; smooth: any; material: any } | null = null
  const aoMaterialFor = (camera: THREE.Camera, depth: any) => {
    if (aoFor?.camera === camera) return aoFor
    disposeAo()
    const depthNode = texture(depth.depthTexture)
    const gtao = aoNodes!.ao(depthNode, null, camera)
    // GTAOPass's settings in WebGL (fragmentsEngine sets radius, distanceExponent 1.5, thickness 1)
    gtao.distanceExponent.value = 1.5
    gtao.thickness.value = 1
    gtao.distanceFallOff.value = 1
    gtao.scale.value = 1
    gtao.samples.value = 16
    const smooth = aoNodes!.denoise(gtao.getTextureNode(), depthNode, null, camera)
    // GTAOPass's Poisson denoise settings
    smooth.lumaPhi.value = 10
    smooth.depthPhi.value = 2
    smooth.normalPhi.value = 3
    smooth.radius.value = 8
    const shade = mix(float(1), smooth.r, aoIntensity)
    aoFor = { camera, gtao, smooth, material: quadMaterial('TemplateGradeAo', graded(texel.rgb.mul(shade))) }
    return aoFor
  }
  const disposeAo = () => {
    if (!aoFor) return
    aoFor.gtao.dispose?.()
    aoFor.smooth.dispose?.()
    aoFor.material.dispose()
    aoFor = null
  }
  /** Points and lines do not shade, as in GTAOPass; the sky is left out of the depth */
  const drawDepth = (scene: THREE.Scene, camera: THREE.Camera, target: any) => {
    const hidden: THREE.Object3D[] = []
    scene.traverse((o: any) => {
      if ((o.isPoints || o.isLine || o.isLine2) && o.visible) { o.visible = false; hidden.push(o) }
    })
    const background = scene.background
    const override = scene.overrideMaterial
    scene.background = null
    scene.overrideMaterial = depthOnly
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, camera)
    } finally {
      scene.background = background
      scene.overrideMaterial = override
      for (const o of hidden) o.visible = true
    }
  }

  return {
    render(scene, camera, grade, samples, scale = 1, ao = null) {
      saturation.value = grade.saturation
      contrast.value = grade.contrast
      warmth.value = grade.warmth
      vignette.value = grade.vignette
      levels.value = grade.levels
      const frame = frameFor(samples, Math.min(1, Math.max(0.25, scale)))
      const before = renderer.getRenderTarget()
      renderer.setRenderTarget(frame)
      renderer.render(scene, camera)
      let material = plain
      if (ao && aoNodes && (scene as THREE.Scene).isScene) {
        const depth = depthFor(ao.half)
        drawDepth(scene as THREE.Scene, camera, depth)
        const shading = aoMaterialFor(camera, depth)
        shading.gtao.radius.value = ao.radius
        shading.gtao.resolutionScale = ao.half ? 0.5 : 1
        aoIntensity.value = ao.intensity
        material = shading.material
      }
      renderer.setRenderTarget(before)
      quad.material = material
      quad.render(renderer)
    },
    dispose() {
      target?.dispose()
      target = null
      depthTarget?.dispose()
      depthTarget = null
      disposeAo()
      depthOnly.dispose()
      plain.dispose()
    },
  }
}
