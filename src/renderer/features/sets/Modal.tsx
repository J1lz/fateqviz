import { useEffect, useId, useRef, type ReactNode } from 'react'
import { useI18n } from '../../i18n'
import { pushBackHandler } from '../../platform'

const FOCUSABLE = 'button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), [href], [tabindex]:not([tabindex="-1"])'

// Shared dialog shell: focus moves in, Tab stays inside, Escape cancels, focus returns to the opener.
export function Modal({ title, onCancel, children }: { title: string; onCancel: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const id = useId()
  const cancel = useRef(onCancel)
  cancel.current = onCancel

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    const box = ref.current!
    const first0 = box.querySelector<HTMLElement>('input, textarea') ?? box.querySelector<HTMLElement>(FOCUSABLE) ?? box
    first0.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        cancel.current()
      } else if (e.key === 'Tab') {
        const items = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)]
        if (!items.length) return
        const first = items[0]
        const last = items[items.length - 1]
        const active = document.activeElement
        if (!box.contains(active) || (e.shiftKey && active === first)) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && active === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    const popBack = pushBackHandler(() => cancel.current())
    document.addEventListener('keydown', onKey)
    return () => {
      popBack()
      document.removeEventListener('keydown', onKey)
      if (opener?.isConnected) opener.focus()
    }
  }, [])

  return (
    <div className="overlay">
      <div ref={ref} className="dialog" role="dialog" aria-modal="true" aria-labelledby={id} tabIndex={-1} data-testid="dialog">
        <h2 id={id} className="dialog__title">
          {title}
        </h2>
        {children}
      </div>
    </div>
  )
}

export function ErrorNote({ text, testid = 'error-note' }: { text: string; testid?: string }) {
  const { t } = useI18n()
  return (
    <p className="note note--error" role="alert" data-testid={testid}>
      <svg viewBox="0 0 20 20" aria-label={t.errorIcon} role="img">
        <circle cx="10" cy="10" r="8.5" />
        <path d="M10 5.5v5.5M10 14v.5" />
      </svg>
      <span>{text}</span>
    </p>
  )
}
