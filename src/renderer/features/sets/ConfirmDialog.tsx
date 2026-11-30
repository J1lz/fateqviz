import { useI18n } from '../../i18n'
import { Modal } from './Modal'

export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  disabled = false,
  onConfirm,
  onCancel
}: {
  title: string
  body: string
  confirmLabel?: string
  disabled?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const { t } = useI18n()
  const okLabel = confirmLabel ?? t.delete
  return (
    <Modal title={title} onCancel={onCancel}>
      <p className="dialog__body" data-testid="confirm-body">{body}</p>
      <div className="dialog__actions">
        <button type="button" className="btn" data-testid="confirm-cancel" disabled={disabled} onClick={onCancel}>{t.cancel}</button>
        <button type="button" className="btn btn--danger" data-testid="confirm-ok" disabled={disabled} onClick={onConfirm}>{okLabel}</button>
      </div>
    </Modal>
  )
}
