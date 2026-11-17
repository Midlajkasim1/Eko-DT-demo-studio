import { create } from 'zustand'
import type { IfcGeometryReport } from '@/lib/ifcGeometryScan'

/** Relation ids of the cut-outs to remove, or null when the user cancels */
type Decision = number[] | null

interface ConversionState {
  fileName: string
  review: IfcGeometryReport | null
  begin: (fileName: string, cancelJob: () => void) => void
  askForReview: (report: IfcGeometryReport) => Promise<Decision>
  decide: (decision: Decision) => void
  cancel: () => void
  end: () => void
}

let cancelJob: (() => void) | null = null
let resolveReview: ((decision: Decision) => void) | null = null

export const useConversionStore = create<ConversionState>((set) => ({
  fileName: '',
  review: null,
  begin: (fileName, cancel) => {
    cancelJob = cancel
    set({ fileName, review: null })
  },
  askForReview: (report) => new Promise<Decision>(resolve => {
    resolveReview = resolve
    set({ review: report })
  }),
  decide: (decision) => {
    const resolve = resolveReview
    resolveReview = null
    set({ review: null })
    resolve?.(decision)
  },
  cancel: () => {
    cancelJob?.()
    useConversionStore.getState().decide(null)
  },
  end: () => {
    cancelJob = null
    resolveReview = null
    set({ fileName: '', review: null })
  },
}))
