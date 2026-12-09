import { create } from 'zustand'
import { RENDER_DEFAULTS, type RenderSettings, type TemplateId } from '@/constants/renderSettings'
import type { AppStep } from '@/types'

interface AppState extends RenderSettings {
  step: AppStep
  conversionProgress: number
  conversionStepLabel: string
  error: string | null
  materialPickerActive: boolean
  renderPanelActive: boolean
  selectedMaterialElement: { modelId: string, id: number, category?: string } | null
  copiedMaterial: any | null
  isFullscreen: boolean
  isToolbarVisible: boolean

  setStep: (step: AppStep) => void
  setProgress: (progress: number, label?: string) => void
  setError: (error: string) => void
  setRealisticMode: (enabled: boolean) => void
  setTemplate: (templateId: TemplateId) => void
  setLightingParams: (params: Partial<RenderSettings>) => void
  setMaterialPickerActive: (active: boolean) => void
  setRenderPanelActive: (active: boolean) => void
  setSelectedMaterialElement: (element: { modelId: string, id: number, category?: string } | null) => void
  setCopiedMaterial: (material: any) => void
  setIsFullscreen: (full: boolean) => void
  setIsToolbarVisible: (visible: boolean) => void
  reset: () => void
}

const unchanged = (state: AppState, patch: Partial<AppState>) =>
  (Object.keys(patch) as (keyof AppState)[]).every(key => Object.is(state[key], patch[key]))

export const useAppStore = create<AppState>((set) => ({
  ...RENDER_DEFAULTS,
  step: 'projects',
  conversionProgress: 0,
  conversionStepLabel: '',
  error: null,
  materialPickerActive: false,
  renderPanelActive: false,
  selectedMaterialElement: null,
  copiedMaterial: null,
  isFullscreen: false,
  isToolbarVisible: true,

  setStep: (step) => set({ step, error: null }),
  setProgress: (progress, label = '') => set({ conversionProgress: progress, conversionStepLabel: label }),
  setError: (error) => set({ step: 'error', error }),
  setRealisticMode: (realisticMode) => set({ realisticMode }),
  // A template owns the whole picture, so the modes it stands in for go off with it
  setTemplate: (templateId) =>
    set((state) => {
      const patch: Partial<AppState> = templateId === 'default'
        ? { templateId }
        : { templateId, realisticMode: false, renderLite: false }
      return unchanged(state, patch) ? state : patch
    }),
  setLightingParams: (params) => set((state) => (unchanged(state, params) ? state : { ...state, ...params })),
  setMaterialPickerActive: (materialPickerActive) => set({ materialPickerActive, selectedMaterialElement: null }),
  setRenderPanelActive: (renderPanelActive) => set({ renderPanelActive }),
  setSelectedMaterialElement: (selectedMaterialElement) => set({ selectedMaterialElement }),
  setCopiedMaterial: (copiedMaterial) => set({ copiedMaterial }),
  setIsFullscreen: (isFullscreen) => set({ isFullscreen }),
  setIsToolbarVisible: (isToolbarVisible) => set({ isToolbarVisible }),
  reset: () =>
    set({
      ...RENDER_DEFAULTS,
      step: 'idle',
      conversionProgress: 0,
      conversionStepLabel: '',
      error: null,
      materialPickerActive: false,
      renderPanelActive: false,
      selectedMaterialElement: null,
      copiedMaterial: null,
      isFullscreen: false,
      isToolbarVisible: true,
    }),
}))
