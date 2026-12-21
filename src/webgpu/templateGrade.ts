import * as THREE from 'three'
import type { TemplateFrame } from '@/constants/viewTemplates'

/**
 * A view style's frame effects for the WebGPU build: soft contact shading (AO), ink lines and the colour
 * grade, in the WebGL template chain's order (AO, ink, grade). The maths follows GTAOPass, InkPass and
 * TemplateGradeShader, written as node materials, since WebGPU cannot run GLSL. Only called in the WebGPU
 * build, where `three` resolves to three/webgpu.
 *
 * The scene is drawn into a frame of its own (linear, half float, no tone mapping), then finished onto
 * the screen. That last draw goes through the renderer's own output frame, which tone-maps and turns it
 * into sRGB, so the effects land before tone mapping, as in the WebGL chain. It also leaves the finished
 * picture in that output frame, which is what the dashboard overlay (heat map, ghost) draws over next
 * without clearing: the overlay stays without effects, as in WebGL.
 *
 * AO and ink both read the scene's surface directions (normals) and depth, drawn once more into a
 * buffer of their own: meshes only, no multisampling (a multisampled depth texture cannot be read), and
 * nothing where the sky is. AO is three's GTAO node with GTAOPass's settings (normals worked out from
 * the depth), smoothed by its denoise node, and multiplies the colour by mix(1, ao, intensity). Ink draws a line wherever the normals or the
 * depth jump between neighbouring pixels. Like WebGL, the caller leaves both off while the view moves.
 */
/** three/webgpu's node classes: not in the WebGL type definitions this code is checked against */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Untyped = any
type Grade = NonNullable<TemplateFrame['grade']>
type Ao = NonNullable<TemplateFrame['ao']>
type Ink = NonNullable<TemplateFrame['ink']>

export interface WebgpuFrameEffects {
  /** `samples`: multisampling of the scene frame (0 for a large federation). `scale` below 1 draws the scene
   *  with fewer pixels (while the view moves), stretched to the screen. `ao` adds the soft contact shading
   *  (`half`: at half resolution, for a large federation); `ink` the lines. */
  ao?: (Ao & { half: boolean }) | null
  ink?: Ink | null
}

export interface WebgpuTemplateGrade {
  render(scene: THREE.Object3D, camera: THREE.Camera, grade: Grade, samples: number, scale?: number, effects?: WebgpuFrameEffects): void
  dispose(): void
}

/** three's GTAO and denoise nodes. Loaded apart, so only the WebGPU build fetches them. */
export interface WebgpuAoNodes {
  ao: (depth: unknown, normal: unknown, camera: THREE.Camera) => Untyped
  denoise: (node: unknown, depth: unknown, normal: unknown, camera: THREE.Camera) => Untyped
}

export async function loadWebgpuAoNodes(): Promise<WebgpuAoNodes> {
  const [{ ao }, { denoise }] = await Promise.all([
    import('three/examples/jsm/tsl/display/GTAONode.js'),
    import('three/examples/jsm/tsl/display/DenoiseNode.js'),
  ])
  return { ao: ao as WebgpuAoNodes['ao'], denoise: denoise as WebgpuAoNodes['denoise'] }
}

const webgpu = () => THREE as Untyped

export function createWebgpuTemplateGrade(renderer: Untyped, aoNodes: WebgpuAoNodes | null): WebgpuTemplateGrade {
  const { RenderTarget, QuadMesh, NodeMaterial, MeshNormalNodeMaterial, DepthTexture, TSL } = webgpu()
  const {
    texture, uniform, screenUV, vec2, vec3, vec4, float, dot, mix, pow, max, clamp, floor, length, abs,
    smoothstep, select, perspectiveDepthToViewZ,
  } = TSL
  const size = new THREE.Vector2()

  // ── The scene frame ──────────────────────────────────────────────────────
  let target: Untyped = null
  const sceneTexture = texture(new THREE.Texture(), screenUV)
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

  // ── Normals and depth, for AO and ink ────────────────────────────────────
  // Plain 8-bit colour with a depth texture, nearest filtering, as InkPass's buffer
  const detail = new RenderTarget(1, 1, {
    samples: 0, depthBuffer: true, generateMipmaps: false,
    minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
  })
  detail.depthTexture = new DepthTexture(1, 1)
  const normals = new MeshNormalNodeMaterial()
  normals.name = 'TemplateNormals'
  const detailSize = () => {
    renderer.getDrawingBufferSize(size)
    const w = Math.max(1, size.x)
    const h = Math.max(1, size.y)
    if (detail.width !== w || detail.height !== h) detail.setSize(w, h)
  }
  const clearBefore = new THREE.Color()
  /** Points and lines left out (as GTAOPass does), the sky too, so its pixels stay clear (alpha 0) */
  const drawDetail = (scene: THREE.Scene, camera: THREE.Camera) => {
    detailSize()
    const hidden: THREE.Object3D[] = []
    scene.traverse((o: Untyped) => {
      if ((o.isPoints || o.isLine || o.isLine2) && o.visible) { o.visible = false; hidden.push(o) }
    })
    const background = scene.background
    const override = scene.overrideMaterial
    renderer.getClearColor(clearBefore)
    const clearAlphaBefore = renderer.getClearAlpha()
    scene.background = null
    scene.overrideMaterial = normals
    renderer.setClearColor(0x000000, 0)
    try {
      renderer.setRenderTarget(detail)
      renderer.render(scene, camera)
    } finally {
      scene.background = background
      scene.overrideMaterial = override
      renderer.setClearColor(clearBefore, clearAlphaBefore)
      for (const o of hidden) o.visible = true
    }
  }
  const normalTexture = texture(detail.texture, screenUV)
  const depthTexture = texture(detail.depthTexture, screenUV)

  // ── Uniforms ─────────────────────────────────────────────────────────────
  const saturation = uniform(1)
  const contrast = uniform(1)
  const warmth = uniform(0)
  const vignette = uniform(0)
  const levels = uniform(0)
  const aoIntensity = uniform(1)
  const inkColor = uniform(new THREE.Color())
  const inkThickness = uniform(1)
  const inkDepth = uniform(1)
  const inkCrease = uniform(1)
  const inkStrength = uniform(1)
  const texel = uniform(new THREE.Vector2(1, 1))
  const cameraNear = uniform(0.1)
  const cameraFar = uniform(200000)

  // ── The pieces ───────────────────────────────────────────────────────────
  /** InkPass, line for line: a line where normals or depth jump between neighbouring pixels */
  const inked = (base: Untyped) => {
    const eyeDistance = (uv: Untyped) => perspectiveDepthToViewZ(depthTexture.sample(uv).x, cameraNear, cameraFar).negate()
    const step = texel.mul(inkThickness)
    const here = normalTexture
    const depthHere = eyeDistance(screenUV)
    let crease: Untyped = float(0)
    let ridge: Untyped = float(0)
    for (const offset of [vec2(step.x, 0), vec2(step.x.negate(), 0), vec2(0, step.y), vec2(0, step.y.negate())]) {
      const uv = clamp(screenUV.add(offset), vec2(0, 0), vec2(1, 1))
      const there = normalTexture.sample(uv)
      // Alpha is 0 where nothing was drawn, which makes the sky a hard break and gives the outer silhouette
      crease = max(crease, length(there.rgb.sub(here.rgb)).add(abs(there.a.sub(here.a))))
      // Relative to distance: a 10 cm step is an edge up close and not at 200 m, as in a drawing
      ridge = max(ridge, abs(eyeDistance(uv).sub(depthHere)).div(max(depthHere, 1)))
    }
    const line = max(
      smoothstep(inkCrease, inkCrease.add(0.35), crease),
      smoothstep(inkDepth.mul(0.01), inkDepth.mul(0.03), ridge),
    )
    return mix(base, inkColor, line.mul(inkStrength))
  }
  /** TemplateGradeShader, line for line: grade in display space, then back to linear */
  const graded = (linear: Untyped) => {
    let color = pow(max(linear, 0), vec3(1 / 2.2))
    const luma = dot(color, vec3(0.2126, 0.7152, 0.0722))
    color = mix(vec3(luma), color, saturation)
    color = color.sub(0.5).mul(contrast).add(0.5)
    color = color.mul(vec3(warmth.add(1), warmth.mul(0.2).add(1), float(1).sub(warmth)))
    const stepped = floor(clamp(color, 0, 1).mul(levels).add(0.5)).div(levels)
    color = select(levels.greaterThan(0.5), stepped, color)
    const radius = length(screenUV.sub(0.5)).mul(1.414)
    color = color.mul(float(1).sub(vignette.mul(smoothstep(0.35, 1, radius))))
    return vec4(pow(clamp(color, 0, 1), vec3(2.2)), sceneTexture.a)
  }
  const quadMaterial = (name: string, fragment: Untyped) => {
    const material = new NodeMaterial()
    material.name = name
    material.depthTest = false
    material.depthWrite = false
    material.fragmentNode = fragment
    return material
  }

  const plain = quadMaterial('TemplateGrade', graded(sceneTexture.rgb))
  const quad = new QuadMesh(plain)
  quad.name = 'Template grade'

  // With AO or ink: one material per combination. The AO nodes hold the camera they were made with, so a new
  // camera object (projection switch) makes new ones.
  let madeFor: THREE.Camera | null = null
  let gtao: Untyped = null
  let smooth: Untyped = null
  const withDetail = new Map<string, Untyped>()
  const disposeDetailMaterials = () => {
    for (const material of withDetail.values()) material.dispose()
    withDetail.clear()
    gtao?.dispose?.()
    smooth?.dispose?.()
    gtao = null
    smooth = null
    madeFor = null
  }
  const detailMaterial = (camera: THREE.Camera, ao: boolean, ink: boolean) => {
    if (madeFor !== camera) disposeDetailMaterials()
    madeFor = camera
    const key = `${ao}-${ink}`
    let material = withDetail.get(key)
    if (material) return material
    let color: Untyped = sceneTexture.rgb
    if (ao) {
      if (!gtao) {
        // Normals worked out from depth: the drawn 8-bit normals darkened large flat walls, which WebGL does not
        gtao = aoNodes!.ao(depthTexture, null, camera)
        // GTAOPass's settings in WebGL (fragmentsEngine sets radius, distanceExponent 1.5, thickness 1)
        gtao.distanceExponent.value = 1.5
        gtao.thickness.value = 1
        gtao.distanceFallOff.value = 1
        gtao.scale.value = 1
        gtao.samples.value = 16
        smooth = aoNodes!.denoise(gtao.getTextureNode(), depthTexture, null, camera)
        // GTAOPass's Poisson denoise settings
        smooth.lumaPhi.value = 10
        smooth.depthPhi.value = 2
        smooth.normalPhi.value = 3
        smooth.radius.value = 8
      }
      color = color.mul(mix(float(1), smooth.r, aoIntensity))
    }
    if (ink) color = inked(color)
    material = quadMaterial(`TemplateGrade${ao ? 'Ao' : ''}${ink ? 'Ink' : ''}`, graded(color))
    withDetail.set(key, material)
    return material
  }

  return {
    render(scene, camera, grade, samples, scale = 1, effects = {}) {
      saturation.value = grade.saturation
      contrast.value = grade.contrast
      warmth.value = grade.warmth
      vignette.value = grade.vignette
      levels.value = grade.levels
      const frame = frameFor(samples, Math.min(1, Math.max(0.25, scale)))
      const before = renderer.getRenderTarget()
      renderer.setRenderTarget(frame)
      renderer.render(scene, camera)

      const ao = !!effects.ao && !!aoNodes
      const ink = !!effects.ink
      let material = plain
      if ((ao || ink) && (scene as THREE.Scene).isScene) {
        drawDetail(scene as THREE.Scene, camera)
        texel.value.set(1 / detail.width, 1 / detail.height)
        const view = camera as THREE.PerspectiveCamera
        cameraNear.value = view.near ?? 0.1
        cameraFar.value = view.far ?? 200000
        if (effects.ao) aoIntensity.value = effects.ao.intensity
        if (effects.ink) {
          inkColor.value.set(effects.ink.color)
          inkThickness.value = effects.ink.thickness
          inkDepth.value = effects.ink.depth
          inkCrease.value = effects.ink.crease
          inkStrength.value = effects.ink.strength
        }
        material = detailMaterial(camera, ao, ink)
        if (ao && effects.ao) {
          gtao.radius.value = effects.ao.radius
          gtao.resolutionScale = effects.ao.half ? 0.5 : 1
        }
      }
      renderer.setRenderTarget(before)
      quad.material = material
      quad.render(renderer)
    },
    dispose() {
      target?.dispose()
      target = null
      detail.dispose()
      detail.depthTexture?.dispose()
      disposeDetailMaterials()
      normals.dispose()
      plain.dispose()
    },
  }
}
