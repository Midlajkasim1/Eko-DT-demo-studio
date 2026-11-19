import { useCallback } from 'react'
import { ConversionCancelled, startIfcConversion } from '@/lib/ifcConverter'
import { useAppStore } from '@/store/useAppStore'
import { useConversionStore } from '@/store/useConversionStore'
import { useModelStore } from '@/store/useModelStore'
import type { LoadedModel } from '@/types'

interface UseIfcConverterOptions {
  onConverted?: (model: LoadedModel) => void | Promise<void>
}

export function useIfcConverter(options?: UseIfcConverterOptions) {
  const onConverted = options?.onConverted

  const convert = useCallback(
    async (bytes: ArrayBuffer, fileName: string, fileSizeBytes: number) => {
      const { setStep, setProgress, setError } = useAppStore.getState()
      const conversion = useConversionStore.getState()
      const job = startIfcConversion(bytes)
      conversion.begin(fileName, job.cancel)
      setStep('converting')
      setProgress(0, 'Checking geometry')

      try {
        const report = await job.report
        let removeRelationIds: number[] = []
        if (report.heavyCutOuts.length > 0) {
          setStep('reviewing')
          const decision = await conversion.askForReview(report)
          if (decision === null) throw new ConversionCancelled()
          removeRelationIds = decision
          setStep('converting')
        }

        setProgress(0, 'Converting geometry')
        const { fragBytes, conversionTimeMs } = await job.convert(removeRelationIds, setProgress)

        const model: LoadedModel = {
          modelId: `model-${Date.now().toString(36)}-${Math.random().toString(36).substring(2, 9)}`,
          originalFileName: fileName,
          originalFileSizeBytes: fileSizeBytes,
          convertedFileSizeBytes: fragBytes.byteLength,
          conversionTimeMs,
          fragBytes,
          conversionReport: {
            heavyCutOuts: report.heavyCutOuts.length,
            cutOutsRemoved: removeRelationIds.length,
            heavyElements: report.heavyElements.map(e => ({ name: e.name, ifcClass: e.ifcClass, faces: e.faces })),
          },
        }

        useModelStore.getState().addModel(model)
        await onConverted?.(model)
        setStep('viewing')
      } catch (err) {
        job.cancel()
        if (err instanceof ConversionCancelled) {
          setStep(useModelStore.getState().models.length > 0 ? 'viewing' : 'idle')
        } else {
          setError(err instanceof Error ? err.message : 'Conversion failed')
        }
      } finally {
        conversion.end()
      }
    },
    [onConverted]
  )

  return { convert }
}
