import * as FRAGS from '@thatopen/fragments'
import { CloudShader } from './CloudShader'
import { CloudShadowShader } from './CloudShadowShader'
import * as OBC from '@thatopen/components'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { Sky } from 'three/examples/jsm/objects/Sky.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { SSAOPass } from 'three/examples/jsm/postprocessing/SSAOPass.js'
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js'
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js'
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js'
import { SSRPass } from 'three/examples/jsm/postprocessing/SSRPass.js'
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js'
import { ColorGradeShader } from './ColorGradeShader'
import { TemplateGradeShader } from './TemplateGradeShader'
import { GodRayShader } from './GodRayShader'
import { CustomEdgeShader } from './CustomEdgeShader'
import { InkPass } from './InkPass'
import { setHidden } from './visibilityCoordinator'
import { WEBGPU, webgpuAvailable } from './rendererApi'
import { fallBackToWebgl } from './rendererSwitch'
import { releaseUploadedGeometry } from '@/webgpu/releaseUploadedGeometry'
import { createWebgpuTemplateGrade, loadWebgpuAoNodes, type WebgpuAoNodes, type WebgpuTemplateGrade } from '@/webgpu/templateGrade'
import { useLoadingProgressStore } from '@/store/useLoadingProgressStore'
import {
  dressMaterial,
  makeSkyEnvironment,
  makeSkyTexture,
  restoreMaterial,
  type DeliveredMaterials,
} from './templateScene'
import * as SunCalc from 'suncalc'
import { PBR_MATERIAL_MAPPINGS } from '../constants/pbrMaterials'
import { RENDER_DEFAULTS, studioAdjustOf, type RenderSettings, type ToneMappingId } from '../constants/renderSettings'
import { applyStudioAdjust, DASHBOARD_DARK_SKY, getTemplateScene, type TemplateScene } from '../constants/viewTemplates'
import { paintStudioModel } from '../constants/studioPalette'
import { azimuthDragSign } from './cameraUtils'
import { controlsWheelDelta, dollySpeedFor, notchShare, rayTravel, unwindTrail, wheelNotches, type ZoomStep } from './wheelZoom'
import { navigationSpeeds } from './navigationSpeeds'
import type { ProjectNavigation } from '@/types'
import { enableOrbitOverPoles } from './orbitOverPoles'
import { GTAOPass } from 'three/examples/jsm/postprocessing/GTAOPass.js'
import { N8AOPass } from 'n8ao'

const TONE_MAPPINGS: Record<ToneMappingId, THREE.ToneMapping> = {
  none: THREE.NoToneMapping,
  linear: THREE.LinearToneMapping,
  reinhard: THREE.ReinhardToneMapping,
  cineon: THREE.CineonToneMapping,
  aces: THREE.ACESFilmicToneMapping,
  agx: THREE.AgXToneMapping,
  neutral: THREE.NeutralToneMapping,
}

export interface FragmentsEngine {
  fragments: FRAGS.FragmentsModels
  world: any
  components: OBC.Components
  dispose: () => Promise<void>
  setLightingParams: (params: RenderSettings) => void
  /** Light frames until the tiles of a layer or floor change have arrived */
  settleView: () => void
  /** Dark backdrop for every style. On only while the dashboard is open in dark mode. */
  setDashboardDark: (on: boolean) => void
  /** The project's camera tuning; undefined puts the defaults back */
  setNavigation: (nav?: ProjectNavigation) => void
}

export async function initFragmentsEngine(
  container: HTMLDivElement
): Promise<FragmentsEngine> {
  const components = new OBC.Components()
  const worlds = components.get(OBC.Worlds)

  const world = worlds.create<
    OBC.SimpleScene,
    OBC.SimpleCamera,
    OBC.SimpleRenderer
  >()

  world.scene = new OBC.SimpleScene(components)
  world.scene.setup()
  world.scene.three.background = null

  let webgpuAoNodes: WebgpuAoNodes | null = null
  // No WebGPU here: reopen Studio with WebGL (the WebGPU build has no WebGL renderer of its own)
  if (WEBGPU && !(await webgpuAvailable())) {
    fallBackToWebgl('this browser or graphics driver offers no WebGPU')
    throw new Error('WebGPU is not available here. Reopening Studio with WebGL.')
  }
  world.renderer = WEBGPU
    ? new OBC.SimpleRenderer(components, container, { mode: 'webgpu', antialias: true })
    : new OBC.SimpleRenderer(components, container, { preserveDrawingBuffer: true, antialias: true })
  // WebGPU starts its device asynchronously; the environment map below needs it ready.
  // That Open already called init(), and a second call returns the same promise.
  if (WEBGPU) {
    const renderer = world.renderer.three as any
    await renderer.init()
    // three quietly runs its WebGPU renderer on WebGL 2 when the device will not start. That is slower than
    // today's WebGL viewer and has none of its effects, so use the real one instead.
    if (!renderer.backend?.isWebGPUBackend) {
      fallBackToWebgl('the graphics device would not start')
      throw new Error('WebGPU did not start. Reopening Studio with WebGL.')
    }
    // A lost device draws nothing more (driver reset, graphics switched, out of memory): reopen with WebGL
    const deviceLost = renderer.onDeviceLost
    renderer.onDeviceLost = (info: { message?: string }) => {
      deviceLost.call(renderer, info)
      fallBackToWebgl(`the graphics device stopped (${info?.message || 'no reason given'})`)
    }
    releaseUploadedGeometry(world.renderer.three)
    // The view styles' soft contact shading; without it the styles still draw, only flatter
    webgpuAoNodes = await loadWebgpuAoNodes().catch(err => {
      console.warn('Studio: WebGPU soft shading did not load', err)
      return null
    })
  }

  // Prepare Environment
  // IMPORTANT: We NEVER change these properties after initialization!
  // Changing them at runtime forces a global shader recompile, which breaks LodMaterial.
  world.renderer.three.shadowMap.enabled = true
  world.renderer.three.shadowMap.type = THREE.PCFShadowMap
  world.renderer.three.toneMapping = THREE.NoToneMapping
  world.renderer.three.toneMappingExposure = 1.0

  // That Open caps the drawing buffer at 2. A 1.5 cap is the laptop saving,
  // and every later target (composer, edges, SMAA) reads this ratio back.
  const PIXEL_RATIO_CAP = 1.5
  const cappedPixelRatio = () => Math.min(window.devicePixelRatio || 1, PIXEL_RATIO_CAP)
  world.renderer.three.setPixelRatio(cappedPixelRatio())
  world.renderer.resize()

  // Manual mode skips a WebGL draw, but the component loop would still request
  // another animation frame. The loop below stops scheduling once a frame has
  // nothing left to show, which is what leaves the idle frame counter at zero.
  world.renderer.mode = OBC.RendererMode.MANUAL
  let loopReady = false
  let inLoop = false
  let rendererNeedsUpdate = false
  let runLoop: () => void = () => {}
  /** Set once the camera tuning below exists; the loop can start before that */
  let beforeFrame: () => void = () => {}
  let frameDirty = false
  let cameraChanged = false
  /** A frame was asked for by something other than the camera, so the sun shadow may be out of date. */
  let sceneRequested = false
  let inCameraRequest = false
  /** The loop has parked since the last template frame, so the next one is the first after a quiet moment. */
  let parkedSinceTemplateFrame = true
  let viewFreshUntil = 0
  // On the next animation frame, never inside the caller, and without the parked time: camera-controls asks for a frame
  // before it listens for 'rest', and a frame that jumps a transition to its end leaves a fitToBox waiting for good
  const wakeLoop = () => {
    if (!loopReady || inLoop || components.enabled) return
    components.enabled = true
    ;(components as unknown as { _timer: THREE.Timer })._timer.update()
    requestAnimationFrame(runLoop)
  }
  const requestFrame = () => {
    world.renderer.needsUpdate = true
  }
  Object.defineProperty(world.renderer, 'needsUpdate', {
    configurable: true,
    enumerable: true,
    get: () => rendererNeedsUpdate,
    set: (value: boolean) => {
      rendererNeedsUpdate = value
      if (value) {
        frameDirty = true
        if (!inCameraRequest) sceneRequested = true
        // A request that lands mid-frame is picked up at the end of this tick.
        if (!inLoop) wakeLoop()
      }
    },
  })

  const viewCanvas = world.renderer.three.domElement
  /** The studio post stack is unused while a template draws, so its buffers can be released. */
  let studioComposerParked = false
  const onContextLost = (event: Event) => { event.preventDefault() }
  const onContextRestored = () => {
    // The restored renderer is a new WebGLRenderer on the same canvas, so the
    // cap has to be put back on before the next draw. Reapply the style inside
    // the large-federation budget, or the same allocation loses the context again.
    world.renderer.three.setPixelRatio(cappedPixelRatio())
    studioComposerParked = false
    if (lastLighting) setLightingParams(lastLighting)
    else requestFrame()
  }
  viewCanvas.addEventListener('webglcontextlost', onContextLost)
  viewCanvas.addEventListener('webglcontextrestored', onContextRestored)
  const onUserInput = () => requestFrame()
  viewCanvas.addEventListener('pointerdown', onUserInput)
  viewCanvas.addEventListener('wheel', onUserInput, { passive: true })

  let pixelRatioMedia: MediaQueryList | null = null
  const onPixelRatioChange = () => {
    watchPixelRatio()
    world.renderer.resize()
    requestFrame()
  }
  function watchPixelRatio() {
    pixelRatioMedia?.removeEventListener('change', onPixelRatioChange)
    pixelRatioMedia = window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`)
    pixelRatioMedia.addEventListener('change', onPixelRatioChange)
  }
  watchPixelRatio()

  const pmremGenerator = new THREE.PMREMGenerator(world.renderer.three)
  pmremGenerator.compileEquirectangularShader()
  const envScene = new RoomEnvironment()
  let envTexture = pmremGenerator.fromScene(envScene, 0.04).texture
  envScene.dispose()

  // Load Photorealistic HDRI
  const rgbeLoader = new RGBELoader()
  rgbeLoader.load('/hdri/venice_sunset_1k.hdr', (texture) => {
    texture.mapping = THREE.EquirectangularReflectionMapping
    // The engine may have been torn down while the file loaded (a remount); a disposed WebGPU renderer throws
    if (WEBGPU && !world.renderer) return
    const hdriTexture = pmremGenerator.fromEquirectangular(texture).texture
    envTexture = hdriTexture
    if (isRealistic) {
      world.scene.three.environment = envTexture
      requestFrame()
    }
    texture.dispose()
  })

  // Realistic Lights & Environment
  const realisticGroup = new THREE.Group()
  
  // Sky
  const sky = new Sky()
  sky.name = 'SkyDome'
  sky.scale.setScalar(500000)
  
  const skyUniforms = sky.material.uniforms
  skyUniforms['turbidity'].value = 5.0
  skyUniforms['rayleigh'].value = 2.0
  skyUniforms['mieCoefficient'].value = 0.005
  skyUniforms['mieDirectionalG'].value = 0.98
  
  const rAmbient = new THREE.HemisphereLight(0xffffff, 0x444455, 0.4)
  
  const rDir = new THREE.DirectionalLight(0xffeedd, 1.2)
  rDir.position.set(500, 1000, 500)
  rDir.castShadow = true
  
  // Map Size
  rDir.shadow.mapSize.width = 4096
  rDir.shadow.mapSize.height = 4096
  rDir.shadow.camera.near = 10
  rDir.shadow.camera.far = 20000
  rDir.shadow.camera.left = -5000
  rDir.shadow.camera.right = 5000
  rDir.shadow.camera.top = 5000
  rDir.shadow.camera.bottom = -5000
  rDir.shadow.bias = -0.0005
  rDir.shadow.normalBias = 0.05
  rDir.shadow.camera.layers.enable(11)

  // Clouds
  const cloudGeo = new THREE.SphereGeometry(190000, 64, 64)
  const cloudMat = new THREE.ShaderMaterial({
    // three's WebGPU build has no UniformsUtils; there the clouds are never drawn, so sharing the values is harmless
    uniforms: WEBGPU ? { ...CloudShader.uniforms } : THREE.UniformsUtils.clone(CloudShader.uniforms),
    vertexShader: CloudShader.vertexShader,
    fragmentShader: CloudShader.fragmentShader,
    transparent: true,
    depthWrite: false,
    side: THREE.BackSide,
    blending: THREE.NormalBlending
  })
  
  const cloudsDome = new THREE.Mesh(cloudGeo, cloudMat)
  cloudsDome.name = 'CloudsDome'

  const fog = new THREE.FogExp2(RENDER_DEFAULTS.fogColor, RENDER_DEFAULTS.fogDensity)

  // The cloud dome is a WebGL shader; the WebGPU test leaves it out of the scene
  realisticGroup.add(sky, rAmbient, rDir)
  if (!WEBGPU) realisticGroup.add(cloudsDome)
  world.scene.three.add(realisticGroup)

  // ── Render Lite ──────────────────────────────────
  const liteDirLight = new THREE.DirectionalLight(0xfff5e0, 1.2)
  liteDirLight.name = 'LiteDirLight'
  liteDirLight.castShadow = true
  liteDirLight.shadow.mapSize.width = 1024
  liteDirLight.shadow.mapSize.height = 1024
  liteDirLight.shadow.camera.near = 1
  liteDirLight.shadow.camera.far = 10000
  liteDirLight.shadow.camera.left = -500
  liteDirLight.shadow.camera.right = 500
  liteDirLight.shadow.camera.top = 500
  liteDirLight.shadow.camera.bottom = -500
  liteDirLight.shadow.bias = -0.0005
  liteDirLight.shadow.normalBias = 0.05
  // sunOffset drives the render-loop repositioning relative to camera target
  liteDirLight.userData.sunOffset = new THREE.Vector3(300, 600, 300)
  // NOT added to scene yet — only added when Render Lite activates

  // ── View Templates ───────────────────────────────
  // Lit by hand rather than by the realistic rig, because every light is part of
  // the template and has to be reachable when the template changes.
  const templateGroup = new THREE.Group()
  templateGroup.name = 'TemplateLights'
  const tSun = new THREE.DirectionalLight()
  tSun.name = 'TemplateSun'
  tSun.shadow.mapSize.setScalar(2048)
  tSun.shadow.camera.near = 1
  tSun.shadow.bias = -0.0005
  tSun.shadow.normalBias = 0.05
  const tFill = new THREE.DirectionalLight()
  const tBounce = new THREE.HemisphereLight()
  const tAmbient = new THREE.AmbientLight()
  templateGroup.add(tSun, tFill, tBounce, tAmbient)
  templateGroup.visible = false
  world.scene.three.add(templateGroup)

  const gradCanvas = document.createElement('canvas')
  gradCanvas.width = 2
  gradCanvas.height = 512
  const gradCtx = gradCanvas.getContext('2d')!
  let gradTexture: THREE.CanvasTexture | null = null

  function applyGradientBackground(top: string, bottom: string) {
    const g = gradCtx.createLinearGradient(0, 0, 0, 512)
    g.addColorStop(0, top)
    g.addColorStop(1, bottom)
    gradCtx.fillStyle = g
    gradCtx.fillRect(0, 0, 2, 512)
    if (gradTexture) {
      gradTexture.needsUpdate = true
    } else {
      gradTexture = new THREE.CanvasTexture(gradCanvas)
    }
    world.scene.three.background = gradTexture
  }

  const darkBackdrop = makeSkyTexture(DASHBOARD_DARK_SKY)
  let dashboardDark = false
  let lastLighting: RenderSettings | null = null

  /** The style keeps its own sky. This only covers it while the dashboard is dark. */
  const paintDashboardBackdrop = () => {
    world.scene.three.background = darkBackdrop
    sky.visible = false
    cloudsDome.visible = false
  }

  let isRealistic = false
  let isRenderLite = false
  let bloomPass: UnrealBloomPass
  let currentCloudSpeed = 1.0
  let bokehPass: any
  let renderPass: RenderPass
  let ssaoPass: any
  let ssrPass: any
  let colorGradePass: any
  let cloudShadowPass: any
  let godRayPass: any
  let edgePass: any
  let smaaPass: SMAAPass
  let grid: any
  let sceneDepthRT: THREE.WebGLRenderTarget
  let autoFocusEnabled = false
  let isPbrEnabled = true
  let progressiveRenderingEnabled = true
  let cameraMoving = false
  /** When the camera last changed. A template draws its light frame until the view has been still for MOTION_SETTLE_MS. */
  let cameraChangedAt = 0
  const MOTION_SETTLE_MS = 150
  let motionSettleTimer: ReturnType<typeof setTimeout> | null = null
  /** WebGL drawn on the CPU: a machine or a VM without a GPU */
  const softwareGl = (() => {
    try {
      const gl = world.renderer.three.getContext()
      let name = String(gl.getParameter(gl.RENDERER) || '')
      if (/^webkit webgl$/i.test(name)) {
        const info = gl.getExtension('WEBGL_debug_renderer_info')
        if (info) name = String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL) || '')
      }
      return /llvmpipe|softpipe|swiftshader|software|basic render/i.test(name)
    } catch {
      return false
    }
  })()
  /** Share of the template's pixel ratio drawn while the view moves, lowered when moving frames come slowly. Software GL starts at half. */
  let motionScale = softwareGl ? 0.5 : 1
  const motionGaps: number[] = []
  let lastMotionFrameAt = 0
  let templateWasMoving = false
  let shadowTimer: ReturnType<typeof setTimeout> | null = null
  let shadowDrawnAt = -Infinity
  /** Without a GPU one frame can take longer than a second, so the shadow waits longer between redraws */
  const SHADOW_GAP_MS = softwareGl ? 8000 : 1000
  let fullFrameTimer: ReturnType<typeof setTimeout> | null = null
  const shadowSunAt = new THREE.Vector3(Infinity, Infinity, Infinity)
  /** Auto-focus has reached the orbit target, so it no longer needs frames. */
  let focusSettled = true
  let progressiveRestoreTimer: ReturnType<typeof setTimeout> | null = null
  let savedAoEnabled = false
  let savedEdgeEnabled = false
  let savedSsrEnabled = false
  /** When a page switch's light frames began, or 0 */
  let settlingSince = 0
  let settleTimer: ReturnType<typeof setTimeout> | null = null
  let lastTileAt = 0
  const SETTLE_QUIET_MS = 250
  const SETTLE_MAX_MS = 1500
  const pauseHeavyPasses = () => {
    if (!activeTemplate) {
      if (ssaoPass && ssaoPass.enabled) { savedAoEnabled = true; ssaoPass.enabled = false; renderPass.enabled = true }
      if (edgePass && edgePass.enabled) { savedEdgeEnabled = true; edgePass.enabled = false }
      if (ssrPass && ssrPass.enabled) { savedSsrEnabled = true; ssrPass.enabled = false }
    }
    world.renderer.three.shadowMap.autoUpdate = false
  }
  const resumeHeavyPasses = () => {
    if (!activeTemplate) {
      if (savedAoEnabled && ssaoPass) { ssaoPass.enabled = true; renderPass.enabled = false }
      if (savedEdgeEnabled && edgePass) { edgePass.enabled = true }
      if (savedSsrEnabled && ssrPass) { ssrPass.enabled = true; savedSsrEnabled = false }
      world.renderer.three.shadowMap.autoUpdate = true
      world.renderer.three.shadowMap.needsUpdate = true
    }
  }
  /** The template driving the scene, or null when the project settings do */
  let activeTemplate: TemplateScene | null = null
  /** Which template id is on the scene, so a Studio slider can retune without rebuilding it. */
  let activeTemplateId: string | null = null
  /** Studio meshes already cast, so a softness slider does not walk the whole model again. */
  let studioShadowsArmed = false
  /** Studio palette is painted once per visit, then cleared on the way out. */
  let studioActive = false
  let studioEpoch = 0
  const studioPainted = new Map<string, number[]>()
  const studioJobs = new Map<string, { epoch: number; done: Promise<void> }>()
  let templateSky: THREE.Texture | null = null
  let templateEnv: THREE.Texture | null = null
  /** How the item materials arrived, so a template can be taken back off them */
  const templateBase: DeliveredMaterials = new WeakMap()

  // ── The template's own composer ──────────────────────────────────────────
  // A template does not borrow the studio's post-processing chain. It builds the
  // reference viewer's chain instead — a multisampled half-float target, then
  // occlusion, lines, bloom and grade in that order — so a template renders here
  // the way it renders there. The studio's own passes are left alone, which also
  // keeps Advanced Rendering and Render Lite exactly as they were.
  let templateComposer: EffectComposer | null = null
  let templateRenderPass: RenderPass | null = null
  let templateAoPass: GTAOPass | null = null
  let templateInkPass: InkPass | null = null

  const disposeTemplateComposer = () => {
    if (!templateComposer) return
    for (const pass of templateComposer.passes) (pass as any).dispose?.()
    templateComposer.renderTarget1.dispose()
    templateComposer.renderTarget2.dispose()
    templateComposer = null
    templateRenderPass = null
    templateAoPass = null
    templateInkPass = null
  }

  const buildTemplateComposer = (frame: TemplateScene['frame']) => {
    disposeTemplateComposer()

    const { w, h } = templatePixelSize(1)
    // Multisampled and half float: the edges stay clean without a post-process
    // anti-aliasing pass, and tone mapping has headroom above white to work with.
    // The composer is built at CSS size first so its pixel ratio stays the cap.
    // Handing it a buffer-sized target would make setSize multiply the cap twice.
    // A large federation skips multisampling. Four samples of a half-float frame is what D3D11 fails to allocate.
    const target = new THREE.WebGLRenderTarget(w, h, {
      type: THREE.HalfFloatType,
      samples: heavyScene() || softwareGl ? 0 : 4,
    })
    // Pass the target in. The default constructor allocates a full-screen buffer first, which is the allocation that fails.
    const composer = new EffectComposer(world.renderer.three, target)
    const cssSize = world.renderer.three.getSize(new THREE.Vector2())
    const size = heavyScene() ? new THREE.Vector2(w, h) : cssSize

    templateRenderPass = new RenderPass(world.scene.three, world.camera.three)
    composer.addPass(templateRenderPass)

    if (frame.ao) {
      // GTAO, as the reference uses — its radius is in world units, and it reads
      // far cleaner on building-scale geometry than a screen-space pass does.
      const aoDiv = softwareGl || heavyScene() ? 2 : 1
      const ao = new GTAOPass(
        world.scene.three, world.camera.three,
        Math.max(1, Math.floor(size.x / aoDiv)),
        Math.max(1, Math.floor(size.y / aoDiv)),
      )
      if (aoDiv > 1) {
        // Half size: soft shading upscales cleanly, and the full buffer is what runs the GPU out of memory.
        const setFullSize = ao.setSize.bind(ao)
        ao.setSize = (w: number, h: number) => setFullSize(Math.max(1, Math.floor(w / 2)), Math.max(1, Math.floor(h / 2)))
      }
      ao.updateGtaoMaterial({ radius: frame.ao.radius, distanceExponent: 1.5, thickness: 1 })
      ao.blendIntensity = frame.ao.intensity
      composer.addPass(ao)
      templateAoPass = ao
    }

    if (frame.ink) {
      const ink = new InkPass(world.scene.three, world.camera.three, frame.ink)
      composer.addPass(ink)
      templateInkPass = ink
    }

    if (frame.bloom) {
      composer.addPass(new UnrealBloomPass(
        new THREE.Vector2(size.x, size.y),
        frame.bloom.strength, frame.bloom.radius, frame.bloom.threshold,
      ))
    }

    if (frame.grade) {
      const grade = new ShaderPass(TemplateGradeShader)
      grade.uniforms.saturation.value = frame.grade.saturation
      grade.uniforms.contrast.value = frame.grade.contrast
      grade.uniforms.warmth.value = frame.grade.warmth
      grade.uniforms.vignette.value = frame.grade.vignette
      grade.uniforms.levels.value = frame.grade.levels
      composer.addPass(grade)
    }

    // Tone maps and converts to sRGB; every pass above works in linear light
    composer.addPass(new OutputPass())
    templateComposer = composer
  }

  /** The template's frame at a share of its pixel ratio; only the composer's buffers resize, occlusion and edges keep theirs. */
  const templateFrameSize = new THREE.Vector2()
  const templatePixelSize = (scale: number) => {
    const css = world.renderer.three.getSize(templateFrameSize)
    const ratio = heavyScene() ? Math.min(cappedPixelRatio(), 1) : cappedPixelRatio()
    let w = Math.max(1, Math.floor(css.x * ratio))
    let h = Math.max(1, Math.floor(css.y * ratio))
    const maxEdge = heavyScene() ? 1600 : Infinity
    const edge = Math.max(w, h)
    if (edge > maxEdge) {
      const fit = maxEdge / edge
      w = Math.max(1, Math.floor(w * fit))
      h = Math.max(1, Math.floor(h * fit))
    }
    if (scale < 1) {
      w = Math.max(1, Math.floor(w * scale))
      h = Math.max(1, Math.floor(h * scale))
    }
    return { w, h }
  }
  const scaleTemplateFrame = (scale: number) => {
    if (!templateComposer) return
    const { w, h } = templatePixelSize(scale)
    if (templateComposer.renderTarget1.width === w && templateComposer.renderTarget1.height === h) return
    templateComposer.renderTarget1.setSize(w, h)
    templateComposer.renderTarget2.setSize(w, h)
  }

  /** Times the moving frames of a drag. When the drag ends, slow frames lower the next drag's motionScale and quick ones raise it. */
  const trackMotionFrame = (moving: boolean, now: number) => {
    if (moving) {
      if (templateWasMoving && now - lastMotionFrameAt < 1000) motionGaps.push(now - lastMotionFrameAt)
      lastMotionFrameAt = now
      templateWasMoving = true
      return
    }
    if (!templateWasMoving) return
    templateWasMoving = false
    if (motionGaps.length >= 4) {
      motionGaps.sort((a, b) => a - b)
      const median = motionGaps[motionGaps.length >> 1]
      if (median > 45) motionScale = Math.max(0.5, motionScale * 0.75)
      else if (median < 18) motionScale = Math.min(1, motionScale / 0.75)
    }
    motionGaps.length = 0
  }

  /** Updates occlusion and edges in place. Rebuilds only when a pass is added or removed. */
  const syncTemplateFrame = (frame: TemplateScene['frame']) => {
    const wantAo = !!frame.ao
    const wantInk = !!frame.ink
    if (!templateComposer || wantAo !== !!templateAoPass || wantInk !== !!templateInkPass) {
      buildTemplateComposer(frame)
      return
    }
    if (frame.ao && templateAoPass) {
      templateAoPass.updateGtaoMaterial({ radius: frame.ao.radius, distanceExponent: 1.5, thickness: 1 })
      templateAoPass.blendIntensity = frame.ao.intensity
      templateAoPass.enabled = true
    }
    if (frame.ink && templateInkPass) {
      templateInkPass.setInk(frame.ink)
      templateInkPass.enabled = true
    }
  }

  /** Studio sun shadow from the saved adjustments. The shadow camera is already fitted. */
  const retuneStudioShadows = (params: RenderSettings) => {
    const tune = studioAdjustOf(params.studioAdjust)
    tSun.castShadow = tune.shadows
    world.renderer.three.shadowMap.enabled = true
    world.renderer.three.shadowMap.autoUpdate = true
    world.renderer.three.shadowMap.needsUpdate = true
    if (!tune.shadows) {
      studioShadowsArmed = false
      return
    }
    const soft = tune.softShadows
    const nextType = soft ? THREE.PCFShadowMap : THREE.BasicShadowMap
    const typeChanged = world.renderer.three.shadowMap.type !== nextType
    world.renderer.three.shadowMap.type = nextType
    tSun.shadow.radius = soft ? tune.shadowRadius : 0
    const armMeshes = !studioShadowsArmed
    if (armMeshes || typeChanged) {
      world.scene.three.traverse((child: any) => {
        if (!child.isMesh || child.name === 'ShadowCatcherPlane') return
        if (armMeshes) {
          child.castShadow = true
          child.receiveShadow = true
        }
        if (typeChanged && child.material) {
          const update = (m: any) => { if (m) m.needsUpdate = true }
          if (Array.isArray(child.material)) child.material.forEach(update)
          else update(child.material)
        }
      })
    }
    studioShadowsArmed = true
  }

  /**
   * The fragments worker registers a model a moment after it enters the list, so
   * a call made too early rejects. These calls retry rather than give up: a
   * swallowed rejection here is invisible in the console and shows up on screen
   * as LOD stand-ins or room volumes that never go away.
   */
  const withRetry = async <T,>(run: () => Promise<T>, attempts = 8): Promise<T | null> => {
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        return await run()
      } catch {
        await new Promise(resolve => setTimeout(resolve, 150 * (attempt + 1)))
      }
    }
    return null
  }

  /**
   * Items IFC carries that are not building fabric. Room volumes are the loud
   * ones — they export as translucent boxes that swallow whole floors — but
   * openings, grids and annotations are just as unwanted, and they are what makes
   * a washed or white model read as cluttered instead of clean. Hidden while a
   * template runs and put back on the way out; the reference viewer drops them on
   * load and never shows them at all.
   */
  const NON_PHYSICAL = [
    /^IFCSPACE$/, /^IFCSPATIALZONE$/, /^IFCZONE$/, /^IFCOPENINGELEMENT$/,
    /^IFCVIRTUALELEMENT$/, /^IFCGRID$/, /^IFCANNOTATION$/,
  ]

  const ROOM_VOLUMES = [/^IFCSPACE$/, /^IFCSPATIALZONE$/, /^IFCZONE$/]

  /** Hidden in every view. A model made mostly of rooms is a Spaces model, which the dashboard shows and hides whole. */
  const hideRoomVolumes = async (model: FRAGS.FragmentsModel) => {
    if (!fragments.models.list.has(model.modelId)) return
    const rooms = await withRetry(async () =>
      Object.values(await model.getItemsOfCategories(ROOM_VOLUMES)).flat())
    if (!rooms?.length) return
    const withGeometry = await withRetry(() => model.getItemsIdsWithGeometry())
    if (!withGeometry || rooms.length > withGeometry.length / 2) return
    await setHidden(model, 'rooms', rooms)
    void fragments.update(true)
    requestFrame()
  }

  /** modelId -> the ids this hid, so nothing hidden by an override is revived */
  const hiddenNonPhysical = new Map<string, number[]>()

  const hideNonPhysical = async (only?: string) => {
    for (const [id, model] of fragments.models.list.entries()) {
      if (only && id !== only) continue
      if (hiddenNonPhysical.has(id)) continue
      const localIds = await withRetry(async () => {
        const found = await (model as any).getItemsOfCategories(NON_PHYSICAL)
        return Object.values(found ?? {}).flat() as number[]
      })
      if (!localIds?.length) continue
      // Through the coordinator so the Levels picker and the tree neither undo this nor get undone by it
      if (await setHidden(model, 'nonPhysical', localIds)) hiddenNonPhysical.set(id, localIds)
    }
    void fragments.update(true)
    requestFrame()
  }

  const showNonPhysical = async () => {
    for (const id of hiddenNonPhysical.keys()) {
      const model = fragments.models.list.get(id)
      if (!model) continue
      try { await setHidden(model, 'nonPhysical', []) } catch { /* model gone */ }
    }
    hiddenNonPhysical.clear()
    void fragments.update(true)
    requestFrame()
  }

  /**
   * Fragments streams geometry on demand: by default it swaps distant items for
   * LOD boxes and drops off-screen ones, which blinks geometry in and out while
   * the camera moves. That is barely noticeable on the delivered grey model and
   * very noticeable once a template has washed or ghosted the surfaces, because
   * the LOD stand-ins are not the template's colour. Templates therefore pin the
   * models to full geometry and ask the worker to push tiles at maximum detail
   * so stand-in boxes never appear as black blocks against the washed surfaces.
   * ALL_GEOMETRY rather than ALL_VISIBLE: it still honours items hidden by a
   * material override.
   */
  /** Past this many models a style switch uploads the whole federation and loses the GPU context. */
  const HEAVY_MODELS = 24
  const heavyScene = () => (fragments.models?.list.size ?? 0) >= HEAVY_MODELS

  const lodModeOf = new WeakMap<object, FRAGS.LodMode>()
  const setTemplateStreaming = (on: boolean) => {
    // A large federation stays on the normal LOD. Pinning every mesh is what blanks the view.
    const full = on && !heavyScene()
    const mode = full ? FRAGS.LodMode.ALL_GEOMETRY : FRAGS.LodMode.DEFAULT
    // Each LOD change rebuilds every tile of the model, so leaving a template keeps full geometry
    if (on || heavyScene()) {
      for (const model of fragments.models.list.values()) {
        if (typeof (model as any).setLodMode !== 'function') continue
        if ((lodModeOf.get(model) ?? FRAGS.LodMode.DEFAULT) === mode) continue
        lodModeOf.set(model, mode)
        void withRetry(async () => { await (model as any).setLodMode(mode); return true }).then(done => {
          if (!done && lodModeOf.get(model) === mode) lodModeOf.delete(model)
        })
      }
    }
    // In template mode: raise graphics quality to the finest detail threshold
    // and shorten the update interval so the worker pushes full-resolution tiles
    // roughly every frame. This is what stops LOD stand-in boxes from showing up
    // as black blocks against a washed or white-model surface — exactly what the
    // Ellisdon reference viewer does (graphicsQuality=1, maxUpdateRate=16).
    // On exit, restore the defaults (graphicsQuality=0, maxUpdateRate=100) so
    // the project's own performance profile takes over again.
    fragments.settings.graphicsQuality = full ? 1 : 0
    fragments.settings.maxUpdateRate = full ? 16 : 100
  }

  /**
   * Half the largest dimension of everything loaded — what the sun distance and
   * the shadow camera are sized against. Cached per model count, because it walks
   * every model's bounding box.
   */
  const computeMaxRadius = () => {
    const currentModelCount = fragments.models ? fragments.models.list.size : 0
    if (world.scene.three.userData.maxRadius && world.scene.three.userData.cachedModelCount === currentModelCount) {
      return world.scene.three.userData.maxRadius as number
    }
    if (currentModelCount === 0) return 10000

    const box = new THREE.Box3()
    for (const model of fragments.models.list.values()) {
      const obj = (model as any).object || (model as any)
      if (obj && typeof obj.updateWorldMatrix === 'function') box.expandByObject(obj)
    }
    if (box.isEmpty()) return 10000

    const size = new THREE.Vector3()
    box.getSize(size)
    // Padded by the bounding box radius so shadows aren't clipped
    const maxRadius = Math.max(size.x, size.y, size.z) * 0.6
    world.scene.three.userData.maxRadius = maxRadius
    world.scene.three.userData.cachedModelCount = currentModelCount
    return maxRadius
  }

  /**
   * Puts back the Lambert materials the realistic pipeline swapped for Standard
   * ones. A template dresses the materials the fragments worker hands out, so it
   * can only be seen if those are the materials actually on the meshes.
   */
  const revertUpgradedMaterials = () => {
    world.scene.three.traverse((child: any) => {
      if (!child.isMesh || !child.material) return
      const revert = (mat: any) => {
        if (!mat?.userData?.isUpgraded || !mat.userData.originalMaterial) return mat
        const original = mat.userData.originalMaterial
        mat.dispose()
        return original
      }
      if (Array.isArray(child.material)) {
        for (let i = 0; i < child.material.length; i++) {
          child.material[i] = revert(child.material[i])
        }
      } else {
        child.material = revert(child.material)
      }
    })
  }

  const cleanupRealisticState = () => {
    revertUpgradedMaterials()
    world.scene.three.traverse((child: any) => {
      if (!child.isMesh) return
      if (!child.visible && child.material) {
        const mats = Array.isArray(child.material) ? child.material : [child.material]
        const wasHidden = mats.some((m: any) => m && m.transparent && (m.opacity < 0.05 || m.colorWrite === false))
        if (wasHidden) child.visible = true
      }
    })
    world.scene.three.environmentRotation.set(0, 0, 0)
    world.scene.three.overrideMaterial = null
  }

  const endStudioPaint = () => {
    if (!studioActive && studioPainted.size === 0) return
    studioActive = false
    studioEpoch += 1
    const jobs = [...studioPainted]
    studioPainted.clear()
    for (const [id, localIds] of jobs) {
      const model = fragments.models.list.get(id) as any
      if (!model || !localIds.length) continue
      void model.resetColor?.(localIds)?.catch?.(() => {})
      void model.resetOpacity?.(localIds)?.catch?.(() => {})
    }
  }

  const paintStudio = (model: any) => {
    const epoch = studioEpoch
    const modelId = model?.modelId as string | undefined
    if (!modelId || typeof model.getItemsOfCategories !== 'function') return
    const earlier = studioJobs.get(modelId)
    if (earlier?.epoch === epoch) return
    const cancelled = () => epoch !== studioEpoch || !studioActive
    const run = async () => {
      // A cancelled paint resets its colours first, or that reset would wipe this paint
      await earlier?.done
      if (cancelled()) return
      const localIds = await paintStudioModel(model, cancelled)
      if (!localIds.length || cancelled()) return
      const prev = studioPainted.get(modelId) ?? []
      studioPainted.set(modelId, prev.concat(localIds))
      void fragments.update(true)
      requestFrame()
    }
    const job = { epoch, done: run().catch(err => { console.warn('Studio palette could not be applied', err) }) }
    studioJobs.set(modelId, job)
    void job.done.then(() => { if (studioJobs.get(modelId) === job) studioJobs.delete(modelId) })
  }

  /** Takes the template back off the scene, so another mode can set up its own. */
  const clearTemplate = () => {
    endStudioPaint()
    for (const material of fragments.models.materials.list.values()) {
      restoreMaterial(material as THREE.Material, templateBase)
    }
    templateGroup.visible = false
    tSun.castShadow = false
    // The template drew its shadow on demand; the other modes redraw it every frame
    world.renderer.three.shadowMap.autoUpdate = true
    shadowSunAt.set(Infinity, Infinity, Infinity)
    templateWasMoving = false
    motionGaps.length = 0
    if (tSun.target.parent) tSun.target.removeFromParent()
    const catcher = world.scene.three.getObjectByName('ShadowCatcherPlane')
    if (catcher) catcher.visible = true
    void showNonPhysical()
    activeTemplateId = null
    studioShadowsArmed = false
    templateSky?.dispose()
    templateSky = null
    templateEnv?.dispose()
    templateEnv = null
    world.scene.three.environment = null
    world.scene.three.background = null

    // Restore visibility of any LOD meshes we hid in the render loop
    for (const model of fragments.models.list.values()) {
      const object = model.object || (model as any).mesh
      if (object && object.children) {
        for (let i = 0; i < object.children.length; i++) {
          const child = object.children[i]
          if (child.material) {
            const matArray = Array.isArray(child.material) ? child.material : [child.material]
            if (matArray.some(m => m && m.isLodMaterial)) {
              child.visible = true
            }
          }
        }
      }
    }

    disposeTemplateComposer()
    setTemplateStreaming(false)
    dressJob += 1
    unparkStudioComposer()
  }

  /** Spreads shader compiles across frames once a federation has too many materials to compile at once. */
  let dressJob = 0
  const dressMaterials = (surfaces: TemplateScene['surfaces'], env: THREE.Texture | null) => {
    const job = ++dressJob
    const materials = [...fragments.models.materials.list.values()] as THREE.Material[]
    for (const material of materials) {
      const mat = material as THREE.Material & { isLodMaterial?: boolean }
      if (mat.isLodMaterial) continue
      mat.polygonOffset = true
      mat.polygonOffsetUnits = 1
      mat.polygonOffsetFactor = 1
    }
    const batch = heavyScene() ? 32 : materials.length
    let index = 0
    const step = () => {
      if (job !== dressJob) return
      const end = Math.min(index + batch, materials.length)
      for (; index < end; index++) dressMaterial(materials[index], surfaces, env, templateBase)
      if (index < materials.length) {
        requestAnimationFrame(step)
        requestFrame()
      }
    }
    step()
  }

  /**
   * Puts a whole rendering style on the scene at once: the sky behind the model,
   * the lights, what the surfaces are made of, and the passes that run over the
   * finished frame. Switching is instant — nothing is reloaded, only restated.
   */
  const applyTemplate = (template: TemplateScene, params: RenderSettings) => {
    const { lights, surfaces, frame } = template

    // ── Lights ──────────────────────────────────────────────────────────────
    const maxRadius = computeMaxRadius()
    const sunDistance = Math.max(1000, maxRadius * 4)
    const from = new THREE.Vector3(...lights.sun.from).normalize()

    tSun.color.set(lights.sun.color)
    tSun.intensity = lights.sun.intensity
    // Repositioned in the render loop so it follows the camera target
    tSun.userData.sunOffset = from.clone().multiplyScalar(sunDistance)
    tSun.position.copy(tSun.userData.sunOffset)

    // Opposite the sun, so faces turned away from it still describe themselves.
    tFill.color.set(lights.fill.color)
    tFill.intensity = lights.fill.intensity
    tFill.position
      .set(-lights.sun.from[0], lights.sun.from[1] * 0.6, -lights.sun.from[2])
      .normalize()
      .multiplyScalar(sunDistance)

    tBounce.color.set(lights.bounce.sky)
    tBounce.groundColor.set(lights.bounce.ground)
    tBounce.intensity = lights.bounce.intensity
    tAmbient.intensity = lights.ambient
    templateGroup.visible = true
    tSun.visible = true
    tFill.visible = true
    tBounce.visible = true
    tAmbient.visible = true
    if (tSun.target.parent !== world.scene.three) world.scene.three.add(tSun.target)

    // Every other light in the scene belongs to a mode that is not running. The
    // realistic rig is switched off as a group, so its own lights are left alone
    // — they have to still be on when that mode comes back.
    realisticGroup.visible = false
    if (liteDirLight.parent) liteDirLight.removeFromParent()
    world.scene.three.traverse((child: any) => {
      if ((child.isDirectionalLight || child.isAmbientLight || child.isHemisphereLight)
        && child.parent !== templateGroup && child.parent !== realisticGroup) {
        child.visible = false
      }
    })

    // ── Sky, environment, tone ──────────────────────────────────────────────
    const stops = template.sky
    templateSky?.dispose()
    templateEnv?.dispose()
    templateSky = makeSkyTexture(stops)
    templateEnv = makeSkyEnvironment(stops)
    world.scene.three.background = templateSky
    world.scene.three.environment = templateEnv
    world.scene.three.environmentIntensity = 1
    world.scene.three.fog = null
    sky.visible = false
    cloudsDome.visible = false

    world.renderer.three.toneMapping = TONE_MAPPINGS[frame.toneMapping]
    world.renderer.three.toneMappingExposure = frame.exposure

    // ── Ground ──────────────────────────────────────────────────────────────
    // Photoreal and Minimalist cast a soft sun shadow onto the model itself.
    // The grade plane stays hidden: it slices through the building as a shadow
    // line. X-ray stays unshadowed, because ghosted surfaces turn a sun shadow
    // into a dark slab.
    const studioTune = params.templateId === 'studio' ? studioAdjustOf(params.studioAdjust) : null
    // A sun shadow of the whole federation is a second full draw plus a new shader for every material.
    const sunShadow = !heavyScene() && (params.templateId === 'photoreal' || params.templateId === 'minimal' || !!studioTune?.shadows)
    world.renderer.three.shadowMap.enabled = true
    world.renderer.three.shadowMap.type = THREE.PCFShadowMap
    world.renderer.three.shadowMap.autoUpdate = true
    world.renderer.three.shadowMap.needsUpdate = true
    tSun.castShadow = sunShadow
    if (!sunShadow && tSun.shadow.map) {
      tSun.shadow.map.dispose()
      tSun.shadow.map = null
    }

    if (sunShadow) {
      // Cover the whole model. A 1500 cap leaves a hard shadow edge through
      // the middle of a large building. Near/far hug the model so the depth
      // range is not wasted on the empty gap out to a distant sun.
      const coverage = Math.max(maxRadius, 1)
      const reach = coverage * 2
      tSun.shadow.mapSize.setScalar(coverage > 4000 ? 4096 : 2048)
      tSun.shadow.camera.left = -coverage
      tSun.shadow.camera.right = coverage
      tSun.shadow.camera.top = coverage
      tSun.shadow.camera.bottom = -coverage
      tSun.shadow.camera.near = Math.max(0.5, sunDistance - reach)
      tSun.shadow.camera.far = sunDistance + reach
      tSun.shadow.bias = -0.0005 * Math.max(1, maxRadius / 10000)
      tSun.shadow.normalBias = 0.05
      tSun.shadow.radius = studioTune
        ? (studioTune.softShadows ? studioTune.shadowRadius : 0)
        : 4
      if (studioTune && !studioTune.softShadows) {
        world.renderer.three.shadowMap.type = THREE.BasicShadowMap
      }
      tSun.shadow.camera.updateProjectionMatrix()

      world.scene.three.traverse((child: any) => {
        if (child.isMesh && child.name !== 'ShadowCatcherPlane') {
          child.castShadow = true
          child.receiveShadow = true
        }
      })
    }
    studioShadowsArmed = !!studioTune?.shadows

    const catcher = world.scene.three.getObjectByName('ShadowCatcherPlane')
    if (catcher) catcher.visible = false
    if (grid) grid.visible = false

    // ── Surfaces ────────────────────────────────────────────────────────────
    /* Not while files are still parsing. The category scan uses the same worker. */
    if (!useLoadingProgressStore.getState().sessionActive) void hideNonPhysical()
    dressMaterials(surfaces, templateEnv)

    // ── Frame ───────────────────────────────────────────────────────────────
    // The template draws through its own composer, so none of the studio's passes
    // run. They are switched off anyway, so nothing is left half-enabled when the
    // project goes back to Advanced Rendering or Render Lite.
    for (const pass of [ssaoPass, bloomPass, colorGradePass, edgePass, godRayPass,
                        ssrPass, bokehPass, cloudShadowPass, smaaPass]) {
      if (pass) pass.enabled = false
    }
    renderPass.enabled = true
    savedAoEnabled = false
    savedEdgeEnabled = false
    savedSsrEnabled = false

    parkStudioComposer()
    buildTemplateComposer(frame)

    if (params.templateId === 'studio' && !studioActive) {
      studioActive = true
      for (const model of fragments.models.list.values()) paintStudio(model)
    }
  }

  const setLightingParams = (params: RenderSettings) => {
    lastLighting = params
    const base = getTemplateScene(params.templateId, params.xrayColor)
    const template = base && params.templateId === 'studio'
      ? applyStudioAdjust(base, params.studioAdjust)
      : base
    // A slider on an already-applied Studio style only restates lights, shadows
    // and the frame. Rebuilding the sky and the materials on every tick is wasted.
    // Turning shadows on after they were off refits the shadow camera, so that
    // path falls through to a full apply.
    const studioShadowsOn = params.templateId === 'studio' && studioAdjustOf(params.studioAdjust).shadows
    if (params.templateId === 'studio' && activeTemplateId === 'studio' && template
      && !(studioShadowsOn && !studioShadowsArmed)) {
      tSun.intensity = template.lights.sun.intensity
      tAmbient.intensity = template.lights.ambient
      world.renderer.three.toneMappingExposure = template.frame.exposure
      retuneStudioShadows(params)
      syncTemplateFrame(template.frame)
      activeTemplate = template
      if (params.progressiveRendering !== undefined) progressiveRenderingEnabled = params.progressiveRendering
      if (dashboardDark) paintDashboardBackdrop()
      else if (templateSky) world.scene.three.background = templateSky
      requestFrame()
      return
    }
    // A template owns the whole picture, so it stands in for the other modes
    // rather than layering on top of them. Studio colours are highlights, so
    // they have to come off even when another template takes the scene.
    if (params.templateId !== 'studio') endStudioPaint()
    if (activeTemplate && !template) clearTemplate()
    activeTemplate = template
    activeTemplateId = template ? params.templateId : null

    if (template) {
      isRealistic = false
      isRenderLite = false
      isPbrEnabled = params.pbrMaterials !== false
      if (params.progressiveRendering !== undefined) progressiveRenderingEnabled = params.progressiveRendering

      cleanupRealisticState()
      setTemplateStreaming(true)
      applyTemplate(template, params)

      // The shared materials were already marked. Walking every mesh of a large federation compiles them all in one frame.
      if (!heavyScene()) {
        world.scene.three.traverse((child: any) => {
          if (child.isMesh && child.material) {
            const update = (m: any) => { if (m && !m.isShaderMaterial) m.needsUpdate = true }
            if (Array.isArray(child.material)) child.material.forEach(update)
            else update(child.material)
          }
        })
      }

      if (dashboardDark) paintDashboardBackdrop()
      requestFrame()
      return
    }

    isRealistic = params.realisticMode
    isRenderLite = params.renderLite === true
    isPbrEnabled = params.pbrMaterials !== false
    if (params.progressiveRendering !== undefined) progressiveRenderingEnabled = params.progressiveRendering
    cloudMat.uniforms.cloudDensity.value = params.cloudDensity
    cloudMat.uniforms.cloudColor.value.set(params.cloudColor)
    currentCloudSpeed = params.cloudSpeed
    const cloudsVisible = params.cloudsEnabled !== false && params.cloudDensity > 0
    cloudsDome.visible = cloudsVisible

    if (!params.realisticMode && params.gradientSkyEnabled !== false) {
      const top = params.gradientSkyTop ?? '#c5c5c5'
      const bottom = params.gradientSkyBottom ?? '#7e7e7e'
      applyGradientBackground(top, bottom)
    } else if (!params.realisticMode) {
      world.scene.three.background = null
    }

    if (grid) grid.visible = params.gridVisible === true
    if (smaaPass) smaaPass.enabled = params.antialiasing !== false

    if (cloudShadowPass) {
      cloudShadowPass.enabled = params.realisticMode && cloudsVisible && params.cloudShadowsEnabled !== false
      cloudShadowPass.uniforms.cloudDensity.value = params.cloudDensity
    }

    if (bokehPass) {
      bokehPass.enabled = params.dofEnabled
      if (!autoFocusEnabled && params.dofFocus !== undefined) bokehPass.uniforms['focus'].value = params.dofFocus
      if (params.dofAperture !== undefined) bokehPass.uniforms['aperture'].value = params.dofAperture
      if (params.dofMaxBlur !== undefined) bokehPass.uniforms['maxblur'].value = params.dofMaxBlur
    }
    
    if (params.autoFocus !== undefined) {
      autoFocusEnabled = params.autoFocus
    }
    
    if (ssaoPass) {
      ssaoPass.enabled = params.realisticMode && params.ambientOcclusion !== false
      // N8AO renders the scene itself; exactly one of these two must draw it
      renderPass.enabled = !ssaoPass.enabled
      if (params.aoRadius !== undefined) ssaoPass.configuration.aoRadius = params.aoRadius
      if (params.aoIntensity !== undefined) ssaoPass.configuration.intensity = params.aoIntensity
    }
    
    if (edgePass) {
      edgePass.enabled = params.realisticMode && params.outlineEdges !== false
    }
    
    if (ssrPass) {
      const ssrOn = params.realisticMode && params.ssrEnabled === true
      // A drag already under way keeps reflections off until it ends
      savedSsrEnabled = ssrOn && cameraMoving && progressiveRenderingEnabled
      ssrPass.enabled = ssrOn && !savedSsrEnabled
    }
    
    if (godRayPass) {
      godRayPass.enabled = params.realisticMode && params.godRaysEnabled === true
      if (params.godRayStrength !== undefined) godRayPass.uniforms.godRayStrength.value = params.godRayStrength
    }
    
    if (colorGradePass) {
      colorGradePass.enabled = params.realisticMode
      if (params.visualSaturation !== undefined) colorGradePass.uniforms.saturation.value = params.visualSaturation
      if (params.visualTemperature !== undefined) colorGradePass.uniforms.temperature.value = params.visualTemperature
      if (params.visualContrast !== undefined) colorGradePass.uniforms.contrast.value = params.visualContrast
      if (params.visualVignette !== undefined) colorGradePass.uniforms.vignette.value = params.visualVignette
      if (params.chromaticAberration !== undefined) colorGradePass.uniforms.chromaticAberration.value = params.chromaticAberration
    }

    if (params.realisticMode) {
      // Upgrade Lambert materials to Standard for PBR reflections
      world.scene.three.traverse((child: any) => {
        if (child.isMesh) {
          let isInvisible = false;
          if (child.material) {
            const checkMat = (m: any) => m.transparent && (m.opacity < 0.05 || m.colorWrite === false)
            if (Array.isArray(child.material)) {
               isInvisible = child.material.length > 0 && child.material.every(checkMat)
            } else {
               isInvisible = checkMat(child.material)
            }
          }

          if (isInvisible) {
             child.castShadow = false;
             child.receiveShadow = false;
             child.visible = false;
             return;
          }

          child.castShadow = true
          child.receiveShadow = true
          
          if (child.material) {
            let mapping: any = null;
            for (const [modelId, model] of fragments.models.list.entries()) {
               const map = (model as any).userData?.pbrMaterialMap;
               if (map) {
                  if (map.has(child.uuid)) mapping = map.get(child.uuid);
                  else if (map.has(child.id?.toString())) mapping = map.get(child.id?.toString());
               }
               if (mapping) break;
            }

            const convert = (mat: any) => {
              // Revert to original material if PBR is disabled
              if (!isPbrEnabled) {
                 if (mat.userData.isUpgraded && mat.userData.originalMaterial) {
                     return mat.userData.originalMaterial;
                 }
                 return mat;
              }
              
              if ((mat.isMeshLambertMaterial || mat.isMeshBasicMaterial || mat.isMeshPhongMaterial) && !mat.userData.isUpgraded) {
                let newMat;
                
                const matColor = mat.color as THREE.Color | undefined
                const isUncolored = !matColor || (matColor.r >= 0.93 && matColor.g >= 0.93 && matColor.b >= 0.93)
                
                if (mapping) {
                  const resolvedColor = isUncolored ? mapping.color : matColor
                  
                  if (mapping.isPhysical) {
                    newMat = new THREE.MeshPhysicalMaterial({
                      color: resolvedColor,
                      roughness: mapping.roughness,
                      metalness: mapping.metalness,
                      transmission: mapping.transmission || 0,
                      transparent: mapping.transparent || false,
                      opacity: mapping.opacity !== undefined ? mapping.opacity : 1.0,
                      side: mat.side,
                      map: mat.map || null
                    });
                  } else {
                    newMat = new THREE.MeshStandardMaterial({
                      color: resolvedColor,
                      roughness: mapping.roughness,
                      metalness: mapping.metalness,
                      side: mat.side,
                      transparent: mat.transparent || (mapping.opacity !== undefined && mapping.opacity < 1.0),
                      opacity: mapping.opacity !== undefined ? mapping.opacity : (mat.opacity || 1.0),
                      map: mat.map || null
                    });
                  }
                } else {
                  newMat = new THREE.MeshStandardMaterial({
                    color: mat.color,
                    roughness: 0.8,
                    metalness: 0.1,
                    side: mat.side,
                    transparent: mat.transparent,
                    opacity: mat.opacity,
                    map: mat.map || null
                  })
                }
                newMat.userData.isUpgraded = true
                newMat.userData.originalMaterial = mat

                return newMat
              }
              return mat
            }
            if (Array.isArray(child.material)) {
              for (let i = 0; i < child.material.length; i++) {
                child.material[i] = convert(child.material[i])
              }
            } else {
              child.material = convert(child.material)
            }
          }
        }
      })
      // Calculate sun position for Dubai (Lat: 25.2048, Lon: 55.2708)
      // We force the UTC date to be (timeOfDay - 4 hours) so the slider acts as Dubai Local Time (UTC+4)
      const now = new Date()
      const date = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate(), Math.floor(params.timeOfDay) - 4, (params.timeOfDay % 1) * 60, 0))
      
      const sunPos = SunCalc.getPosition(date, 25.2048, 55.2708)
      
      // Convert SunCalc degrees back to radians
      const altitudeRad = sunPos.altitude * Math.PI / 180
      const azimuthRad = sunPos.azimuth * Math.PI / 180

      const phi = Math.PI / 2 - altitudeRad
      const theta = azimuthRad + Math.PI / 2
      
      // Ensure sky does not receive shadows (prevents giant black blobs in the sky)
      if (sky) {
        sky.receiveShadow = false
        sky.castShadow = false
        sky.visible = params.skyboxEnabled !== false
        skyUniforms['turbidity'].value = params.skyTurbidity
        skyUniforms['rayleigh'].value = params.skyRayleigh
        skyUniforms['mieCoefficient'].value = params.skyMieCoefficient
        skyUniforms['mieDirectionalG'].value = params.skyMieDirectionalG
      }
      if (cloudsDome) {
        cloudsDome.receiveShadow = false
        cloudsDome.castShadow = false
      }
      
      const maxRadius = computeMaxRadius()

      // Ensure the sun is placed far enough outside the bounding box
      const sunDistance = Math.max(10000, maxRadius * 4)
      const sunPosition = new THREE.Vector3()
      sunPosition.setFromSphericalCoords(sunDistance, phi, theta)
      sky.material.uniforms['sunPosition'].value.copy(sunPosition)
      
      // We don't set rDir position here because we will update it in the render loop to follow the camera
      rDir.userData.sunOffset = sunPosition.clone()
      
      cloudMat.uniforms.sunPosition.value.copy(sunPosition)

      const shadowsOn = params.shadowsEnabled !== false
      world.renderer.three.shadowMap.enabled = shadowsOn
      world.renderer.three.shadowMap.type = THREE.PCFShadowMap
      world.renderer.three.shadowMap.autoUpdate = true
      rDir.castShadow = shadowsOn
      if (rDir.shadow.mapSize.width !== params.shadowMapSize) {
        rDir.shadow.mapSize.setScalar(params.shadowMapSize)
        // The map is allocated at the old size, so it has to go before the new one takes
        rDir.shadow.map?.dispose()
        rDir.shadow.map = null as any
      }
      world.renderer.three.toneMapping = TONE_MAPPINGS[params.toneMapping] ?? THREE.ACESFilmicToneMapping
      world.renderer.three.toneMappingExposure = params.exposure
      
      if (params.iblEnabled !== false) {
        world.scene.three.environment = envTexture
        if (params.envIntensity !== undefined) world.scene.three.environmentIntensity = params.envIntensity
        if (params.syncIblWithSun) {
          world.scene.three.environmentRotation.y = azimuthRad
        } else if (params.envRotation !== undefined) {
          world.scene.three.environmentRotation.y = params.envRotation
        }
      } else {
        world.scene.three.environment = null
      }
      
      // Dynamic Shadow Camera Scaling
      // We restrict the shadow camera coverage area to keep shadows crisp near the camera
      // while still accommodating the maximum radius of the scene for the depth planes.
      const SHADOW_COVERAGE = Math.min(maxRadius, 1500)
      rDir.shadow.camera.left = -SHADOW_COVERAGE
      rDir.shadow.camera.right = SHADOW_COVERAGE
      rDir.shadow.camera.top = SHADOW_COVERAGE
      rDir.shadow.camera.bottom = -SHADOW_COVERAGE
      rDir.shadow.camera.near = 1
      // Far plane must extend past the target by at least the radius of the scene
      rDir.shadow.camera.far = sunDistance + (maxRadius * 2)
      // Dynamically scale shadow bias to prevent acne on large scenes
      rDir.shadow.bias = -0.0005 * Math.max(1.0, maxRadius / 10000)
      rDir.shadow.camera.updateProjectionMatrix()
      
      // Add Atmospheric Fog (matches the hazy horizon)
      if (params.fogEnabled === false) {
        world.scene.three.fog = null
      } else {
        fog.color.set(params.fogColor)
        fog.density = params.fogDensity
        world.scene.three.fog = fog
      }

      if (bloomPass) {
        bloomPass.enabled = params.bloomEnabled !== false
        bloomPass.strength = params.bloomStrength
        bloomPass.radius = params.bloomRadius
        bloomPass.threshold = params.bloomThreshold
      }
      
      realisticGroup.visible = true
      if (liteDirLight.parent) liteDirLight.removeFromParent()
      rDir.intensity = params.lightIntensity
      rAmbient.intensity = params.ambientIntensity
      if (rDir.target.parent !== world.scene.three) {
        world.scene.three.add(rDir.target)
      }

      world.scene.three.traverse((child: any) => {
        if ((child.isDirectionalLight || child.isAmbientLight) && child.parent !== realisticGroup && child.parent !== templateGroup) {
          child.visible = false
        }
      })

      if (ssaoPass) {
        ssaoPass.enabled = params.realisticMode && params.ambientOcclusion !== false
        renderPass.enabled = !ssaoPass.enabled
        if (params.aoRadius !== undefined) ssaoPass.configuration.aoRadius = params.aoRadius
        if (params.aoIntensity !== undefined) ssaoPass.configuration.intensity = params.aoIntensity
      }

    } else if (params.renderLite) {
      // ── Render Lite ──────────────────────────────────────────────────────
      // Clean BIM quality: shadows + tone mapping + AO + edges + gradient bg.
      // PCFShadowMap is the standard in Three.js 169+ (PCFSoftShadowMap is deprecated).
      // We achieve softness by adjusting the shadow.radius on the light itself.
      const newShadowType = THREE.PCFShadowMap
      const shadowTypeChanged = world.renderer.three.shadowMap.type !== newShadowType
      if (shadowTypeChanged) {
        world.renderer.three.shadowMap.enabled = true
        world.renderer.three.shadowMap.type = newShadowType
        world.renderer.three.shadowMap.enabled = true
        world.renderer.three.shadowMap.needsUpdate = true
      } else {
        world.renderer.three.shadowMap.enabled = true
        if (params.shadowsEnabled !== false) world.renderer.three.shadowMap.needsUpdate = true
      }
      world.renderer.three.toneMapping = THREE.NoToneMapping
      world.renderer.three.toneMappingExposure = 1.0
      if (params.shadowsEnabled !== false) world.renderer.three.shadowMap.needsUpdate = true
      world.scene.three.environment = null
      world.scene.three.fog = null

      if (params.gradientSkyEnabled === false) {
        world.scene.three.background = null
      }

      sky.visible = false
      cloudsDome.visible = false
      if (bloomPass) bloomPass.enabled = false
      if (godRayPass) godRayPass.enabled = false
      if (ssrPass) ssrPass.enabled = false
      savedSsrEnabled = false
      if (bokehPass) bokehPass.enabled = false
      if (colorGradePass) colorGradePass.enabled = false
      if (cloudShadowPass) cloudShadowPass.enabled = false

      if (ssaoPass) {
        const aoOn = params.ambientOcclusion !== false
        savedAoEnabled = aoOn
        ssaoPass.enabled = !cameraMoving && aoOn
        renderPass.enabled = !ssaoPass.enabled
        ssaoPass.configuration.aoRadius = 50.0
        ssaoPass.configuration.intensity = 1.0
      }

      // Edge outlines
      if (edgePass) {
        const edgeOn = params.outlineEdges !== false
        savedEdgeEnabled = edgeOn
        edgePass.enabled = !cameraMoving && edgeOn
      }

      realisticGroup.visible = false

      if (liteDirLight.parent !== world.scene.three) {
        world.scene.three.add(liteDirLight)
      }
      liteDirLight.visible = true
      liteDirLight.castShadow = params.shadowsEnabled !== false

      if (liteDirLight.castShadow) {
        // Use PCFShadowMap unconditionally, adjust radius for softness
        const newShadowType = THREE.PCFShadowMap
        if (world.renderer.three.shadowMap.type !== newShadowType) {
          world.renderer.three.shadowMap.enabled = true
          world.renderer.three.shadowMap.type = newShadowType
        }
        
        const maxRadius = computeMaxRadius()

        // Dynamically scale the shadow camera to cover the scene
        const SHADOW_COVERAGE = Math.min(maxRadius, 1500)
        liteDirLight.shadow.camera.left = -SHADOW_COVERAGE
        liteDirLight.shadow.camera.right = SHADOW_COVERAGE
        liteDirLight.shadow.camera.top = SHADOW_COVERAGE
        liteDirLight.shadow.camera.bottom = -SHADOW_COVERAGE
        liteDirLight.shadow.camera.near = 1
        liteDirLight.shadow.camera.far = 1000 + (maxRadius * 2)
        liteDirLight.shadow.bias = -0.0005 * Math.max(1.0, maxRadius / 10000)
        liteDirLight.shadow.radius = params.softShadows ? 4 : 1
        liteDirLight.shadow.camera.updateProjectionMatrix()
        
        world.renderer.three.shadowMap.enabled = true
        world.renderer.three.shadowMap.needsUpdate = true
        // Ensure all loaded meshes cast and receive shadows
        world.scene.three.traverse((child: any) => {
          if (child.isMesh && child.name !== 'ShadowCatcherPlane') {
            child.castShadow = true
            child.receiveShadow = true
          }
        })
      } else {
        world.renderer.three.shadowMap.enabled = true
      }

      world.scene.three.traverse((child: any) => {
        if ((child.isAmbientLight || child.isHemisphereLight) && child.parent !== realisticGroup && child.parent !== templateGroup) {
          child.visible = true
        }
      })
    } else {
      if (liteDirLight.parent) liteDirLight.removeFromParent()
      world.renderer.three.shadowMap.enabled = true
      world.renderer.three.toneMapping = THREE.NoToneMapping
      world.renderer.three.toneMappingExposure = 1.0
      world.scene.three.environment = null
      world.scene.three.fog = null
      
      if (bloomPass) bloomPass.enabled = false
      if (godRayPass) godRayPass.enabled = false
      if (edgePass) edgePass.enabled = false
      
      realisticGroup.visible = false

      world.scene.three.traverse((child: any) => {
        if ((child.isDirectionalLight || child.isAmbientLight) && child.parent !== realisticGroup && child.parent !== templateGroup) {
          child.visible = true
        }
      })
    }

    world.scene.three.traverse((child: any) => {
      if (child.isMesh && child.material) {
        const update = (m: any) => { if (m && !m.isShaderMaterial) m.needsUpdate = true }
        if (Array.isArray(child.material)) child.material.forEach(update)
        else update(child.material)
      }
    })
    if (dashboardDark) paintDashboardBackdrop()
    if (settlingSince) pauseHeavyPasses()
    requestFrame()
  }

  const setDashboardDark = (on: boolean) => {
    if (dashboardDark === on) return
    dashboardDark = on
    if (on) {
      paintDashboardBackdrop()
      requestFrame()
      return
    }
    if (lastLighting) setLightingParams(lastLighting)
  }

  // The engine starts on the project's own look. A template is applied at the end of this function: it needs
  // the camera, the composer and its passes, and the fragments manager, none of which exist yet.
  setLightingParams({ ...RENDER_DEFAULTS, templateId: 'default' })

  world.camera = new OBC.SimpleCamera(components)

  if (world.camera.three instanceof THREE.PerspectiveCamera || world.camera.three instanceof THREE.OrthographicCamera) {
    world.camera.three.near = 0.1
    world.camera.three.far = 200000
    world.camera.three.updateProjectionMatrix()
  }

  if (world.camera.controls) {
    world.camera.controls.maxDistance = Infinity
    world.camera.controls.minDistance = 2
    world.camera.controls.dollySpeed = 2
    world.camera.controls.truckSpeed = 2
    world.camera.controls.infinityDolly = true
  }

  world.camera.controls.setLookAt(50, 30, 50, 0, 0, 0)

  // Orbit, dolly and fit all set this flag. Waking from the flag means a parked
  // view still animates when the camera is moved from a button rather than a drag.
  {
    const controls = world.camera.controls as unknown as { _needsUpdate?: boolean }
    let controlsDirty = !!controls._needsUpdate
    Object.defineProperty(controls, '_needsUpdate', {
      configurable: true,
      enumerable: true,
      get: () => controlsDirty,
      set: (value: boolean) => {
        controlsDirty = value
        if (value) requestFrame()
      },
    })
  }

  // Postprocessing (SMAA). Logical size is CSS pixels; the composer applies the cap.
  const composer = new EffectComposer(world.renderer.three)
  const composerCss = world.renderer.three.getSize(new THREE.Vector2())
  const composerBuffer = world.renderer.three.getDrawingBufferSize(new THREE.Vector2())

  composer.renderTarget1.depthTexture = new THREE.DepthTexture(composerCss.x, composerCss.y)
  composer.renderTarget1.depthBuffer = true
  composer.renderTarget2.depthTexture = new THREE.DepthTexture(composerCss.x, composerCss.y)
  composer.renderTarget2.depthBuffer = true
  composer.setSize(composerCss.x, composerCss.y)
  
  renderPass = new RenderPass(world.scene.three, world.camera.three)
  composer.addPass(renderPass)

  // Ambient Occlusion (N8AO)
  // N8AO is a WebGL program; the WebGPU test runs without effects, so it gets the same inert pass as the rest
  ssaoPass = WEBGPU
    ? new RenderPass(world.scene.three, world.camera.three)
    : new N8AOPass(world.scene.three, world.camera.three, composerCss.x, composerCss.y)
  ssaoPass.configuration.aoRadius = 16.0        // Tight — just at corners/crevices (in pixels since screenSpaceRadius is true)
  ssaoPass.configuration.intensity = 0.5         // Very subtle
  ssaoPass.configuration.aoSamples = 16          // Lower samples = better FPS
  ssaoPass.configuration.denoiseSamples = 4
  ssaoPass.configuration.denoiseRadius = 8
  ssaoPass.configuration.distanceFalloff = 1.0
  ssaoPass.configuration.screenSpaceRadius = true // Radius in screen pixels
  ssaoPass.configuration.halfRes = false // Disabled halfRes to fix ANGLE washout bug on Windows
  if (ssaoPass.configuration.gammaCorrection !== undefined) ssaoPass.configuration.gammaCorrection = false
  // Detection walks the scene every frame, and transparency-aware AO draws every transparent mesh a second time
  ssaoPass.autoDetectTransparency = false
  ssaoPass.configuration.transparencyAware = false
  ssaoPass.enabled = false
  renderPass.enabled = !ssaoPass.enabled
  composer.addPass(ssaoPass)

  // Bloom Pass
  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(composerCss.x, composerCss.y),
    0.15,  // strength
    0.4,   // radius
    1.5    // threshold
  )
  bloomPass.enabled = false
  composer.addPass(bloomPass)

  // Cloud Shadow Post-Processing Pass
  cloudShadowPass = new ShaderPass(CloudShadowShader)
  cloudShadowPass.enabled = false
  composer.addPass(cloudShadowPass)

  ssrPass = new SSRPass({
    renderer: world.renderer.three,
    scene: world.scene.three,
    camera: world.camera.three,
    width: composerCss.x,
    height: composerCss.y,
    groundReflector: null,
    selects: null
  })
  ssrPass.enabled = false
  ssrPass.maxDistance = 10000
  ssrPass.opacity = 0.8
  ssrPass.thickness = 100
  composer.addPass(ssrPass)

  // God Rays
  godRayPass = new ShaderPass(GodRayShader)
  godRayPass.enabled = false

  // Unified Scene Depth RT for post-processing
  const sceneDepthW = composerBuffer.x
  const sceneDepthH = composerBuffer.y
  sceneDepthRT = new THREE.WebGLRenderTarget(sceneDepthW, sceneDepthH)
  sceneDepthRT.depthBuffer = true
  sceneDepthRT.depthTexture = new THREE.DepthTexture(sceneDepthW, sceneDepthH)
  sceneDepthRT.depthTexture.format = THREE.DepthFormat
  sceneDepthRT.depthTexture.type = THREE.UnsignedIntType // Upgraded to 32-bit to fix grazing angle pixelation
  
  godRayPass.uniforms.tDepth.value = sceneDepthRT.depthTexture
  composer.addPass(godRayPass)

  colorGradePass = new ShaderPass(ColorGradeShader)
  colorGradePass.enabled = false
  composer.addPass(colorGradePass)

  // Custom Edge Outline Pass
  edgePass = new ShaderPass(CustomEdgeShader)
  edgePass.enabled = false
  edgePass.uniforms.tDepth.value = sceneDepthRT.depthTexture
  edgePass.uniforms.resolution.value.copy(composerBuffer)
  composer.addPass(edgePass)

  // SMAA Pass. setSize wants drawing-buffer pixels, the same cap as the renderer.
  smaaPass = new SMAAPass()
  smaaPass.setSize(composerBuffer.x, composerBuffer.y)
  composer.addPass(smaaPass)

  const outputPass = new OutputPass()
  composer.addPass(outputPass)
  
  bokehPass = new BokehPass(world.scene.three, world.camera.three, {
    focus: 2000.0,
    aperture: 0.0001,
    maxblur: 0.01
  })
  bokehPass.enabled = false
  composer.addPass(bokehPass)

  // Which passes are live is the first thing to check when a frame comes out wrong,
  // and the composer is a closure otherwise. Never attached in a production build.
  if (import.meta.env.DEV) {
    ;(world as any).__passes = () => (templateComposer ?? composer).passes
  }

  const parkStudioComposer = () => {
    if (studioComposerParked) return
    composer.setSize(1, 1)
    smaaPass.setSize(1, 1)
    ssaoPass?.setSize?.(1, 1)
    bloomPass?.setSize(1, 1)
    ssrPass?.setSize?.(1, 1)
    bokehPass?.setSize?.(1, 1)
    sceneDepthRT.setSize(1, 1)
    studioComposerParked = true
  }

  const unparkStudioComposer = () => {
    if (!studioComposerParked) return
    studioComposerParked = false
    const css = world.renderer.three.getSize(new THREE.Vector2())
    const ratio = cappedPixelRatio()
    composer.setPixelRatio(ratio)
    composer.setSize(css.x, css.y)
    const buffer = world.renderer.three.getDrawingBufferSize(new THREE.Vector2())
    smaaPass.setSize(buffer.x, buffer.y)
    if (typeof ssaoPass?.setSize === 'function') ssaoPass.setSize(css.x, css.y)
    if (bloomPass) bloomPass.setSize(css.x, css.y)
    if (typeof ssrPass?.setSize === 'function') ssrPass.setSize(css.x, css.y)
    if (typeof bokehPass?.setSize === 'function') bokehPass.setSize(css.x, css.y)
    if (edgePass) edgePass.uniforms.resolution.value.copy(buffer)
    sceneDepthRT.setSize(buffer.x, buffer.y)
  }

  const clock = new THREE.Clock()
  const depthMaterial = new THREE.MeshDepthMaterial()
  const defaultUpdate = world.renderer.update.bind(world.renderer)

  // WebGPU: a view style's colour grade (the WebGL build runs it in the template's effects chain).
  // Made on first use, so a project that never picks a graded style never pays for its frame.
  let webgpuGrade: WebgpuTemplateGrade | null = null
  const thatOpenRenderer = world.renderer as unknown as {
    _webgpuInitialized: boolean
    syncWebGPUClipping(scene: THREE.Object3D): void
  }
  /** That Open's own update, with the scene drawn graded. Same order: clipping, before, draw, after. */
  const drawGradedWebgpu = (frame: TemplateScene['frame'], grade: NonNullable<TemplateScene['frame']['grade']>) => {
    if (!thatOpenRenderer._webgpuInitialized) return
    rendererNeedsUpdate = false
    world.renderer.onBeforeUpdate.trigger(world.renderer)
    const scene = world.scene.three
    thatOpenRenderer.syncWebGPUClipping(scene)
    webgpuGrade ??= createWebgpuTemplateGrade(world.renderer.three, webgpuAoNodes)
    // Fewer pixels while the view moves and frames come slowly, as the WebGL template chain does
    const now = performance.now()
    const moving = progressiveRenderingEnabled && (cameraMoving || now - cameraChangedAt < MOTION_SETTLE_MS)
    trackMotionFrame(moving, now)
    // No soft shading or ink lines while the view moves or settles, as in the WebGL template chain
    const light = moving || settlingSince > 0
    paceTemplateSun(light, now)
    const effects = light ? {} : { ao: frame.ao ? { ...frame.ao, half: heavyScene() } : null, ink: frame.ink }
    // Multisampled like the WebGL template frame, except a large federation, where the buffer is what runs out
    webgpuGrade.render(scene, world.camera.three, grade, heavyScene() ? 0 : 4, moving ? motionScale : 1, effects)
    world.renderer.onAfterUpdate.trigger(world.renderer)
  }

  // Clouds and a focus pull are the only things that move while the camera is still.
  // God rays and a template sky do not, so an idle view can stop requesting frames.
  const keepsDrawing = () => {
    if (cameraMoving) return true
    if (performance.now() < viewFreshUntil) return true
    if (
      isRealistic &&
      cloudsDome.visible &&
      currentCloudSpeed > 0 &&
      (cloudMat.uniforms.cloudDensity.value as number) > 0
    ) return true
    if (autoFocusEnabled && bokehPass?.enabled && !focusSettled) return true
    return false
  }

  const settleFrame = () => {
    const followCamera = cameraChanged
    cameraChanged = false
    if (keepsDrawing() || frameDirty || rendererNeedsUpdate) {
      if (!rendererNeedsUpdate) rendererNeedsUpdate = true
      return
    }
    if (followCamera) return
    components.enabled = false
    parkedSinceTemplateFrame = true
  }

  /** A template's sun follows the view's target. Its shadow is redrawn on a full frame once the scene or the sun
   *  has changed, at most once per SHADOW_GAP_MS, and not while the view moves (`light`). */
  const paceTemplateSun = (light: boolean, now: number) => {
    if (tSun.userData.sunOffset && world.camera.controls) {
      const target = new THREE.Vector3()
      world.camera.controls.getTarget(target)
      tSun.target.position.copy(target)
      tSun.position.copy(target).add(tSun.userData.sunOffset)
      if (tSun.castShadow) tSun.shadow.camera.updateProjectionMatrix()
    }

    const shadowMap = world.renderer.three.shadowMap
    shadowMap.autoUpdate = false
    if (tSun.castShadow && !light && (sceneRequested || !tSun.position.equals(shadowSunAt))) {
      const wait = shadowDrawnAt + SHADOW_GAP_MS - now
      if (wait <= 0) {
        shadowMap.needsUpdate = true
        shadowDrawnAt = now
        sceneRequested = false
        shadowSunAt.copy(tSun.position)
      } else if (!shadowTimer) {
        shadowTimer = setTimeout(() => {
          shadowTimer = null
          requestFrame()
        }, wait + 5)
      }
    }
    if (WEBGPU) passShadowFlagsToLights()
  }

  // WebGPU reads each light's own shadow flags, not the renderer's shadowMap ones
  const shadowLights = [tSun, rDir, liteDirLight]
  let webgpuShadowsPaced = false
  const passShadowFlagsToLights = () => {
    const shadowMap = world.renderer.three.shadowMap
    for (const lightSource of shadowLights) {
      lightSource.shadow.autoUpdate = false
      if (shadowMap.needsUpdate) lightSource.shadow.needsUpdate = true
    }
    shadowMap.needsUpdate = false
    webgpuShadowsPaced = true
  }
  /** Out of a template the other modes draw their shadows every frame again */
  const unpaceWebgpuShadows = () => {
    if (!webgpuShadowsPaced) return
    for (const lightSource of shadowLights) lightSource.shadow.autoUpdate = true
    webgpuShadowsPaced = false
  }

  world.renderer.update = () => {
    if (!world.renderer.enabled || !world.renderer.currentWorld) return

    const shouldDraw = rendererNeedsUpdate || frameDirty || cameraChanged || keepsDrawing()
    frameDirty = false
    rendererNeedsUpdate = false
    if (world.renderer.mode === OBC.RendererMode.MANUAL && !shouldDraw) {
      cameraChanged = false
      components.enabled = false
      parkedSinceTemplateFrame = true
      return
    }

    const delta = clock.getDelta()

    // The WebGPU build has no effects chain yet. A style with a colour grade (and its sky behind) is
    // drawn graded; everything else goes through That Open's own update, which waits for the WebGPU
    // device and applies the section planes, which WebGPU needs per material.
    if (WEBGPU) {
      const grade = activeTemplate?.frame.grade
      if (activeTemplate && grade && world.scene.three.background) {
        drawGradedWebgpu(activeTemplate.frame, grade)
      } else {
        unpaceWebgpuShadows()
        rendererNeedsUpdate = true
        defaultUpdate()
      }
      settleFrame()
      return
    }

    // A template renders through its own chain and touches none of the studio's
    if (activeTemplate && templateComposer) {
      // The LOD worker streams geometry in chunks, placing LOD boxes (LODMesh) in
      // the model's direct children while full geometry arrives. Because these
      // are generated dynamically and don't go through our onItemSet material
      // hooks, we quickly hide them here before rendering so they don't appear
      // as black blocks against the template sky.
      for (const model of fragments.models.list.values()) {
        const object = model.object || (model as any).mesh
        if (object && object.children) {
          for (let i = 0; i < object.children.length; i++) {
            const child = object.children[i]
            if (child.material) {
              const matArray = Array.isArray(child.material) ? child.material : [child.material]
              if (matArray.some(m => m && m.isLodMaterial)) {
                child.visible = false
              }
            }
          }
        }
      }

      const scene = world.scene.three
      const camera = world.camera.three
      // The camera object is swapped when the projection changes, and the passes
      // each hold their own reference to it
      if (templateRenderPass) {
        templateRenderPass.scene = scene
        templateRenderPass.camera = camera
      }
      if (templateAoPass) templateAoPass.camera = camera
      templateInkPass?.view(scene, camera)

      // No occlusion or edges while the view moves, or without a GPU while frames follow each other; fewer pixels while moving
      const now = performance.now()
      const moving = progressiveRenderingEnabled && (cameraMoving || now - cameraChangedAt < MOTION_SETTLE_MS)
      const burst = softwareGl && progressiveRenderingEnabled && !parkedSinceTemplateFrame
      parkedSinceTemplateFrame = false
      const light = moving || burst || settlingSince > 0
      if (templateAoPass) templateAoPass.enabled = !light
      if (templateInkPass) templateInkPass.enabled = !light
      trackMotionFrame(moving, now)
      scaleTemplateFrame(moving ? motionScale : 1)
      if (burst && !moving) {
        // The full frame once the loop has had a quiet moment
        if (fullFrameTimer) clearTimeout(fullFrameTimer)
        fullFrameTimer = setTimeout(() => {
          fullFrameTimer = null
          requestFrame()
        }, 200)
      }

      paceTemplateSun(light, now)

      world.renderer.onBeforeUpdate.trigger(world.renderer)
      templateComposer.render()
      world.renderer.onAfterUpdate.trigger(world.renderer)
      settleFrame()
      return
    }

    if (isRealistic || isRenderLite) {
      cloudMat.uniforms.time.value += delta * currentCloudSpeed

      if (cloudShadowPass && cloudShadowPass.enabled) {
        cloudShadowPass.uniforms.tDepth.value = sceneDepthRT.depthTexture
        cloudShadowPass.uniforms.time.value = cloudMat.uniforms.time.value
        cloudShadowPass.uniforms.sunPosition.value = cloudMat.uniforms.sunPosition.value
        cloudShadowPass.uniforms.cameraNear.value = world.camera.three.near
        cloudShadowPass.uniforms.cameraFar.value = world.camera.three.far
        cloudShadowPass.uniforms.projectionMatrixInverse.value.copy(world.camera.three.projectionMatrixInverse)
        cloudShadowPass.uniforms.viewMatrixInverse.value.copy(world.camera.three.matrixWorld)
      }
      
      if (godRayPass && godRayPass.enabled && rDir.userData.sunOffset) {
        const sunWorld = new THREE.Vector3().copy(rDir.userData.sunOffset).normalize().multiplyScalar(1000)
        const sunClip  = sunWorld.clone().project(world.camera.three)
        godRayPass.uniforms.sunPositionScreen.value.set(
          (sunClip.x + 1) * 0.5,
          (sunClip.y + 1) * 0.5
        )
        const sunDir = new THREE.Vector3().copy(rDir.userData.sunOffset).normalize()
        godRayPass.uniforms.sunElevation.value = sunDir.y
      }
      
      if (edgePass && edgePass.enabled) {
         edgePass.uniforms.cameraNear.value = world.camera.three.near
         edgePass.uniforms.cameraFar.value = world.camera.three.far
      }
      
      // Auto-focus
      if (autoFocusEnabled && bokehPass && bokehPass.enabled && world.camera.controls) {
        const focusTarget = new THREE.Vector3()
        world.camera.controls.getTarget(focusTarget)
        const dist = world.camera.three.position.distanceTo(focusTarget)
        const focus = THREE.MathUtils.lerp(
          bokehPass.uniforms['focus'].value as number,
          dist,
          Math.min(delta * 3.0, 1.0)
        )
        bokehPass.uniforms['focus'].value = focus
        focusSettled = Math.abs(focus - dist) < 0.5
      } else {
        focusSettled = true
      }
      
      const activeDirLight = isRenderLite ? liteDirLight : rDir
      if (activeDirLight.userData.sunOffset && world.camera.controls) {
        const target = new THREE.Vector3()
        world.camera.controls.getTarget(target)
        activeDirLight.target.position.copy(target)
        activeDirLight.position.copy(target).add(activeDirLight.userData.sunOffset)
        activeDirLight.shadow.camera.updateProjectionMatrix()
      }
      
      const needsDepth = (godRayPass && godRayPass.enabled) || (edgePass && edgePass.enabled) || (cloudShadowPass && cloudShadowPass.enabled)
      if (needsDepth) {
        const skyVisible = sky.visible
        const cloudsVisible = cloudsDome.visible
        sky.visible = false
        cloudsDome.visible = false

        // Hide transparent/invisible proxy meshes (like collision boxes) so they don't get outlined or receive shadows
        const hiddenMeshes: THREE.Mesh[] = []
        world.scene.three.traverse((child: any) => {
          if (child.isMesh && child.visible && child.material) {
            let isInvisible = false
            if (child.name === 'ShadowCatcherPlane') {
              isInvisible = true
            } else {
              const checkMat = (m: any) => {
                if (m.transparent && m.opacity < 0.05) return true
                if (m.colorWrite === false) return true
                return false
              }
              if (Array.isArray(child.material)) {
                isInvisible = child.material.length > 0 && child.material.every(checkMat)
              } else {
                isInvisible = checkMat(child.material)
              }
            }
            if (isInvisible) {
              child.visible = false
              hiddenMeshes.push(child)
            }
          }
        })

        // The depth material ignores lighting, so the shadow map cannot affect this pass
        const shadowAutoUpdate = world.renderer.three.shadowMap.autoUpdate
        world.renderer.three.shadowMap.autoUpdate = false
        world.scene.three.overrideMaterial = depthMaterial
        world.renderer.three.setRenderTarget(sceneDepthRT)
        world.renderer.three.clear()
        world.renderer.three.render(world.scene.three, world.camera.three)
        world.renderer.three.setRenderTarget(null)
        world.scene.three.overrideMaterial = null
        world.renderer.three.shadowMap.autoUpdate = shadowAutoUpdate

        sky.visible = skyVisible
        cloudsDome.visible = cloudsVisible
        hiddenMeshes.forEach(m => { m.visible = true })
      }

      world.renderer.onBeforeUpdate.trigger(world.renderer)
      composer.render()
      world.renderer.onAfterUpdate.trigger(world.renderer)
      settleFrame()
    } else {
      // defaultUpdate itself skips the draw when manual mode has a clear flag.
      rendererNeedsUpdate = true
      defaultUpdate()
      settleFrame()
    }
  }

  world.renderer.onResize.add((size: THREE.Vector2) => {
    if (world.camera.three instanceof THREE.PerspectiveCamera) {
      world.camera.three.aspect = size.x / size.y
      world.camera.three.updateProjectionMatrix()
    }
    const ratio = cappedPixelRatio()
    if (world.renderer.three.getPixelRatio() !== ratio) {
      world.renderer.three.setPixelRatio(ratio)
    }
    if (activeTemplate) {
      if (!studioComposerParked) parkStudioComposer()
      scaleTemplateFrame(1)
      if (templateAoPass) {
        const { w, h } = templatePixelSize(1)
        templateAoPass.setSize(w, h)
      }
      if (templateInkPass) {
        const { w, h } = templatePixelSize(1)
        templateInkPass.setSize(w, h)
      }
    } else {
      composer.setPixelRatio(ratio)
      composer.setSize(size.x, size.y)
      const buffer = world.renderer.three.getDrawingBufferSize(new THREE.Vector2())
      smaaPass.setSize(buffer.x, buffer.y)
      if (ssaoPass && typeof ssaoPass.setSize === 'function') ssaoPass.setSize(size.x, size.y)
      if (bloomPass) bloomPass.setSize(size.x, size.y)
      if (edgePass) edgePass.uniforms.resolution.value.copy(buffer)
      if (sceneDepthRT) sceneDepthRT.setSize(buffer.x, buffer.y)
    }
    requestFrame()
  })

  // Schedule the next frame only while the loop is still enabled. Parking inside
  // the renderer update therefore does not leave an empty frame behind.
  runLoop = () => {
    if (!components.enabled || inLoop) return
    inLoop = true
    try {
      beforeFrame()
      const timer = (components as unknown as { _timer: THREE.Timer })._timer
      timer.update()
      // A frame that took seconds would jump a camera transition to its end in one step, and camera-controls then never reports 'rest'
      const delta = Math.min(timer.getDelta(), 0.5)
      for (const component of components.list.values()) {
        if (component.enabled && component.isUpdateable()) component.update(delta)
      }
    } finally {
      inLoop = false
    }
    // A tile or a control can ask for a frame after the renderer has already parked.
    if (!components.enabled && (rendererNeedsUpdate || frameDirty)) components.enabled = true
    if (components.enabled) requestAnimationFrame(runLoop)
  }
  ;(components as unknown as { update: () => void }).update = runLoop

  rendererNeedsUpdate = true
  loopReady = true
  components.init()


  const grids = components.get(OBC.Grids)
  grid = grids.create(world)
  grid.visible = RENDER_DEFAULTS.gridVisible

  //shadow plane  
  const shadowPlaneGeo = new THREE.PlaneGeometry(10000, 10000)
  const shadowPlaneMat = new THREE.ShadowMaterial({ opacity: 0.3, depthWrite: false })
  const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat)
  shadowPlane.name = 'ShadowCatcherPlane'
  shadowPlane.rotation.x = -Math.PI / 2
  shadowPlane.position.y = -0.01 // Slightly below 0 to avoid z-fighting with floors
  shadowPlane.receiveShadow = true
  world.scene.three.add(shadowPlane)

  const fragments = new FRAGS.FragmentsModels()
  {
    // The library restarts one timer per tile it applies; this keeps its timing with one timer per batch
    const meshes = fragments.models as unknown as { _onUpdate?: () => void }
    let tileTimer: ReturnType<typeof setTimeout> | null = null
    const tilesDone = () => {
      const wait = fragments.settings.maxUpdateRate + 1 - (performance.now() - lastTileAt)
      if (wait > 0) { tileTimer = setTimeout(tilesDone, wait); return }
      tileTimer = null
      void fragments.update()
    }
    if (typeof meshes._onUpdate === 'function') {
      meshes._onUpdate = () => {
        lastTileAt = performance.now()
        if (!tileTimer) tileTimer = setTimeout(tilesDone, fragments.settings.maxUpdateRate + 1)
      }
    }
  }

  // Per-project camera tuning (ProjectMeta.navigation). The defaults are the speeds set where the camera is created.
  const NEAR_MIN = 0.1
  // camera-controls' speeds at Normal; Dashboard Settings → Navigation multiplies each once (navigationSpeeds.ts)
  const BASE_ROTATE = 1
  const BASE_TRUCK = 2
  const BASE_DOLLY = 2
  /** Orbit speed: the rotate speed, BASE_ROTATE × the Orbit multiplier (the adaptive ease applies on top, per drag) */
  let orbitSpeed = BASE_ROTATE
  let distanceNear = false
  let tileNear = false
  const nearBox = new THREE.Box3()
  let nearClear = Infinity
  let nearModelGap = 0
  /** Gap from the eye to one rendered tile's own box (the box Fragments culls it by); a tile without one counts as its whole model */
  const tileGap = (o: THREE.Object3D) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const box = mesh.geometry?.boundingBox
    if (!box || (mesh as THREE.InstancedMesh).isInstancedMesh) { nearClear = Math.min(nearClear, nearModelGap); return }
    if (box.isEmpty()) return
    nearClear = Math.min(nearClear, nearBox.copy(box).applyMatrix4(mesh.matrixWorld).distanceToPoint(world.camera.three.position))
  }
  /**
   * With distanceNearPlane, the near plane is 1/200 of the view distance (depth precision at site range),
   * but never more than half the gap between the eye and the nearest rendered tile's box, so no geometry
   * near the eye can be cut. With tileNearPlane, tiles rather than whole models: Khazna's Architecture box is the
   * whole campus, so with model boxes the near plane stays at NEAR_MIN anywhere on the site below the roofs
   * (no clipping in 120 GPU-checked poses, but no measurable flicker gain either, so it is opt-in). Run before every frame,
   * so a model moved in the Model Position panel or loaded with a saved placement is measured where it now is.
   */
  const fitNearPlane = () => {
    const cam = world.camera.three
    if (!(cam instanceof THREE.PerspectiveCamera)) return
    let near = NEAR_MIN
    if (distanceNear && !tileNear) {
      nearBox.makeEmpty()
      for (const model of fragments.models.list.values()) {
        try {
          // A placement set since the last draw is not in matrixWorld yet; this object only, not its tiles
          model.object.updateWorldMatrix(true, false)
          nearBox.union(model.box)
        } catch { /* disposed meanwhile */ }
      }
      for (const child of world.scene.three.children) {
        const id = child.userData?.modelId
        if (id && !fragments.models.list.has(id)) nearBox.expandByObject(child)
      }
      const clear = nearBox.isEmpty() ? 0 : nearBox.distanceToPoint(cam.position)
      near = Math.max(NEAR_MIN, Math.min(world.camera.controls.distance / 200, clear / 2))
    } else if (distanceNear) {
      nearClear = Infinity
      for (const model of fragments.models.list.values()) {
        try {
          // A placement set since the last draw is not in matrixWorld yet
          model.object.updateWorldMatrix(true, true)
          nearModelGap = model.box.distanceToPoint(cam.position)
          if (nearModelGap < nearClear) model.object.traverse(tileGap)
        } catch { /* disposed meanwhile */ }
      }
      for (const child of world.scene.three.children) {
        const id = child.userData?.modelId
        if (id && !fragments.models.list.has(id)) nearClear = Math.min(nearClear, nearBox.setFromObject(child).distanceToPoint(cam.position))
      }
      const clear = Number.isFinite(nearClear) ? nearClear : 0
      near = Math.max(NEAR_MIN, Math.min(world.camera.controls.distance / 200, clear / 2))
    }
    if (Math.abs(cam.near - near) > near * 0.01) {
      cam.near = near
      cam.updateProjectionMatrix()
    }
  }
  const setNavigation = (nav?: ProjectNavigation) => {
    const controls = world.camera.controls
    restorePivot()
    // a surface measured in the last project says nothing about this one
    forgetSurface()
    // One multiplier per operation, each applied once; older projects keep their shared speed (navigationSpeeds.ts)
    const speeds = navigationSpeeds(nav)
    orbitSpeed = BASE_ROTATE * speeds.orbit
    panSpeed = BASE_TRUCK * speeds.pan
    zoomSpeed = BASE_DOLLY * speeds.zoom
    controls.azimuthRotateSpeed = Math.sign(controls.azimuthRotateSpeed || 1) * orbitSpeed
    controls.polarRotateSpeed = orbitSpeed
    controls.truckSpeed = panSpeed
    controls.dollySpeed = zoomSpeed
    adaptive = nav?.adaptive !== false
    distanceNear = nav?.distanceNearPlane === true
    tileNear = nav?.tileNearPlane === true
    fitNearPlane()
    requestFrame()
  }
  beforeFrame = fitNearPlane

  /*
   * Adaptive wheel zoom (on unless navigation.adaptive is false). camera-controls moves the camera, per notch, by a share of
   * its distance to the orbit target, which can be far behind what is under the cursor: a notch towards a chair
   * with the target at the building's centre goes straight through it. Here each notch is sized on the nearer
   * of the two, the target or the model surface under the cursor; the share itself is plain zoom's at the selected
   * Zoom speed, so both modes run at that speed (no fine share up close: it made Normal feel like Very Slow). The surface is measured by the Fragments worker, so it is the one from
   * the last pause of the pointer or the last notch. A spot not measured yet counts as no farther than the nearest
   * model's box (no surface can be nearer than that); a spot measured empty (sky) as the target distance.
   * The steps of the scroll in progress are kept (zoomTrail), so scrolling back undoes them exactly (wheelZoom.ts).
   */
  const ZOOM_FINE_AT = 2    // metres: pan and orbit ease from their fine rate at or under this...
  const ZOOM_FULL_AT = 200  // metres: ...to full at or over this
  const ZOOM_FLOOR = 1.5    // metres: the distance never counts as less, so a few notches still pass through a wall
  const IS_MAC = /Mac/.test(globalThis.navigator?.platform ?? '')   // as camera-controls reads its wheel delta
  let adaptive = true
  /** Zoom speed: the dolly speed, BASE_DOLLY × the Zoom multiplier, the one place the multiplier is applied (both modes) */
  let zoomSpeed = BASE_DOLLY
  /** Pan speed: the plain truck speed, BASE_TRUCK × the Pan multiplier (the adaptive sizing applies on top, per drag) */
  let panSpeed = BASE_TRUCK
  /**
   * hit: the last probe found a surface; seen: point holds the last surface any probe found. gen: bumped by a fly-to,
   * reset view, saved view or project switch, so a probe still under way then is dropped. next: a probe that must run
   * (the one after a drag) waiting for the one under way.
   */
  const surface = { point: new THREE.Vector3(), hit: false, busy: false, seen: false, gen: 0, next: null as null | (() => void),
    /** where a probe found nothing (sky), while nothing but the wheel has moved the camera (epoch) */
    empty: null as null | { x: number, y: number, epoch: number },
    /** straight up from where the last probe was taken (ceilingFrom): the distance to a roof or ceiling, Infinity under open sky */
    ceiling: Infinity, ceilingFrom: new THREE.Vector3() }
  /** Bumped by anything but the wheel moving the camera: a drag, a fly-to, a reset or saved view, a project switch */
  let zoomEpoch = 0
  /** The steps of the scroll in progress, made with the cursor at trailAt */
  const zoomTrail: ZoomStep[] = []
  const trailAt = { x: 0, y: 0 }
  /** The camera moved by something other than the wheel: what was measured there, and the scroll's steps, no longer hold */
  const cameraMovedElsewhere = () => {
    zoomEpoch++
    surface.empty = null
    zoomTrail.length = 0
  }
  /** The camera somewhere new: no earlier measurement or drag reference holds there */
  const forgetSurface = () => {
    surface.hit = false
    surface.seen = false
    surface.gen++
    dragRef.until = 0
    cameraMovedElsewhere()
  }
  /**
   * camera: the live one, or the pose a drag is easing to; mustRun: wait for a probe under way instead of skipping;
   * measured: called once the surface at (x, y) is known (not after a fly-to, reset view or project switch)
   */
  const probeSurface = (x: number, y: number, camera = world.camera.three, mustRun = false, measured?: () => void) => {
    if (surface.busy) {
      const gen = surface.gen
      if (mustRun) surface.next = () => { if (gen === surface.gen) probeSurface(x, y, camera, true, measured) }
      return
    }
    surface.busy = true
    const gen = surface.gen
    const epoch = zoomEpoch
    const mouse = new THREE.Vector2(x, y)
    const models = [...fragments.models.list.values()].filter(m => m.object.visible)
    // and straight up from the same spot: a roof or ceiling overhead means the camera is indoors (see the orbit pivot)
    const from = camera.position.clone()
    const overhead = camera.clone()
    if (overhead instanceof THREE.PerspectiveCamera) { overhead.near = 0.01; overhead.updateProjectionMatrix() }
    overhead.up.set(0, 0, 1)
    overhead.lookAt(from.x, from.y + 1, from.z)
    overhead.updateMatrixWorld()
    const rect = viewCanvas.getBoundingClientRect()
    const centre = new THREE.Vector2(rect.left + rect.width / 2, rect.top + rect.height / 2)
    // One raycast per model at a time: a Fragments model fills its requests from shared state and posts them after an
    // await, so a second raycast on the same model in between would send the first with the second's frustum
    void Promise.all(models.map(m => m.raycast({ camera, mouse, dom: viewCanvas }).catch(() => null)))
      .then(async hits => {
        if (gen !== surface.gen) return
        let best: THREE.Vector3 | null = null
        for (const h of hits) {
          if (h?.point && (!best || h.point.distanceToSquared(camera.position) < best.distanceToSquared(camera.position))) best = h.point
        }
        surface.hit = !!best
        if (best) { surface.point.copy(best); surface.seen = true }
        surface.empty = !best && epoch === zoomEpoch ? { x, y, epoch } : null
        measured?.()
        const ups = await Promise.all(models.map(m => m.raycast({ camera: overhead, mouse: centre, dom: viewCanvas }).catch(() => null)))
        if (gen !== surface.gen) return
        let ceiling = Infinity
        for (const h of ups) if (h?.point) ceiling = Math.min(ceiling, h.point.distanceTo(from))
        surface.ceiling = ceiling
        surface.ceilingFrom.copy(from)
      })
      .finally(() => {
        surface.busy = false
        const next = surface.next
        surface.next = null
        next?.()
      })
  }
  /** The camera as it will be once the move under way has eased out (the live one when at rest) */
  const endTarget = new THREE.Vector3()
  const endCamera = () => {
    const camera = world.camera.three.clone()
    world.camera.controls.getPosition(camera.position, true)
    camera.lookAt(world.camera.controls.getTarget(endTarget, true))
    camera.updateMatrixWorld()
    return camera
  }
  /** The nearby distance the last drag was sized on; a drag starting before `until` keeps it (see onPointerDown) */
  const dragRef = { d: 0, until: 0 }
  // Pan and orbit rates ease on a log scale, from this share at 2 m up to full at 200 m. Kept near 1 (Normal): pan
  // already holds the surface under the cursor and the orbit pivot keeps the camera in the room, so a deeper ease
  // (it was 0.35 / 0.4) only made the same drag about twice as slow in a room as across the site.
  const PAN_FINE = 0.8
  const ORBIT_FINE = 0.8
  const navEase = (d: number, fine: number) =>
    fine + (1 - fine) * THREE.MathUtils.clamp(Math.log(Math.max(d, ZOOM_FINE_AT) / ZOOM_FINE_AT) / Math.log(ZOOM_FULL_AT / ZOOM_FINE_AT), 0, 1)
  const zoomEye = new THREE.Vector3()
  const zoomTarget = new THREE.Vector3()
  const zoomScreen = new THREE.Vector3()
  let zoomLastD = 0
  let zoomLastAt = -Infinity
  const underCursor = (camera: THREE.Camera, clientX: number, clientY: number) => {
    const rect = viewCanvas.getBoundingClientRect()
    zoomScreen.copy(surface.point).project(camera)
    if (zoomScreen.z > 1) return false
    const x = rect.left + (zoomScreen.x + 1) / 2 * rect.width
    const y = rect.top + (1 - zoomScreen.y) / 2 * rect.height
    return Math.hypot(clientX - x, clientY - y) < 12
  }
  /**
   * The last measured surface still lies under the cursor (within 12 px), seen from the camera now or from where it is
   * easing to (a drag's release is measured there): not after an orbit elsewhere; never after a fly-to or reset view
   */
  const surfaceUnder = (clientX: number, clientY: number) =>
    surface.hit && (underCursor(world.camera.three, clientX, clientY) || underCursor(endCamera(), clientX, clientY))
  /** Cosine of the angle between the cursor's ray and the view axis: the target distance changes by that share of a move along the ray */
  const cursorCos = (clientX: number, clientY: number) => {
    const cam = world.camera.three as THREE.PerspectiveCamera
    if (!cam.isPerspectiveCamera) return 1
    const rect = viewCanvas.getBoundingClientRect()
    const x = (clientX - rect.left) / rect.width * 2 - 1
    const y = (clientY - rect.top) / rect.height * 2 - 1
    const tv = Math.tan(THREE.MathUtils.degToRad(cam.getEffectiveFOV()) / 2)
    return 1 / Math.hypot(1, x * tv * cam.aspect, y * tv)
  }
  /** No surface of a model can be nearer than its box */
  const modelClearance = (eye: THREE.Vector3) => {
    let d = Infinity
    for (const model of fragments.models.list.values()) {
      if (model.object.visible) d = Math.min(d, model.box.distanceToPoint(eye))
    }
    return d
  }
  /**
   * The dolly speed for the coming wheel event. camera-controls turns the radius r it is heading for into
   * r * 0.95^(delta * speed), so r and the surface distance are read at the end of the damped move, not mid-way.
   * Scrolling against the steps just taken undoes them (unwindTrail); a step beyond them moves the camera along the
   * cursor's ray by a share of the distance d to what is ahead, out being the exact inverse of in.
   */
  const adaptiveDollySpeed = (e: WheelEvent) => {
    const controls = world.camera.controls
    const delta = controlsWheelDelta(e, IS_MAC)
    if (!delta) return controls.dollySpeed
    const dir: 1 | -1 = delta > 0 ? 1 : -1
    const notches = wheelNotches(e, IS_MAC)
    // The cursor moved on: the steps taken at the old spot no longer retrace anything
    if (zoomTrail.length && Math.hypot(e.clientX - trailAt.x, e.clientY - trailAt.y) > 12) zoomTrail.length = 0
    if (!zoomTrail.length) { trailAt.x = e.clientX; trailAt.y = e.clientY }
    controls.getPosition(zoomEye, true)
    const r = zoomEye.distanceTo(controls.getTarget(zoomTarget, true))
    const cos = cursorCos(e.clientX, e.clientY)
    const alongRay = r / cos   // where the cursor's ray meets the target's plane
    const empty = surface.empty
    let d = surfaceUnder(e.clientX, e.clientY) ? Math.min(alongRay, zoomEye.distanceTo(surface.point))
      : empty && empty.epoch === zoomEpoch && Math.hypot(e.clientX - empty.x, e.clientY - empty.y) < 12 ? alongRay
      : Math.min(alongRay, modelClearance(zoomEye))
    d = Math.max(ZOOM_FLOOR, d)
    // Within one scroll, the distance may grow by half per notch at most (a surface lost while backing through a
    // wall would otherwise be one big jump); it may always shrink, which only slows the notch
    const now = performance.now()
    if (now - zoomLastAt < 1000) d = Math.min(d, zoomLastD * Math.pow(1.5, Math.max(notches, 0.01)))
    zoomLastD = d
    zoomLastAt = now
    const unwound = unwindTrail(zoomTrail, notches, dir)
    let dr = unwound.dr
    if (unwound.left > 0) {
      // never past 90% of the way to the target in one event, and the trail keeps what was really asked for
      const step = Math.max(-dir * rayTravel(d, Math.min(notchShare(zoomSpeed), 0.75), unwound.left, dir) * cos, -0.9 * (r + dr))
      zoomTrail.push({ notches: unwound.left, dr: step })
      dr += step
    }
    return dollySpeedFor(r, dr, delta)
  }

  /*
   * Orbit pivot. camera-controls turns the camera round its target, so a drag of angle a moves the camera r × a: in a
   * room whose orbit target is far behind it (the building's centre, or a target left there by wheel zoom), that is tens
   * of metres, out through the walls. For such a drag the target moves onto the camera's own view axis, halfway to the
   * nearby surface but not under the controls' minimum distance (the view does not change), so the camera stays within
   * that surface's distance of where it was.
   * Once the camera stops, or the next press or wheel comes first, the target goes back to its old distance along the
   * new view axis, so zoom and pan afterwards see the same target distance as before.
   */
  const PIVOT_WITHIN = 30 // metres: only near surfaces (rooms, equipment); site and building orbits keep their target
  // ...or any surface while a roof or ceiling is overhead: a data hall is deeper than a room, and its target as far outside.
  // Under open sky (site, building and street views) there is none, so those orbits are as before.
  const INDOOR_CEILING = 60 // metres: a roof this close overhead means indoors (an atrium at most)
  /** Indoors by the last probe's look straight up, if it was taken where the camera is now (within half that height) */
  const indoors = (eye: THREE.Vector3) => surface.ceiling < INDOOR_CEILING && eye.distanceTo(surface.ceilingFrom) < Math.max(1, surface.ceiling / 2)
  const pivot = { on: false, at: new THREE.Vector3(), r: 0 }
  const pivotEye = new THREE.Vector3()
  const pivotDir = new THREE.Vector3()
  /**
   * Puts the target at distance r along the current view axis; the camera stays where it is now. moveTo + dollyTo rather
   * than setLookAt, which stands a camera that has orbited over a pole upright. Turning still under way carries on.
   */
  const retarget = (r: number) => {
    const cc = world.camera.controls
    cc.getPosition(pivotEye, false)
    cc.getTarget(pivotDir, false).sub(pivotEye).normalize().multiplyScalar(r).add(pivotEye)
    void cc.moveTo(pivotDir.x, pivotDir.y, pivotDir.z, false)
    void cc.dollyTo(r, false)
    // dollyToCursor (on in ThatOpen) takes radius - _lastDistance as the coming notch: without this, a wheel notch
    // straight after the target is put back slides the camera sideways by the whole change, towards the cursor
    ;(cc as unknown as { _lastDistance: number })._lastDistance = r
    return pivotDir
  }
  /** Not while the target itself is moving (a fly-to under way): that one carries on round its own target */
  const setPivot = (p: number, r: number) => {
    const cc = world.camera.controls
    if (cc.getTarget(pivotEye, false).distanceTo(cc.getTarget(pivotDir, true)) > 1e-3) return
    pivot.r = r
    pivot.at.copy(retarget(p))
    pivot.on = true
  }
  const restorePivot = () => {
    if (!pivot.on) return
    pivot.on = false
    const cc = world.camera.controls
    // A fly-to, reset view, saved view or project switch since then has set its own target: keep that one
    if (cc.getTarget(pivotDir, true).distanceTo(pivot.at) > 1e-3) return
    // The rest of the turn round the pivot (a fraction of the last drag) finishes at once, so it cannot carry on round
    // the far target
    cc.stop()
    retarget(pivot.r)
  }

  // A sideways drag turns a plan view clockwise, wherever it is grabbed. Read when the drag starts and kept until release.
  let removeOrbitFollow = () => {}
  {
    const controls = world.camera.controls as unknown as {
      azimuthRotateSpeed: number
      polarAngle: number
      _domElement?: HTMLElement
    }
    const doc = viewCanvas.ownerDocument
    // The dashboard wall binds the controls to its own layer, so the press is caught on the document
    const onControls = (e: Event) => e.target instanceof Node && (controls._domElement || viewCanvas).contains(e.target)
    const buttonAction = (button: number) => {
      const buttons = (world.camera.controls as unknown as { mouseButtons: Record<string, number> }).mouseButtons
      return buttons[['left', 'middle', 'right'][button]]
    }
    const ACTION = (world.camera.controls.constructor as unknown as { ACTION: { ROTATE: number, TRUCK: number } }).ACTION
    let dragging = false
    /** Bumped by each primary press, so a measurement finishing late resizes only the drag it was taken for */
    let dragId = 0
    /** One drag's orbit and pan rates from the nearby distance d (target distance r); sign: the azimuth direction read at the press */
    const sizeDrag = (button: number, d: number, r: number, sign: number) => {
      const cc = world.camera.controls
      if (button === 0) {
        // the rate eases down a little with the nearby distance: natural at site range, steadier next to equipment
        const orbit = adaptive ? navEase(d, ORBIT_FINE) : 1
        controls.azimuthRotateSpeed = sign * orbitSpeed * orbit
        cc.polarRotateSpeed = orbitSpeed * orbit
      }
      // Pan moves the surface under the cursor with it (rather than the orbit target), a little finer in rooms
      if (adaptive && buttonAction(button) === ACTION.TRUCK) {
        cc.truckSpeed = panSpeed * THREE.MathUtils.clamp(d / r, NEAR_MIN / r, 1) * navEase(d, PAN_FINE)
      }
    }
    const onPointerDown = (e: PointerEvent) => {
      if (!onControls(e)) return
      const cc = world.camera.controls
      cameraMovedElsewhere()
      if (e.isPrimary) { restorePivot(); dragging = true; dragId++ }
      // Both speeds are sized from the nearer of the orbit target and the model surface: the one under the cursor, else
      // the last one measured (pressed before the pointer rested; corrected below once measured), else the target
      let d = 0, r = 1
      let sticky = false
      if (adaptive) {
        cc.getPosition(zoomEye, true)
        r = Math.max(zoomEye.distanceTo(cc.getTarget(zoomTarget, true)), NEAR_MIN)
        d = surface.seen ? Math.min(r, zoomEye.distanceTo(surface.point)) : r
        // Drags in quick succession (the last released under 3 s ago, nothing else moving the camera since) keep its
        // distance, so dragging back returns to the same spot and the rate does not change between them; a surface
        // under half as far and at room range still takes over, so nothing moves faster next to walls and equipment
        if (e.isPrimary) {
          sticky = performance.now() < dragRef.until && (d >= dragRef.d / 2 || d >= PIVOT_WITHIN)
          if (sticky) d = Math.min(dragRef.d, r)
          dragRef.d = d
          dragRef.until = Infinity
        }
      }
      if (e.button === 0) {
        const p = Math.max(cc.minDistance, d / 2)
        if (adaptive && e.isPrimary && buttonAction(e.button) === ACTION.ROTATE && (d < PIVOT_WITHIN || indoors(zoomEye)) && p * 2 < r) setPivot(p, r)
      }
      const sign = e.button === 0 ? azimuthDragSign(controls.polarAngle) : Math.sign(controls.azimuthRotateSpeed || 1)
      sizeDrag(e.button, d, r, sign)
      // A surface measured elsewhere (a rack 1.5 m off while the cursor is on the far end of an 80 m hall) sizes the drag
      // tens of times too slow, or too fast the other way round: measure the spot pressed and resize this drag once known.
      // The pivot already set stays (moving it mid-drag would jump the view; a nearer pivot only keeps the camera closer).
      if (adaptive && e.isPrimary && !sticky && !surfaceUnder(e.clientX, e.clientY)) {
        const id = dragId, button = e.button, at = world.camera.three.clone()
        probeSurface(e.clientX, e.clientY, at, true, () => {
          if (id !== dragId || !dragging || !surface.hit) return
          dragRef.d = Math.min(r, at.position.distanceTo(surface.point))
          sizeDrag(button, dragRef.d, r, sign)
        })
      }
    }
    const onPointerUp = (e: PointerEvent) => {
      const cc = world.camera.controls
      cc.truckSpeed = panSpeed
      cc.polarRotateSpeed = orbitSpeed
      controls.azimuthRotateSpeed = Math.sign(controls.azimuthRotateSpeed || 1) * orbitSpeed
      if (!e.isPrimary || !dragging) return
      dragging = false
      dragRef.until = performance.now() + 3000
      // The surface under the pointer, seen from where the camera is easing to: a wheel notch straight after the drag,
      // the pointer not moved, is then sized on it rather than on the far target
      if (adaptive) probeSurface(e.clientX, e.clientY, endCamera(), true)
      // Held still before release: no 'sleep' is coming, so the target goes back now
      if (cc.getPosition(zoomEye, false).distanceToSquared(cc.getPosition(zoomTarget, true)) < 1e-8) restorePivot()
    }
    const onSleep = () => { if (!dragging) restorePivot() }
    world.camera.controls.addEventListener('sleep', onSleep)
    doc.addEventListener('pointerdown', onPointerDown, { capture: true })
    doc.addEventListener('pointerup', onPointerUp, { capture: true })
    doc.addEventListener('pointercancel', onPointerUp, { capture: true })
    // Adaptive zoom: the notch's speed is set before camera-controls reads it (capture) and put back after (bubble),
    // so a middle-button dolly keeps the project's speed
    const onWheelBefore = (e: WheelEvent) => {
      if (!onControls(e)) return
      restorePivot()
      dragRef.until = 0
      // ctrl + wheel is a trackpad pinch, which camera-controls turns into a lens zoom, not a dolly
      if (!adaptive || e.ctrlKey) return
      world.camera.controls.dollySpeed = adaptiveDollySpeed(e)
      probeSurface(e.clientX, e.clientY)
    }
    const onWheelAfter = () => { if (adaptive) world.camera.controls.dollySpeed = zoomSpeed }
    let probeTimer: ReturnType<typeof setTimeout> | undefined
    const onPointerMove = (e: PointerEvent) => {
      if (!adaptive || e.buttons || !onControls(e)) return
      // a scroll at another spot would retrace nothing of this one
      if (zoomTrail.length && Math.hypot(e.clientX - trailAt.x, e.clientY - trailAt.y) > 12) zoomTrail.length = 0
      clearTimeout(probeTimer)
      probeTimer = setTimeout(() => probeSurface(e.clientX, e.clientY), 50)
    }
    doc.addEventListener('wheel', onWheelBefore, { capture: true, passive: true })
    doc.addEventListener('wheel', onWheelAfter, { passive: true })
    doc.addEventListener('pointermove', onPointerMove, { passive: true })
    const restorePoles = enableOrbitOverPoles(world.camera.controls, world.camera.three)
    // A fly-to, reset view or saved view puts the camera somewhere new: forget what was measured before
    const moves = ['setLookAt', 'fitToBox', 'fitToSphere'] as const
    const cc = world.camera.controls as unknown as Record<(typeof moves)[number], (...args: unknown[]) => unknown>
    const unwrapped = moves.map(m => cc[m])
    moves.forEach((m, i) => { cc[m] = function (this: unknown, ...args: unknown[]) { forgetSurface(); return unwrapped[i].apply(this, args) } })
    removeOrbitFollow = () => {
      moves.forEach((m, i) => { cc[m] = unwrapped[i] })
      doc.removeEventListener('pointerdown', onPointerDown, { capture: true })
      doc.removeEventListener('pointerup', onPointerUp, { capture: true })
      doc.removeEventListener('pointercancel', onPointerUp, { capture: true })
      world.camera.controls.removeEventListener('sleep', onSleep)
      doc.removeEventListener('wheel', onWheelBefore, { capture: true })
      doc.removeEventListener('wheel', onWheelAfter)
      doc.removeEventListener('pointermove', onPointerMove)
      clearTimeout(probeTimer)
      restorePoles()
    }
  }

  world.camera.controls.addEventListener('update', () => {
    // Camera damping only continues while this loop is alive, so a change has to
    // both redraw and keep the next tick.
    cameraChanged = true
    cameraChangedAt = performance.now()
    fitNearPlane()
    void fragments.update()
    inCameraRequest = true
    requestFrame()
    inCameraRequest = false
    // A template's full frame (occlusion, edges, shadow) once the camera has stopped, also after a fly-to
    if (activeTemplate) {
      if (motionSettleTimer) clearTimeout(motionSettleTimer)
      motionSettleTimer = setTimeout(() => {
        motionSettleTimer = null
        requestFrame()
      }, MOTION_SETTLE_MS + 10)
    }
  })

  // Progressive Rendering
  world.camera.controls.addEventListener('controlstart', () => {
    cameraMoving = true
    requestFrame()
    if (!progressiveRenderingEnabled) return
    if (progressiveRestoreTimer) { clearTimeout(progressiveRestoreTimer); progressiveRestoreTimer = null }
    
    // Disable heavy passes during camera movement for better FPS. A template does this per frame in its render path.
    pauseHeavyPasses()
  })

  world.camera.controls.addEventListener('controlend', () => {
    cameraMoving = false
    requestFrame()
    if (!progressiveRenderingEnabled) return
    if (progressiveRestoreTimer) clearTimeout(progressiveRestoreTimer)
    progressiveRestoreTimer = setTimeout(() => {
      if (!settlingSince) resumeHeavyPasses()
      progressiveRestoreTimer = null
      requestFrame()
    }, 150)
  })

  fragments.models.materials.list.onItemSet.add(({ value: material }: any) => {
    if (!('isLodMaterial' in material && material.isLodMaterial)) {
      material.polygonOffset = true
      material.polygonOffsetUnits = 1
      // One shared offset. A unique factor per material is a unique D3D11 rasterizer state, and 4096 of those lose the context.
      material.polygonOffsetFactor = 1
      // A transparent double-sided material is otherwise drawn twice per object with needsUpdate in between, re-picking its shader each time
      material.forceSinglePass = true
    }
    // Materials are made as tiles arrive, so the template has to be put on each
    // one as it appears, not only when the template changes
    if (activeTemplate) {
      dressMaterial(material, activeTemplate.surfaces, templateEnv, templateBase)
    }
    requestFrame()
  })
  
  // Fragments ends every periodic refresh with onViewUpdated, even with no tile changed; only a changed tile needs a frame
  let tilesChanged = true
  {
    const meshes = fragments.models as unknown as { processTileRequest?: (request: { tileRequestClass: number }) => void }
    const processTile = meshes.processTileRequest
    if (typeof processTile === 'function') {
      meshes.processTileRequest = function (request) {
        if (request?.tileRequestClass !== FRAGS.TileRequestClass.FINISH) tilesChanged = true
        return processTile.call(this, request)
      }
    }
  }

  fragments.models.list.onItemSet.add(async ({ value: model }: any) => {
    // Tiles land after the camera has already stopped. This is what wakes a
    // parked view so the new geometry is actually shown.
    model.onViewUpdated?.add?.(() => {
      if (!tilesChanged) return
      tilesChanged = false
      viewFreshUntil = performance.now() + 150
      requestFrame()
    })
    requestFrame()
    model.traverse?.((child: any) => {
      if (child.isMesh) {
        child.castShadow = true
        child.receiveShadow = true
      }
    })

    /* Category scans share the worker that is parsing the next file. */
    const hideRoomsWhenFree = () => {
      if (useLoadingProgressStore.getState().sessionActive) {
        setTimeout(hideRoomsWhenFree, 400)
        return
      }
      void hideRoomVolumes(model)
    }
    hideRoomsWhenFree()

    // A model arriving under a template has to be pinned to full geometry like the
    // ones already in, and stripped of the items a template does not draw
    if (activeTemplate) {
      setTemplateStreaming(true)
      /* Category scans share the worker that is parsing the next file. */
      const hideWhenFree = () => {
        if (useLoadingProgressStore.getState().sessionActive) {
          setTimeout(hideWhenFree, 400)
          return
        }
        void hideNonPhysical(model.modelId)
      }
      hideWhenFree()
      if (studioActive) paintStudio(model)
    }
    
    // Async compute PBR mapping
    model.userData = model.userData || {};
    model.userData.pbrMaterialMap = new Map<string, any>();
    
    if (typeof model.getCategories === 'function' && typeof model.getItemsByQuery === 'function') {
      const scanPbr = async () => {
        if (useLoadingProgressStore.getState().sessionActive) {
          setTimeout(scanPbr, 400)
          return
        }
        try {
          const categories = await model.getCategories();
          for (const mapping of PBR_MATERIAL_MAPPINGS) {
            const matchingCats = categories.filter((c: string) => c.match(mapping.category));
            if (matchingCats.length > 0) {
              const regexCats = matchingCats.map((c: string) => new RegExp(`^${c}$`));
              const items = await model.getItemsByQuery({ categories: regexCats });
              if (items && items.length > 0 && typeof model.getFragmentMap === 'function') {
                const fragMap = model.getFragmentMap(items);
                for (const fragId in fragMap) {
                   if (!model.userData.pbrMaterialMap.has(fragId)) {
                     model.userData.pbrMaterialMap.set(fragId, mapping);
                   }
                }
              }
            }
          }
          
          if (isRealistic) {
             model.traverse?.((child: any) => {
                if (child.isMesh && child.material) {
                    const map = model.userData.pbrMaterialMap;
                    let mapping: any = null;
                    if (map.has(child.uuid)) mapping = map.get(child.uuid);
                    else if (map.has(child.id?.toString())) mapping = map.get(child.id?.toString());
                    
                    const convert = (mat: any) => {
                       if (!isPbrEnabled) {
                          if (mat.userData.isUpgraded && mat.userData.originalMaterial) return mat.userData.originalMaterial;
                          return mat;
                       }
                       
                       if ((mat.isMeshLambertMaterial || mat.isMeshBasicMaterial || mat.isMeshPhongMaterial) && !mat.userData.isUpgraded) {
                          let newMat;
                          if (mapping) {
                            if (mapping.isPhysical) {
                              newMat = new THREE.MeshPhysicalMaterial({
                                color: mapping.color,
                                roughness: mapping.roughness,
                                metalness: mapping.metalness,
                                transmission: mapping.transmission || 0,
                                transparent: mapping.transparent || false,
                                opacity: mapping.opacity !== undefined ? mapping.opacity : 1.0,
                                side: mat.side,
                                map: mat.map || null
                              });
                            } else {
                              newMat = new THREE.MeshStandardMaterial({
                                color: mapping.color,
                                roughness: mapping.roughness,
                                metalness: mapping.metalness,
                                side: mat.side,
                                transparent: mat.transparent || (mapping.opacity !== undefined && mapping.opacity < 1.0),
                                opacity: mapping.opacity !== undefined ? mapping.opacity : (mat.opacity || 1.0),
                                map: mat.map || null
                              });
                            }
                          } else {
                            newMat = new THREE.MeshStandardMaterial({
                              color: mat.color,
                              roughness: 0.8,
                              metalness: 0.1,
                              side: mat.side,
                              transparent: mat.transparent,
                              opacity: mat.opacity,
                              map: mat.map || null
                            });
                          }
                          newMat.userData.isUpgraded = true;
                          newMat.userData.originalMaterial = mat;
                          return newMat;
                       }
                       return mat;
                    };
                    if (Array.isArray(child.material)) {
              for (let i = 0; i < child.material.length; i++) {
                child.material[i] = convert(child.material[i])
              }
            } else {
              child.material = convert(child.material)
            };
                }
             });
          }
        } catch (err: any) {
          if (!err.message?.includes('Model not found')) {
            console.warn('Could not compute PBR map for model', err);
          }
        }
      }
      setTimeout(scanPbr, 2000) // after the worker has the model, and after the load session
    }
  })

  const dispose = async () => {
    loopReady = false
    if (settleTimer) clearTimeout(settleTimer)
    components.enabled = false
    removeOrbitFollow()
    darkBackdrop.dispose()
    viewCanvas.removeEventListener('webglcontextlost', onContextLost)
    viewCanvas.removeEventListener('webglcontextrestored', onContextRestored)
    viewCanvas.removeEventListener('pointerdown', onUserInput)
    viewCanvas.removeEventListener('wheel', onUserInput)
    pixelRatioMedia?.removeEventListener('change', onPixelRatioChange)
    const ids = [...fragments.models.list.values()].map((m: any) => m.modelId)
    await Promise.all(ids.map((id: string) => fragments.disposeModel(id)))
    depthMaterial.dispose()
    templateSky?.dispose()
    templateEnv?.dispose()
    disposeTemplateComposer()
    webgpuGrade?.dispose()
    components.dispose()
  }

  // Everything a template reads is built now
  if (RENDER_DEFAULTS.templateId !== 'default') setLightingParams(RENDER_DEFAULTS)

  const settleView = () => {
    if (!progressiveRenderingEnabled) return
    if (!settlingSince && !cameraMoving) pauseHeavyPasses()
    settlingSince = performance.now()
    const check = () => {
      const now = performance.now()
      if (now - Math.max(lastTileAt, settlingSince) < SETTLE_QUIET_MS && now - settlingSince < SETTLE_MAX_MS) {
        settleTimer = setTimeout(check, SETTLE_QUIET_MS)
        return
      }
      settleTimer = null
      settlingSince = 0
      // A drag under way gets its full frame when it ends
      if (!cameraMoving) resumeHeavyPasses()
      requestFrame()
    }
    if (settleTimer) clearTimeout(settleTimer)
    settleTimer = setTimeout(check, SETTLE_QUIET_MS)
    requestFrame()
  }

  return { fragments, world, components, dispose, setLightingParams, setDashboardDark, setNavigation, settleView }
}
