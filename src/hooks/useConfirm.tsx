import { useState, type ReactNode } from 'react'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'

export interface ConfirmRequest {
  title: string
  message: ReactNode
  confirmLabel: string
  onConfirm: () => void
}

/** A popup that asks before an action on many items */
export function useConfirm() {
  const [request, setRequest] = useState<ConfirmRequest | null>(null)
  const dialog = request && (
    <ConfirmDialog
      title={request.title}
      message={request.message}
      confirmLabel={request.confirmLabel}
      onConfirm={() => { setRequest(null); request.onConfirm() }}
      onCancel={() => setRequest(null)}
    />
  )
  return [dialog, setRequest] as const
}
