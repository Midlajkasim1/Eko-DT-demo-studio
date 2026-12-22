import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface ConfirmButtonProps {
  question: string
  confirmLabel: string
  onConfirm: () => void
  className?: string
  disabled?: boolean
  title?: string
  'aria-label'?: string
  children: ReactNode
}

interface Place { top: number; left: number; transform: string }

const POP_WIDTH = 280
const POP_HEIGHT = 48

/** A button that asks again next to itself before it acts */
export function ConfirmButton({ question, confirmLabel, onConfirm, className, disabled, title, children, ...rest }: ConfirmButtonProps) {
  const [place, setPlace] = useState<Place | null>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const popRef = useRef<HTMLDivElement>(null)
  const keepRef = useRef<HTMLButtonElement>(null)
  const asking = place !== null

  const measure = useCallback(() => {
    const r = triggerRef.current?.getBoundingClientRect()
    if (!r) return
    const above = r.bottom + POP_HEIGHT + 8 > window.innerHeight
    const fromLeft = r.right < POP_WIDTH
    setPlace({
      top: above ? r.top - 6 : r.bottom + 6,
      left: fromLeft ? r.left : r.right,
      transform: `translate(${fromLeft ? '0' : '-100%'}, ${above ? '-100%' : '0'})`,
    })
  }, [])

  const close = useCallback((refocus: boolean) => {
    setPlace(null)
    if (refocus) triggerRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!asking) return
    keepRef.current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      close(true)
    }
    const onDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (!popRef.current?.contains(target) && !triggerRef.current?.contains(target)) close(false)
    }
    window.addEventListener('keydown', onKey, true)
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('scroll', measure, true)
    window.addEventListener('resize', measure)
    return () => {
      window.removeEventListener('keydown', onKey, true)
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('scroll', measure, true)
      window.removeEventListener('resize', measure)
    }
  }, [asking, close, measure])

  return (
    <>
      <button ref={triggerRef} type="button" className={className} disabled={disabled} title={title}
        aria-label={rest['aria-label']} aria-expanded={asking} aria-haspopup="dialog"
        onClick={() => (asking ? close(false) : measure())}>{children}</button>
      {place && createPortal(
        <div ref={popRef} className="confirm-pop" role="dialog" aria-label={question}
          style={{ top: place.top, left: place.left, transform: place.transform }}>
          <span className="confirm-pop-text">{question}</span>
          <button ref={keepRef} type="button" className="ds-btn ds-btn-secondary al-small" onClick={() => close(true)}>Keep</button>
          <button type="button" className="ds-btn ds-btn-danger al-small" onClick={() => { setPlace(null); onConfirm() }}>{confirmLabel}</button>
        </div>,
        document.body,
      )}
    </>
  )
}
